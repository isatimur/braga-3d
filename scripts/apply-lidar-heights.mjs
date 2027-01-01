#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { dataPath } from './geo-lib.mjs';
import { applyHeights } from './lidar-heights-lib.mjs';

const extract = JSON.parse(readFileSync(dataPath('overrides', 'lidar-heights.json'), 'utf8'));
for (const [name, heights] of Object.entries(extract.heights)) {
  const path = dataPath(`${name}.json`);
  const { buildings, heightSource, ...head } = JSON.parse(readFileSync(path, 'utf8'));
  const { changed, used, unused } = applyHeights(buildings, heights);
  writeFileSync(path, JSON.stringify({ ...head, heightSource: extract.source, buildings }));
  console.log(`${name}.json: ${used} measured heights, ${changed} changed, ${unused.length} without a building`);
}
