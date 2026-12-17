'use strict';

// Sprite sheets and how to draw from them.
//   Fighter sheets (assets/roster/<id>-moves.webp): 216 px tiles, 6 columns, feet at (106, 172). All twelve characters have one.
//   Run sheets (assets/run/<id>-run.webp): 200 x 170 tiles, 7 columns, drawn for the runner. A hero without one falls back to his fighter sheet.
//   Shots atlas: 40 x 32 cells, 7 columns, two animation frames stacked 96 px apart.
const Sprites = (() => {
  const TAU = Math.PI * 2, tile = 216, columns = 6, anchorX = 106, anchorY = 172;
  const pending = [];
  function image(src) {
    const img = new Image();
    pending.push(new Promise(done => { img.onload = img.onerror = done; }));
    img.src = src;
    return img;
  }
  const fighters = {}, portraits = {}, runSheets = {dominic: image('assets/run/dominic-run.webp')};
  for (const id of Object.keys(roster)) fighters[id] = image('assets/roster/' + id + '-moves.webp');
  for (const id of heroIds) portraits[id] = image('assets/roster/' + id + '-portrait.webp');
  const shots = image('assets/projectiles/signature-shots.png?v=9');
  const ready = Promise.all(pending);

  // Runner poses: 0-7 run cycle, 8 rise, 9 fall, 10 slide, 11 dash, 12 hurt, 13 win, 14-15 climb, 16 wind-up, 17 punch, 18 stand.
  // For a fighter sheet each pose borrows the nearest fighting frame:
  // step1-4 twice, rise, fall, low, drive, recoil, up, rise, ledge, wind, drive, idle.
  const fighterPose = [1, 2, 3, 4, 1, 2, 3, 4, 5, 6, 15, 13, 9, 14, 5, 10, 11, 13, 0];
  const cell = (q, sheet, index) => q.drawImage(sheet, index % columns * tile, Math.floor(index / columns) * tile, tile, tile, -anchorX, -anchorY, tile, tile);

  // Draws the hero with his feet at (x, y).
  function hero(q, id, pose, x, y, s = 1) {
    const run = runSheets[id];
    if (run?.naturalWidth) {
      q.drawImage(run, pose % 7 * 200, Math.floor(pose / 7) * 170, 200, 170, Math.round((x - 96 * s) * 2) / 2, Math.round((y + 3 - 160 * s) * 2) / 2, 200 * s, 170 * s);
      return;
    }
    const sheet = fighters[id];
    if (!sheet?.naturalWidth) return;
    q.save();
    q.translate(Math.round(x * 2) / 2, Math.round(y * 2) / 2);
    // A fighting stance is upright: lean into the run and bob so it reads as a sprint.
    if (pose < 8) { q.translate(0, -Math.abs(Math.sin(pose / 8 * TAU)) * 3); q.rotate(.1); }
    else if (pose === 10) q.scale(1.06, .8);
    else if (pose === 11) q.rotate(.1);
    q.scale(s, s);
    cell(q, sheet, fighterPose[pose]);
    q.restore();
  }

  // Villain poses: 0 idle, 1 wind-up, 2 throw, 3 startled, 4 falling. Villains face left, toward the runner.
  const villainPose = [0, 11, 20, 9, 6];
  function villain(q, id, pose, x, y, s = 1) {
    const sheet = fighters[id];
    if (!sheet?.naturalWidth) return;
    q.save();
    q.translate(x, y);
    q.scale(-s, s);
    cell(q, sheet, villainPose[pose]);
    q.restore();
  }

  // One atlas cell, centred on (x, y). `item` is [cell, width, height]; `time` picks the animation frame.
  function shot(q, item, x, y, s, time, flip, turn) {
    const [index, w, h] = item;
    q.save();
    q.translate(x, y);
    if (turn) q.rotate(turn);
    if (flip) q.scale(-1, 1);
    q.drawImage(shots, index % 7 * 40, Math.floor(index / 7) * 32 + (Math.floor(time * 8) & 1) * 96, w, h, -w * s / 2, -h * s / 2, w * s, h * s);
    q.restore();
  }

  return {ready, hero, villain, shot, portraits, hasRunSheet: id => !!runSheets[id]};
})();
