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
4. **Investment.** Friends added, streak length, level. Each makes leaving
   cost more and the next session better.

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

## Limits kept on purpose

- No fake scarcity, no countdown that punishes, no rewards for inviting
  people who did not ask. A streak ending is said once, plainly.
- Rewards are tied to playing with people, which is what the app is for,
  not to opening the app or watching ads.

## Build order

1. XP, levels, daily streak (this file's rules). **Built.**
2. Play again with the same person; recent players on Home. **Built.**
3. Friend streaks (days played together). **Built.**
4. Daily missions. **Built.**
5. Push messages. **Built**, waiting on credentials to be tried for real.
   - Built: phones register an Expo push token (`POST /api/push/register`,
     `/api/push/unregister`); the server pushes for a friend request, a request
     accepted, and a friend's invite when the player is not in the app. The
     same person can cause the same kind of push once in ten minutes. Only
     people the player knows cause a push: no "come back" nags.
   - Built in the app: `expo-notifications`, a Notifications switch on Me, a
     nudge on Friends once the player has a friend, registration of the phone
     with the server, opening Friends from a tapped push, unregistering on
     log out. Nothing is asked at launch.
   - Not verified: a real push end to end. That needs the credentials below.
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
| Feedback should make a reward felt, but too much hides what matters | arXiv 2011.09201, NN/g, UXmatters | The XP pill pops and the level bar fills on the end card; nothing else moves | Built |
| A streak freeze keeps people who miss a day; a shared streak with a friend is a stronger reason than a solo one | Duolingo blog (streak, friend streak) | Friend streaks exist; a streak freeze costs 100 coins, covers one missed day, two held at most | Built |
| The first seven days decide most of it | Lenny's Newsletter interview with Duolingo | First-week missions that walk a new player to a first friend | To do |
| Rewards alone wear off; autonomy and purpose last | OneSignal | Keep the weight on friends and choice of game, not on bigger prizes | Rule |
| Fairness test: would this still feel fair if the player saw exactly how it works? | Moburst | Applied to every item above; coins, lucky bonus and streak rules are all shown to the player | Rule |
| Attention-capturing dark patterns are linked to worse wellbeing | arXiv 2303.00476, 2104.03010 | No fake scarcity, guilt messages or exits made hard | Rule |
