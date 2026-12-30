// The board games: Tic-Tac-Toe, Connect Four, Reversi, Dots & Boxes and Memory.

import { BAD, finish, next, perm, top, whole, type Rules, type State } from './shared';

// ---- Tic-Tac-Toe ----

const TTT_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

export const tictactoe: Rules = {
  start: (g) => {
    g.board = Array(9).fill(0);
    g.line = [];
  },
  act: (g, p, data) => {
    const i = data.i;
    if (!whole(i, 0, 8) || g.board[i] !== 0) return BAD;
    g.board[i] = p + 1;
    const line = TTT_LINES.find((l) => l.every((c) => g.board[c] === p + 1));
    if (line) {
      g.line = line.slice();
      finish(g, [p]);
    } else if (g.board.includes(0)) next(g);
    else finish(g); // a draw
  },
  moves: () => Array.from({ length: 9 }, (_, i) => ({ i })),
};

// ---- Connect Four (6 rows x 7 columns, row 0 at the top) ----

export const connect4: Rules = {
  start: (g) => {
    g.board = Array(42).fill(0);
    g.last = -1;
    g.line = []; // the discs in a row that won, for the board to show
  },
  act: (g, p, data) => {
    const col = data.c;
    if (!whole(col, 0, 6) || g.board[col] !== 0) return BAD;
    let row = 5;
    while (g.board[row * 7 + col] !== 0) row--;
    g.board[row * 7 + col] = p + 1;
    g.last = row * 7 + col;
    // One disc can finish two rows at once: all of them are kept.
    const won: number[] = [];
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const run: number[] = [];
      for (const sign of [1, -1]) {
        let r = row + dr * sign;
        let c = col + dc * sign;
        while (r >= 0 && r < 6 && c >= 0 && c < 7 && g.board[r * 7 + c] === p + 1) {
          run.push(r * 7 + c);
          r += dr * sign;
          c += dc * sign;
        }
      }
      if (run.length >= 3) won.push(...run);
    }
    if (won.length) {
      g.line = [...won, g.last];
      finish(g, [p]);
    } else if (g.board.slice(0, 7).includes(0)) next(g);
    else finish(g);
  },
  moves: () => Array.from({ length: 7 }, (_, c) => ({ c })),
};

// ---- Reversi ----

// The discs that turn over if `me` plays at square i.
function flips(board: number[], i: number, me: number): number[] {
  if (board[i] !== 0) return [];
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const line: number[] = [];
      let r = Math.floor(i / 8) + dr;
      let c = (i % 8) + dc;
      while (r >= 0 && r < 8 && c >= 0 && c < 8 && board[r * 8 + c] === 3 - me) {
        line.push(r * 8 + c);
        r += dr;
        c += dc;
      }
      if (line.length && r >= 0 && r < 8 && c >= 0 && c < 8 && board[r * 8 + c] === me) out.push(...line);
    }
  }
  return out;
}

const reversiMoves = (board: number[], me: number) => board.map((_, i) => i).filter((i) => flips(board, i, me).length > 0);

function refresh(g: State) {
  g.score = [g.board.filter((v: number) => v === 1).length, g.board.filter((v: number) => v === 2).length];
  g.valid = reversiMoves(g.board, g.turn + 1);
}

export const reversi: Rules = {
  start: (g) => {
    g.board = Array(64).fill(0);
    g.board[27] = g.board[36] = 2;
    g.board[28] = g.board[35] = 1;
    refresh(g);
  },
  act: (g, p, data) => {
    const i = data.i;
    if (!whole(i, 0, 63)) return BAD;
    const taken = flips(g.board, i, p + 1);
    if (!taken.length) return BAD;
    for (const c of [i, ...taken]) g.board[c] = p + 1;
    g.msg = '';
    if (reversiMoves(g.board, 2 - p).length) next(g);
    else if (reversiMoves(g.board, p + 1).length) g.msg = 'No move possible, so a turn was skipped';
    else {
      refresh(g);
      finish(g, g.score[0] === g.score[1] ? [] : top(g.score));
      return;
    }
    refresh(g);
  },
  moves: (g) => g.valid.map((i: number) => ({ i })),
};

// ---- Dots & Boxes (4x4 boxes) ----

const DOTS = 4;

export const dots: Rules = {
  start: (g) => {
    g.h = Array((DOTS + 1) * DOTS).fill(0); // h[r*4+c]: the line on top of box (r,c)
    g.v = Array(DOTS * (DOTS + 1)).fill(0); // v[r*5+c]: the line left of box (r,c)
    g.boxes = Array(DOTS * DOTS).fill(0);
    g.scores = Array(g.n).fill(0);
  },
  act: (g, p, data) => {
    const lines: number[] | null = data.k === 'h' ? g.h : data.k === 'v' ? g.v : null;
    const i = data.i;
    if (!lines || !whole(i, 0, lines.length - 1) || lines[i] !== 0) return BAD;
    lines[i] = p + 1;
    let closed = false;
    let filled = 0;
    for (let r = 0; r < DOTS; r++) {
      for (let c = 0; c < DOTS; c++) {
        const b = r * DOTS + c;
        if (g.boxes[b] === 0 && g.h[b] && g.h[b + DOTS] && g.v[r * (DOTS + 1) + c] && g.v[r * (DOTS + 1) + c + 1]) {
          g.boxes[b] = p + 1;
          g.scores[p]++;
          closed = true;
        }
        if (g.boxes[b] !== 0) filled++;
      }
    }
    if (filled === DOTS * DOTS) finish(g, top(g.scores));
    else if (!closed) next(g);
  },
  moves: (g) => [...g.h.map((_: number, i: number) => ({ k: 'h', i })), ...g.v.map((_: number, i: number) => ({ k: 'v', i }))],
};

// ---- Memory Match (8 pairs) ----

const FLIP_BACK_MS = 1200;

export const memory: Rules = {
  start: (g, rnd) => {
    g.show = Array(16).fill(-1); // -1 while face down
    g.scores = Array(g.n).fill(0);
    g.secret = { Cards: perm(16, rnd).map((i) => Math.floor(i / 2)), Open: [], HideAt: 0, Found: 0 };
  },
  act: (g, p, data, _rnd, now) => {
    const s = g.secret;
    const i = data.i;
    if (s.HideAt) return 'Wait for the cards to flip back';
    if (!whole(i, 0, 15) || g.show[i] !== -1) return BAD;
    g.show[i] = s.Cards[i];
    s.Open.push(i);
    // What the whole table has been shown, as [square, card], the latest last:
    // all a computer player may remember.
    s.Seen = [...(s.Seen ?? []).filter((x: number[]) => x[0] !== i), [i, s.Cards[i]]];
    if (s.Open.length < 2) return;
    if (s.Cards[s.Open[0]] === s.Cards[s.Open[1]]) {
      g.scores[p]++;
      s.Found++;
      s.Open = [];
      if (s.Found === 8) finish(g, top(g.scores));
    } else s.HideAt = now + FLIP_BACK_MS;
  },
  moves: () => Array.from({ length: 16 }, (_, i) => ({ i })),
  wakeAt: (g) => g.secret.HideAt,
  tick: (g) => {
    for (const i of g.secret.Open) g.show[i] = -1;
    g.secret.Open = [];
    g.secret.HideAt = 0;
    next(g);
  },
};
