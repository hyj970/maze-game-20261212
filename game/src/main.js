// Tideclock Reef — a clockwork turtle dives a sunken, ticking reef maze.
// Find the tide key, chart the fogged reef, dodge the crabs, open the Tidegate.
// Keyboard (WASD / arrows) or mouse (click a corridor to swim there).
import { generateMaze, neighbours, pathTo, makeRng } from './maze.js';
import { ReefAudio } from './audio.js';

const cv = document.getElementById('sea');
const ctx = cv.getContext('2d');
const W = 1280, H = 800;
const LEVELS = [
  { name: 'Reef I · Shallows', cols: 19, rows: 13, crabs: 2 },
  { name: 'Reef II · Gear Gardens', cols: 23, rows: 15, crabs: 3 },
  { name: 'Reef III · The Deep Clock', cols: 27, rows: 17, crabs: 4 },
];
const params = new URLSearchParams(location.search);
const audio = new ReefAudio();
const fmt = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(Math.floor(s % 60)).padStart(2, '0');

let G = null;
const bubbles = Array.from({ length: 70 }, (_, i) => ({
  x: (i * 173) % W, y: (i * 271) % H, r: 1.5 + (i % 5), v: 6 + (i % 7) * 3,
}));

function newGame(level = 0, seed = (Math.random() * 1e9) | 0) {
  const L = LEVELS[Math.min(level, LEVELS.length - 1)];
  const maze = generateMaze(L.cols, L.rows, seed);
  maze.crabs = maze.crabs.slice(0, L.crabs);
  while (maze.crabs.length < L.crabs && maze.crabs.length) {
    const c = maze.crabs[0];
    maze.crabs.push({ ...c, x: maze.exit.x, y: Math.max(0, maze.exit.y - 2), px: maze.exit.x, py: maze.exit.y });
    break;
  }
  G = {
    level, seed, maze, state: 'title', time: 0, steps: 0, pearls: 0,
    hasKey: false, sonar: 3, penalty: 0, hits: 0, invuln: 0,
    player: { x: maze.start.x, y: maze.start.y, px: maze.start.x, py: maze.start.y, tx: maze.start.x, ty: maze.start.y, face: 1 },
    queue: [], held: null, explored: new Set(), hover: null, hoverPath: [],
    msg: 'Find the tide key, then open the golden Tidegate.', msgT: 0,
    cell: Math.floor(Math.min(800 / L.cols, 566 / L.rows)),
    ox: 26, oy: 96, started: false, sonarFlash: 0, totalScore: G ? G.totalScore : 0,
  };
  G.ox = 26 + Math.floor((800 - G.cell * L.cols) / 2);
  G.oy = 96 + Math.floor((566 - G.cell * L.rows) / 2);
  reveal(G.player.x, G.player.y, 2);
  return G;
}

function reveal(cx, cy, r) {
  for (let y = Math.max(0, cy - r); y <= Math.min(G.maze.rows - 1, cy + r); y++)
    for (let x = Math.max(0, cx - r); x <= Math.min(G.maze.cols - 1, cx + r); x++)
      if (Math.abs(x - cx) + Math.abs(y - cy) <= r + 1) G.explored.add(x + ',' + y);
}
const charted = () => Math.round(100 * G.explored.size / (G.maze.cols * G.maze.rows));
function score() {
  const base = G.pearls * 120 + (G.hasKey ? 250 : 0) + charted() * 4;
  const drag = Math.floor(G.time) * 2 + G.steps + G.penalty;
  return Math.max(0, base - drag) + (G.state === 'won' ? 1000 + Math.max(0, 600 - Math.floor(G.time) * 3) : 0);
}
function say(m) { G.msg = m; G.msgT = 4; }

function tryStep(dx, dy) {
  const p = G.player, c = G.maze.cells[p.y][p.x];
  if (dx === 1 && c.e || dx === -1 && c.w || dy === 1 && c.s || dy === -1 && c.n) return false;
  const nx = p.x + dx, ny = p.y + dy;
  if (nx < 0 || ny < 0 || nx >= G.maze.cols || ny >= G.maze.rows) return false;
  p.tx = nx; p.ty = ny; if (dx) p.face = dx;
  return true;
}
function arrive() {
  const p = G.player;
  p.x = p.tx; p.y = p.ty; G.steps++;
  reveal(p.x, p.y, 2);
  audio.step();
  for (const pearl of G.maze.pearls) {
    if (!pearl.taken && pearl.x === p.x && pearl.y === p.y) {
      pearl.taken = true; G.pearls++; audio.pearl(G.pearls);
      say(`Pearl ${G.pearls} of ${G.maze.pearls.length} — the reef clock ticks approvingly.`);
    }
  }
  const k = G.maze.key;
  if (k && !G.hasKey && k.x === p.x && k.y === p.y) {
    G.hasKey = true; audio.key();
    say('TIDE KEY FOUND — swim to the golden Tidegate and escape!');
  }
  if (p.x === G.maze.exit.x && p.y === G.maze.exit.y) {
    if (G.hasKey) win();
    else { say('The Tidegate is locked. It wants the tide key first.'); audio.gate(); }
  }
}
function win() {
  G.state = 'won'; G.queue = [];
  for (const row of G.maze.cells) for (const c of row) G.explored.add(c.x + ',' + c.y);
  audio.win();
}
function startPlay() {
  if (G.state === 'title' || G.state === 'paused') { G.state = 'playing'; G.started = true; }
  audio.wake();
}
function fireSonar() {
  if (G.state !== 'playing' || G.sonar <= 0) return;
  G.sonar--; G.sonarFlash = 1.2;
  reveal(G.player.x, G.player.y, 5);
  audio.sonar();
  say(`Sonar ping — the map blooms around you. ${G.sonar} ping${G.sonar === 1 ? '' : 's'} left.`);
}

function update(dt, now) {
  for (const b of bubbles) { b.y -= b.v * dt; if (b.y < -6) { b.y = H + 6; b.x = (b.x * 7 + 131) % W; } }
  if (!G || G.state !== 'playing') return;
  G.time += dt; G.msgT = Math.max(0, G.msgT - dt);
  G.invuln = Math.max(0, G.invuln - dt);
  G.sonarFlash = Math.max(0, G.sonarFlash - dt);
  const p = G.player, speed = 6.2; // cells per second
  if (p.px === p.tx && p.py === p.ty) {
    let moved = false;
    if (G.queue.length) {
      const n = G.queue[0];
      moved = tryStep(Math.sign(n.x - p.x), Math.sign(n.y - p.y));
      if (moved) G.queue.shift(); else G.queue = [];
    }
    if (!moved && G.held) tryStep(G.held.x, G.held.y);
  }
  const dx = p.tx - p.px, dy = p.ty - p.py, d = Math.hypot(dx, dy);
  if (d > 0) {
    const step = Math.min(d, speed * dt);
    p.px += dx / d * step; p.py += dy / d * step;
    if (Math.hypot(p.tx - p.px, p.ty - p.py) < 0.001) { p.px = p.tx; p.py = p.ty; arrive(); }
  }
  // Crabs patrol corridors; a snap costs 10 seconds and your dignity.
  for (const crab of G.maze.crabs) {
    crab.t += dt;
    const cd = Math.hypot(crab.tx - crab.px, crab.ty - crab.py);
    if (cd > 0) {
      const s = Math.min(cd, 1.55 * dt);
      crab.px += (crab.tx - crab.px) / cd * s;
      crab.py += (crab.ty - crab.py) / cd * s;
    } else if (crab.t > 0.25) {
      crab.t = 0; crab.x = crab.tx; crab.y = crab.ty;
      const opts = neighbours(G.maze.cells, crab.x, crab.y)
        .filter(n => !(crab.dir && n.x === crab.x - crab.dir.x && n.y === crab.y - crab.dir.y));
      const pool = opts.length ? opts : neighbours(G.maze.cells, crab.x, crab.y);
      // Crabs drift toward the turtle when close: they can smell clockwork.
      pool.sort((a, b) =>
        (Math.hypot(a.x - p.x, a.y - p.y) + Math.random() * 3) -
        (Math.hypot(b.x - p.x, b.y - p.y) + Math.random() * 3));
      const n = pool[0];
      if (n) { crab.dir = { x: n.x - crab.x, y: n.y - crab.y }; crab.tx = n.x; crab.ty = n.y; }
    }
    if (G.invuln <= 0 && Math.hypot(crab.px - p.px, crab.py - p.py) < 0.45) {
      G.invuln = 2.2; G.hits++; G.penalty += 150; G.time += 10;
      audio.snap();
      say('SNAP! A crab nips your winding key. +10 seconds.');
      crab.px = crab.tx = G.maze.exit.x; crab.py = crab.ty = G.maze.exit.y;
      crab.x = crab.tx; crab.y = crab.ty;
    }
  }
}

// ---------- drawing ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(s, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
const cellXY = (x, y) => [G.ox + x * G.cell, G.oy + y * G.cell];

function drawMaze(now) {
  const { maze, cell } = G;
  // sea floor slab
  ctx.fillStyle = '#06283d'; rr(G.ox - 12, G.oy - 12, cell * maze.cols + 24, cell * maze.rows + 24, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(94,234,212,.35)'; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    const [px, py] = cellXY(x, y), c = maze.cells[y][x];
    const known = G.explored.has(x + ',' + y);
    if (known) {
      const g = ctx.createLinearGradient(px, py, px, py + cell);
      g.addColorStop(0, '#e8d9a8'); g.addColorStop(1, '#cdb87e');
      ctx.fillStyle = g; ctx.fillRect(px, py, cell, cell);
      if (c.deco > 0.72) { // shells & pebbles on the sand
        ctx.fillStyle = 'rgba(146,110,60,.5)';
        ctx.beginPath(); ctx.arc(px + cell * (0.25 + c.deco * 0.5), py + cell * 0.7, cell * 0.07, 0, 7); ctx.fill();
      }
      if (c.coral > 0.86) { // a sprig of seaweed
        ctx.strokeStyle = '#2f9e6e'; ctx.lineWidth = 3; ctx.beginPath();
        ctx.moveTo(px + cell * 0.2, py + cell * 0.95);
        ctx.quadraticCurveTo(px + cell * 0.1, py + cell * 0.6, px + cell * 0.24, py + cell * 0.38);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = (x + y) % 2 ? '#0a3049' : '#0c3550';
      ctx.fillRect(px, py, cell, cell);
      // faint gear teeth in the fog: the clock is everywhere, unseen
      if (c.deco > 0.6) {
        ctx.strokeStyle = 'rgba(125,211,252,.13)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(px + cell / 2, py + cell / 2, cell * 0.3, c.deco * 6, c.deco * 6 + 4.2); ctx.stroke();
      }
    }
  }
  // hover path preview (mouse route)
  if (G.state === 'playing' && G.hoverPath.length > 1) {
    ctx.fillStyle = 'rgba(45,212,191,.85)';
    for (const n of G.hoverPath.slice(1)) {
      const [px, py] = cellXY(n.x, n.y);
      ctx.beginPath(); ctx.arc(px + cell / 2, py + cell / 2, 4.5, 0, 7); ctx.fill();
    }
  }
  drawExit(now); drawKeyAndPearls(now);
  // walls: chunky teal stone with coral caps, only where charted (or beside charted)
  ctx.lineCap = 'round';
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    const near = G.explored.has(x + ',' + y) ||
      [[1,0],[-1,0],[0,1],[0,-1]].some(([dx, dy]) => G.explored.has((x + dx) + ',' + (y + dy)));
    if (!near && G.state !== 'won') continue;
    const [px, py] = cellXY(x, y), c = maze.cells[y][x];
    const segs = [];
    if (c.n) segs.push([px, py, px + cell, py]);
    if (c.s) segs.push([px, py + cell, px + cell, py + cell]);
    if (c.w) segs.push([px, py, px, py + cell]);
    if (c.e) segs.push([px + cell, py, px + cell, py + cell]);
    for (const [x1, y1, x2, y2] of segs) {
      ctx.strokeStyle = '#0f5e63'; ctx.lineWidth = Math.max(7, cell * 0.24);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = '#159a8c'; ctx.lineWidth = Math.max(3, cell * 0.11);
      ctx.beginPath(); ctx.moveTo(x1, y1 - 2); ctx.lineTo(x2, y2 - 2); ctx.stroke();
    }
    if (c.coral > 0.78 && (c.n || c.w)) { // coral knobs on wall corners
      ctx.fillStyle = c.coral > 0.9 ? '#fb7185' : '#f59e0b';
      ctx.beginPath(); ctx.arc(px, py, cell * 0.11, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath(); ctx.arc(px - 2, py - 2, cell * 0.04, 0, 7); ctx.fill();
    }
  }
  for (const crab of maze.crabs) if (G.explored.has(Math.round(crab.px) + ',' + Math.round(crab.py))) drawCrab(crab, now);
  drawTurtle(now);
  if (G.sonarFlash > 0) {
    const [px, py] = cellXY(G.player.px, G.player.py);
    const r = (1.2 - G.sonarFlash) * 260;
    ctx.strokeStyle = `rgba(94,234,212,${G.sonarFlash * 0.7})`; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(px + cell / 2, py + cell / 2, r, 0, 7); ctx.stroke();
  }
}

function drawExit(now) {
  const { cell } = G, e = G.maze.exit;
  const [px, py] = cellXY(e.x, e.y), cx = px + cell / 2, cy = py + cell / 2;
  const pulse = 0.5 + 0.5 * Math.sin(now / 380);
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * (1.6 + pulse * 0.5));
  glow.addColorStop(0, 'rgba(251,191,36,.85)'); glow.addColorStop(1, 'rgba(251,191,36,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 2.2, cy - cell * 2.2, cell * 4.4, cell * 4.4);
  // golden arch gate, always beacon-visible: the way out is worth finding
  ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = Math.max(5, cell * 0.16); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(px + cell * 0.18, py + cell * 0.92);
  ctx.lineTo(px + cell * 0.18, py + cell * 0.45);
  ctx.arc(cx, py + cell * 0.45, cell * 0.32, Math.PI, 0);
  ctx.lineTo(px + cell * 0.82, py + cell * 0.92);
  ctx.stroke();
  ctx.fillStyle = G.hasKey ? '#fef3c7' : '#92400e';
  ctx.beginPath(); ctx.arc(cx, py + cell * 0.52, cell * 0.13, 0, 7); ctx.fill();
  if (!G.hasKey) { ctx.fillRect(cx - 2.5, py + cell * 0.52, 5, cell * 0.2); }
  text('EXIT', cx, e.y === 0 ? py + cell + 15 : py - 13, 15, '#fcd34d', 'center', 900);
}

function drawKeyAndPearls(now) {
  const { cell } = G;
  for (const pearl of G.maze.pearls) {
    if (pearl.taken || !G.explored.has(pearl.x + ',' + pearl.y)) continue;
    const [px, py] = cellXY(pearl.x, pearl.y);
    const bob = Math.sin(now / 420 + pearl.phase) * 2.5;
    const cx = px + cell / 2, cy = py + cell / 2 + bob;
    const g = ctx.createRadialGradient(cx - 3, cy - 3, 1, cx, cy, cell * 0.26);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#fbcfe8'); g.addColorStop(1, '#db2777');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.19, 0, 7); ctx.fill();
  }
  const k = G.maze.key;
  if (k && !G.hasKey && G.explored.has(k.x + ',' + k.y)) {
    const [px, py] = cellXY(k.x, k.y);
    const cx = px + cell / 2, cy = py + cell / 2 + Math.sin(now / 350) * 3;
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx - cell * 0.14, cy - cell * 0.12, cell * 0.16, 0, 7); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.02, cy); ctx.lineTo(cx + cell * 0.3, cy + cell * 0.3);
    ctx.moveTo(cx + cell * 0.18, cy + cell * 0.18); ctx.lineTo(cx + cell * 0.3, cy + cell * 0.1);
    ctx.stroke();
    text('KEY', cx, k.y === 0 ? py + cell + 12 : py - 10, 13, '#fcd34d', 'center', 900);
  }
}

function drawTurtle(now) {
  const { cell } = G, p = G.player;
  const [px, py] = cellXY(p.px, p.py);
  const cx = px + cell / 2, cy = py + cell / 2 + Math.sin(now / 300) * 1.6;
  const r = cell * 0.4, blink = G.invuln > 0 && Math.floor(now / 120) % 2 === 0;
  ctx.strokeStyle = 'rgba(103,232,249,.9)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, cell * 0.46 + Math.sin(now / 280) * 2, 0, 7); ctx.stroke();
  ctx.save(); ctx.translate(cx, cy); ctx.scale(p.face, 1);
  if (blink) ctx.globalAlpha = 0.45;
  // flippers
  ctx.fillStyle = '#0e7490';
  for (const [fx, fy] of [[-0.75, 0.55], [0.7, 0.6], [-0.8, -0.5]]) {
    ctx.beginPath(); ctx.ellipse(fx * r, fy * r, r * 0.42, r * 0.22, fx, 0, 7); ctx.fill();
  }
  // brass shell with gear ring
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.4, 2, 0, 0, r * 1.15);
  g.addColorStop(0, '#fde68a'); g.addColorStop(0.6, '#d97706'); g.addColorStop(1, '#92400e');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.86, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(120,53,15,.75)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(0, 0, r * 0.66, r * 0.55, 0, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-r * 0.66, 0); ctx.lineTo(r * 0.66, 0);
  ctx.moveTo(0, -r * 0.55); ctx.lineTo(0, r * 0.55); ctx.stroke();
  // winding key on the shell, forever turning
  ctx.save(); ctx.rotate(now / 500);
  ctx.strokeStyle = '#fef3c7'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r * 0.34, 0); ctx.lineTo(r * 0.34, 0); ctx.stroke();
  ctx.beginPath(); ctx.arc(-r * 0.44, 0, r * 0.16, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.arc(r * 0.44, 0, r * 0.16, 0, 7); ctx.stroke();
  ctx.restore();
  // head
  ctx.fillStyle = '#67e8f9';
  ctx.beginPath(); ctx.arc(r * 1.02, -r * 0.18, r * 0.4, 0, 7); ctx.fill();
  ctx.fillStyle = '#083344';
  ctx.beginPath(); ctx.arc(r * 1.16, -r * 0.3, r * 0.09, 0, 7); ctx.fill();
  ctx.strokeStyle = '#155e75'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(r * 1.14, -r * 0.05, r * 0.16, 0.3, 1.6); ctx.stroke();
  ctx.restore();
}

function drawCrab(crab, now) {
  const { cell } = G;
  const [px, py] = cellXY(crab.px, crab.py);
  const cx = px + cell / 2, cy = py + cell / 2 + Math.abs(Math.sin(now / 160 + crab.phase)) * 2;
  const r = cell * 0.3;
  ctx.strokeStyle = '#991b1b'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + s * r * 0.7, cy + (i - 1) * r * 0.4);
    ctx.lineTo(cx + s * r * 1.35, cy + (i - 0.6) * r * 0.62);
    ctx.stroke();
  }
  const g = ctx.createRadialGradient(cx - 4, cy - 5, 2, cx, cy, r * 1.2);
  g.addColorStop(0, '#fca5a5'); g.addColorStop(1, '#b91c1c');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.78, 0, 0, 7); ctx.fill();
  for (const s of [-1, 1]) { // snapping claws
    const open = 0.35 + 0.3 * Math.sin(now / 200 + crab.phase + s);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(cx + s * r * 1.25, cy - r * 0.75, r * 0.42, s > 0 ? -open : Math.PI - open, s > 0 ? open + 2.4 : Math.PI + open + 2.4);
    ctx.lineTo(cx + s * r * 1.25, cy - r * 0.75); ctx.fill();
  }
  ctx.fillStyle = '#fff';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + s * r * 0.34, cy - r * 0.42, r * 0.17, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#450a0a';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + s * r * 0.34, cy - r * 0.42, r * 0.08, 0, 7); ctx.fill(); }
}

const BUTTONS = [
  { id: 'start', x: 856, y: 596, w: 188, h: 52 },
  { id: 'sonar', x: 1058, y: 596, w: 196, h: 52 },
  { id: 'new', x: 856, y: 660, w: 188, h: 52 },
  { id: 'sound', x: 1058, y: 660, w: 196, h: 52 },
];

function drawPanel(now) {
  const x = 846;
  ctx.fillStyle = 'rgba(6,40,61,.88)'; rr(x, 92, 408, 620, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(94,234,212,.4)'; ctx.lineWidth = 2; ctx.stroke();
  text('REEF MAP', x + 24, 124, 25, '#5eead4', 'left', 900);
  text('fills as you dive', x + 384, 124, 17, '#a5f3fc', 'right', 600);
  // minimap: the chart that fills in
  const { maze } = G, mw = 360, mh = 252;
  const mc = Math.min(mw / maze.cols, mh / maze.rows);
  const mx = x + 24 + (mw - mc * maze.cols) / 2, my = 146;
  ctx.fillStyle = '#041e30'; rr(mx - 8, my - 8, mc * maze.cols + 16, mc * maze.rows + 16, 10); ctx.fill();
  for (let cy = 0; cy < maze.rows; cy++) for (let cx = 0; cx < maze.cols; cx++) {
    const known = G.explored.has(cx + ',' + cy);
    ctx.fillStyle = known ? '#e7d69b' : '#103a55';
    ctx.fillRect(mx + cx * mc + 0.5, my + cy * mc + 0.5, mc - 1, mc - 1);
  }
  const dot = (cx, cy, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(mx + (cx + 0.5) * mc, my + (cy + 0.5) * mc, r, 0, 7); ctx.fill();
  };
  dot(maze.exit.x, maze.exit.y, '#fbbf24', 7 + Math.sin(now / 300) * 1.5);
  text('★', mx + (maze.exit.x + 0.5) * mc, my + (maze.exit.y + 0.5) * mc + 1, 15, '#78350f', 'center', 900);
  if (maze.key && !G.hasKey && G.explored.has(maze.key.x + ',' + maze.key.y)) dot(maze.key.x, maze.key.y, '#f59e0b', 5);
  for (const pearl of maze.pearls) if (!pearl.taken && G.explored.has(pearl.x + ',' + pearl.y)) dot(pearl.x, pearl.y, '#f472b6', 3.5);
  dot(G.player.px, G.player.py, '#22d3ee', 6.5);
  ctx.strokeStyle = '#ecfeff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(mx + (G.player.px + 0.5) * mc, my + (G.player.py + 0.5) * mc, 6.5, 0, 7); ctx.stroke();

  const rows = [
    ['CHARTED', charted() + '%', '#5eead4'],
    ['PEARLS', `${G.pearls} / ${G.maze.pearls.length}`, '#f9a8d4'],
    ['TIDE KEY', G.hasKey ? 'IN FIN ✓' : 'NOT FOUND', G.hasKey ? '#fcd34d' : '#94a3b8'],
    ['SONAR', '◎'.repeat(G.sonar) + '·'.repeat(3 - G.sonar), '#67e8f9'],
    ['SCORE', String(score()), '#fef3c7'],
  ];
  rows.forEach(([label, val, color], i) => {
    const y = 440 + i * 34;
    text(label, x + 24, y, 19, '#a5f3fc', 'left', 800);
    text(val, x + 384, y, 23, color, 'right', 900);
  });
  const labels = {
    start: G.state === 'playing' ? '❚❚  PAUSE' : G.state === 'won' ? '▶  NEXT REEF' : '▶  DIVE IN',
    sonar: `◎ SONAR ×${G.sonar}`,
    new: '↻  NEW REEF',
    sound: audio.muted ? '✕  SOUND OFF' : '♪  SOUND ON',
  };
  for (const b of BUTTONS) {
    const hot = b.id === 'start';
    ctx.fillStyle = hot ? '#0d9488' : 'rgba(14,116,144,.55)';
    rr(b.x, b.y, b.w, b.h, 12); ctx.fill();
    ctx.strokeStyle = hot ? '#5eead4' : 'rgba(103,232,249,.5)'; ctx.lineWidth = 2; ctx.stroke();
    text(labels[b.id], b.x + b.w / 2, b.y + b.h / 2 + 1, 20, '#f0fdfa', 'center', 900);
  }
}

function drawHud() {
  text('⚙ TIDECLOCK REEF', 26, 40, 34, '#fde68a', 'left', 900);
  text(LEVELS[G.level].name + '  ·  seed ' + G.seed, 28, 70, 16, '#7dd3fc', 'left', 600);
  const stats = [
    ['TIME', fmt(G.time), '#fef3c7'],
    ['STEPS', String(G.steps), '#a5f3fc'],
    ['PEARLS', `${G.pearls}/${G.maze.pearls.length}`, '#f9a8d4'],
    ['KEY', G.hasKey ? '✓ HELD' : '—', G.hasKey ? '#fcd34d' : '#94a3b8'],
  ];
  stats.forEach(([label, val, color], i) => {
    const x = 560 + i * 172;
    ctx.fillStyle = 'rgba(6,40,61,.85)'; rr(x, 14, 158, 62, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(94,234,212,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
    text(label, x + 79, 30, 14, '#7dd3fc', 'center', 800);
    text(val, x + 79, 56, 30, color, 'center', 900);
  });
  // objective + message strip under the maze
  ctx.fillStyle = 'rgba(6,40,61,.85)'; rr(26, 678, 800, 44, 12); ctx.fill();
  const objective = G.hasKey
    ? 'OBJECTIVE: reach the golden Tidegate EXIT ★'
    : 'OBJECTIVE: find the tide KEY, chart the reef, then escape';
  text(G.msgT > 0 ? G.msg : objective, 426, 701, 20, G.msgT > 0 ? '#fef3c7' : '#a5f3fc', 'center', 800);
  text('WASD / arrows swim  ·  click a corridor to pathfind  ·  SPACE sonar  ·  P pause  ·  R new  ·  M mute',
       426, 752, 17, '#7dd3fc', 'center', 600);
  text('Crabs snap: +10s. Pearls +120. Charting the map scores too — the clock rewards the curious.',
       426, 778, 15, '#5b8aa6', 'center', 600);
}

function drawOverlay(now) {
  if (G.state === 'playing') return;
  ctx.fillStyle = 'rgba(3,18,30,.62)'; ctx.fillRect(0, 0, W, H);
  const cx = 426, cy = 384;
  ctx.fillStyle = 'rgba(6,40,61,.94)'; rr(cx - 330, cy - 218, 660, 436, 22); ctx.fill();
  ctx.strokeStyle = '#2dd4bf'; ctx.lineWidth = 3; ctx.stroke();
  if (G.state === 'title') {
    text('⚙ TIDECLOCK REEF', cx, cy - 158, 52, '#fde68a', 'center', 900);
    text('A clockwork turtle. A sunken, ticking maze. One golden gate.', cx, cy - 104, 21, '#a5f3fc', 'center', 700);
    const lines = [
      '🗺  The reef map fills in as you dive — chart it all for score.',
      '🔑  Find the tide key hidden off the beaten path.',
      '★   The golden Tidegate EXIT glows through the fog. Reach it.',
      '🦀  Crabs patrol the corridors. A snap costs 10 seconds.',
      '◎   Sonar pings (SPACE) bloom the map around you — only 3.',
    ];
    lines.forEach((l, i) => text(l, cx - 288, cy - 52 + i * 40, 20, '#e0f2fe', 'left', 700));
    const pulse = 1 + Math.sin(now / 300) * 0.03;
    ctx.save(); ctx.translate(cx, cy + 168); ctx.scale(pulse, pulse);
    ctx.fillStyle = '#0d9488'; rr(-150, -30, 300, 60, 14); ctx.fill();
    text('▶  DIVE IN', 0, 2, 28, '#f0fdfa', 'center', 900);
    ctx.restore();
    text('WASD / arrows, or click a corridor', cx, cy + 205, 16, '#7dd3fc', 'center', 600);
  } else if (G.state === 'paused') {
    text('❚❚ PAUSED', cx, cy - 40, 52, '#fde68a', 'center', 900);
    text('The reef clock holds its breath…', cx, cy + 18, 22, '#a5f3fc', 'center', 700);
    text('Press P or DIVE IN to keep swimming', cx, cy + 70, 19, '#e0f2fe', 'center', 700);
  } else if (G.state === 'won') {
    text('★ THE TIDEGATE OPENS ★', cx, cy - 160, 44, '#fde68a', 'center', 900);
    text(`${LEVELS[G.level].name} charted and escaped!`, cx, cy - 106, 22, '#a5f3fc', 'center', 700);
    const rows = [
      ['TIME', fmt(G.time)], ['STEPS', String(G.steps)],
      ['PEARLS', `${G.pearls} / ${G.maze.pearls.length}`],
      ['MAP CHARTED', charted() + '%'], ['CRAB SNAPS', String(G.hits)],
      ['SCORE', String(score())],
    ];
    rows.forEach(([l, v], i) => {
      const y = cy - 58 + i * 38;
      text(l, cx - 190, y, 20, '#7dd3fc', 'left', 800);
      text(v, cx + 190, y, 26, i === 5 ? '#fcd34d' : '#f0fdfa', 'right', 900);
    });
    ctx.fillStyle = '#0d9488'; rr(cx - 195, cy + 152, 390, 58, 14); ctx.fill();
    text(G.level < 2 ? '▶  NEXT REEF — BIGGER MAZE' : '↻  DIVE AGAIN', cx, cy + 182, 24, '#f0fdfa', 'center', 900);
  }
}

function draw(now) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0a3a56'); g.addColorStop(0.55, '#06283d'); g.addColorStop(1, '#041a2a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalAlpha = 0.07; ctx.fillStyle = '#bae6fd'; // god rays
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(120 + i * 260, 0); ctx.lineTo(230 + i * 260, 0);
    ctx.lineTo(90 + i * 260, H); ctx.lineTo(-40 + i * 260, H);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  drawMaze(now);
  drawPanel(now);
  drawHud();
  ctx.fillStyle = 'rgba(186,230,253,.5)';
  for (const b of bubbles) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill(); }
  drawOverlay(now);
}

// ---------- input ----------
const KEYMAP = {
  ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
};
addEventListener('keydown', e => {
  if (KEYMAP[e.code]) {
    e.preventDefault(); audio.wake();
    if (G.state === 'title') startPlay();
    G.held = KEYMAP[e.code]; G.queue = [];
  } else if (e.code === 'Space') { e.preventDefault(); audio.wake(); if (G.state === 'title') startPlay(); else fireSonar(); }
  else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (G.state === 'playing') G.state = 'paused'; else if (G.state === 'paused') startPlay();
  } else if (e.code === 'KeyR') { const s = G.totalScore; newGame(G.level); G.totalScore = s; startPlay(); }
  else if (e.code === 'KeyM') audio.muted = !audio.muted;
  else if (e.code === 'Enter') advance();
});
addEventListener('keyup', e => { if (KEYMAP[e.code] && G.held === KEYMAP[e.code]) G.held = null; });

function advance() {
  audio.wake();
  if (G.state === 'won') {
    const total = G.totalScore + score();
    newGame(G.level < 2 ? G.level + 1 : 0);
    G.totalScore = total; startPlay();
  } else if (G.state === 'playing') G.state = 'paused';
  else startPlay();
}
function canvasPos(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
cv.addEventListener('mousemove', e => {
  const { x, y } = canvasPos(e);
  const cx = Math.floor((x - G.ox) / G.cell), cy = Math.floor((y - G.oy) / G.cell);
  if (cx >= 0 && cy >= 0 && cx < G.maze.cols && cy < G.maze.rows) {
    G.hover = { x: cx, y: cy };
    G.hoverPath = pathTo(G.maze.cells, { x: G.player.x, y: G.player.y }, G.hover);
  } else { G.hover = null; G.hoverPath = []; }
});
cv.addEventListener('click', e => {
  audio.wake();
  const { x, y } = canvasPos(e);
  for (const b of BUTTONS) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      if (b.id === 'start') advance();
      else if (b.id === 'sonar') { if (G.state === 'title') startPlay(); fireSonar(); }
      else if (b.id === 'new') { const s = G.totalScore; newGame(G.level); G.totalScore = s; startPlay(); }
      else if (b.id === 'sound') audio.muted = !audio.muted;
      return;
    }
  }
  if (G.state === 'title' || G.state === 'won' || G.state === 'paused') { advance(); return; }
  const cx = Math.floor((x - G.ox) / G.cell), cy = Math.floor((y - G.oy) / G.cell);
  if (cx >= 0 && cy >= 0 && cx < G.maze.cols && cy < G.maze.rows) {
    const path = pathTo(G.maze.cells, { x: G.player.x, y: G.player.y }, { x: cx, y: cy });
    if (path.length > 1) { G.queue = path.slice(1); G.held = null; }
  }
});

// ---------- screenshot staging (?shot=play|deep|start|win&seed=N) ----------
function stageShot(name, seed) {
  newGame(name === 'deep' ? 1 : 0, seed);
  const sol = G.maze.solution;
  const frac = name === 'play' ? 0.46 : name === 'deep' ? 0.8 : 0;
  const upto = Math.floor(sol.length * frac);
  for (let i = 0; i <= upto; i++) reveal(sol[i].x, sol[i].y, 2);
  if (name === 'play') {
    const rnd = makeRng(seed * 17 + 3);
    for (let i = 0; i <= upto; i++) reveal(sol[i].x, sol[i].y, 3);
    for (const row of G.maze.cells) for (const c of row)
      if (rnd() < 0.3) G.explored.add(c.x + ',' + c.y);
  }
  const here = sol[Math.min(upto, sol.length - 1)];
  Object.assign(G.player, { x: here.x, y: here.y, px: here.x, py: here.y, tx: here.x, ty: here.y, face: 1 });
  if (name === 'deep') { // chart most of the reef, key in fin
    const rnd = makeRng(seed * 31 + 7);
    for (const row of G.maze.cells) for (const c of row)
      if (rnd() < 0.82) G.explored.add(c.x + ',' + c.y);
    G.hasKey = true; G.sonar = 1;
  }
  const take = name === 'deep' ? 6 : name === 'play' ? 3 : 0;
  let taken = 0;
  for (const pearl of G.maze.pearls) {
    if (taken < take && G.explored.has(pearl.x + ',' + pearl.y)) { pearl.taken = true; taken++; }
  }
  G.pearls = taken;
  G.time = name === 'deep' ? 147 : name === 'start' ? 0 : 83;
  G.steps = name === 'deep' ? 121 : name === 'start' ? 0 : 64;
  G.state = name === 'start' ? 'title' : 'playing';
  G.msgT = 0;
  if (name === 'win') {
    G.hasKey = true; G.pearls = 7; G.time = 118; G.steps = 96; G.hits = 1;
    G.maze.pearls.forEach((p, i) => p.taken = i < 7);
    Object.assign(G.player, { x: G.maze.exit.x, y: G.maze.exit.y, px: G.maze.exit.x, py: G.maze.exit.y, tx: G.maze.exit.x, ty: G.maze.exit.y });
    win();
  }
}

const shot = params.get('shot');
if (shot) stageShot(shot, parseInt(params.get('seed') || '7', 10));
else newGame(0, params.get('seed') ? parseInt(params.get('seed'), 10) : undefined);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) update(dt, now); else { for (const b of bubbles) b.y -= b.v * dt; }
  draw(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
