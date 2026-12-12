// One wind for the whole world: the cloak, the grass, the banner and the flames
// all read from here. Gusts roll through, and the ridges blow harder.
import * as THREE from '../vendor/three.module.min.js';
import { noise2 } from './noise.js';

export const wind = {
  dir: new THREE.Vector2(0.86, 0.51).normalize(),
  strength: 1.0,      // 0..2 base
  gust: 0,            // extra push, spikes on a gust
  angle: 0.53,
  time: 0,
  vec3: new THREE.Vector3(),
};

export function updateWind(dt, altitude = 0, region = 'meadow') {
  wind.time += dt;
  const t = wind.time;
  // slow direction wander
  wind.angle += Math.sin(t * 0.13) * dt * 0.05 + Math.sin(t * 0.041 + 1.7) * dt * 0.02;
  wind.dir.set(Math.cos(wind.angle), Math.sin(wind.angle));

  // gust fronts every handful of seconds
  const g = Math.sin(t * 0.37 + Math.sin(t * 0.11) * 2.1) * 0.5 + 0.5;
  const sharp = Math.pow(Math.max(0, Math.sin(t * 0.23 + 2.2)), 6);
  wind.gust = sharp * 0.9;
  const altBoost = altitude > 60 ? 0.35 : altitude > 30 ? 0.18 : 0;
  const regBoost = region === 'mountain' ? 0.45 : region === 'desert' ? 0.25 : 0;
  wind.strength = 0.85 + g * 0.45 + altBoost + regBoost;
  wind.vec3.set(wind.dir.x, 0, wind.dir.y).multiplyScalar((wind.strength + wind.gust) * 2.2);
}

export function windAt(x, z) {
  // small scale turbulence so neighbouring blades are not in lockstep
  const n = noise2(x * 0.09 + wind.time * 0.6, z * 0.09 - wind.time * 0.4);
  return 0.75 + n * 0.45;
}
