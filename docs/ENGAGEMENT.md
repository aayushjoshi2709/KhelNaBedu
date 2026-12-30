# Engagement design

How the app gives people a reason to come back, and where each idea comes
from. Written from what is known of the books below, not from a fresh
reading of them.

## The models

| Source | Idea | What it means here |
|---|---|---|
| Nir Eyal, *Hooked* | A habit is a loop: trigger, action, variable reward, investment | Each visit must end with the user having put something in that makes the next visit better |
| BJ Fogg, *Tiny Habits* | Behaviour happens when motivation, ability and a prompt meet | Make the action one tap; put the prompt where the user already looks |
| Skinner, variable-ratio schedules | Rewards that vary hold attention longer than fixed ones | Some of the reward after a game is not predictable |
| Kivetz, goal-gradient effect | People speed up as they near a goal | Always show how close the next level is |
| Kahneman, peak-end rule | A session is remembered by its best moment and its end | The end of a game shows what was earned |
| Cialdini, *Influence* | Reciprocity and social proof | Invites and friend activity are the strongest prompts |
| Duhigg, *The Power of Habit* | Cue, routine, reward | One fixed daily cue: the streak |

## The loop

1. **Trigger.** Outside the app: a friend's invite, later a push message
   ("Priya is online", "your streak ends tonight"). Inside the app: the
   streak line on Home says whether today's game is still owed.
2. **Action.** One tap: "Find someone to play with", "Play again", or
   accepting an invite. Nothing to set up first.
3. **Variable reward.** Three kinds, as *Hooked* names them:
   - of the tribe: who you get matched with, what they say on voice;
   - of the hunt: XP after every game, with a lucky bonus about one game
     in four;
   - of the self: levels, wins, a longer streak.
4. **Investment.** Friends added, streak length, level. Each should make
   the next session better; none is there to make leaving cost more.

## Rules for XP and streaks

| Event | XP |
|---|---|
| Finished a game | 10 |
| Won it | +10 |
| A friend was at the table | +5 |
| First game of the day | +5 per streak day, up to 7 days |
| Lucky bonus, about 1 game in 4 | +5 to +25 |

- Level n starts at 50 × (n − 1)² XP: 0, 50, 200, 450, 800 …
- The streak counts days in a row with at least one finished game. Days
  are Indian time. Missing a day resets it to 1 on the next game.
- A game counts only if a person took part in it: made a move, or touched
  the table while it ran. A table left open earns nothing, counts towards no
  step, mission or streak, and an online table then waits for someone to
  press `Next game` or for someone new to sit down. It is not offered to
  people looking for a game meanwhile: they get a livelier table.

## Limits kept on purpose

- No fake scarcity, no countdown that punishes, no rewards for inviting
  people who did not ask. A streak ending is said once, plainly.
- Rewards are tied to playing with people, which is what the app is for,
  not to opening the app or watching ads.
- No full-screen ad follows a game that did not count for the player, or a
  finished game seen again on coming back to its table.
- A pop-up that arrives by itself (a friend's invite) waits until no other
  pop-up or ad is in front, so it interrupts nothing and is not lost.

## Build order

1. XP, levels, daily streak (this file's rules). **Built.**
2. Play again with the same person; recent players on Home. **Built.**
3. Friend streaks (days played together). **Built.**
4. Daily missions. **Built.**
5. Push messages. **Built**, waiting on credentials to be tried for real.
   - Built: phones register an Expo push token (`POST /api/push/register`,
     `/api/push/unregister`); the server pushes for a friend request, a request
     accepted, and a friend's invite when the player is not in the app. The
     same person can cause the same kind of push once in ten minutes (for an
     invite, two minutes once the last one has been seen in the app), and an
     invite push not delivered in ten minutes is dropped. Only people the
     player knows cause a push: no "come back" nags.
   - Built in the app: `expo-notifications`, a Notifications switch on Me, a
     nudge on Friends once the player has a friend, registration of the phone
     with the server, opening Friends from a tapped push, unregistering on
     log out. Nothing is asked at launch.
   - Built for the web app too: the browser's own push service, with no other
     account (`server/internal/api/webpush.go`, `app/src/push.ts`,
     `app/public/sw.js`). On an iPhone it works once the site is added to the
     Home Screen.
   - Not verified: a real push to a phone app end to end. That needs the
     credentials below.
   - Invite also shows for a friend who is away but has a phone to notify.
     The invite waits ten minutes for them to open the app, so tapping the
     push leads to the table without the push naming it.
   - Credentials still needed from the owner: an Expo account and project id,
     a Firebase project's FCM key for Android, an Apple push key (paid Apple
     developer account) for iOS.
6. Coins and cosmetics. **Built** (coins from every game, avatar frames in a shop on Me; stickers in table chat).
7. Weekly friends leaderboard. **Built.** Ranks by games played, not wins, so
   showing up is what counts; starts again every Monday (goal gradient: the
   gap to the friend above is always small and fresh).


## What the wider reading adds (27 December 2026)

Six web searches, about sixty results, read as search summaries and not as
full articles. Most are practitioner and vendor posts, so they are opinion
with a few numbers, not proof. Company blogs (Duolingo) and the two papers
are the firmer ones.

| Finding | Source | What it means here | Status |
|---|---|---|---|
| Early friends predict staying: Facebook aimed at 7 friends in 10 days; a walkie-talkie app tripled 30-day retention by getting 3 friends in 3 days; a study of a fitness network saw 17% better one-year retention after a first connection | a16z, Amplitude, Mode, arXiv 1612.03053 | Home shows "Your first 3 friends" with progress until there are three | Built |
| A loop should finish in one short sitting and lead straight to another | Game Developer, GDevelop, GameAnalytics | `Next game` button on the end card; starts at once when everyone asks | Built |
| Feedback should make a reward felt, but too much hides what matters | arXiv 2011.09201, NN/g, UXmatters | On the end card a win or a shared game gets one icon pop, then the XP pill pops and the level bar fills; nothing else moves, and with reduce motion on both just appear | Built |
| A streak freeze keeps people who miss a day; a shared streak with a friend is a stronger reason than a solo one | Duolingo blog (streak, friend streak) | Friend streaks exist; a streak freeze costs 100 coins, covers one missed day, two held at most | Built |
| The first seven days decide most of it | Lenny's Newsletter interview with Duolingo | `Getting started`: four one-time steps that lead a new player to a first friend (first game 10 XP, play with another person 15, add a friend 15, play with a friend 25). Meeting someone counts even if a computer player also sat there. `Add a friend` counts only once the other person accepts, and then pays both, so sending requests to strangers earns nothing. One card on Home names the next step, and its pop-up has one button that does it. No deadline and nothing is lost by waiting. Daily missions and the first-3-friends row appear once the four are done | Built |
| Rewards alone wear off; autonomy and purpose last | OneSignal | Keep the weight on friends and choice of game, not on bigger prizes | Rule |
| Fairness test: would this still feel fair if the player saw exactly how it works? | Moburst | Applied to every item above; coins, lucky bonus and streak rules are all shown to the player | Rule |
| Attention-capturing dark patterns are linked to worse wellbeing | arXiv 2303.00476, 2104.03010 | No fake scarcity, guilt messages or exits made hard | Rule |


## Further ideas from the models above

| Idea | Source | What it means here | Status |
|---|---|---|---|
| At a table that is a player short, asking a friend should take one tap | Fogg: when someone already wants to play, take steps out; *Hooked*: the invite is the trigger that brings the friend back | `Invite a friend` at a table lists the friends who can be asked now (online ones to invite, away ones with a phone to notify to ring). Sharing the code stays for everyone else | Built: the list opens from the table's `Invite a friend` button and `+` tile when someone can be asked, names a friend who is online in the line under the game, and keeps the asker's seat for an away friend |
| An invite must reach a friend who has just left the app | Eyal, *Hooked*: the external trigger (above); code reading: a phone app in the background stays connected for up to a minute or more, so the invite goes down a socket nobody is looking at and no push is sent | The phone app says when it goes to the background and when it comes back. While it is away an invite is pushed to the phone as well, and a player who is not waiting at a table no longer shows as online. A hidden player is answered for as before | Built: friends still get an Invite button for someone whose app is in the background, with or without notifications. Tried on an iPhone simulator, not on Android, and no real push end to end |
| Asking a friend who is away to come should not need a table first | Asked for by the owner; Eyal, *Hooked* (the external trigger); Fogg (take the steps out) | `Ring` on a friend who is away and has notifications on: one tap sends "<name> is ringing you", with no table to wait at. `Play together` asks the caller to the player's own private table if they are at one, and otherwise joins the caller's table or opens one. Friends only, once in five minutes, follows the Invites switch and quiet hours, and the words carry no guilt | Built: tried from the web to an Android emulator, real push included, and the pop-up on an iOS simulator. Since 30 December 2026 every friend has one button, `Invite` when online and `Ring` when away, at a table too, and ringing from a table of your own keeps it for you while they come |
| A friend who asked and got no answer is not forgotten | Cialdini (reciprocity) and Eyal, *Hooked* (the external trigger), above; Aknin and Sandstrom 2024: people would far rather be contacted than make contact, so a friend who did reach out is the easiest one to answer | For a day after a ring or invite that was not answered, Home's main card and the friends list name that friend first, with `Asked you to play` and the one button that fits (`Invite to play`, `Join them` or `Ring them`). It goes once the player asks them back, the two are at a table together and both looking, the player says `Not now` (on the pop-up or in the friend's menu), or a day passes. A friend in a game that cannot be joined is passed over until they are free. Joining the table of someone who rang and has stepped away tells them, as `Play together` does. No push for the ask itself, no dot, and never "you missed" | Built (30 December 2026): tried from the web and an iPhone simulator, not on Android |
| Friends who agree a time to play are likelier to play again | The research report, change 7 (`reports/Friendship game app engagement evidence.md`): Sheeran et al. 2024, if-then plans help modestly and less when people invent the cue; Beshears et al. 2021, a fixed daily window reduced visits; Stawarz et al. 2015, reminders can keep a habit from forming; Hall 2019, friendship follows time together. Eyal, *Hooked*: investment sets up the next trigger | Was `Game night`: two friends agreed a time and each was told when it came | Removed on 30 December 2026: the owner does not want `Plan a game`. It was built once (see ITERATIONS 90); do not build it again |
| The games two people have played together are theirs to see, a number that only goes up | The research report, change 8 (`reports/Friendship game app engagement evidence.md`): count games together that never reset; Silverman and Barasch 2023, a broken streak does more harm than a missed day; Frommel and Mandryk 2022, streaks that do not reset; Hall 2019 and Mason and Clauset 2013, friendship follows time together and friends play long runs. Eyal, *Hooked*: investment | Each pair's finished games are counted and shown to the two of them: on the friend's menu, on Home's card and at the end of a game. Nothing resets it and staying away takes nothing from it. The streak is left as it is | Built (30 December 2026): tried from the web and an iPhone simulator, not on Android |

## Colour, mood and attention (27 December 2026)

Five web searches, read as search summaries. The papers are the firm part;
the blog posts on button colours and game palettes are opinion.

| Finding | Source | What it means here | Status |
|---|---|---|---|
| Brightness is the strongest predictor of pleasure and saturation of arousal; hue matters less, and many older "red does X" claims did not control for either | Valdez and Mehrabian 1994; Wilms and Oberfeld 2018; Jonauskaite et al. 2024 review | The fullest, brightest colour goes to game covers and to the moment of a win: the top of the end-of-game card turns brand violet with white text when you win, and stays dark when you lose | Built |
| The eye goes first to what contrasts with its surroundings; "which button colour converts best" tests mostly measured contrast | CXL (a practitioner blog, so opinion) | Yellow stays the only warm colour and is kept for the main button and for things earned. The `Remove ads` link, on every screen, was yellow too and is now violet | Built |
| Colour on its own did not change how players felt in a mobile game: hue and saturation had no significant effect on valence, arousal or dominance | Kallabis et al. 2024, arXiv 2402.19064, read in full; 21 players, so a small study | Do not expect a palette change to lift mood. Colour is used here to show what matters on a screen, not to make people feel something | Rule |
| Fully saturated colours shimmer on dark backgrounds; text needs 4.5:1 contrast, large text 3:1 | Smashing Magazine, WCAG | Measured: secondary text 5.9:1 to 7.4:1 on the app's surfaces, white on covers 4.6:1 and up (the fainter white once used for descriptions was 3.9 to 4.4 and is gone), the yellow button's label 10.9:1 | Checked |
| A badge that is always on stops being seen | Braze, UX Collective; PMC9246170 shows badges do draw taps | Dots appear only when something waits for your answer (a friend request); a stranger's open table lights nothing | Rule |

Correction: the first version of this table cited arXiv 2402.19064 as a
review showing that warm hues get the first look. That came from a search
summary and was wrong. Read in full, the paper is the small game study in the
row above, and it says nothing about attention. The claim about warm hues has
been removed until a source that was actually read supports it.

Not done, and why: there is no good evidence that a particular hue makes an
app more used, so no hues were added or swapped. A lighter page background
would follow from the brightness finding, but it changes the look the user
approved, so it is left as a question for them.


## What the research adds (28 December 2026)

Full report, with links and how deeply each source was read:
`reports/Friendship game app engagement evidence.md`. It rests on 417 source
readings, 136 of them in full. No study read tests a rematch button, a friend
prompt or a shared streak, and none covers casual games in India, so the
design rows are bets to measure. The safety and policy rows are facts about
the code and the rules.

| Finding | Source | What it means here | Status |
|---|---|---|---|
| Friendship comes from playing again with the same people; friends play far longer runs together than strangers | Hall 2019; Mason and Clauset 2013 | The number to watch is pairs who play again within a week, not games a day. `deploy/pairs.sql` counts it, week by week, split by whether the two were already friends | Built: each game two people finish is counted for that pair and day (`pair_days`, kept 180 days, gone with either account). Counted as rewards are: everyone seated, once any one of them played. A pair's day turns over at 4 a.m., so one night is one visit. No screen shows it |
| A friend's table that strangers can see is not private | Code reading, confirmed | Only online tables are listed. A friend's table is reached by its code or an invite | Built |
| Unwanted requests are a common complaint; most women never report | Sambasivan et al. 2019; Vashistha et al. 2019 | Block and report on friend requests, friends, recent players and at the table. A declined request stays declined: asking again reaches nobody until the one who declined adds them | Built |
| A full-screen ad over a starting game breaks Google Play's ad policy | Play ads policy | The table holds its next game while anyone there has an ad open (45 s at most, once a game) | Built |
| Ad content should be limited when ages are unknown | AdMob | Ads are capped at the "Teen" rating, which leaves out gambling and adult ads | Built |
| Small text needs 4.5:1; colour must not be the only cue | WCAG | Full white on covers; a shape for each seat on Ludo and Snakes and ladders, with a key | Built |
| Who has paid is nobody else's business | Code reading | The public leaderboard no longer says which players are ad-free | Built |
| Notification controls; some people limit use to avoid appearing online | Cobb et al. 2020; Pielot et al. 2018 | A switch per kind, quiet hours, "appear offline", ask for permission after the first friend | Built: Me → Notifications & privacy has Appear offline and, on a phone with notifications on, Invites to play, Friend requests and Quiet at night (11 pm to 8 am by the clock of the phone that gets the pushes; an invite sent then waits in the app without buzzing, so that nobody learns the time there from a refusal). Permission is asked from Friends once there is a friend, never at launch. Someone appearing offline looks offline to friends, and an invite to them is answered as for anyone offline. Their games still count on the weekly board, and the switch says so |
| A friend's invite from outside the app is the loop's trigger, and no button sends it | Eyal, *Hooked* (above); code reading | Built: Invite shows for a friend who is away but has a phone to notify (friends list, friend menu, Play again, the game sheet). Opening the app within ten minutes, from the notification or otherwise, shows who wants to play with one button, `Join them`; if nobody is waiting there any more it says so. The one inviting keeps their seat for three minutes if their phone goes quiet. It works the same when the one inviting appears offline |
| Both stores require in-app account deletion | Google Play, Apple | Delete my account, on Me and on the web | Built, reviewed, and tried on web, iPhone and Android. The Apple paths are untried: there is no Apple team key yet |
| Privacy policy, terms, community rules, a safety contact and a grievance officer are required | Play UGC and User Data policies; Apple 5.1.1(i); IT Rules 3(1)(a), 3(2)(a) | Text and a named person from the owner, with a lawyer | Owner |
| Reports are stored but nobody is told | Code reading | Needs an address or channel to send them to | Owner |
| Personal data must travel encrypted; the site also answers over plain HTTP, sign-in included | Play User Data policy; `deploy/k8s/ingress.yaml` | Redirect HTTP to HTTPS, after checking that no app build points at the plain address | Owner |
| An account made with Apple has no way to be deleted on the web | Play account deletion requirements | A request email on the deletion page with an admin command to act on it (there is none; deleting a row by hand keeps no record), or Sign in with Apple on the web | Owner |
| Apple expects its access to be withdrawn on any deletion; only an iPhone deletion with a fresh Apple sign-in does it | Apple TN3194 | Keep Apple's refresh token from sign-in; needs the Apple team key | Owner, then build |
| Logs are to be kept 180 days in India; the server keeps no request or sign-in log | CERT-In Directions 2022, (iv) | Decide where logs are kept and for how long | Owner, with a lawyer |
| From about May 2027, personal data and logs are to be kept a year or more, even after deletion | DPDP Rules 2025, 8(3) | Probably `DELETED_KEEP_DAYS` of 365 or more, and more kept; the scope is a lawyer's call | Owner, with a lawyer |
| A deleted player's messages stay on an open table until it closes | Apple 5.1.1(v) help page | Remove them at once | Built: deleting an account takes its messages, the lines naming it, a table title carrying its name and its waiting invites away at once |
| Friends are the ones who keep playing together, and people hold back from making the first move | Mason and Clauset 2013; Park et al. 2017; Aknin and Sandstrom 2024 (old friends, not a game) | When a friend is online and free, Home's main card names them with one button, `Invite to play`, and keeps `Play with someone new` under it. No study tests such a card, so it is a bet. `deploy/pairs.sql` only shows whether new pairs play again in their first week, so it cannot show what the card does for older friends | Built: Home names a friend who is online and free, favourite first and then the one played with most recently, with `Invite to play`; with no such friend the card offers someone new as before |
| If ad removal is sold, a buyer must be able to get it back on a new account | Apple 3.1.1 | A restore step, before selling | Later |
| India's data law treats under-18s as children; duties start about May 2027 | DPDP Act and Rules | 18+ or parental consent; the app asks no age today | Owner, with a lawyer |
| Voice connects phone to phone, so each side can learn the other's network address | WebRTC behaviour | Relay-only voice at matched tables, which uses the server's bandwidth | Owner |
| The long ad is a rewarded format without the intro screen and reward it requires | AdMob | A normal skippable ad, or add the screen and a coin reward; neither can force 30 s | Owner |
| Streaks pull while unbroken and push people away once broken; points and ranked boards fade | Silverman and Barasch 2023; Kim and Castelli 2021 | Counts that never reset, free freezes, no first-game or random bonus, shared weekly total | Owner |
| A computer player takes the second seat after 6 s, so two strangers rarely meet | Code reading | Wait longer, with "play the computer now" | Owner |
| The computer player also sits down at online Vibe Check, Deep Talk and Truth or Dare tables, although these games are not offered against the computer | Seen in the web app, 29 Dec | Keep a lone player waiting for these three, or suggest another game | Built (the owner chose to offer another game): no computer player sits down to these three; after the same wait a lone player is offered Quick Ludo, or offline play, while the table stays open for a person |
| Content that starts by itself is a capture pattern | Monge Roffarello et al. 2023 | Start the next game only when the players tap | Owner |

