/*
 * Color Tubes - pure game logic (no DOM). Shared by the game and by Node tests.
 *
 * Rules (exactly what the game enforces):
 *  - Every tube holds at most CAP balls (bottom -> top).
 *  - A move takes the top run of one color from a source tube and pours as many
 *    balls as fit onto a destination tube whose top is that same color (or onto
 *    an empty tube). The pour is forced: it always moves the maximum possible.
 *  - A complete tube (CAP balls, one color) is locked and cannot be a source.
 *  - Win: every tube is either empty or complete.
 */
(function (root) {
  'use strict';

  const CAP = 4;

  // Deterministic PRNG (mulberry32): the same seed always gives the same level.
  function makeRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const isComplete = (t) => t.length === CAP && t.every((x) => x === t[0]);

  function topRun(t) {
    if (!t.length) return 0;
    const c = t[t.length - 1];
    let k = 0;
    for (let i = t.length - 1; i >= 0 && t[i] === c; i--) k++;
    return k;
  }

  // Balls a pour from tube `src` onto tube `dst` would move (0 = illegal).
  function pourCount(src, dst) {
    if (!src.length || isComplete(src)) return 0;
    if (dst.length >= CAP) return 0;
    if (dst.length > 0 && dst[dst.length - 1] !== src[src.length - 1]) return 0;
    return Math.min(topRun(src), CAP - dst.length);
  }

  function canPour(tubes, i, j) {
    if (i === j || !tubes[i] || !tubes[j]) return 0;
    return pourCount(tubes[i], tubes[j]);
  }

  // Returns a new tubes array with `count` balls moved i -> j. Never mutates input.
  function applyPour(tubes, i, j, count) {
    const next = tubes.map((t) => t.slice());
    for (let k = 0; k < count; k++) next[j].push(next[i].pop());
    return next;
  }

  const isWin = (tubes) => tubes.every((t) => t.length === 0 || isComplete(t));

  const stateKey = (tubes) => tubes.map((t) => t.join(',')).sort().join('|');

  // ---------------------------------------------------------------------------
  // Level generator.
  // Start from the solved state and walk backwards. A reverse step {p, q, k}
  // moves the k top balls of tube p onto tube q. It is accepted only if the
  // forward pour q -> p would move exactly those k balls back under the real
  // rules. Replaying the forward moves in reverse order is therefore a proof
  // that the scrambled level is solvable. A depth-first walk with backtracking
  // reaches the requested depth, and a visited set keeps the path simple.
  // ---------------------------------------------------------------------------

  function applyReverse(tubes, m) {
    const next = tubes.map((t) => t.slice());
    for (let k = 0; k < m.k; k++) next[m.q].push(next[m.p].pop());
    return next;
  }

  // All reverse steps that are exactly invertible from `tubes`.
  function reverseCandidates(tubes) {
    const out = [];
    const N = tubes.length;
    for (let p = 0; p < N; p++) {
      const sp = tubes[p];
      if (!sp.length) continue;
      const c = sp[sp.length - 1];
      const run = topRun(sp);
      for (let k = 1; k <= run; k++) {
        const pAfter = sp.slice(0, sp.length - k);
        for (let q = 0; q < N; q++) {
          if (q === p) continue;
          const qb = tubes[q];
          if (qb.length + k > CAP) continue;
          const qAfter = qb.concat(new Array(k).fill(c));
          if (pourCount(qAfter, pAfter) === k) out.push({ p, q, k });
        }
      }
    }
    return out;
  }

  function shuffle(arr, rnd) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // One depth-first walk backwards from the solved state (with backtracking).
  function walkBackwards(colors, empties, steps, seed) {
    const rnd = makeRng(seed);
    const start = [];
    for (let c = 0; c < colors; c++) start.push(new Array(CAP).fill(c));
    for (let e = 0; e < empties; e++) start.push([]);

    const visited = new Set([stateKey(start)]);
    const frames = [{ tubes: start, cands: shuffle(reverseCandidates(start), rnd), idx: 0, move: null }];
    let budget = 4000;

    while (frames.length - 1 < steps && budget-- > 0) {
      const top = frames[frames.length - 1];
      if (top.idx >= top.cands.length) {
        frames.pop();
        if (!frames.length) break;
        continue;
      }
      const m = top.cands[top.idx++];
      const next = applyReverse(top.tubes, m);
      const key = stateKey(next);
      if (visited.has(key)) continue;
      visited.add(key);
      frames.push({ tubes: next, cands: shuffle(reverseCandidates(next), rnd), idx: 0, move: m });
    }
    return frames;
  }

  // colors: number of colors, empties: empty tubes at start, steps: wanted depth.
  // Several walks are tried; the deepest one wins. Depth is capped by the game
  // itself (solvable states lie close to the solved state), so `steps` is a goal.
  function generateLevel({ colors, empties, steps, seed }) {
    // Solvable states sit close to the solved state, so depth beyond ~24 is
    // rarely reachable. Stopping at the goal keeps level creation fast.
    const goal = Math.min(steps, 24);
    let best = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      const frames = walkBackwards(colors, empties, goal, seed + attempt * 10007);
      if (!best || frames.length > best.length) best = frames;
      if (best.length - 1 >= goal) break;
    }
    const last = best[best.length - 1];
    // Forward solution: undo the reverse steps in reverse order.
    const solution = best
      .slice(1)
      .map((f) => ({ from: f.move.q, to: f.move.p, count: f.move.k }))
      .reverse();
    return { tubes: last.tubes, solution, par: solution.length };
  }

  // Difficulty for campaign level lv (1..infinity).
  function levelConfig(lv) {
    const colors = Math.min(3 + Math.floor((lv - 1) / 3), 12);
    const empties = lv >= 31 ? 1 : 2;
    const steps = Math.min(16 + lv * 3 + colors * 2, 260);
    return { colors, empties, steps, seed: lv * 7919 + 13 };
  }

  // Daily puzzle: the same for everyone on the same date. dateNumber = YYYYMMDD.
  function dailyConfig(dateNumber) {
    return { colors: 9, empties: 2, steps: 120, seed: dateNumber % 2147483647 };
  }

  // Replays moves under the real rules. Used by tests and sanity checks.
  function replay(tubes, moves) {
    let cur = tubes;
    for (const m of moves) {
      const cnt = canPour(cur, m.from, m.to);
      if (cnt !== m.count) return { ok: false, failedAt: m, tubes: cur };
      cur = applyPour(cur, m.from, m.to, cnt);
    }
    return { ok: isWin(cur), tubes: cur };
  }

  // ---------------------------------------------------------------------------
  // Bounded solver, used for hints. Depth-first with a heuristic ordering and a
  // visited set on canonical states (tube order does not matter).
  // Returns a list of moves, or null if the budget runs out.
  // ---------------------------------------------------------------------------

  // 0 means every color sits in exactly one monochrome tube (solved).
  function heuristic(tubes) {
    const spread = {};
    let mixed = 0;
    for (const t of tubes) {
      if (!t.length) continue;
      const colors = new Set(t);
      mixed += colors.size - 1;
      colors.forEach((c) => { spread[c] = (spread[c] || 0) + 1; });
    }
    let extra = 0;
    for (const c in spread) extra += spread[c] - 1;
    return mixed + extra;
  }

  function solve(tubes, maxVisited = 20000) {
    if (isWin(tubes)) return [];
    const seen = new Set([stateKey(tubes)]);
    const stack = [{ tubes, moves: [] }];
    let visited = 1;

    while (stack.length && visited < maxVisited) {
      const node = stack.pop();
      const N = node.tubes.length;
      const children = [];
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          const cnt = canPour(node.tubes, i, j);
          if (cnt <= 0) continue;
          const next = applyPour(node.tubes, i, j, cnt);
          const key = stateKey(next);
          if (seen.has(key)) continue;
          seen.add(key);
          const move = { from: i, to: j, count: cnt };
          if (isWin(next)) return node.moves.concat([move]);
          children.push({ tubes: next, move, h: heuristic(next) });
        }
      }
      visited += children.length;
      // Worst first, so the most promising child is popped next.
      children.sort((a, b) => b.h - a.h);
      for (const c of children) {
        stack.push({ tubes: c.tubes, moves: node.moves.concat([c.move]) });
      }
    }
    return null;
  }

  const api = {
    CAP,
    makeRng,
    isComplete,
    topRun,
    canPour,
    applyPour,
    isWin,
    generateLevel,
    levelConfig,
    dailyConfig,
    replay,
    solve,
    stateKey,
    heuristic,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.ColorTubesLogic = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
