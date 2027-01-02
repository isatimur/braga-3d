import importlib.util
import unittest
from pathlib import Path

import numpy as np

spec = importlib.util.spec_from_file_location("lidar", Path(__file__).with_name("measure-lidar-heights.py"))
lidar = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lidar)


def house(width_m, length_m, margin_m=2):
    rows, cols = (int((side + 2 * margin_m) / lidar.CELL_M) for side in (length_m, width_m))
    margin = int(margin_m / lidar.CELL_M)
    mask = np.zeros((rows, cols), dtype=bool)
    mask[margin:-margin, margin:-margin] = True
    return mask


class WallHeight(unittest.TestCase):
    def test_flat_roof(self):
        mask = house(12, 20)
        self.assertAlmostEqual(lidar.wall_height(np.where(mask, 15.0, 0.0), mask, False), 15.0)

    def test_pitched_roof_gives_the_wall_and_not_the_ridge(self):
        mask = house(10, 24)
        across = np.minimum(np.arange(mask.shape[1]), np.arange(mask.shape[1])[::-1]) * lidar.CELL_M - 2
        rise = np.where(mask, 8.0 + 0.5 * across, 0.0)
        self.assertLess(abs(lidar.wall_height(rise, mask, False) - 8.0), 1.0)

    def test_tower_that_fills_most_of_its_podium(self):
        mask = house(40, 40)
        rise = np.where(mask, 5.0, 0.0)
        rise[12:-12, 12:-12] = 38.0
        self.assertAlmostEqual(lidar.wall_height(rise, mask, False), 38.0)

    def test_two_levels_give_one_of_them_and_never_the_step_between(self):
        mask = house(30, 41)
        rise = np.where(mask, 7.0, 0.0)
        rise[46:, :] = np.where(mask[46:, :], 31.0, 0.0)
        rise[44:46, :] = np.where(mask[44:46, :], 16.0, 0.0)
        self.assertIn(round(lidar.wall_height(rise, mask, False)), (7, 31))

    def test_a_row_house_with_a_garage_gets_the_height_of_the_house(self):
        mask = house(7, 20)
        rise = np.where(mask, 7.8, 0.0)
        rise[:14, :] = np.where(mask[:14, :], 3.2, 0.0)
        rise[14:22, :] = np.where(mask[14:22, :], np.linspace(3.2, 7.8, 8)[:, None], 0.0)
        self.assertAlmostEqual(lidar.wall_height(rise, mask, False), 7.8, delta=0.5)

    def test_church_keeps_its_wall_under_a_steep_roof(self):
        mask = house(14, 30)
        across = np.minimum(np.arange(mask.shape[1]), np.arange(mask.shape[1])[::-1]) * lidar.CELL_M - 2
        rise = np.where(mask, 11.0 + 0.6 * across, 0.0)
        self.assertLess(abs(lidar.wall_height(rise, mask, True) - 11.0), 1.5)


class Canopies(unittest.TestCase):
    def setUp(self):
        self.surface = lidar.Mosaic({}, [(-25000, 209000)])
        self.surface.grid[:] = 180.0
        flat = np.full(self.surface.grid.shape, 180.0)
        self.ground = lidar.Ground(flat, flat, np.zeros(flat.shape, dtype=bool))
        lat, lon = 41.5455, -8.4265
        self.ring = [[lat, lon], [lat, lon + 0.0003], [lat + 0.0002, lon + 0.0003], [lat + 0.0002, lon]]
        row0, col0, row1, col1 = lidar.window_of(lidar.cells_of(self.ring, self.surface))
        self.block = self.surface.grid[row0:row1, col0:col1]
        self.centre = (row0 + row1) // 2, (col0 + col1) // 2

    def heights(self, kind):
        return list(lidar.heights_of([{"p": self.ring, "k": kind}], [], self.surface, self.ground).values())

    def test_an_even_canopy_is_measured(self):
        self.block[:] = 185.0
        self.assertEqual(self.heights("roof"), [5.0])

    def test_a_canopy_under_a_tower_is_left_alone_and_a_house_is_not(self):
        self.block[:] = 183.0
        self.block[: self.block.shape[0] // 2] = 199.0
        self.assertEqual(self.heights("roof"), [])
        self.assertEqual(len(self.heights("residential")), 1)

    def test_a_canopy_as_high_as_a_tower_is_left_alone(self):
        self.block[:] = 226.0
        self.assertEqual(self.heights("roof"), [])
        self.assertEqual(self.heights("residential"), [46.0])

    def test_a_tree_or_a_crane_over_a_shed_is_not_its_roof(self):
        self.block[:] = 188.0 + np.random.default_rng(7).uniform(-1.5, 1.5, self.block.shape)
        self.assertEqual(self.heights("residential"), [])

    def test_a_cluttered_roof_on_one_level_still_counts(self):
        self.block[:] = 188.0 + np.random.default_rng(7).uniform(-0.3, 0.3, self.block.shape)
        self.assertEqual(self.heights("residential"), [8.0])

    def test_a_small_annex_half_under_a_tower_gets_its_own_height_and_a_block_with_a_tower_does_not(self):
        annex = np.repeat([4.0, 24.5], [140, 160])
        self.assertAlmostEqual(lidar.annex_height(annex, 24.5), 4.0)
        self.assertAlmostEqual(lidar.annex_height(np.repeat(annex, 10), 24.5), 24.5)

    def test_an_annex_needs_a_third_of_the_outline_and_a_house_on_one_level_has_none(self):
        self.assertAlmostEqual(lidar.annex_height(np.repeat([0.0, 4.0, 24.5], [60, 90, 150]), 24.5), 24.5)
        self.assertAlmostEqual(lidar.annex_height(np.repeat([4.0, 24.5], [115, 185]), 24.5), 24.5)

    def test_a_partly_rough_roof_needs_to_be_smoother_than_one_on_a_single_level(self):
        self.assertTrue(lidar.is_smooth({"level": 0.9, "bend": 0.5}))
        self.assertFalse(lidar.is_smooth({"level": 0.7, "bend": 0.5}))

    def test_bare_ground_is_not_a_house(self):
        house_result = {"height": 6.0, "built": 0.9, "level": 0.9, "bend": 0.0, "cells": 500}
        self.assertTrue(lidar.stands(house_result))
        self.assertFalse(lidar.stands({**house_result, "built": 0.5}))
        self.assertFalse(lidar.stands({**house_result, "height": 1.5}))

    def test_bell_towers_and_hosts_of_our_models_are_left_alone(self):
        self.block[:] = 188.0
        self.assertEqual(self.heights("residential"), [8.0])
        self.assertEqual(self.heights("tower"), [])
        host = {"lat": self.ring[0][0] + 0.0001, "lon": self.ring[0][1] + 0.00015}
        building = {"p": self.ring, "k": "residential"}
        self.assertEqual(lidar.heights_of([building], [{"lat": 0, "lon": 0, "host": host}], self.surface, self.ground), {})

    def test_only_the_chosen_level_decides_if_a_roof_is_smooth(self):
        rough_low_part = np.where(np.indices((12, 12)).sum(axis=0) % 2, 1.0, 3.0)
        rise = np.hstack([rough_low_part, np.full((12, 6), 8.4)])
        mask = np.ones(rise.shape, bool)
        self.assertGreater(lidar.typical_bend(rise, mask), lidar.MAX_ROOF_BEND_M)
        self.assertEqual(lidar.typical_bend(rise, mask & lidar.on_level(rise, 8.4)), 0)

    def test_a_small_outline_without_a_clear_level_is_left_alone(self):
        split = {"height": 24.5, "built": 0.72, "level": 0.43, "bend": 0.05}
        self.assertFalse(lidar.stands({**split, "cells": 294}))
        self.assertTrue(lidar.stands({**split, "cells": 7700}))

    def test_a_small_house_with_a_bare_yard_in_its_outline_keeps_its_height(self):
        self.assertAlmostEqual(lidar.annex_height(np.repeat([0.0, 7.5], [140, 160]), 7.5), 7.5)

    def test_a_steep_roof_is_not_taken_for_a_tree(self):
        rows = np.arange(self.block.shape[0])
        self.block[:] = 185.0 + 0.5 * np.minimum(rows, rows[::-1])[:, None]
        self.assertEqual(len(self.heights("residential")), 1)

    def test_a_house_in_a_blurred_part_of_the_survey_is_left_alone(self):
        rows, cols = np.indices(self.surface.grid.shape)
        away = np.hypot(rows - rows[self.centre], cols - cols[self.centre])
        self.surface.grid[:] = 180.0 + 10.0 * np.exp(-((away / 60.0) ** 2))
        self.assertEqual(self.heights("residential"), [])


class Terrain(unittest.TestCase):
    def setUp(self):
        self.built_up = np.zeros((100, 100), dtype=bool)
        self.built_up[45:55, 45:55] = True
        self.window = (179, 179, 221, 221)
        self.mask = np.zeros((42, 42), dtype=bool)
        self.mask[1:-1, 1:-1] = True

    def level(self, terrain, street=np.nan):
        ground = lidar.ground_of(terrain, np.full(terrain.shape, street), self.built_up)
        return lidar.level_under(ground, self.window, self.mask)

    def test_a_roof_in_the_terrain_model_is_taken_out(self):
        terrain = np.full((400, 400), 180.0)
        terrain[180:220, 180:220] = 200.0
        self.assertAlmostEqual(self.level(terrain), 180.0, delta=0.5)

    def test_a_roof_in_most_of_the_outline_is_taken_out(self):
        terrain = np.full((400, 400), 180.0)
        terrain[180:220, 180:205] = 200.0
        self.assertAlmostEqual(self.level(terrain), 180.0, delta=0.5)

    def test_a_hill_under_a_house_stays(self):
        hill = 180.0 + np.arange(400)[None, :] * 0.05 + np.zeros((400, 1))
        self.assertAlmostEqual(self.level(hill), 190.0, delta=0.1)

    def test_a_terrace_over_a_retaining_wall_stays(self):
        terrace = np.full((400, 400), 180.0)
        terrace[:, 180:260] = 190.0
        self.assertAlmostEqual(self.level(terrace), 190.0)

    def test_an_unmapped_sawtooth_roof_beside_the_house_is_not_a_terrace(self):
        terrain = np.full((400, 400), 180.0)
        terrain[:, 180:232] = 188.0 + 4.0 * (np.arange(52) % 4 == 0)
        self.assertAlmostEqual(self.level(terrain), 180.0, delta=0.5)

    def test_the_street_fills_in_for_a_missing_terrain_model(self):
        self.assertAlmostEqual(self.level(np.full((400, 400), np.nan), 181.0), 181.0)


class StreetLevel(unittest.TestCase):
    def test_a_mapped_hall_is_not_taken_for_the_street(self):
        surface = np.full((400, 400), 180.0)
        surface[80:320, 80:320] = 187.0
        built_up = np.zeros((100, 100), dtype=bool)
        built_up[20:80, 20:80] = True
        level = lidar.street_level(surface, built_up)
        self.assertLess(np.abs(level[80:320, 80:320] - 180.0).max(), 0.5)

    def test_it_follows_a_slope(self):
        slope = 180.0 + np.arange(400)[None, :] * 0.02 + np.zeros((400, 1))
        surface = slope.copy()
        surface[180:220, 180:220] += 9.0
        built_up = np.zeros((100, 100), dtype=bool)
        built_up[45:55, 45:55] = True
        level = lidar.street_level(surface, built_up)
        self.assertLess(np.abs(level - slope)[180:220, 180:220].max(), 0.7)


class Monuments(unittest.TestCase):
    def test_a_house_under_a_monument_is_found(self):
        ring = [[41.0, -8.0], [41.0, -7.9], [41.1, -7.9], [41.1, -8.0]]
        self.assertTrue(lidar.contains(ring, {"lat": 41.05, "lon": -7.95}))
        self.assertFalse(lidar.contains(ring, {"lat": 41.05, "lon": -7.85}))


if __name__ == "__main__":
    unittest.main()
