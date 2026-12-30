import { useEffect, useRef, useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent } from 'react-native';

// One place that decides how the app lays itself out for the window it is in.
//   phone   under 640 wide: one column, tabs along the bottom
//   tablet  640 to 959: a wider column, three cards across, tabs at the bottom
//   desktop 960 and up: tabs move to a rail on the left, four cards across
export const RAIL_W = 216;

export function useLayout() {
  const { width, height } = useWindowDimensions();
  const wide = width >= 960;
  const mid = width >= 640;
  const room = wide ? width - RAIL_W : width; // what is left beside the rail
  const pageW = Math.min(room, wide ? 960 : mid ? 720 : 480); // widest a page of cards goes
  const readW = Math.min(room, mid ? 640 : 480); // widest a page of rows and text goes
  const cols = wide ? 4 : mid ? 3 : 2;
  const gap = 12;
  const cardW = Math.floor((pageW - 32 - gap * (cols - 1)) / cols); // a card in the games grid
  return { width, height, wide, mid, pageW, readW, cols, gap, cardW };
}

export const MIN_BOARD = 240; // smaller than this, a table scrolls instead
export const MAX_BOARD = 520; // no board is drawn bigger

// The side of the board on a table that scrolls. It gives up as much as the
// table would have to scroll by, so the whole game (its scores, the board, the
// line under it) is on screen, whatever the phone's edges and the bars round
// the table take. A board is as tall as it is wide, or nearly, and the rest of
// a game's view is not, so a measure or two settles it.
// It grows again only when the space on screen changes, not when a line of text
// goes: else the board would move with every turn.
// `start` is the guess before anything is measured. `hold` keeps what there is
// while something is only passing through: a keyboard, the end card.
export function useFitBoard(start: number, max: number, hold: boolean) {
  const cap = Math.min(max, MAX_BOARD);
  const [side, setSide] = useState(start);
  const now = useRef({ side, cap, hold });
  now.current = { side: Math.min(side, cap), cap, hold };
  const space = useRef(0); // the height on screen
  const used = useRef(0); // the height of what is in it
  const grow = useRef(false); // may the next fit make the board bigger
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const fit = () => {
    const mayGrow = grow.current;
    grow.current = false;
    const { side, cap, hold } = now.current;
    if (hold || !space.current || !used.current) return;
    const spare = Math.floor(space.current - used.current);
    if (spare < 0 || (mayGrow && spare > 0)) setSide(Math.max(MIN_BOARD, Math.min(cap, side + spare)));
  };
  // A moment later, so that both measures are of the same screen: a phone
  // reports the height it has before the height of what is drawn in it.
  const soon = (mayGrow: boolean, ms = 50) => {
    grow.current ||= mayGrow;
    clearTimeout(timer.current);
    timer.current = setTimeout(fit, ms);
  };
  useEffect(() => {
    if (!hold) soon(true, 200);
    return () => clearTimeout(timer.current);
  }, [hold, cap]);
  return {
    side: now.current.side,
    onLayout: (e: LayoutChangeEvent) => {
      space.current = e.nativeEvent.layout.height;
      soon(true);
    },
    onContentSizeChange: (_: number, height: number) => {
      used.current = height;
      soon(false);
    },
  };
}
