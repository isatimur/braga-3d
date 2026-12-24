import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import * as THREE from 'three';
import { clipForBody } from '../src/character-model.js';
import { createWardrobe, FIRST_HERO, HERO_KEY, HEROES, openHeroStore } from '../src/heroes-core.js';

const ROOT = join(import.meta.dirname, '..');
const jsonOf = (file) => {
  const bytes = readFileSync(join(ROOT, file));
  return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
};
const bonesOf = (file) => {
  const { skins, nodes } = jsonOf(file);
  return skins[0].joints.map((i) => nodes[i].name).sort();
};
const drawer = (start = {}) => ({ kept: { ...start }, getItem(key) { return this.kept[key] ?? null; }, setItem(key, value) { this.kept[key] = value; } });
const slowLoads = () => {
  const asked = [];
  return { asked, load: (hero) => new Promise((done, fail) => { asked.push({ hero, done, fail }); }) };
};
const dressed = (id) => ({ id, gone: false, dispose() { this.gone = true; } });

test('every hero has a model, a portrait, three names and the shared skeleton', () => {
  const bones = bonesOf(FIRST_HERO.url);
  assert.equal(new Set(HEROES.map(({ id }) => id)).size, HEROES.length);
  for (const hero of HEROES) {
    assert.ok(existsSync(join(ROOT, hero.portrait)), hero.portrait);
    assert.deepEqual(bonesOf(hero.url), bones, hero.id);
    assert.equal(jsonOf(hero.url).animations.length, 1, `${hero.id} walks with its own clip`);
    for (const language of ['pt', 'en', 'ru']) assert.ok(hero.name[language], `${hero.id} ${language}`);
  }
});

test('the choice is kept, and an unknown or blocked choice gives the first hero', () => {
  const storage = drawer();
  openHeroStore(() => storage).write('clara');
  assert.equal(storage.kept[HERO_KEY], 'clara');
  assert.equal(openHeroStore(() => storage).read().id, 'clara');
  assert.equal(openHeroStore(() => drawer({ [HERO_KEY]: 'nobody' })).read(), FIRST_HERO);
  const blocked = openHeroStore(() => { throw new Error('blocked'); });
  assert.equal(blocked.read(), FIRST_HERO);
  assert.equal(blocked.write('sofia'), false);
  assert.equal(blocked.read().id, 'sofia', 'the choice lasts for this visit');
});

test('the last tap wins, whatever loads first', async () => {
  const { asked, load } = slowLoads(), worn = [];
  const wardrobe = createWardrobe({ load, dress: (figure) => worn.push(figure.id) });
  const [first, second] = [wardrobe.wear({ id: 'clara' }), wardrobe.wear({ id: 'nuno' })];
  const late = dressed('clara');
  asked[1].done(dressed('nuno'));
  assert.equal(await second, 'worn');
  asked[0].done(late);
  assert.equal(await first, 'replaced');
  assert.equal(late.gone, true);
  assert.deepEqual(worn, ['nuno']);
});

test('going back to the worn hero cancels a load on its way', async () => {
  const { asked, load } = slowLoads(), worn = [];
  const wardrobe = createWardrobe({ load, dress: (figure) => worn.push(figure.id) });
  const start = wardrobe.wear({ id: 'miguel' });
  asked[0].done(dressed('miguel'));
  await start;
  const away = wardrobe.wear({ id: 'sofia' });
  assert.equal(await wardrobe.wear({ id: 'miguel' }), 'worn');
  asked[1].done(dressed('sofia'));
  assert.equal(await away, 'replaced');
  assert.deepEqual(worn, ['miguel']);
});

test('a double tap loads and dresses once', async () => {
  const { asked, load } = slowLoads(), worn = [];
  const wardrobe = createWardrobe({ load, dress: (figure) => worn.push(figure.id) });
  const taps = [wardrobe.wear({ id: 'clara' }), wardrobe.wear({ id: 'clara' })];
  assert.equal(asked.length, 1);
  assert.equal(wardrobe.coming, 'clara');
  asked[0].done(dressed('clara'));
  assert.deepEqual(await Promise.all(taps), ['worn', 'worn']);
  assert.deepEqual(worn, ['clara']);
  assert.equal(wardrobe.coming, null);
});

test('a failed load keeps the hero, and the next tap tries again', async () => {
  const { asked, load } = slowLoads();
  const wardrobe = createWardrobe({ load, dress() {} });
  const lost = wardrobe.wear({ id: 'clara' });
  asked[0].fail(new Error('offline'));
  assert.equal(await lost, 'failed');
  assert.equal(wardrobe.worn, null);
  const again = wardrobe.wear({ id: 'clara' });
  asked[1].done(dressed('clara'));
  assert.equal(await again, 'worn');
});

test('a borrowed clip turns the bones and keeps the size of the body', () => {
  const clip = new THREE.AnimationClip('run', 1, [
    new THREE.QuaternionKeyframeTrack('Hips.quaternion', [0], [0, 0, 0, 1]),
    new THREE.VectorKeyframeTrack('Hips.position', [0], [1, 100, 2]),
    new THREE.VectorKeyframeTrack('LeftLeg.position', [0], [0, 37, 0]),
    new THREE.VectorKeyframeTrack('LeftLeg.scale', [0], [1, 1, 1]),
  ]);
  const small = clipForBody(clip, 80, 60);
  assert.deepEqual(small.tracks.map(({ name }) => name), ['Hips.quaternion', 'Hips.position']);
  assert.deepEqual([...small.tracks[1].values], [0.75, 75, 1.5]);
  assert.deepEqual([...clip.tracks[1].values], [1, 100, 2], 'the shared clip stays as it was');
});
