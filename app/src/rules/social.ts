// The three games for getting to know someone. They are played together rather
// than against each other: nobody wins, so winners stays empty and `coop` tells
// the screen to show a shared result. They are played at online tables only.

import { BAD, finish, next, perm, type Rules, type State } from './shared';

// ---- Vibe Check: both pick one of two, secretly; see how often you match ----

const VIBE_QS = [
  ['A perfect evening is…', 'Out somewhere lively', 'In with a film and food'],
  ["On a free Sunday I'd rather", 'Sleep in till noon', 'Be out by sunrise'],
  ['Pick a trip', 'Mountains', 'Beach'],
  ['Chai or coffee?', 'Chai, always', 'Coffee, always'],
  ['Texting style', 'Reply in seconds', 'Reply in hours'],
  ['In an argument I', 'Talk it out right away', 'Need time to cool off'],
  ['Street food pick', 'Pani puri', 'Momos'],
  ["I'd rather get", 'A thoughtful gift', 'A whole day hanging out'],
  ['Plans should be', 'Made in advance', 'Made up on the spot'],
  ['Movie night', 'Comedy', 'Thriller'],
  ['My phone is usually', 'On silent', 'On loud'],
  ['Ideal weekend', 'Meet lots of people', 'One or two close ones'],
  ['I show friends I care by', 'Saying it', 'Doing things'],
  ['Late-night craving', 'Maggi', 'Ice cream'],
  ['A long drive needs', 'Loud music', 'Long conversations'],
  ["When I'm upset I want", 'Someone to listen', 'Someone to distract me'],
  ['Pets', 'Dog person', 'Cat person'],
  ['Rainy day', 'Go out and get wet', 'Blanket and a window'],
  ['Birthdays should be', 'A big party', 'Quiet and close'],
  ['Money is for', 'Saving up', 'Making memories'],
  ['Catching up', 'Coffee and a walk', 'Dinner somewhere nice'],
  ["I'm more of a", 'Morning person', 'Night owl'],
  ['Friends are coming over', 'Cook something', 'Order in'],
  ['Surprises', 'Love them', 'Tell me in advance'],
];

const VIBE_REVEAL_MS = 4000;

function askVibe(g: State) {
  const q = VIBE_QS[g.secret.Order[g.round]];
  g.round++;
  g.q = q[0];
  g.opts = [q[1], q[2]];
  g.reveal = false;
  g.same = false;
  g.picks = []; // shown only during the reveal
  g.picked = Array(g.n).fill(false);
  g.secret.Picks = Array(g.n).fill(0);
  g.secret.ShowEnd = 0;
}

export const vibe: Rules = {
  start: (g, rnd) => {
    g.turn = -1;
    g.coop = true;
    g.total = 8;
    g.round = 0;
    g.matches = 0;
    g.secret = { Order: perm(VIBE_QS.length, rnd).slice(0, g.total) };
    askVibe(g);
  },
  act: (g, p, data, _rnd, now) => {
    if (g.reveal || g.picked[p]) return 'You have already picked';
    if (data.pick !== 0 && data.pick !== 1) return BAD;
    g.secret.Picks[p] = data.pick;
    g.picked[p] = true;
    if (!g.picked.every(Boolean)) return;
    g.reveal = true;
    g.picks = g.secret.Picks.slice();
    g.same = g.picks.every((v: number) => v === g.picks[0]);
    if (g.same) g.matches++;
    g.secret.ShowEnd = now + VIBE_REVEAL_MS;
  },
  moves: (_g, _p, rnd) => [{ pick: rnd(2) }],
  wakeAt: (g) => (g.reveal ? g.secret.ShowEnd : 0),
  tick: (g) => {
    if (g.round >= g.total) finish(g);
    else askVibe(g);
  },
};

// ---- Truth or Dare: take turns; dares are things you can do on a call ----

const TRUTHS = [
  'What is a small thing that makes your whole day better?',
  'What were you like as a kid in school?',
  'What is the most spontaneous thing you have ever done?',
  'What is a song you secretly love?',
  'What is your most useless talent?',
  'Who knows you better than anyone else?',
  'What is a habit of yours that you find funny?',
  'What is the best compliment you have ever received?',
  'What did you want to be when you grew up?',
  'What is something you are proud of but rarely get to talk about?',
  'What is your go-to comfort food after a bad day?',
  'What is a fear you have that makes no sense?',
  'What is the last thing that made you laugh until it hurt?',
  'What do people usually get wrong about you?',
  'What is one thing on your bucket list?',
  'What is the kindest thing a stranger has done for you?',
  'What is a film or show you can watch again and again?',
  'What would your friends say is your best quality?',
];

const DARES = [
  'Sing the chorus of the last song you listened to.',
  'Do your best impression of a Bollywood villain.',
  'Describe your day so far as a cricket commentator.',
  'Talk in rhymes until your next turn.',
  'Say a tongue twister three times, fast.',
  'Tell a joke. If nobody laughs, tell another.',
  'Speak only in questions until your next turn.',
  'Give a 20-second speech on why samosas deserve an award.',
  'Do your best news-anchor voice and report what you had for lunch.',
  'Hum a song and let the others guess it.',
  'Invent a new word and explain what it means.',
  'Narrate the next 15 seconds of your life like a nature documentary.',
  'Describe yourself using only three film titles.',
  'Make up a two-line poem about the next player.',
  'Say the alphabet backwards as far as you can.',
  'Act like an auto driver bargaining over a fare.',
];

export const tod: Rules = {
  start: (g, rnd) => {
    g.coop = true;
    g.phase = 'choose'; // then 'do'
    g.kind = ''; // 'truth' or 'dare'
    g.prompt = '';
    g.round = 1;
    g.total = g.n * 3;
    g.done = Array(g.n).fill(0); // prompts each player completed
    g.secret = { Truths: perm(TRUTHS.length, rnd), Dares: perm(DARES.length, rnd) };
  },
  act: (g, p, data) => {
    if (g.phase === 'choose') {
      if (data.pick !== 'truth' && data.pick !== 'dare') return 'Pick truth or dare';
      const deck: number[] = data.pick === 'truth' ? g.secret.Truths : g.secret.Dares;
      g.prompt = (data.pick === 'truth' ? TRUTHS : DARES)[deck[0]];
      deck.push(deck.shift()!); // to the bottom
      g.kind = data.pick;
      g.phase = 'do';
      return;
    }
    if (data.done !== true && data.skip !== true) return BAD;
    if (data.done === true) g.done[p]++;
    g.phase = 'choose';
    g.kind = '';
    g.prompt = '';
    if (g.round >= g.total) return finish(g);
    g.round++;
    next(g);
  },
  moves: (g, _p, rnd) => (g.phase === 'choose' ? [{ pick: rnd(2) ? 'truth' : 'dare' }] : [{ done: true }]),
};

// ---- Deep Talk: question cards that go from light to personal ----

const TALK_CARDS = [
  [
    'What does a perfect lazy day look like for you?',
    'What is a food you could eat every single day?',
    'What is the best trip you have ever taken?',
    'What is something you are weirdly good at?',
    'What was the last thing you got really excited about?',
    'Which city would you live in for a year if you could?',
    'What is a small luxury you never regret spending on?',
    'What is your favourite way to spend an evening?',
  ],
  [
    'What is something you have changed your mind about recently?',
    'Who has shaped who you are the most?',
    'What does a good friendship look like to you?',
    'What is a memory you would love to relive?',
    'What are you working on in yourself right now?',
    'When do you feel most like yourself?',
    'What is a risk you are glad you took?',
    'What is something you wish people asked you about more?',
  ],
  [
    'What does a friend do that means a lot to you?',
    'What is something you find hard to ask for?',
    'What does home mean to you?',
    'What is a dream you have not told many people?',
    'What do you hope the next five years bring?',
    'What have you learned about yourself from an old friendship?',
    'What is one thing you would like us to do together?',
    'What made you smile during this conversation?',
  ],
];

function draw(g: State) {
  g.card = g.secret.Deck[g.round];
  g.level = Math.floor(g.round / 4) + 1; // 1 light, 2 deeper, 3 closest
  g.round++;
}

export const talk: Rules = {
  start: (g, rnd) => {
    g.coop = true;
    g.total = 12;
    g.round = 0;
    g.secret = { Deck: TALK_CARDS.flatMap((level) => perm(level.length, rnd).slice(0, 4).map((i) => level[i])) };
    draw(g);
  },
  act: (g, _p, data) => {
    if (data.next !== true) return BAD;
    if (g.round >= g.total) return finish(g);
    draw(g);
    next(g);
  },
  moves: () => [{ next: true }],
};
