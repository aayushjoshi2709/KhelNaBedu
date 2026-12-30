// The games on a clock or played all at once: Rock Paper Scissors, Quiz Rush,
// Word Scramble and Tambola.

import { BAD, finish, next, perm, top, whole, type Rnd, type Rules, type State } from './shared';

const RPS_REVEAL_MS = 2000;
export const QUIZ_ANSWER_MS = 12000;
const QUIZ_REVEAL_MS = 3000;
export const WORD_ANSWER_MS = 25000;
const WORD_REVEAL_MS = 3000;
const TAMBOLA_GAP_MS = 3500;

// The games where players passing one phone take a whole question or word each,
// because they cannot all answer at once.
export const TAKEN_IN_TURNS = ['quiz', 'scramble'];

// ---- Rock Paper Scissors (first to three) ----

function rpsRound(g: State) {
  g.secret = { Moves: [-1, -1], ShowEnd: 0 };
  g.picked = [false, false];
  g.moves = [];
  g.reveal = false;
}

export const rps: Rules = {
  start: (g) => {
    g.turn = -1;
    g.scores = [0, 0];
    g.round = 1;
    rpsRound(g);
  },
  act: (g, p, data, _rnd, now) => {
    if (g.reveal || g.picked[p]) return 'You have already picked';
    if (!whole(data.m, 0, 2)) return BAD;
    g.secret.Moves[p] = data.m;
    g.picked[p] = true;
    if (!g.picked[0] || !g.picked[1]) return;
    g.reveal = true;
    g.moves = [...g.secret.Moves];
    const beat = (g.moves[0] - g.moves[1] + 3) % 3;
    if (beat === 1) g.scores[0]++;
    if (beat === 2) g.scores[1]++;
    g.msg = beat === 1 ? 'p0' : beat === 2 ? 'p1' : 'tie';
    g.secret.ShowEnd = now + RPS_REVEAL_MS;
  },
  moves: (_g, _p, rnd) => [{ m: rnd(3) }],
  wakeAt: (g) => (g.reveal ? g.secret.ShowEnd : 0),
  tick: (g) => {
    const winner = g.scores.indexOf(3);
    if (winner >= 0) return finish(g, [winner]);
    g.round++;
    g.msg = '';
    rpsRound(g);
  },
};

// ---- Quiz Rush ----

// The question, then the right answer first; the options are shuffled per game.
export const QUIZ = [
  ['What is the capital of India?', 'New Delhi', 'Mumbai', 'Kolkata', 'Chennai'],
  ['Which planet is known as the Red Planet?', 'Mars', 'Venus', 'Jupiter', 'Saturn'],
  ['How many players does a cricket team field?', '11', '9', '10', '12'],
  ["Who wrote India's national anthem?", 'Rabindranath Tagore', 'Bankim Chandra Chatterjee', 'Sarojini Naidu', 'Subramania Bharati'],
  ["Which is India's largest state by area?", 'Rajasthan', 'Madhya Pradesh', 'Maharashtra', 'Uttar Pradesh'],
  ['What is the national animal of India?', 'Tiger', 'Lion', 'Elephant', 'Leopard'],
  ['In which city is the Taj Mahal?', 'Agra', 'Jaipur', 'Delhi', 'Lucknow'],
  ['Which festival is called the festival of lights?', 'Diwali', 'Holi', 'Onam', 'Baisakhi'],
  ['Who was the first Prime Minister of India?', 'Jawaharlal Nehru', 'Sardar Patel', 'Lal Bahadur Shastri', 'Indira Gandhi'],
  ['What is the currency of Japan?', 'Yen', 'Won', 'Yuan', 'Baht'],
  ['Which gas do plants absorb from the air?', 'Carbon dioxide', 'Oxygen', 'Nitrogen', 'Hydrogen'],
  ['Who captained India to the 2011 Cricket World Cup?', 'MS Dhoni', 'Sourav Ganguly', 'Virat Kohli', 'Rahul Dravid'],
  ['Which Indian city is called the Pink City?', 'Jaipur', 'Udaipur', 'Jodhpur', 'Mysuru'],
  ['Which is the largest ocean?', 'Pacific', 'Atlantic', 'Indian', 'Arctic'],
  ['Which film has the line "Kitne aadmi the?"', 'Sholay', 'Deewaar', 'Don', 'Zanjeer'],
  ["What is ISRO's Mars orbiter mission called?", 'Mangalyaan', 'Chandrayaan', 'Gaganyaan', 'Aditya'],
  ['Which sport uses a shuttlecock?', 'Badminton', 'Tennis', 'Squash', 'Table tennis'],
  ['H2O is the chemical formula of what?', 'Water', 'Salt', 'Oxygen', 'Hydrogen peroxide'],
  ['Which state is famous for its backwaters?', 'Kerala', 'Goa', 'Punjab', 'Gujarat'],
  ['How many days are there in a leap year?', '366', '365', '364', '367'],
  ['Who is called the Missile Man of India?', 'A. P. J. Abdul Kalam', 'Vikram Sarabhai', 'Homi Bhabha', 'C. V. Raman'],
  ['What is the smallest prime number?', '2', '1', '3', '0'],
  ['Which is the highest mountain in the world?', 'Mount Everest', 'K2', 'Kangchenjunga', 'Nanda Devi'],
  ['Which city is the home of Bollywood?', 'Mumbai', 'Hyderabad', 'Chennai', 'Kolkata'],
  ['What is the national bird of India?', 'Peacock', 'Parrot', 'Sparrow', 'Eagle'],
  ['How many balls are bowled in one over?', '6', '5', '8', '4'],
  ['Who is called the God of Cricket?', 'Sachin Tendulkar', 'Kapil Dev', 'Sunil Gavaskar', 'Virat Kohli'],
  ['Which instrument did Ustad Zakir Hussain play?', 'Tabla', 'Sitar', 'Flute', 'Sarod'],
  ['Which is the longest river in India?', 'Ganga', 'Yamuna', 'Godavari', 'Narmada'],
  ['How many states does India have?', '28', '29', '27', '30'],
];

// Questions or words for a whole game: six, or, taken in turns, the same number
// for everyone.
const rounds = (g: State) => (g.turns ? g.n * Math.max(2, Math.ceil(6 / g.n)) : 6);

function askQuiz(g: State, i: number, rnd: Rnd, now: number) {
  const q = QUIZ[g.secret.Order[i]];
  const order = perm(4, rnd);
  g.q = q[0];
  g.opts = order.map((src) => q[1 + src]);
  g.secret.Correct = order.indexOf(0);
  g.num = i + 1;
  g.reveal = false;
  g.correct = -1;
  g.picks = [];
  g.answered = Array(g.n).fill(false);
  g.secret.Picks = Array(g.n).fill(-1);
  g.secret.End = now + QUIZ_ANSWER_MS;
  g.ends = g.secret.End;
}

function showQuiz(g: State, now: number) {
  g.reveal = true;
  g.correct = g.secret.Correct;
  g.picks = [...g.secret.Picks];
  g.secret.End = now + QUIZ_REVEAL_MS;
  g.ends = g.secret.End;
}

export const quiz: Rules = {
  start: (g, rnd, now) => {
    g.turn = g.turns ? 0 : -1;
    g.total = rounds(g);
    g.scores = Array(g.n).fill(0);
    g.secret = { Order: perm(QUIZ.length, rnd).slice(0, g.total) };
    if (!g.turns) return askQuiz(g, 0, rnd, now);
    // Taken in turns, nothing is shown until the first player says so.
    Object.assign(g, { waiting: true, q: '', opts: [], num: 0, reveal: false, correct: -1, picks: [], answered: Array(g.n).fill(false), ends: 0 });
  },
  act: (g, p, data, rnd, now) => {
    if (g.turns && data.ready) {
      if (g.waiting) g.waiting = false;
      else if (!g.reveal) return BAD;
      else if (g.num >= g.total) return finish(g, top(g.scores));
      else next(g);
      askQuiz(g, g.num, rnd, now);
      return;
    }
    if (g.answered[p]) return 'You have already answered';
    if (g.reveal) return 'Time is up for this question';
    if (g.waiting || !whole(data.a, 0, 3)) return BAD;
    g.secret.Picks[p] = data.a;
    g.answered[p] = true;
    if (data.a === g.secret.Correct) g.scores[p] += 10 + Math.max(0, Math.floor((g.secret.End - now) / 1000));
    if (g.turns || g.answered.every(Boolean)) showQuiz(g, now);
  },
  // When a computer player answers, and with what, is up to its level (bots.ts).
  moves: (g, p) => (g.reveal || g.answered[p] ? [] : [0, 1, 2, 3].map((a) => ({ a }))),
  wakeAt: (g) => (g.waiting || (g.turns && g.reveal) ? 0 : g.secret.End),
  tick: (g, rnd, now) => {
    if (!g.reveal) showQuiz(g, now);
    else if (g.num === g.total) finish(g, top(g.scores));
    else askQuiz(g, g.num, rnd, now);
  },
};

// ---- Word Scramble ----

export const WORDS = `MANGO CRICKET MONSOON BIRYANI PEACOCK RICKSHAW FESTIVAL MARKET TEMPLE
  VILLAGE MOBILE FRIEND DOCTOR TEACHER SCHOOL GARDEN WINDOW BOTTLE ORANGE PLANET SILVER GUITAR JUNGLE
  KITCHEN HOLIDAY STATION DIAMOND BLANKET CHUTNEY SAMOSA KURTA RUPEE TIGER RIVER MUSIC DANCE TRAIN
  MONKEY BRIDGE CANDLE POCKET SUMMER WINTER FARMER`.split(/\s+/);

function dealWord(g: State, i: number, rnd: Rnd, now: number) {
  const word = WORDS[g.secret.Order[i]];
  let letters = word;
  while (letters === word) letters = perm(word.length, rnd).map((at) => word[at]).join('');
  g.secret.Word = word;
  g.letters = letters;
  g.round = i + 1;
  g.reveal = false;
  g.answer = '';
  g.lastWin = -1;
  g.secret.End = now + WORD_ANSWER_MS;
  g.ends = g.secret.End;
}

function showWord(g: State, now: number) {
  g.reveal = true;
  g.answer = g.secret.Word;
  g.secret.End = now + WORD_REVEAL_MS;
  g.ends = g.secret.End;
}

export const scramble: Rules = {
  start: (g, rnd, now) => {
    g.turn = g.turns ? 0 : -1;
    g.total = rounds(g);
    g.scores = Array(g.n).fill(0);
    g.secret = { Order: perm(WORDS.length, rnd).slice(0, g.total) };
    if (!g.turns) return dealWord(g, 0, rnd, now);
    Object.assign(g, { waiting: true, letters: '', round: 0, reveal: false, answer: '', lastWin: -1, ends: 0 });
  },
  act: (g, p, data, rnd, now) => {
    if (g.turns && data.ready) {
      if (g.waiting) g.waiting = false;
      else if (!g.reveal) return BAD;
      else if (g.round >= g.total) return finish(g, top(g.scores));
      else next(g);
      dealWord(g, g.round, rnd, now);
      return;
    }
    if (g.reveal) return 'This word is already over';
    if (g.waiting) return BAD;
    // Checked before it is used as text: a move is whatever the player sends.
    const w = data.w ?? '';
    if (typeof w !== 'string') return BAD;
    if (w.trim().toUpperCase() !== g.secret.Word) return 'Not the word, try again';
    g.scores[p]++;
    g.lastWin = p;
    showWord(g, now);
  },
  // How long a computer player takes to see the word is up to its level (bots.ts).
  moves: (g) => (g.reveal ? [] : [{ w: g.secret.Word }]),
  wakeAt: (g) => (g.waiting || (g.turns && g.reveal) ? 0 : g.secret.End),
  tick: (g, rnd, now) => {
    if (!g.reveal) showWord(g, now);
    else if (g.round === g.total) finish(g, top(g.scores));
    else dealWord(g, g.round, rnd, now);
  },
};

// ---- Tambola (housie) ----

export const TAMBOLA_PRIZES: Record<string, number> = { early5: 10, top: 15, middle: 15, bottom: 15, full: 40 };

export const tambola: Rules = {
  start: (g, rnd, now) => {
    g.turn = -1;
    g.called = [];
    g.last = 0;
    g.scores = Array(g.n).fill(0);
    g.claims = Object.fromEntries(Object.keys(TAMBOLA_PRIZES).map((prize) => [prize, -1]));
    // 15 numbers each, in three rows of five.
    g.tickets = Array.from({ length: g.n }, () => {
      const t = perm(90, rnd).slice(0, 15).map((v) => v + 1);
      return [0, 5, 10].flatMap((at) => t.slice(at, at + 5).sort((a, b) => a - b));
    });
    g.secret = { Bag: perm(90, rnd), Next: now + TAMBOLA_GAP_MS };
    g.nextAt = g.secret.Next;
  },
  act: (g, p, data) => {
    const prize = data.claim;
    if (typeof prize !== 'string' || !Object.prototype.hasOwnProperty.call(TAMBOLA_PRIZES, prize)) return BAD;
    if (g.claims[prize] !== -1) return 'Someone already claimed that';
    const t: number[] = g.tickets[p];
    const hit = (from: number, to: number) => t.slice(from, to).filter((v) => g.called.includes(v)).length;
    const rows: Record<string, boolean> = {
      early5: hit(0, 15) >= 5,
      top: hit(0, 5) === 5,
      middle: hit(5, 10) === 5,
      bottom: hit(10, 15) === 5,
      full: hit(0, 15) === 15,
    };
    if (!rows[prize]) return 'Not yet, check your ticket';
    g.claims[prize] = p;
    g.scores[p] += TAMBOLA_PRIZES[prize];
    if (prize === 'full') finish(g, top(g.scores));
  },
  moves: () => Object.keys(TAMBOLA_PRIZES).map((claim) => ({ claim })),
  wakeAt: (g) => g.secret.Next,
  tick: (g, _rnd, now) => {
    if (!g.secret.Bag.length) return finish(g, top(g.scores));
    g.last = g.secret.Bag.shift() + 1;
    g.called.push(g.last);
    g.secret.Next = now + TAMBOLA_GAP_MS;
    g.nextAt = g.secret.Next;
  },
};
