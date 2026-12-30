import { Text } from './text';
import { Sheet, SheetClose, ui } from './ui';

// How each game is played, for when someone wants to know without leaving it.
// The rules themselves are in rules/: change these lines with them.
const HOW: Record<string, string[]> = {
  vibe: ['You both pick one of two. Picks stay hidden until you have both chosen.', 'Eight questions. Nobody wins: talk about where you differ.'],
  talk: ['The player named on the card answers first, then everyone else.', 'That player then turns the next card. Twelve cards, from light to personal.'],
  tod: ['On your turn, pick truth or dare.', 'Tap Done when you have finished, or Skip. Everyone gets three turns.'],
  ludo: [
    'Roll a 6 to bring a token out. A 6 you can use rolls again.',
    'Land on another player’s token to send it back and roll again. Starred and coloured start squares are safe.',
    'Get both tokens home with the exact number. Reaching home gives another roll.',
  ],
  snakes: ['Be first to land on 100 with the exact number.', 'Ladders take you up, snakes take you down. A 6 rolls again.'],
  tambola: [
    'Numbers are called one by one and light up on your ticket.',
    'Tap a prize as soon as you have it: whoever taps first gets it.',
    'Early five is any five numbers. Full house ends the game, and most points wins.',
  ],
  quiz: ['Pick an answer before the bar runs out. Your first tap counts.', 'The faster a right answer, the more it scores.'],
  // Also true with one phone passed round, where a word is one player's alone.
  scramble: ['Type the word the letters make.', 'A right answer in time scores a point. When all play at once, only the first counts. Wrong guesses cost nothing.'],
  tictactoe: ['Take turns. Three of yours in a line wins: across, down or diagonal.'],
  connect4: ['Tap a column to drop your disc.', 'Four of yours in a line wins: across, down or diagonal.'],
  reversi: [
    'Trap the other colour between two of your discs to turn it to yours.',
    'Dots show where you can play. With no move, your turn is skipped.',
    'Most discs at the end wins.',
  ],
  dots: ['Drag a rope from one dot to the next, or tap between them, to draw a line.', 'Close a box to claim it and go again. Most boxes wins.'],
  memory: ['Turn two cards. A pair is yours and you go again.', 'If they differ they turn back. Most pairs wins.'],
  rps: ['Both pick in secret. Rock beats scissors, scissors beats paper, paper beats rock.', 'First to three rounds wins.'],
};

type Props = {
  game?: { id: string; name: string };
  visible: boolean;
  onClose: () => void;
};

export function HowTo({ game, visible, onClose }: Props) {
  return (
    <Sheet visible={visible && !!game} onClose={onClose}>
      {!!game && (
        <>
          <Text style={ui.h1}>{game.name}</Text>
          {(HOW[game.id] ?? []).map((line) => (
            <Text key={line} style={ui.body}>
              {line}
            </Text>
          ))}
          <SheetClose onPress={onClose} />
        </>
      )}
    </Sheet>
  );
}
