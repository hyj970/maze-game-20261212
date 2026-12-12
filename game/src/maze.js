// Seeded reef-maze generation: recursive backtracker with braided loops,
// a far exit, an off-path tide key, pearls, and crab patrol starts.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const DIRS = [
  { x: 1, y: 0, wall: 'e', opp: 'w' },
  { x: -1, y: 0, wall: 'w', opp: 'e' },
  { x: 0, y: 1, wall: 's', opp: 'n' },
  { x: 0, y: -1, wall: 'n', opp: 's' },
];

export function generateMaze(cols, rows, seed) {
  const rnd = makeRng(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) {
      row.push({ x, y, n: true, s: true, e: true, w: true, seen: false,
                 deco: rnd(), coral: rnd() });
    }
    cells.push(row);
  }
  const stack = [cells[0][0]];
  cells[0][0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const next = DIRS
      .map(d => ({ d, c: cells[cur.y + d.y]?.[cur.x + d.x] }))
      .filter(o => o.c && !o.c.seen);
    if (!next.length) { stack.pop(); continue; }
    const { d, c } = next[Math.floor(rnd() * next.length)];
    cur[d.wall] = false; c[d.opp] = false; c.seen = true;
    stack.push(c);
  }
  // Braid: knock extra walls so loops reward route-finding over wall-hugging.
  for (let i = 0; i < cols * rows * 0.09; i++) {
    const x = 1 + Math.floor(rnd() * (cols - 2));
    const y = 1 + Math.floor(rnd() * (rows - 2));
    const d = DIRS[Math.floor(rnd() * 4)];
    const c = cells[y + d.y][x + d.x];
    cells[y][x][d.wall] = false; c[d.opp] = false;
  }
  for (const row of cells) for (const c of row) c.seen = false;

  const start = { x: 0, y: rows - 1 };
  const dist = bfs(cells, start);
  let exit = start, far = -1;
  for (const row of cells) for (const c of row) {
    const d = dist[c.y][c.x];
    if (d > far) { far = d; exit = { x: c.x, y: c.y }; }
  }
  const solution = pathTo(cells, start, exit);
  const onPath = new Set(solution.map(p => p.x + ',' + p.y));

  // Tide key: a dead-end-ish cell well off the solution, so the gate is earned.
  let key = null, keyScore = -1;
  for (const row of cells) for (const c of row) {
    if (onPath.has(c.x + ',' + c.y)) continue;
    const walls = [c.n, c.s, c.e, c.w].filter(Boolean).length;
    const score = dist[c.y][c.x] + walls * 6 + rnd() * 4;
    if (score > keyScore) { keyScore = score; key = { x: c.x, y: c.y }; }
  }
  const pearls = [];
  let guard = 0;
  while (pearls.length < 9 && guard++ < 600) {
    const x = Math.floor(rnd() * cols), y = Math.floor(rnd() * rows);
    const id = x + ',' + y;
    if ((x === start.x && y === start.y) || (x === exit.x && y === exit.y)) continue;
    if (key && x === key.x && y === key.y) continue;
    if (pearls.some(p => p.x === x && p.y === y)) continue;
    if (dist[y][x] < 5) continue;
    pearls.push({ x, y, taken: false, phase: rnd() * 6.28 });
  }
  const crabs = [];
  guard = 0;
  while (crabs.length < 3 && guard++ < 600) {
    const x = Math.floor(rnd() * cols), y = Math.floor(rnd() * rows);
    if (dist[y][x] < Math.floor(far * 0.45)) continue;
    if (crabs.some(c => Math.abs(c.x - x) + Math.abs(c.y - y) < 6)) continue;
    crabs.push({ x, y, px: x, py: y, tx: x, ty: y, t: 0, dir: null, phase: rnd() * 6.28 });
  }
  return { cols, rows, cells, start, exit, key, pearls, crabs, solution, far };
}

export function neighbours(cells, x, y) {
  const c = cells[y][x], out = [];
  if (!c.n && y > 0) out.push({ x, y: y - 1 });
  if (!c.s && y < cells.length - 1) out.push({ x, y: y + 1 });
  if (!c.w && x > 0) out.push({ x: x - 1, y });
  if (!c.e && x < cells[0].length - 1) out.push({ x: x + 1, y });
  return out;
}

export function bfs(cells, from) {
  const rows = cells.length, cols = cells[0].length;
  const dist = Array.from({ length: rows }, () => Array(cols).fill(-1));
  const q = [from]; dist[from.y][from.x] = 0;
  while (q.length) {
    const cur = q.shift();
    for (const n of neighbours(cells, cur.x, cur.y)) {
      if (dist[n.y][n.x] < 0) { dist[n.y][n.x] = dist[cur.y][cur.x] + 1; q.push(n); }
    }
  }
  return dist;
}

export function pathTo(cells, from, to) {
  const rows = cells.length, cols = cells[0].length;
  const prev = Array.from({ length: rows }, () => Array(cols).fill(null));
  const q = [from]; prev[from.y][from.x] = from;
  while (q.length) {
    const cur = q.shift();
    if (cur.x === to.x && cur.y === to.y) break;
    for (const n of neighbours(cells, cur.x, cur.y)) {
      if (!prev[n.y][n.x]) { prev[n.y][n.x] = cur; q.push(n); }
    }
  }
  if (!prev[to.y][to.x]) return [];
  const path = [];
  let cur = to;
  while (!(cur.x === from.x && cur.y === from.y)) { path.push(cur); cur = prev[cur.y][cur.x]; }
  path.push(from);
  return path.reverse();
}
