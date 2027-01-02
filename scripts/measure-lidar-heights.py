#!/usr/bin/env python3
import json
import re
import sys
from collections import namedtuple
from datetime import date
from hashlib import sha256
from pathlib import Path

import numpy as np
import rasterio
from pyproj import Transformer
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy.ndimage import distance_transform_edt, gaussian_filter, maximum_filter, minimum_filter

CELL_M = 0.5
TILE_M = 1000
TILE_CELLS = int(TILE_M / CELL_M)
TILE_NAME = re.compile(r"^(MDS|MDT)-50cm-(\d{6})-.*\.tif$")
FILES = ("buildings", "buildings-ms")
CREDIT = (
    "Modelos digitais de superfície e de terreno LiDAR 2024-2025 (50 cm), "
    "Direção-Geral do Território, CC BY 4.0, https://cdd.dgterritorio.gov.pt"
)
MIN_BUILT_SHARE = 0.7
BUILT_M = 2.0
MIN_CELLS = 40
EDGE_M = 1.0
EAVE_BAND_M = 2.5
MAX_ROOF_SLOPE = 0.7
LOW_ROOF_PERCENTILE = 10
STEP_M = 3.0
MAX_ROOF_OVER_WALL_M = 2.0
MAX_CHURCH_ROOF_OVER_WALL_M = 3.0
LEVEL_M = 4.0
LEVEL_BELOW_M = 1.5
MIN_LEVEL_SHARE = 0.35
EVEN_ROOF_M = 1.5
MIN_LEVEL_GAP_M = 2.0
MAX_SHARE_BETWEEN_LEVELS = 0.25
MIN_CANOPY_SHARE = 0.7
MAX_CANOPY_M = 12.0
MAX_TERRAIN_OVER_STREET_M = 3.0
BLUR_REACH_CELLS = 20
MIN_SHARP_STEP_M = 2.0
MAX_ROOF_BEND_M = 0.3
MAX_LEVEL_ROOF_BEND_M = 0.6
MIN_ROUGH_ROOF_SHARE = 0.85
SMALL_HOUSE_CELLS = 400
MIN_SMALL_HOUSE_SHARE = 0.6
MIN_SMALL_LEVEL_SHARE = 0.45
MIN_ANNEX_SHARE = 0.35
BESIDE_CELLS = 16
MIN_TERRACE_SHARE = 0.25
MAX_TERRACE_BEND_M = 0.5
MIN_HEIGHT_M = 2.5
MAX_HEIGHT_M = 60.0
COARSE = 4
COARSE_LOW_PERCENTILE = 20
OPENING_CELLS = 15
STREET_TOLERANCE_M = 1.5
FILL_SIGMAS_CELLS = (6, 12, 24)
MIN_FILL_WEIGHT = 0.01
KEY_LENGTH = 12

to_grid = Transformer.from_crs(4326, 3763, always_xy=True)
Ground = namedtuple("Ground", "level open built_up")


def read_tiles(folder, corners_of_city):
    tiles = {"MDS": {}, "MDT": {}}
    (west, south), (east, north) = corners_of_city
    for path in sorted(Path(folder).glob("MD[ST]-50cm-*.tif")):
        match = TILE_NAME.match(path.name)
        if not match:
            continue
        with rasterio.open(path) as source:
            left, top = round(source.bounds.left), round(source.bounds.top)
            if left >= east or left + TILE_M <= west or top <= south or top - TILE_M >= north:
                continue
            if source.crs.to_epsg() != 3763 or source.shape != (TILE_CELLS, TILE_CELLS):
                raise SystemExit(f"{path.name}: not a 1 km tile of 50 cm in EPSG:3763")
            grid = source.read(1, masked=True).filled(np.nan).astype("float32")
        tiles[match[1]][(left, top)] = (match[2], grid)
    return tiles


class Mosaic:
    def __init__(self, tiles, corners):
        self.left = min(x for x, _ in corners)
        self.top = max(y for _, y in corners)
        right = max(x for x, _ in corners) + TILE_M
        bottom = min(y for _, y in corners) - TILE_M
        shape = (int((self.top - bottom) / CELL_M), int((right - self.left) / CELL_M))
        self.grid = np.full(shape, np.nan, dtype="float32")
        for (x, y), (_, grid) in tiles.items():
            row, col = int((self.top - y) / CELL_M), int((x - self.left) / CELL_M)
            self.grid[row : row + TILE_CELLS, col : col + TILE_CELLS] = grid


def footprints(buildings, mosaic):
    shape = tuple(size // COARSE for size in mosaic.grid.shape)
    outlines = ({"type": "Polygon", "coordinates": [cells_of(b["p"], mosaic).tolist()]} for b in buildings)
    return rasterize(((o, 1) for o in outlines), out_shape=shape, transform=from_origin(0, 0, COARSE, -COARSE), all_touched=True).astype(bool)


def street_level(surface, built_up):
    rows, cols = built_up.shape
    blocks = surface.reshape(rows, COARSE, cols, COARSE).transpose(0, 2, 1, 3).reshape(rows, cols, -1)
    known = np.isfinite(blocks).all(axis=2)
    low = np.percentile(np.where(known[..., None], blocks, 0), COARSE_LOW_PERCENTILE, axis=2)
    lowest = minimum_filter(np.where(known, low, np.inf), OPENING_CELLS)
    opened = maximum_filter(np.where(np.isfinite(lowest), lowest, -np.inf), OPENING_CELLS)
    street = known & ~built_up & (low - opened < STREET_TOLERANCE_M)
    level = np.full(low.shape, np.nan)
    for sigma in FILL_SIGMAS_CELLS:
        weight = gaussian_filter(street.astype(float), sigma)
        filled = gaussian_filter(np.where(street, low, 0.0), sigma) / np.maximum(weight, MIN_FILL_WEIGHT)
        level = np.where(np.isnan(level) & (weight > MIN_FILL_WEIGHT), filled, level)
    return np.repeat(np.repeat(level, COARSE, axis=0), COARSE, axis=1)


def ground_of(terrain, street, built_up):
    level = np.where(np.isfinite(terrain), terrain, street)
    fine = np.repeat(np.repeat(built_up, COARSE, axis=0), COARSE, axis=1)
    return Ground(level, street_level(terrain, built_up), fine)


def level_under(ground, window, mask):
    row0, col0, row1, col1 = window
    under, open_ground = ground.level[row0:row1, col0:col1][mask], ground.open[row0:row1, col0:col1][mask]
    raised = under - open_ground > MAX_TERRAIN_OVER_STREET_M
    if not raised.any() or stands_on_terrace(ground, window, float(np.median(under[raised]))):
        return float(np.median(under))
    return float(np.median(np.where(raised, open_ground, under)))


def stands_on_terrace(ground, window, level):
    row0, col0, row1, col1 = window
    beside = (
        slice(max(row0 - BESIDE_CELLS, 0), row1 + BESIDE_CELLS),
        slice(max(col0 - BESIDE_CELLS, 0), col1 + BESIDE_CELLS),
    )
    around, bare = ground.level[beside], ~ground.built_up[beside]
    high = bare & (around > level - STREET_TOLERANCE_M)
    if not high.any() or high.sum() / bare.sum() < MIN_TERRACE_SHARE:
        return False
    bends = np.abs(np.diff(around, 2, axis=1))[high[:, 1:-1]]
    return bends.size > 0 and float(np.nanpercentile(bends, 90)) <= MAX_TERRACE_BEND_M


def is_blurred(surface, window):
    row0, col0, row1, col1 = window
    around = surface[
        max(row0 - BLUR_REACH_CELLS, 0) : row1 + BLUR_REACH_CELLS,
        max(col0 - BLUR_REACH_CELLS, 0) : col1 + BLUR_REACH_CELLS,
    ]
    return max(np.nanmax(np.abs(np.diff(around, axis=axis))) for axis in (0, 1)) < MIN_SHARP_STEP_M


def cells_of(ring, mosaic):
    lat, lon = np.array(ring).T
    x, y = to_grid.transform(lon, lat)
    return np.column_stack([(x - mosaic.left) / CELL_M, (mosaic.top - y) / CELL_M])


def window_of(cells):
    col0, row0 = np.floor(cells.min(axis=0)).astype(int) - 1
    col1, row1 = np.ceil(cells.max(axis=0)).astype(int) + 1
    return max(row0, 0), max(col0, 0), row1, col1


def mask_of(rings, window):
    row0, col0, row1, col1 = window
    shape = {"type": "Polygon", "coordinates": [ring.tolist() for ring in rings]}
    upright = from_origin(col0, row0, 1, -1)
    return rasterize([(shape, 1)], out_shape=(row1 - row0, col1 - col0), transform=upright).astype(bool)


def on_level(rise, height):
    return (rise >= height - LEVEL_BELOW_M) & (rise <= height + LEVEL_M)


def share_on_level(rise, height):
    return float(on_level(rise, height).mean())


def widest_level(roof, reach=LEVEL_M):
    ordered = np.sort(roof)
    ends = np.searchsorted(ordered, ordered + reach, side="right")
    start = int(np.argmax(ends - np.arange(ordered.size)))
    return float(np.median(ordered[start : ends[start]]))


def share_within(roof, height, reach):
    return float((np.abs(roof - height) <= reach).mean())


def off_the_step_between_levels(roof, height):
    higher = roof[roof > height + MIN_LEVEL_GAP_M]
    if not higher.size or share_within(roof, height, 1.0) >= MAX_SHARE_BETWEEN_LEVELS:
        return height
    upper_level = widest_level(higher, EVEN_ROOF_M)
    return upper_level if share_within(roof, upper_level, 1.0) >= MIN_LEVEL_SHARE else height


def wall_height(rise, mask, is_church):
    depth = distance_transform_edt(mask) * CELL_M
    roof = rise[mask & (depth >= EDGE_M) & (rise > BUILT_M)]
    if roof.size < MIN_CELLS / 2:
        return float(np.median(rise[mask]))
    height = eave_height(rise, mask, depth, float(np.median(roof)), is_church)
    if share_on_level(roof, height) < MIN_LEVEL_SHARE:
        return widest_level(roof)
    return height if is_church else off_the_step_between_levels(roof, height)


def eave_height(rise, mask, depth, typical_roof, is_church):
    band = mask & (depth >= EDGE_M) & (depth <= EAVE_BAND_M)
    near_edge = float(np.median(rise[band]))
    if typical_roof - near_edge > STEP_M and not is_church:
        return typical_roof
    half = float(np.median(depth[band]))
    outer, inner = band & (depth <= half), mask & (depth > half) & (depth <= 2 * half)
    roof_over_wall = MAX_CHURCH_ROOF_OVER_WALL_M if is_church else MAX_ROOF_OVER_WALL_M
    lowest = max(float(np.percentile(rise[band], LOW_ROOF_PERCENTILE)), typical_roof - roof_over_wall)
    if inner.sum() < MIN_CELLS / 4 or not outer.any():
        return max(near_edge, lowest)
    run = float(np.median(depth[inner]) - np.median(depth[outer]))
    slope = (float(np.median(rise[inner])) - float(np.median(rise[outer]))) / run
    return max(near_edge - min(max(slope, 0.0), MAX_ROOF_SLOPE) * half, lowest)


def annex_height(rise, height):
    if rise.size >= SMALL_HOUSE_CELLS or share_on_level(rise, height) >= MIN_SMALL_HOUSE_SHARE:
        return height
    lower = rise[(rise > BUILT_M) & (rise < height - LEVEL_BELOW_M)]
    return float(np.median(lower)) if lower.size >= MIN_ANNEX_SHARE * rise.size else height


def typical_bend(rise, mask):
    roof = np.where(mask, rise, np.nan)
    bends = np.concatenate([np.abs(np.diff(roof, 2, axis=axis)).ravel() for axis in (0, 1)])
    bends = bends[np.isfinite(bends)]
    return float(np.median(bends)) if bends.size else 0.0


def measure(building, surface, ground):
    rings = [cells_of(ring, surface) for ring in [building["p"], *building.get("in", [])]]
    height, width = surface.grid.shape
    if rings[0].min() < 1 or rings[0][:, 0].max() > width - 1 or rings[0][:, 1].max() > height - 1:
        return None
    window = window_of(rings[0])
    row0, col0, row1, col1 = window
    mask = mask_of(rings, window)
    top, level = surface.grid[row0:row1, col0:col1], ground.level[row0:row1, col0:col1]
    if mask.sum() < MIN_CELLS or not (np.isfinite(top[mask]) & np.isfinite(level[mask])).all():
        return None
    if is_blurred(surface.grid, window):
        return None
    rise = top - level_under(ground, window, mask)
    built = float((rise[mask] > BUILT_M).mean())
    height = annex_height(rise[mask], wall_height(rise, mask, building["k"] == "church"))
    return {
        "height": height,
        "built": built,
        "cells": int(mask.sum()),
        "level": share_on_level(rise[mask], height),
        "bend": typical_bend(rise, mask & on_level(rise, height)),
    }


def outline_key(ring):
    corners = ";".join(f"{round(lat * 1e5)},{round(lon * 1e5)}" for lat, lon in ring)
    return sha256(corners.encode()).hexdigest()[:KEY_LENGTH]


def rounded(height):
    return round(min(max(height, MIN_HEIGHT_M), MAX_HEIGHT_M) * 2) / 2


def contains(ring, place):
    lat, lon = place["lat"], place["lon"]
    inside = False
    for (lat0, lon0), (lat1, lon1) in zip(ring, ring[1:] + ring[:1]):
        if (lat0 > lat) != (lat1 > lat) and lon < lon0 + (lat - lat0) / (lat1 - lat0) * (lon1 - lon0):
            inside = not inside
    return inside


def stands(result):
    return (
        bool(result)
        and result["built"] >= MIN_BUILT_SHARE
        and result["height"] >= BUILT_M
        and (result["level"] >= MIN_SMALL_LEVEL_SHARE or result["cells"] >= SMALL_HOUSE_CELLS)
        and is_smooth(result)
    )


def is_smooth(result):
    limit = MAX_LEVEL_ROOF_BEND_M if result["level"] >= MIN_ROUGH_ROOF_SHARE else MAX_ROOF_BEND_M
    return result["bend"] <= limit


def is_canopy(result):
    return result["level"] >= MIN_CANOPY_SHARE and result["height"] <= MAX_CANOPY_M


def heights_of(buildings, monuments, surface, ground):
    heights = {}
    for building in buildings:
        if building["k"] == "tower" or any(contains(building["p"], monument.get("host", monument)) for monument in monuments):
            continue
        result = measure(building, surface, ground)
        if not stands(result) or (building["k"] == "roof" and not is_canopy(result)):
            continue
        key, height = outline_key(building["p"]), rounded(result["height"])
        if heights.get(key, height) != height:
            raise SystemExit(f"two buildings with the outline key {key} differ in height")
        heights[key] = height
    return heights


def report_street_level(buildings, surface, terrain, street):
    errors = []
    for building in buildings:
        surveyed = measure(building, surface, terrain)
        if stands(surveyed):
            errors.append(measure(building, surface, street)["height"] - surveyed["height"])
    off = np.abs(errors)
    print(f"{off.size} houses on surveyed terrain, measured again from the street level:")
    print(f"mean error {off.mean():.2f} m, within 1 m {(off < 1).mean():.0%}, off by more than 3 m {(off > 3).mean():.1%}")


def main(city_config, tile_folder, check_only):
    config = json.loads(Path(city_config).read_text())
    data_folder = Path(city_config).resolve().parent.parent / config["data_dir"]
    documents = {name: json.loads((data_folder / f"{name}.json").read_text()) for name in FILES}
    box = documents["buildings"]["bbox"]
    city = list(zip(*to_grid.transform([box["w"], box["e"]], [box["s"], box["n"]])))
    tiles = read_tiles(tile_folder, city)
    if not tiles["MDS"]:
        raise SystemExit(f"no MDS-50cm tiles of this city in {tile_folder}")
    corners = [*tiles["MDS"]]
    surveyed = {corner: tile for corner, tile in tiles["MDT"].items() if corner in tiles["MDS"]}
    surface, terrain = Mosaic(tiles["MDS"], corners), Mosaic(surveyed, corners)
    buildings = [building for document in documents.values() for building in document["buildings"]]
    built_up = footprints(buildings, surface)
    street = street_level(surface.grid, built_up)
    if check_only:
        unknown = np.full_like(street, np.nan)
        report_street_level(buildings, surface, ground_of(terrain.grid, unknown, built_up), Ground(street, street, built_up))
        return
    ground = ground_of(terrain.grid, street, built_up)
    heights = {}
    for name, document in documents.items():
        heights[name] = heights_of(document["buildings"], config.get("monuments", []), surface, ground)
        print(f"{name}: {len(heights[name])} of {len(document['buildings'])} measured")
    extract = {
        "source": CREDIT,
        "measured": date.today().isoformat(),
        "surfaceTiles": sorted(number for number, _ in tiles["MDS"].values()),
        "groundTiles": sorted(number for number, _ in surveyed.values()),
        "heights": heights,
    }
    out = data_folder / "overrides" / "lidar-heights.json"
    out.write_text(json.dumps(extract, ensure_ascii=False, indent=0) + "\n")


if __name__ == "__main__":
    arguments = [argument for argument in sys.argv[1:] if argument != "--check"]
    if len(arguments) != 2:
        raise SystemExit("usage: measure-lidar-heights.py <cities/id.json> <folder with DGT tiles> [--check]")
    main(*arguments, check_only="--check" in sys.argv)
