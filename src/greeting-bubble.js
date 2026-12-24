import * as THREE from 'three';
import { S } from './geo.js';
import { t } from './i18n.js';
import { greetingAt } from './street-manners.js';
import './greeting-bubble.css';

const OVER_HEAD = 0.34 * S;
const BELOW_HUD_PX = 110;

export function createGreetingBubble(camera) {
  const bubble = document.createElement('div');
  bubble.className = 'greeting-bubble';
  bubble.setAttribute('aria-hidden', 'true');
  bubble.hidden = true;
  document.body.append(bubble);
  const point = new THREE.Vector3();
  return (person, hour) => {
    if (person) point.set(person.x, person.headY + OVER_HEAD, person.z).project(camera);
    bubble.hidden = !person || Math.abs(point.x) > 0.95 || Math.abs(point.y) > 0.95 || point.z > 1;
    if (bubble.hidden) return;
    const text = t(greetingAt(hour));
    if (bubble.textContent !== text) bubble.textContent = text;
    bubble.style.transform = `translate(-50%, -100%) translate(${((point.x + 1) / 2) * innerWidth}px, ${Math.max(BELOW_HUD_PX, ((1 - point.y) / 2) * innerHeight)}px)`;
  };
}
