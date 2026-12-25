import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { playerUrl } from '../src/video-src.js';

test('the website plays a video straight from YouTube', () => {
  assert.equal(playerUrl('jNQXAC9IVRw', { inApp: false }), 'https://www.youtube-nocookie.com/embed/jNQXAC9IVRw?autoplay=1&rel=0');
});

test('the app plays it through the page on the site, which exists', () => {
  assert.equal(playerUrl('jNQXAC9IVRw', { inApp: true, site: 'https://braga-3d.com' }), 'https://braga-3d.com/video?id=jNQXAC9IVRw');
  assert.match(readFileSync(new URL('../public/video/index.html', import.meta.url), 'utf8'), /youtube-nocookie\.com\/embed\//);
});
