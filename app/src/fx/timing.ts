// How long moves take to play out, in milliseconds. The pictures and the sounds
// both go by these.
export const T = {
  tumble: 700, // a die, from thrown to still
  hop: 130, // a token, one square
  jump: 520, // up a ladder or down a snake
  fall: (row: number) => 130 + row * 50, // a Connect Four disc to its row, 0 the top one
  stroke: 260, // a mark drawn in chalk
  strike: 340, // the winning row struck through, as long as it sounds
  flip: 240, // a card or a disc turning over
  rope: 320, // a line pulled from one dot to the next, before it settles
  hands: 660, // three shakes before Rock Paper Scissors shows
};
