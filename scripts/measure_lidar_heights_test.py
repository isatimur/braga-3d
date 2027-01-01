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

    def test_church_keeps_its_wall_under_a_steep_roof(self):
        mask = house(14, 30)
        across = np.minimum(np.arange(mask.shape[1]), np.arange(mask.shape[1])[::-1]) * lidar.CELL_M - 2
        rise = np.where(mask, 11.0 + 0.6 * across, 0.0)
        self.assertLess(abs(lidar.wall_height(rise, mask, True) - 11.0), 1.5)


class Canopies(unittest.TestCase):
    def setUp(self):
        self.surface = lidar.Mosaic({}, [(-25000, 209000)])
        self.surface.grid[:] = 180.0
        self.ground = np.full(self.surface.grid.shape, 180.0)
        lat, lon = 41.5455, -8.4265
        self.ring = [[lat, lon], [lat, lon + 0.0003], [lat + 0.0002, lon + 0.0003], [lat + 0.0002, lon]]
        row0, col0, row1, col1 = lidar.window_of(lidar.cells_of(self.ring, self.surface))
        self.block = self.surface.grid[row0:row1, col0:col1]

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
