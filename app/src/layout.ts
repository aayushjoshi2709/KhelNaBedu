import { useWindowDimensions } from 'react-native';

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
