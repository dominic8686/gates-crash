'use strict';

// The start screen: choose one of the six runners, see the bosses ahead, start the run.
// Also the focus movement that lets a joystick, D-pad or the arrow keys drive any panel of buttons.
const Menu = (() => {
  const panel = document.getElementById('select'), grid = document.getElementById('heroes');
  const startButton = document.getElementById('start'), preview = document.getElementById('preview');
  const api = {onStart: null, onHero: null, open, close, key, move, confirm, go};
  let shown = lineup.player, visible = false;

  // Highlighting a runner picks him: whoever has the focus when the run starts is the one who runs.
  function choose(id) {
    lineup.player = id; saveChoice('fighter', id);
    for (const card of grid.children) card.setAttribute('aria-pressed', String(card.dataset.id === id));
    show(id);
  }
  function show(id) {
    shown = id;
    document.getElementById('hero-name').textContent = roster[id].name;
    document.getElementById('hero-team').textContent = roster[id].affiliation;
    api.onHero?.(id);
  }
  for (const id of heroIds) {
    const card = document.createElement('button');
    card.type = 'button'; card.className = 'portrait'; card.dataset.id = id;
    card.setAttribute('aria-pressed', String(lineup.player === id));
    card.setAttribute('aria-label', roster[id].name);
    const face = document.createElement('img'); face.alt = ''; face.src = 'assets/roster/' + id + '-portrait.webp';
    const name = document.createElement('span'); name.textContent = roster[id].name.split(' ')[0];
    card.append(face, name);
    card.onpointerenter = () => show(id);
    card.onfocus = () => choose(id);
    card.onclick = () => { choose(id); startButton.focus({preventScroll: true}); };
    card.ondblclick = () => { choose(id); api.onStart?.(); };
    grid.append(card);
  }
  grid.onpointerleave = () => show(lineup.player);
  // A window that is not in front gets no focus events, so the highlight is also read when it matters.
  const sync = () => { const card = document.activeElement?.closest?.('.portrait'); if (card && card.dataset.id !== lineup.player) choose(card.dataset.id); };
  const put = el => { el?.focus({preventScroll: true}); sync(); };
  startButton.onclick = () => { sync(); api.onStart?.(); };

  // The bosses, in the order they appear in the run.
  const bossRow = document.getElementById('villains');
  const bossViews = villains.map(v => {
    const figure = document.createElement('figure'), view = document.createElement('canvas'), label = document.createElement('figcaption');
    view.width = 132; view.height = 132; view.setAttribute('aria-hidden', 'true');
    label.textContent = v.alias; figure.style.setProperty('--tint', v.tint);
    figure.append(view, label); bossRow.append(figure);
    return [view, v.id];
  });
  Sprites.ready.then(() => {
    for (const [view, id] of bossViews) { const q = view.getContext('2d'); q.imageSmoothingEnabled = false; Sprites.villain(q, id, 0, 62, 128, 1); }
    requestAnimationFrame(paint);
  });

  // The highlighted runner sprints in place in the preview.
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  function paint(time) {
    if (visible) {
      const q = preview.getContext('2d'), t = time / 1000;
      q.clearRect(0, 0, preview.width, preview.height); q.imageSmoothingEnabled = false;
      q.fillStyle = '#3b4080'; q.fillRect(0, 224, preview.width, 36); q.fillStyle = '#ff5d78'; q.fillRect(0, 224, preview.width, 5);
      if (!still) { q.fillStyle = '#b4bcff'; for (let i = 0; i < 4; i++) q.fillRect(((i * 90 - t * 330) % 360 + 360) % 360 - 40, 238, 34, 4); }
      Sprites.hero(q, shown, still ? 18 : Math.floor(t * 13) & 7, 150, 224, 1.5);
    }
    requestAnimationFrame(paint);
  }

  function open() {
    visible = true; panel.hidden = false; show(lineup.player);
    (grid.querySelector('[aria-pressed=true]') || grid.firstChild).focus({preventScroll: true});
  }
  function close() { visible = false; panel.hidden = true; }
  // The controller's Start button.
  function go() {
    sync(); api.onStart?.();
  }

  // ---- focus movement, shared with the pause panel ----
  const controls = root => [...root.querySelectorAll('button,select,input')].filter(el => el.getClientRects().length && !el.disabled);
  function move(root, dx, dy) {
    const list = controls(root), current = document.activeElement;
    if (!list.includes(current)) { put(list[0]); return; }
    // On the start screen, down from any runner is Start, and up from the bottom row is the chosen runner.
    if (root === panel && dy) {
      const onCard = current.classList.contains('portrait');
      if (onCard && dy > 0) { put(startButton); return; }
      if (!onCard && dy < 0) { put(grid.querySelector('[aria-pressed=true]')); return; }
    }
    const from = current.getBoundingClientRect(), x = from.x + from.width / 2, y = from.y + from.height / 2;
    let best = null, score = Infinity;
    for (const candidate of list) {
      if (candidate === current) continue;
      const rect = candidate.getBoundingClientRect(), cx = rect.x + rect.width / 2 - x, cy = rect.y + rect.height / 2 - y;
      const ahead = cx * dx + cy * dy, across = Math.abs(cx * dy - cy * dx);
      if (ahead < 2) continue;
      const cost = ahead + across * 2.8;
      if (cost < score) { best = candidate; score = cost; }
    }
    if (best) put(best);
  }
  function confirm(root) {
    const el = document.activeElement;
    if (!controls(root).includes(el)) { controls(root)[0]?.focus({preventScroll: true}); return; }
    // A list of options has no pop-up on a cabinet: each press moves to the next choice.
    if (el.tagName === 'SELECT') { el.selectedIndex = (el.selectedIndex + 1) % el.length; el.dispatchEvent(new Event('change')); }
    else el.click();
  }
  const arrows = {ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0]};
  function key(e, root) {
    const el = e.target;
    // Leave native behaviour alone: arrows inside a list or slider, Enter and Space on a button.
    if ((el?.tagName === 'SELECT' || el?.tagName === 'INPUT') && e.code.startsWith('Arrow')) return;
    const vector = arrows[e.code];
    if (vector) { e.preventDefault(); if (!e.repeat) move(root, ...vector); return; }
    if (e.code === 'KeyJ' || (e.code === 'Enter' || e.code === 'Space') && !controls(root).includes(el)) { e.preventDefault(); if (!e.repeat) confirm(root); }
  }
  return api;
})();
