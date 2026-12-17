#!/usr/bin/env node
'use strict';
// Brax Run arcade server (the cabinet that used to run Gates Crash). Zero dependencies: needs only Node.js 18+.
// Serves the game from ../dist, runs the prize wheel, and hosts the PIN-protected admin menu.
// Usage: node server/server.js [--port 8080] [--admin-lan]

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { execFile } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const DATA = path.join(ROOT, 'data');
const BACKUPS = path.join(DATA, 'backups');
const SETTINGS_FILE = path.join(DATA, 'settings.json');
const ADMIN_FILE = path.join(DATA, 'admin.json');
const TICKETS_FILE = path.join(DATA, 'tickets.json');
const ADMIN_HTML = path.join(__dirname, 'admin.html');

const args = process.argv.slice(2);
const argValue = (name, fallback) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const PORT = Number(argValue('--port', process.env.PORT || 8080));
const ADMIN_LAN = args.includes('--admin-lan') || process.env.ADMIN_LAN === '1';

fs.mkdirSync(BACKUPS, { recursive: true });

// ---------- persistent data ----------
const DEFAULT_SETTINGS = {
  version: 1,
  message: '',
  game: { defaultDifficulty: 'normal', lockDifficulty: false, music: 46, effects: 78, hideBrandLink: true },
  kiosk: { idleResetSeconds: 90, attractSeconds: 45 },
  wheel: {
    enabled: true,
    minDifficulty: 'normal',
    ticketMinutes: 3,
    prizes: [
      { id: 'off10', label: '10% discount', weight: 450, stock: null, color: '#8fd3ff' },
      { id: 'gc30', label: '$30 gift card', weight: 250, stock: null, color: '#b5ff9e' },
      { id: 'off25', label: '25% discount', weight: 150, stock: null, color: '#ffe479' },
      { id: 'gc50', label: '$50 gift card', weight: 90, stock: null, color: '#ffb36b' },
      { id: 'gc100', label: '$100 gift card', weight: 40, stock: null, color: '#ff8f8f' },
      { id: 'off50', label: '50% discount', weight: 20, stock: null, color: '#d8c9ff' }
    ]
  }
};

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function writeJson(file, value) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

let settings = readJson(SETTINGS_FILE, null);
if (!settings) { settings = structuredClone(DEFAULT_SETTINGS); writeJson(SETTINGS_FILE, settings); }
let tickets = readJson(TICKETS_FILE, []);
let admin = readJson(ADMIN_FILE, null); // {salt, hash}

const DIFFICULTY_RANK = { easy: 0, normal: 1, hard: 2 };

function cleanSettings(input) {
  const s = structuredClone(DEFAULT_SETTINGS);
  const clampInt = (v, lo, hi, d) => Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : d;
  const diff = v => (v in DIFFICULTY_RANK ? v : 'normal');
  s.version = settings.version;
  s.message = String(input.message ?? '').slice(0, 140);
  const g = input.game || {};
  s.game = {
    defaultDifficulty: diff(g.defaultDifficulty), lockDifficulty: !!g.lockDifficulty,
    music: clampInt(g.music, 0, 100, 46), effects: clampInt(g.effects, 0, 100, 78),
    hideBrandLink: !!g.hideBrandLink
  };
  s.kiosk = { idleResetSeconds: clampInt(input.kiosk?.idleResetSeconds, 0, 3600, 90), attractSeconds: clampInt(input.kiosk?.attractSeconds, 0, 3600, 45) };
  const w = input.wheel || {};
  const seen = new Set();
  const prizes = (Array.isArray(w.prizes) ? w.prizes : []).slice(0, 16).map((p, i) => {
    let id = String(p.id || '').replace(/[^a-z0-9-]/gi, '').slice(0, 24) || 'prize' + (i + 1);
    while (seen.has(id)) id += 'x';
    seen.add(id);
    const stock = p.stock === null || p.stock === '' || p.stock === undefined ? null : clampInt(p.stock, 0, 1e6, 0);
    return {
      id, label: String(p.label || 'Prize').slice(0, 40), weight: clampInt(p.weight, 0, 10000, 1), stock,
      color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#ffe479', noPrize: !!p.noPrize
    };
  });
  s.wheel = { enabled: !!w.enabled, minDifficulty: diff(w.minDifficulty), ticketMinutes: clampInt(w.ticketMinutes, 1, 60, 3), prizes };
  return s;
}

function availablePrizes() {
  return settings.wheel.prizes.filter(p => p.weight > 0 && (p.stock === null || p.stock > 0));
}

function publicSettings() {
  return { ...settings, wheel: { ...settings.wheel, prizes: availablePrizes().map(({ id, label, color, noPrize }) => ({ id, label, color, noPrize })) } };
}

// ---------- prize wheel ----------
// A win is registered first and gives a one-time token. The spin result is chosen here, never in the browser.
const winTokens = new Map(); // token -> {created, difficulty}
function pruneTokens() { const now = Date.now(); for (const [t, v] of winTokens) if (now - v.created > 5 * 60e3) winTokens.delete(t); }

function drawPrize() {
  const pool = availablePrizes();
  const total = pool.reduce((sum, p) => sum + p.weight, 0);
  if (!total) return null;
  let roll = crypto.randomInt(total);
  for (const p of pool) { if (roll < p.weight) return p; roll -= p.weight; }
  return pool[pool.length - 1];
}

function newClaimCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do { code = Array.from({ length: 6 }, () => alphabet[crypto.randomInt(alphabet.length)]).join(''); }
  while (tickets.some(t => t.code === code));
  return code;
}

// ---------- admin auth ----------
const sessions = new Map(); // token -> expiry
let failures = 0, lockedUntil = 0;
function hashPin(pin, salt) { return crypto.scryptSync(String(pin), salt, 32).toString('hex'); }
function isLocal(req) { const a = req.socket.remoteAddress || ''; return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1'; }
function adminAllowed(req) { return ADMIN_LAN || isLocal(req); }
function cookie(req, name) {
  const m = (req.headers.cookie || '').split(';').map(s => s.trim().split('=')).find(([k]) => k === name);
  return m ? decodeURIComponent(m[1] || '') : '';
}
function loggedIn(req) {
  const t = cookie(req, 'gc_admin');
  const exp = t && sessions.get(t);
  if (!exp || exp < Date.now()) { if (t) sessions.delete(t); return false; }
  return true;
}

// ---------- zip extraction (stored + deflate) for emergency game updates ----------
function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Not a zip file');
  const count = buf.readUInt16LE(eocd + 10);
  let ptr = buf.readUInt32LE(eocd + 16);
  const files = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) throw new Error('Bad zip directory');
    const method = buf.readUInt16LE(ptr + 10), csize = buf.readUInt32LE(ptr + 20);
    const nameLen = buf.readUInt16LE(ptr + 28), extraLen = buf.readUInt16LE(ptr + 30), commentLen = buf.readUInt16LE(ptr + 32);
    const local = buf.readUInt32LE(ptr + 42);
    const name = buf.slice(ptr + 46, ptr + 46 + nameLen).toString('utf8').replace(/\\/g, '/');
    ptr += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/')) continue;
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.slice(start, start + csize);
    let data;
    if (method === 0) data = raw; else if (method === 8) data = zlib.inflateRawSync(raw); else throw new Error('Unsupported compression in ' + name);
    files.push({ name, data });
  }
  return files;
}

function safeRelative(name) {
  const norm = path.posix.normalize(name).replace(/^\/+/, '');
  if (!norm || norm.startsWith('..') || norm.includes('/../') || path.isAbsolute(norm) || /^[a-z]:/i.test(norm)) return null;
  return norm;
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
}

function backupDist(reason) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = path.join(BACKUPS, stamp + '-' + reason);
  copyDir(DIST, dir);
  // keep the newest 10 backups
  const all = fs.readdirSync(BACKUPS).sort();
  for (const old of all.slice(0, Math.max(0, all.length - 10))) fs.rmSync(path.join(BACKUPS, old), { recursive: true, force: true });
  return path.basename(dir);
}

function applyZip(buf) {
  let files = unzip(buf);
  // Accept a zip of the dist folder itself or of its contents.
  if (!files.some(f => f.name === 'index.html')) {
    const prefix = files.find(f => f.name.endsWith('/index.html'))?.name.slice(0, -'index.html'.length);
    if (!prefix) throw new Error('The zip has no index.html');
    files = files.filter(f => f.name.startsWith(prefix)).map(f => ({ ...f, name: f.name.slice(prefix.length) }));
  }
  const backup = backupDist('before-upload');
  let written = 0;
  for (const f of files) {
    const rel = safeRelative(f.name);
    if (!rel) continue;
    const target = path.join(DIST, rel);
    if (!target.startsWith(DIST + path.sep)) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, f.data);
    written++;
  }
  return { backup, written };
}

function bumpVersion() { settings.version = (settings.version || 1) + 1; writeJson(SETTINGS_FILE, settings); }

// ---------- http helpers ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.json': 'application/json', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
function send(res, status, body, type = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('Upload too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJsonBody(req) { const b = await readBody(req, 1e6); return b.length ? JSON.parse(b.toString('utf8')) : {}; }

function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return send(res, 400, 'Bad path', 'text/plain'); }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(DIST, path.normalize(rel));
  if (file !== DIST && !file.startsWith(DIST + path.sep)) return send(res, 403, 'Forbidden', 'text/plain');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found', 'text/plain');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}

// ---------- routes ----------
async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  const m = req.method;

  if (p === '/api/settings' && m === 'GET') return send(res, 200, publicSettings());

  if (p === '/api/win' && m === 'POST') {
    const body = await readJsonBody(req);
    pruneTokens();
    const w = settings.wheel;
    const ok = w.enabled && (DIFFICULTY_RANK[body.difficulty] ?? 0) >= DIFFICULTY_RANK[w.minDifficulty] && availablePrizes().length > 0;
    if (!ok) return send(res, 200, { eligible: false });
    const token = crypto.randomBytes(16).toString('hex');
    winTokens.set(token, { created: Date.now(), difficulty: body.difficulty });
    return send(res, 200, { eligible: true, token, prizes: publicSettings().wheel.prizes });
  }

  if (p === '/api/spin' && m === 'POST') {
    const body = await readJsonBody(req);
    pruneTokens();
    const win = winTokens.get(body.token);
    if (!win) return send(res, 403, { error: 'This win has already been used.' });
    winTokens.delete(body.token);
    const prize = drawPrize();
    if (!prize) return send(res, 200, { prize: null });
    if (prize.stock !== null) prize.stock--;
    writeJson(SETTINGS_FILE, settings);
    const ticket = { code: prize.noPrize ? null : newClaimCode(), prizeId: prize.id, label: prize.label, noPrize: !!prize.noPrize, time: new Date().toISOString(), difficulty: win.difficulty, fighter: String(body.fighter || '').slice(0, 20), redeemed: false };
    tickets.push(ticket); writeJson(TICKETS_FILE, tickets);
    return send(res, 200, { prize: { id: prize.id, label: prize.label, noPrize: !!prize.noPrize }, code: ticket.code, time: ticket.time });
  }

  // ----- admin (secret menu) -----
  if (p === '/admin' || p.startsWith('/api/admin/')) {
    if (!adminAllowed(req)) return send(res, 404, 'Not found', 'text/plain');
    if (p === '/admin') return send(res, 200, fs.readFileSync(ADMIN_HTML), 'text/html; charset=utf-8', { 'X-Frame-Options': 'DENY' });
    // Admin writes must come from the admin page itself.
    if (m !== 'GET' && req.headers['x-gc-admin'] !== '1') return send(res, 403, { error: 'Forbidden' });

    if (p === '/api/admin/status') return send(res, 200, { pinSet: !!admin, loggedIn: loggedIn(req), local: isLocal(req) });

    if (p === '/api/admin/setup' && m === 'POST') {
      if (admin && !loggedIn(req)) return send(res, 403, { error: 'A PIN is already set. Log in to change it.' });
      if (!admin && !isLocal(req)) return send(res, 403, { error: 'Set the first PIN on the server PC itself.' });
      const { pin } = await readJsonBody(req);
      if (!/^\d{4,12}$/.test(String(pin || ''))) return send(res, 400, { error: 'PIN must be 4 to 12 digits.' });
      const salt = crypto.randomBytes(16).toString('hex');
      admin = { salt, hash: hashPin(pin, salt) }; writeJson(ADMIN_FILE, admin);
      sessions.clear();
      return send(res, 200, { ok: true });
    }

    if (p === '/api/admin/login' && m === 'POST') {
      if (!admin) return send(res, 400, { error: 'No PIN set yet.' });
      if (Date.now() < lockedUntil) return send(res, 429, { error: 'Too many tries. Wait 5 minutes.' });
      const { pin } = await readJsonBody(req);
      const ok = crypto.timingSafeEqual(Buffer.from(hashPin(pin || '', admin.salt), 'hex'), Buffer.from(admin.hash, 'hex'));
      if (!ok) { if (++failures >= 5) { failures = 0; lockedUntil = Date.now() + 5 * 60e3; } return send(res, 401, { error: 'Wrong PIN.' }); }
      failures = 0;
      const token = crypto.randomBytes(24).toString('hex');
      sessions.set(token, Date.now() + 8 * 3600e3);
      return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': `gc_admin=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800` });
    }

    if (!loggedIn(req)) return send(res, 401, { error: 'Log in first.' });

    if (p === '/api/admin/logout' && m === 'POST') { sessions.delete(cookie(req, 'gc_admin')); return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': 'gc_admin=; Path=/; Max-Age=0' }); }
    if (p === '/api/admin/settings' && m === 'GET') return send(res, 200, settings);
    if (p === '/api/admin/settings' && m === 'POST') {
      settings = cleanSettings(await readJsonBody(req));
      writeJson(SETTINGS_FILE, settings);
      return send(res, 200, settings);
    }
    if (p === '/api/admin/reload' && m === 'POST') { bumpVersion(); return send(res, 200, { version: settings.version }); }
    if (p === '/api/admin/tickets' && m === 'GET') return send(res, 200, tickets.slice(-500).reverse());
    if (p === '/api/admin/redeem' && m === 'POST') {
      const { code, redeemed } = await readJsonBody(req);
      const t = tickets.find(t => t.code && t.code === String(code || '').toUpperCase().trim());
      if (!t) return send(res, 404, { error: 'No ticket with that code.' });
      t.redeemed = redeemed !== false; t.redeemedAt = t.redeemed ? new Date().toISOString() : undefined;
      writeJson(TICKETS_FILE, tickets);
      return send(res, 200, t);
    }
    if (p === '/api/admin/tickets.csv' && m === 'GET') {
      const rows = [['code', 'prize', 'time', 'difficulty', 'fighter', 'redeemed', 'redeemedAt']].concat(tickets.map(t => [t.code || '', t.label, t.time, t.difficulty, t.fighter, t.redeemed, t.redeemedAt || '']));
      const csv = rows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\n');
      return send(res, 200, csv, 'text/csv', { 'Content-Disposition': 'attachment; filename="gates-crash-tickets.csv"' });
    }
    if (p === '/api/admin/update-zip' && m === 'POST') {
      try {
        const result = applyZip(await readBody(req, 200e6));
        bumpVersion();
        return send(res, 200, { ...result, version: settings.version });
      } catch (e) { return send(res, 400, { error: e.message }); }
    }
    if (p === '/api/admin/backups' && m === 'GET') return send(res, 200, fs.readdirSync(BACKUPS).sort().reverse());
    if (p === '/api/admin/restore' && m === 'POST') {
      const { name } = await readJsonBody(req);
      const dir = path.join(BACKUPS, path.basename(String(name || '')));
      if (!name || !fs.existsSync(dir)) return send(res, 404, { error: 'Backup not found.' });
      backupDist('before-restore');
      fs.rmSync(DIST, { recursive: true, force: true });
      copyDir(dir, DIST);
      bumpVersion();
      return send(res, 200, { ok: true, version: settings.version });
    }
    if (p === '/api/admin/git-pull' && m === 'POST') {
      if (!fs.existsSync(path.join(ROOT, '.git'))) return send(res, 400, { error: 'This folder is not a git clone.' });
      backupDist('before-git-pull');
      execFile('git', ['pull', '--ff-only'], { cwd: ROOT, timeout: 60e3 }, (err, stdout, stderr) => {
        if (err) return send(res, 500, { error: (stderr || err.message).trim() });
        bumpVersion();
        send(res, 200, { output: stdout.trim(), version: settings.version });
      });
      return;
    }
    return send(res, 404, { error: 'Unknown admin action' });
  }

  if (m !== 'GET' && m !== 'HEAD') return send(res, 405, 'Method not allowed', 'text/plain');
  return serveStatic(req, res, p);
}

const server = http.createServer((req, res) => {
  handle(req, res).catch(err => { console.error(err); if (!res.headersSent) send(res, 500, { error: 'Server error' }); });
});
server.listen(PORT, ADMIN_LAN ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`Brax Run arcade server on http://localhost:${PORT}`);
  console.log(`Secret menu: http://localhost:${PORT}/admin ${ADMIN_LAN ? '(also open from other devices on the network)' : '(only from this PC; start with --admin-lan to allow phones/laptops)'}`);
  if (!admin) console.log('No admin PIN yet: open the secret menu on this PC to set one.');
});
