# UI pattern checklist

The improvement loop works through this list from top to bottom. For each
pattern: audit every screen against it, fix what fails, then set its status
and note what was done. One pattern per iteration.

Sources: Nielsen's 10 usability heuristics (NN/g), Material Design 3, Apple
Human Interface Guidelines, WCAG 2.2, and the "Laws of UX" collection. Written
from memory of those guides, not re-read for this file; check the source when
a number matters.

Status: `todo` not audited yet · `done` audited and fixed · `ok` audited, nothing to fix.

| # | Pattern | Rule of thumb | Source | Status | Notes |
|---|---------|---------------|--------|--------|-------|
| 1 | Text contrast | Body text 4.5:1 against its background, large text and icons 3:1 | WCAG 2.2 AA | done | Measured every text colour on every surface. Only `mute` failed (4.1 on cards, 3.6 on raised cards); lightened to #9C93BA (6.0 / 5.2). Smallest text raised from 10 to 11px. Not measured: coloured text on tinted pills. |
| 2 | Touch targets | Every tappable thing at least 48x48dp, 8dp apart | Material, HIG (44pt) | done | Measured every control on the five tabs and the table screen. Raised: buttons 44→48, small buttons 36→40 (+6 hit slop), back 40→44, hang-up 30→40, reactions 36→44, code pill 36→44, tab bar min height 52. Left: small buttons are 40 tall and rely on hit slop. Not measured: controls inside the games, sheets. |
| 3 | Truncated text | Names and titles should not be cut where space allows; wrap or shrink before "…" | HIG | done | Table title now fits (code pill lost its CODE label); member names 60→76 wide, friend names on Home 76→88. Long usernames can still be cut in those two places. |
| 4 | Labels for icon-only buttons | Every icon-only control has an accessibility label | WCAG, HIG | done | Added labels to the code pill, chat pill, reactions, show-password, player cards and friend rows; buttons announce their label. Not checked with a screen reader. |
| 5 | System status: loading | Show a skeleton or spinner while data loads, never an empty state that flips | Nielsen 1 | done | Friends and Tables show a spinner until the first fetch returns instead of the empty state. Me (leaderboard) not changed. |
| 6 | System status: connection | Say clearly when offline or reconnecting, and disable what cannot work | Nielsen 1 | done | Before: a thin strip in the lobby that flashed at every start, tiny red text at a table, and moves, chat and Start silently dropped while offline. Now one strip on every screen (appears after 1.2s, with a spinner; "Back online" for 2s after), and the game area, Send, Start and Change game are disabled offline. "Back online" not observed in the browser; the Friends and Tables lists do not say they may be stale. |
| 7 | Press feedback | Every control reacts within 100ms: pressed state, and haptics on phones | Material, HIG | done | Shared `Tap` in ui.tsx gives every control a pressed state; Android haptic tick. No haptics on iOS or web yet |
| 8 | Confirm destructive actions | Ask before anything that loses data or a session; prefer undo where possible | Nielsen 5 | done | Log out now asks first. Remove friend, block and leaving mid-game already asked. |
| 9 | Form design | Visible labels, right keyboard, inline errors next to the field, submit disabled until valid | Nielsen 9, Material | done | Auth: labels, hints, per-field errors, disabled until valid, Return goes to next field, autofill hints. Add friend: inline error. Table code join errors still arrive as a toast |
| 10 | Type scale | At most 5 or 6 text sizes, used consistently by role | Material | done | 23 sizes cut to 6: 11/13/15/17/22/32. Inputs 16. Game pieces sized as pictures. Scale noted in ui.tsx |
| 11 | Spacing grid | Spacing from one 4/8dp scale; same padding for the same kind of card | Material | done | 20 values cut to 9: 2/4/6/8/12/16/20/24/32. Cards pad 16. Scale noted in ui.tsx |
| 12 | One primary action | One filled button per screen or sheet; the rest quieter | Von Restorff effect | done | All tabs and sheets have one filled button, except friend requests where each row keeps a filled Accept. Friends list Join/Invite made quiet |
| 13 | Thumb zone | Main actions reachable in the lower half; nothing important only in a top corner | Fitts's law | done | Add friend moved from the top right to a full-width button above the tab bar. Other main actions were already in the lower half or in sheets |
| 14 | Fewer choices | Group and limit options shown at once; pre-select a sensible default | Hick's law | done | Table game picker split into the same two groups as the Games tab; a default game is pre-selected. Sheets offer 2 to 4 options each |
| 15 | First-run guidance | A new user learns what the app is for and what to do first, in under 3 screens | Nielsen 10 | done | One welcome sheet on first open of Home: purpose plus three steps, shown once per account per device |
| 16 | Empty states | Every empty list says why it is empty and offers the next step | Material | done | Friends, top players and chat were fine. Tables and Blocked players got a reason and a next step |
| 17 | Motion | Screen and tab changes animate 150-300ms; motion explains where things came from | Material | done | Tab content fades and rises in over 180ms. Sheets slide. Entering and leaving a table still cuts |
| 18 | Pull to refresh | Lists that can go stale refresh on pull | Platform convention (Jakob's law) | done | Pulling down on a lobby tab reads it again, with a message if the server cannot be reached (phones; a browser's own pull reloads the page). The boards on Me were read once per visit to the lobby: they are read again on opening Me too. Sheets load when opened and tables are live. Tried on an iPhone 17e simulator, not on Android |
| 19 | Peak and end | Make the best moment and the last moment feel good | Peak-end rule | done | The end of a game says what happened: the winning line is marked on Tic-Tac-Toe and Connect Four and board games hold the card 1.5 s so the last move is seen; a win or a shared game gets one icon pop (none with reduce motion); "that was fun" cards give a result (Vibe matches, Talk cards, Truth or Dare counts); the card names a new level, a new streak day, a friend streak, a finished mission or a new friend; an online or computer table keeps Next game below the card; a stopped game says why, and leaving says who you played with. Checked on the web, including 360×640; not on Android or iOS. Left: Tambola prize moments, Quiz scores showing early, unnamed Ludo and Snakes events, a list of shared Vibe picks, moments on Home (request accepted while away, getting started done, first three friends, level up), an invited friend arriving, shop purchases; toasts and the card are not read out by screen readers |
| 20 | Progress | Show how far along a game or flow is | Goal-gradient effect | todo | |
| 21 | Platform conventions | Back gesture/button, safe areas, keyboard never covers the field | Jakob's law, HIG | todo | Android back button and keyboard unverified |
| 22 | Consistency | Same radius, border, elevation and icon size for the same kind of element | Nielsen 4 | todo | |
| 23 | Plain language | Short, concrete labels; errors say what happened and what to do | Nielsen 2, 9 | todo | |
| 24 | Recognition over recall | Show recent and likely choices instead of making people remember | Nielsen 6 | todo | No "play again with…" or recent players |
| 25 | Notifications in the app | Things that need attention are badged where the user will look | Nielsen 1 | todo | |
