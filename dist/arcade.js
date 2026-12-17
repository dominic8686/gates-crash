'use strict';
// Arcade cabinet layer for Brax Run: live settings from the local server, the prize wheel behind the Mystery gift,
// attract mode and idle reset to the start screen, and remote reload for emergency updates.
// Everything here fails soft: without the server the game still plays normally.

const Arcade = (() => {
  const params = new URLSearchParams(location.search);
  const kiosk = params.has('kiosk');
  if (kiosk) document.body.classList.add('kiosk');
  let settings = null, version = null, lastInput = Date.now(), wheelOpen = false;

  // ---------- settings ----------
  async function fetchSettings() {
    try {
      const r = await fetch('/api/settings', { cache: 'no-store' });
      if (!r.ok) return;
      const s = await r.json();
      if (version !== null && s.version !== version) {
        // Emergency update or forced reload from the secret menu; never cut a live run.
        if (!Run.playing() && !wheelOpen) { location.reload(); return; }
        pendingReload = true;
      }
      version = s.version; settings = s; apply();
    } catch { /* server unreachable: keep playing */ }
  }
  let pendingReload = false, appliedOnce = false;
  function apply() {
    const g = settings.game;
    const diff = document.querySelector('#difficulty');
    if (!appliedOnce) {
      diff.value = g.defaultDifficulty;
      const music = document.querySelector('#music-level'), fx = document.querySelector('#effects-level');
      music.value = g.music; fx.value = g.effects;
      music.dispatchEvent(new Event('input')); fx.dispatchEvent(new Event('input'));
      appliedOnce = true;
    }
    if (g.lockDifficulty) diff.value = g.defaultDifficulty;
    diff.disabled = !!g.lockDifficulty;
    const brand = document.querySelector('.brand-home');
    if (brand) { if (g.hideBrandLink || kiosk) { brand.removeAttribute('href'); brand.style.pointerEvents = 'none'; } }
    let banner = document.querySelector('#arcade-banner');
    if (!banner) { banner = document.createElement('div'); banner.id = 'arcade-banner'; document.body.prepend(banner); }
    banner.textContent = settings.message || ''; banner.hidden = !settings.message;
  }

  // ---------- idle reset ----------
  function touched() { lastInput = Date.now(); }
  for (const ev of ['keydown', 'pointerdown', 'pointermove']) addEventListener(ev, touched, { passive: true });
  function padActive() {
    for (const pad of navigator.getGamepads?.() || []) {
      if (!pad) continue;
      if (pad.buttons.some(b => b.pressed) || pad.axes.some(a => Math.abs(a) > .5)) return true;
    }
    return false;
  }
  // ---------- attract mode: the bot plays a demo run while nobody does ----------
  let attract = false;
  const attractLabel = document.createElement('div');
  attractLabel.id = 'attract-label'; attractLabel.hidden = true;
  attractLabel.textContent = 'PRESS ANY BUTTON TO PLAY';
  document.body.append(attractLabel);
  function startAttract() {
    if (Run.state() !== 'select' || wheelOpen || staffOpen) return;
    attract = true; attractLabel.hidden = false; Run.attract(true);
  }
  // Any input brings back the start screen, with the player's last runner still picked.
  function stopAttract() {
    if (!attract) return;
    attract = false; attractLabel.hidden = true; Run.attract(false); touched();
  }
  function attractInput(e) { if (attract) { e.preventDefault?.(); e.stopImmediatePropagation?.(); stopAttract(); } }
  addEventListener('keydown', attractInput, true);
  addEventListener('pointerdown', attractInput, true);

  function idleTick() {
    if (padActive()) { if (attract) return stopAttract(); touched(); }
    if (attract) return;
    if (staffOpen) {
      // Staff walked away: log out and close after the idle limit (at least 60 s).
      const staffLimit = Math.max(60, settings?.kiosk?.idleResetSeconds || 90) * 1000;
      if (Date.now() - lastInput > staffLimit) { api('/api/admin/logout', {}).catch(() => {}); closeStaff(); }
      return;
    }
    const state = Run.state();
    if (pendingReload && state === 'select' && !wheelOpen) { location.reload(); return; }
    const attractAfter = (settings?.kiosk?.attractSeconds ?? 45) * 1000;
    if (attractAfter && state === 'select' && !wheelOpen && Date.now() - lastInput >= attractAfter) { startAttract(); return; }
    const limit = (settings?.kiosk?.idleResetSeconds ?? 90) * 1000;
    if (!limit || Date.now() - lastInput < limit) return;
    if (wheelOpen) { closeWheel(); touched(); return; }
    // The player walked away mid-run or left the result on screen: back to the start screen.
    if (state !== 'select') location.reload();
    touched();
  }

  // ---------- prize wheel ----------
  const style = document.createElement('style');
  style.textContent = `
  #arcade-banner{position:fixed;top:0;left:0;right:0;z-index:50;background:#ffe479;color:#2b1a10;font:900 18px Consolas,monospace;text-align:center;padding:8px}
  #arcade-banner[hidden]{display:none}
  #attract-label{position:fixed;left:50%;bottom:8vh;transform:translateX(-50%);z-index:45;background:#ffe479;color:#2b1a10;font:900 clamp(20px,3.4vw,44px) Consolas,monospace;padding:10px 26px;border:5px outset #fff5c9;white-space:nowrap;animation:attractBlink 1.1s steps(2) infinite;pointer-events:none}
  #attract-label[hidden]{display:none}
  @keyframes attractBlink{50%{opacity:.25}}
  #prize-wheel{position:fixed;inset:0;z-index:40;display:grid;place-items:center;background:#120a10e6;font-family:Consolas,"Courier New",monospace;color:#fff4d2}
  #prize-wheel[hidden]{display:none}
  #prize-wheel .box{text-align:center;max-width:94vw}
  #prize-wheel h2{font-size:clamp(28px,5vw,56px);margin:0 0 8px;color:#ffe479;text-shadow:3px 3px #6b1830;letter-spacing:-.03em}
  #prize-wheel p{font-size:clamp(14px,2vw,22px);margin:6px 0}
  #prize-wheel .wrap{position:relative;width:min(62vh,80vw);aspect-ratio:1;margin:10px auto}
  #prize-wheel.has-ticket .wrap{width:min(40vh,60vw)}
  #prize-wheel canvas{width:100%;height:100%;image-rendering:auto}
  #prize-wheel .pointer{position:absolute;top:-6px;left:50%;transform:translateX(-50%);width:0;height:0;border-left:18px solid transparent;border-right:18px solid transparent;border-top:34px solid #ff4d6d;filter:drop-shadow(2px 2px 0 #000)}
  #prize-wheel button{font:900 22px Consolas,monospace;padding:12px 28px;background:#ffe479;color:#2b1a10;border:4px outset #fff5c9;cursor:pointer}
  #prize-wheel .ticket{display:inline-block;background:#fff4d2;color:#2b1a10;border:4px dashed #c4304d;padding:14px 28px;margin:8px 0;transform:rotate(-1.5deg)}
  #prize-wheel .ticket b{display:block;font-size:clamp(22px,3.4vw,40px)}
  #prize-wheel .code{font-size:clamp(30px,5vw,60px);letter-spacing:.18em;color:#c4304d;font-weight:900}
  `;
  document.head.append(style);

  const root = document.createElement('div');
  root.id = 'prize-wheel'; root.hidden = true;
  root.innerHTML = `<div class="box"><h2>YOU WON A SPIN!</h2><p class="hint">Press A, J or Enter to spin the wheel</p>
    <div class="wrap"><canvas width="720" height="720"></canvas><div class="pointer"></div></div>
    <div class="result"></div><button type="button" class="action">SPIN</button></div>`;
  document.body.append(root);
  const wheelCanvas = root.querySelector('canvas'), wctx = wheelCanvas.getContext('2d');
  const actionButton = root.querySelector('.action'), resultBox = root.querySelector('.result'), hint = root.querySelector('.hint');
  let prizes = [], token = null, angle = 0, phase = 'idle', closeTimer = null;

  function drawWheel() {
    const n = prizes.length, r = 350, c = 360;
    wctx.clearRect(0, 0, 720, 720);
    wctx.save(); wctx.translate(c, c); wctx.rotate(angle);
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2 - Math.PI / 2, a1 = (i + 1) / n * Math.PI * 2 - Math.PI / 2;
      wctx.beginPath(); wctx.moveTo(0, 0); wctx.arc(0, 0, r, a0, a1); wctx.closePath();
      wctx.fillStyle = prizes[i].color || '#ffe479'; wctx.fill();
      wctx.lineWidth = 6; wctx.strokeStyle = '#2b1a10'; wctx.stroke();
      wctx.save(); wctx.rotate((a0 + a1) / 2); wctx.fillStyle = '#2b1a10';
      wctx.font = `900 ${n > 8 ? 24 : 30}px Consolas, monospace`; wctx.textAlign = 'right'; wctx.textBaseline = 'middle';
      wctx.fillText(prizes[i].label.slice(0, 18), r - 24, 0); wctx.restore();
    }
    wctx.beginPath(); wctx.arc(0, 0, 46, 0, Math.PI * 2); wctx.fillStyle = '#2b1a10'; wctx.fill();
    wctx.restore();
  }

  // Called when the player opens the Mystery gift (500 coins). Resolves true if the wheel came up.
  async function onWin() {
    if (!settings?.wheel?.enabled) return false;
    try {
      const r = await fetch('/api/win', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ difficulty: document.querySelector('#difficulty').value }) });
      const data = await r.json();
      if (!data.eligible) return false;
      token = data.token; prizes = data.prizes;
    } catch { return false; }
    // Let the gift box finish opening before the wheel covers it.
    await new Promise(done => setTimeout(done, 900));
    if (Run.state() !== 'over') return false;
    angle = 0; phase = 'ready'; wheelOpen = true; root.classList.remove('has-ticket');
    resultBox.replaceChildren(); hint.textContent = 'Press A, J or Enter to spin the wheel';
    actionButton.textContent = 'SPIN'; actionButton.hidden = false;
    root.hidden = false; drawWheel(); actionButton.focus({ preventScroll: true });
    return true;
  }

  async function spin() {
    if (phase !== 'ready') return;
    phase = 'spinning'; actionButton.hidden = true; hint.textContent = 'Good luck!';
    let result;
    try {
      const r = await fetch('/api/spin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, fighter: lineup.player }) });
      result = await r.json();
      if (!r.ok || !result.prize) throw new Error(result.error || 'No prizes left');
    } catch (e) {
      hint.textContent = 'The prize system is busy. Please ask a staff member.';
      phase = 'done'; actionButton.textContent = 'CONTINUE'; actionButton.hidden = false; actionButton.focus(); return;
    }
    token = null;
    const n = prizes.length;
    let index = prizes.findIndex(p => p.id === result.prize.id);
    if (index < 0) { prizes.push({ id: result.prize.id, label: result.prize.label, color: '#ffffff' }); index = prizes.length - 1; }
    const seg = Math.PI * 2 / prizes.length;
    // Land inside the winning slice (with a little jitter), after several full turns.
    const jitter = (Math.random() - .5) * seg * .6;
    const target = Math.PI * 8 + (Math.PI * 2 - (index + .5) * seg) + jitter;
    const startAngle = angle % (Math.PI * 2), duration = 5200, t0 = performance.now();
    let lastSlice = -1;
    await new Promise(done => {
      function frame(now) {
        const t = Math.min(1, (now - t0) / duration), eased = 1 - Math.pow(1 - t, 4);
        angle = startAngle + (target - startAngle) * eased; drawWheel();
        const slice = Math.floor(((Math.PI * 2 - (angle % (Math.PI * 2))) % (Math.PI * 2)) / seg);
        if (slice !== lastSlice) { lastSlice = slice; try { ArcadeAudio.effect('swing'); } catch {} }
        if (t < 1) requestAnimationFrame(frame); else done();
      }
      requestAnimationFrame(frame);
    });
    phase = 'done'; root.classList.add('has-ticket');
    try { ArcadeAudio.effect(result.prize.noPrize ? 'lose' : 'win'); } catch {}
    if (result.prize.noPrize) {
      hint.textContent = 'So close!';
      resultBox.innerHTML = '<div class="ticket"><b></b>Reach 500 coins again for another spin.</div>';
      resultBox.querySelector('b').textContent = result.prize.label;
    } else {
      hint.textContent = 'Show this ticket to a staff member now:';
      resultBox.innerHTML = '<div class="ticket"><span>YOU WON</span><b></b><div class="code"></div><small></small></div>';
      resultBox.querySelector('b').textContent = result.prize.label;
      resultBox.querySelector('.code').textContent = result.code;
      resultBox.querySelector('small').textContent = new Date(result.time).toLocaleString();
    }
    actionButton.textContent = 'CONTINUE'; actionButton.hidden = false;
    // Give staff time to see the ticket before the button works.
    actionButton.disabled = true; setTimeout(() => { actionButton.disabled = false; actionButton.focus({ preventScroll: true }); }, 4000);
    clearTimeout(closeTimer);
    closeTimer = setTimeout(closeWheel, (settings?.wheel?.ticketMinutes ?? 3) * 60e3);
  }

  function closeWheel() {
    clearTimeout(closeTimer);
    root.hidden = true; wheelOpen = false; phase = 'idle';
    if (pendingReload) { location.reload(); return; }
    Run.toSelect();
  }

  actionButton.onclick = () => { if (phase === 'ready') spin(); else if (phase === 'done') closeWheel(); };
  // Capture keys before the game's own menu handlers while the wheel is open.
  addEventListener('keydown', e => {
    if (!wheelOpen) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat || actionButton.disabled || actionButton.hidden) return;
    if (['Enter', 'Space', 'KeyJ', 'KeyA'].includes(e.code)) actionButton.click();
  }, true);
  let padWas = false;
  function wheelPad() {
    if (attract && padActive()) { stopAttract(); padWas = true; return; }
    if (!wheelOpen) { padWas = false; return; }
    const pressed = [...(navigator.getGamepads?.() || [])].some(p => p && [0, 2, 9].some(i => p.buttons[i]?.pressed));
    if (pressed && !padWas && !actionButton.disabled && !actionButton.hidden) actionButton.click();
    padWas = pressed;
  }

  // The game asks before it reads any input (modal), and when the player opens the Mystery gift (gift).
  Run.hooks.modal = () => wheelOpen || staffOpen;
  Run.hooks.gift = onWin;

  // Secret menu shortcut on the PC keyboard: Ctrl+Shift+F12.
  addEventListener('keydown', e => { if (e.ctrlKey && e.shiftKey && e.code === 'F12') location.href = '/admin'; });

  fetchSettings();
  setInterval(fetchSettings, 10000);
  setInterval(idleTick, 1000);
  (function loop() { wheelPad(); requestAnimationFrame(loop); })();

  // ---------- staff menu from the cabinet (no keyboard needed) ----------
  // Hold PAUSE/Start for 5 seconds on the start screen -> on-screen PIN pad -> joystick quick panel.
  const staff = document.createElement('div');
  staff.id = 'cabinet-staff'; staff.hidden = true;
  document.body.append(staff);
  const staffStyle = document.createElement('style');
  staffStyle.textContent = `
  #cabinet-staff{position:fixed;inset:0;z-index:60;display:grid;place-items:center;background:#120a10f0;font-family:Consolas,"Courier New",monospace;color:#fff4d2}
  #cabinet-staff[hidden]{display:none}
  #cabinet-staff .box{background:#2c1c26;border:4px solid #ffe479;padding:22px 28px;min-width:min(520px,92vw);max-height:92vh;overflow:auto;text-align:center}
  #cabinet-staff h2{margin:0 0 10px;color:#ffe479;font-size:clamp(22px,3vw,34px)}
  #cabinet-staff .dots{font-size:40px;letter-spacing:.4em;min-height:52px}
  #cabinet-staff .pad{display:grid;grid-template-columns:repeat(3,90px);gap:10px;justify-content:center;margin:12px 0}
  #cabinet-staff button{font:900 22px Consolas,monospace;padding:12px;background:#fff4d2;color:#2b1a10;border:4px outset #fff5c9}
  #cabinet-staff button:focus{outline:5px solid #ff4d6d;outline-offset:2px;background:#ffe479}
  #cabinet-staff .list{display:flex;flex-direction:column;gap:8px;margin-top:8px}
  #cabinet-staff .list button{font-size:18px;text-align:left}
  #cabinet-staff .msg{min-height:24px;color:#ffb3c1;margin:6px 0}
  #cabinet-staff .hint{font-size:13px;color:#bba7b0;margin-top:10px}`;
  document.head.append(staffStyle);
  let staffOpen = false, pinEntry = '', staffSettings = null;
  const api = async (path, body) => {
    const r = await fetch(path, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-GC-Admin': '1', 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Not available');
    return data;
  };
  function staffButtons() { return [...staff.querySelectorAll('button')].filter(b => !b.disabled); }
  function staffMove(dx, dy) {
    const list = staffButtons(), cur = document.activeElement;
    if (!list.includes(cur)) { list[0]?.focus(); return; }
    const r0 = cur.getBoundingClientRect(), x = r0.x + r0.width / 2, y = r0.y + r0.height / 2;
    let best = null, score = Infinity;
    for (const b of list) {
      if (b === cur) continue;
      const r = b.getBoundingClientRect(), cx = r.x + r.width / 2 - x, cy = r.y + r.height / 2 - y;
      const ahead = cx * dx + cy * dy, across = Math.abs(cx * dy - cy * dx);
      if (ahead < 2) continue;
      const cost = ahead + across * 2.5;
      if (cost < score) { best = b; score = cost; }
    }
    best?.focus();
  }
  function closeStaff() { staffOpen = false; staff.hidden = true; staff.replaceChildren(); pinEntry = ''; touched(); document.querySelector('#start')?.focus({ preventScroll: true }); }
  function el(tag, text, onclick) { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (onclick) { e.type = 'button'; e.onclick = onclick; } return e; }

  async function openStaff() {
    if (staffOpen || Run.playing() || wheelOpen) return;
    if (attract) return stopAttract();
    staffOpen = true; staff.hidden = false;
    let status;
    try { status = await api('/api/admin/status'); } catch { status = null; }
    if (!status) return showStaffMessage('Staff menu is only available on the game PC.');
    if (!status.pinSet) return showStaffMessage('No staff PIN yet. Set one with a keyboard: Ctrl+Shift+F12.');
    if (status.loggedIn) return showPanel();
    showPinPad();
  }
  function showStaffMessage(text) {
    const box = el('div'); box.className = 'box';
    box.append(el('h2', 'Staff menu'), el('p', text), el('button', 'CLOSE', closeStaff));
    staff.replaceChildren(box); box.querySelector('button').focus();
  }
  function showPinPad(message = '') {
    const box = el('div'); box.className = 'box';
    const dots = el('div', '•'.repeat(pinEntry.length)); dots.className = 'dots';
    const msg = el('div', message); msg.className = 'msg';
    const pad = el('div'); pad.className = 'pad';
    const press = d => { if (pinEntry.length < 12) { pinEntry += d; dots.textContent = '•'.repeat(pinEntry.length); } };
    for (const d of ['1', '2', '3', '4', '5', '6', '7', '8', '9']) pad.append(el('button', d, () => press(d)));
    pad.append(el('button', '⌫', () => { pinEntry = pinEntry.slice(0, -1); dots.textContent = '•'.repeat(pinEntry.length); }));
    pad.append(el('button', '0', () => press('0')));
    pad.append(el('button', 'OK', async () => {
      try { await api('/api/admin/login', { pin: pinEntry }); pinEntry = ''; showPanel(); }
      catch (e) { pinEntry = ''; showPinPad(e.message); }
    }));
    const hint = el('div', 'Stick to move · A / J to press · B / K to cancel'); hint.className = 'hint';
    box.append(el('h2', 'Staff PIN'), dots, msg, pad, el('button', 'CANCEL', closeStaff), hint);
    staff.replaceChildren(box); pad.querySelector('button').focus();
  }
  async function showPanel(message = '') {
    try { staffSettings = await api('/api/admin/settings'); } catch (e) { return showPinPad(e.message); }
    let tickets = [];
    try { tickets = (await api('/api/admin/tickets')).filter(t => t.code && !t.redeemed).slice(0, 6); } catch {}
    const s = staffSettings;
    const box = el('div'); box.className = 'box';
    const msg = el('div', message); msg.className = 'msg';
    const list = el('div'); list.className = 'list';
    const save = async text => { try { staffSettings = await api('/api/admin/settings', staffSettings); showPanel(text); } catch (e) { showPanel(e.message); } };
    const order = ['easy', 'normal', 'hard'];
    list.append(
      el('button', `Prize wheel: ${s.wheel.enabled ? 'ON' : 'OFF'}`, () => { s.wheel.enabled = !s.wheel.enabled; save('Prize wheel ' + (s.wheel.enabled ? 'on' : 'off')); }),
      el('button', `Difficulty: ${s.game.defaultDifficulty.toUpperCase()} (press to change)`, () => { s.game.defaultDifficulty = order[(order.indexOf(s.game.defaultDifficulty) + 1) % 3]; s.game.lockDifficulty = true; save('Difficulty saved'); }),
      el('button', `Music volume: ${s.game.music} (press to change)`, () => { s.game.music = (s.game.music + 25) > 100 ? 0 : s.game.music + 25; save('Music volume saved'); }),
      el('button', `Effects volume: ${s.game.effects} (press to change)`, () => { s.game.effects = (s.game.effects + 25) > 100 ? 0 : s.game.effects + 25; save('Effects volume saved'); }),
      el('button', 'Reload the game', async () => { try { await api('/api/admin/reload', {}); } catch {} location.reload(); })
    );
    const stockLine = s.wheel.prizes.map(p => `${p.label}: ${p.stock === null ? '∞' : p.stock}`).join(' · ');
    const stock = el('p', 'Stock: ' + stockLine); stock.className = 'hint';
    const tlist = el('div'); tlist.className = 'list';
    if (tickets.length) {
      tlist.append(el('p', 'Tickets not given out yet (press to mark given out):'));
      for (const t of tickets) tlist.append(el('button', `${t.code} · ${t.label}`, async () => { try { await api('/api/admin/redeem', { code: t.code }); showPanel(t.code + ' marked as given out'); } catch (e) { showPanel(e.message); } }));
    }
    const out = el('button', 'LOG OUT AND CLOSE', async () => { try { await api('/api/admin/logout', {}); } catch {} closeStaff(); });
    const hint = el('div', 'Full settings: keyboard Ctrl+Shift+F12 on the PC'); hint.className = 'hint';
    box.append(el('h2', 'Staff menu'), msg, list, stock, tlist, el('br'), out, hint);
    staff.replaceChildren(box); list.querySelector('button').focus();
  }

  // Input while the staff overlay is open (keyboard + gamepad); it swallows everything.
  addEventListener('keydown', e => {
    if (!staffOpen) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    const k = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }[e.code];
    if (k) return staffMove(...k);
    if (['Enter', 'KeyJ', 'Space'].includes(e.code)) return document.activeElement?.click();
    if (/^Digit\d$/.test(e.code)) { const b = staffButtons().find(b => b.textContent === e.code.slice(5)); b?.click(); return; }
    if (['Escape', 'KeyK'].includes(e.code)) closeStaff();
  }, true);
  let staffPadPrev = {};
  function staffPad() {
    const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
    if (!pad) return;
    const b = n => !!pad.buttons[n]?.pressed;
    const now = { up: b(12) || pad.axes[1] < -.55, down: b(13) || pad.axes[1] > .55, left: b(14) || pad.axes[0] < -.55, right: b(15) || pad.axes[0] > .55, ok: b(0), back: b(1) };
    if (staffOpen) {
      const dirs = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
      for (const key of Object.keys(now)) {
        if (!now[key] || staffPadPrev[key]) continue;
        if (dirs[key]) staffMove(...dirs[key]); else if (key === 'ok') document.activeElement?.click(); else closeStaff();
        break;
      }
    }
    staffPadPrev = now;
  }
  // Secret: hold PAUSE (key) or Start (gamepad) for 5 seconds while no run is in progress.
  let holdSince = 0, keyHeld = false;
  addEventListener('keydown', e => { if (e.code === Run.bindings.pause) keyHeld = true; });
  addEventListener('keyup', e => { if (e.code === Run.bindings.pause) keyHeld = false; });
  function secretHold() {
    const padStart = [...(navigator.getGamepads?.() || [])].some(p => p && p.buttons[9]?.pressed);
    const holding = (keyHeld || padStart) && !Run.playing() && !wheelOpen && !staffOpen;
    if (!holding) { holdSince = 0; return; }
    if (!holdSince) holdSince = performance.now();
    else if (performance.now() - holdSince > 5000) { holdSince = 0; keyHeld = false; openStaff(); }
  }
  (function staffLoop() { staffPad(); secretHold(); requestAnimationFrame(staffLoop); })();

  return { fetchSettings, onWin, openStaff };
})();
