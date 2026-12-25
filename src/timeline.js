// Where in time a point of the course lies. Pure data, shared by the simulation and the picture.
export const ERA_LEN = 600;
export const ERA_IDS = ['dino', 'ancient', 'medieval', 'frontier', 'modern', 'future', 'dunes'];
export const LOOP_LEN = ERA_LEN * ERA_IDS.length;
/** the last stretch of the future era, where the missile falls: no hazards, only eggs */
export const STRIKE_ERA = 5, STRIKE_LEN = 170;
export function eraAt(s) {
  s = Math.max(0, s); const n = Math.floor(s / ERA_LEN), index = n % ERA_IDS.length;
  return { index, id: ERA_IDS[index], loop: Math.floor(n / ERA_IDS.length), start: n * ERA_LEN, u: s / ERA_LEN - n };
}
