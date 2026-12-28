// Design tokens. One family: violet is the brand, the cover colours are its
// cool neighbours, and yellow is the single warm colour, kept for the main
// action on a screen and for what was earned (XP, coins, ticks); violet marks
// selection, links and "yours"; green means voice or success.
//
// Why it is used this way (sources in docs/ENGAGEMENT.md):
//  - what draws the eye first is contrast with the surroundings, more than
//    any one hue, so the warm colour is kept rare;
//  - brightness lifts mood and saturation raises excitement, so the fullest,
//    brightest colour is saved for covers and for the moment of a win;
//  - on a dark page pure, fully saturated colours shimmer, so text and small
//    marks use the lighter tints (FACE, violet) and not the cover colours.
export const C = {
  bg: '#130F1E',
  card: '#1D1830', // surface 1
  cardHi: '#292144', // surface 2
  hi: '#382D5C', // pressed, selected
  edge: '#0A0713', // darker bottom edge that lifts a card off the page
  line: '#342B55',
  lineHi: '#4C4078',
  text: '#FAF6FF',
  dim: '#B9B0D8',
  mute: '#9C93BA',
  accent: '#FFC83D',
  accentEdge: '#D49A14',
  onAccent: '#2A1A00',
  violet: '#B18CFF',
  violetTint: '#B18CFF2E',
  good: '#22D39A',
  goodTint: '#22D39A2E',
  bad: '#FF4D5E',
  badTint: '#FF4D5E2E',
  info: '#4CC9F0',
};

// Player colours by seat, used inside a game where pieces must be told apart: red, green, yellow, blue, then extras.
export const SEAT = ['#FF5C7A', '#22D39A', '#FFD166', '#4CC9F0', '#B388FF', '#FF9F1C', '#9BD16F', '#F78FB3'];
// A shape for each of the first four seats, so that pieces can be told apart
// without relying on colour (red and green look alike to some players).
export const SEAT_MARK = ['circle', 'triangle', 'square', 'rhombus'] as const;

// Game cover colours: full, saturated fills so each game reads as its own
// tile, the way game apps show cover art. White text passes 4.5:1 on all.
// Six hues that sit next to each other round the wheel (rose to green), so
// no two clash and none fights the yellow button.
export const ART = ['#6C47FF', '#2B6FE3', '#0C7E8F', '#0B8259', '#B5379A', '#D23A66'];
export const ON_ART = '#FFFFFF';
// Full white: anything fainter falls under 4.5:1 contrast on some covers.
export const ON_ART_DIM = '#FFFFFF';
export const ART_LINE = 'rgba(255,255,255,0.24)';

// Light tints of the cover colours, for people's pictures outside a game.
export const FACE = ['#A792FF', '#7FAEFF', '#6FD0DD', '#6FD6AE', '#E58AD0', '#F58BA8'];

// A person keeps one colour wherever they are listed outside a game.
// Avatar frames from the shop, by the ids the server sells (shop.go).
export const FRAMES: Record<string, { ring: string; outer?: string }> = {
  violet: { ring: '#B18CFF' },
  sky: { ring: FACE[1] },
  mint: { ring: FACE[3] },
  berry: { ring: FACE[4] },
  gold: { ring: '#FFC83D' },
  double: { ring: '#FFC83D', outer: '#FFC83D' },
};

export const colorOf = (id: number) => FACE[Math.abs(id) % FACE.length];

export const MAX_W = 480;
