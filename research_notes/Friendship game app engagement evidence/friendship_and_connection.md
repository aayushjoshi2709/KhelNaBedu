# Friendship and connection: how acquaintances become friends, and what that implies for an app where people play games together over voice

Research notes compiled 27–28 December 2026. Scope: social-psychology and HCI evidence on friendship formation, self-disclosure, voice versus text, shared play, talking with strangers, repeat contact, and loneliness among young adults in India. Product context: short casual games (Ludo, quiz, tic-tac-toe, question cards) played over voice and chat, friendship not dating, young adults in India, and a rule that return visits must come from genuine connection rather than tricks.

## How much was actually read (honest count)

| Reading level | Tag used below | Count | What it means |
|---|---|---|---|
| Read in full, directly | **[F]** | **18** | I read the whole main text myself, from the abstract to the end of the discussion, not through a summariser. Ten of these were first read with a part skipped, usually the introduction, and were completed in a later sitting. Not read: reference lists, supplements, some table cells. |
| Read in full through the fetch tool only | **[T]** | 2 | The full HTML was fetched, but I saw the fetch tool's structured extraction, not the raw text. |
| Read in part, directly | **[P]** | 5 | Named sections only; the source register says which. |
| Abstract only | **[A]** | 40 | The verbatim abstract, read through the Europe PMC, OpenAlex or arXiv APIs. No effect sizes beyond what the abstract states. |
| Secondary only | **[S]** | 8 items | Press releases, a magazine summary, another paper's description, or search snippets. Never treated as the primary source. |
| Identified but not read | none | 7 | Listed in the source register. Nothing is attributed to them. |

The brief's target of at least 15 sources read in full is met: 18 main texts read directly from start to finish. Nothing below is attributed to a source at a higher level than the tag shows. Full citations, access routes and what was read of each source are in the source register near the end.

Sources named in the brief that I could **not** read beyond the abstract, because the publisher refused automated fetches and no open copy was found: Hall (2019), Williams, Caplan & Xiong (2007), Depping & Mandryk (2017), Depping et al. (2016, 2018), Kowert's papers, Sandstrom & Boothby (2021), Sandstrom, Boothby & Cooney (2022). Two were not readable even as abstracts: Trepte, Reinecke & Juechems (2012) and Sprecher et al. (2013) "Taking turns". Refused hosts (SAGE, Taylor & Francis, ACM, ScienceDirect, CORE, the Saskatchewan and Essex repositories, the Wayback Machine) were skipped, not worked around.

Three limits apply to almost everything below:

- **Samples are Western.** Nearly all experiments used students or online panels in the US, UK, Canada and Germany. No experiment on voice, disclosure or the liking gap was found with Indian participants.
- **Closeness after one session is not friendship.** Most experiments measure liking or closeness minutes after a single conversation. Evidence that these effects produce lasting friendships is thin.
- **Gaming evidence is mostly correlational** and comes from PC and console games (World of Warcraft, Halo, a 2003 Taiwanese MMORPG), not casual mobile games.

## The short version

1. Friendship needs repeated time with the same person, in leisure rather than obligation, over weeks. One good match is a start, and the good feeling from it fades within one to two weeks unless something follows.
2. Structured, reciprocal, gradually deepening question prompts reliably raise closeness between strangers within 15–45 minutes. This is the best-replicated finding here. It is evidence about a single session, not about lasting friendship.
3. Voice beats text for bonding between strangers, and video adds nothing over voice. People predict the opposite, mainly because they expect voice to be awkward.
4. People like each other more after a first conversation than either believes, and the hard step is initiating, not connecting. Both findings point at the moment right after a first match.
5. Game mechanics that make players depend on each other and talk more build closeness; a toxic environment destroys it. Strong ties in games go with less loneliness, while a large number of weak ties does not.
6. How lonely young Indians are is not well measured. Two national surveys give 19% and 30% with different questions, and no representative figure for Indian young adults was found.

---

## 1. How much shared time and what kinds of interaction does it take to become friends?

### Takeaway

Time together with the same person is necessary and has to be large: tens of hours for a casual friendship and far more for a close one, accumulated over weeks, and in leisure contexts rather than at work or in class. Which kind of time matters: relaxed hanging out, catching up, joking and serious talk predict growing closeness, and small talk alone does not. The specific hour thresholds that are widely quoted come from one study that I could read only as an abstract plus two secondary summaries, and the summaries give different numbers, so treat them as rough orders of magnitude.

### Cited Findings

- Friendship status rose with hours spent together in both a sample of 355 recently relocated US adults and 112 first-year students followed over 9 weeks; time in leisure activities also predicted closeness, and "two types of everyday talk" predicted change in closeness. The abstract gives no hour thresholds. [Hall 2019](https://doi.org/10.1177/0265407518761225) [A]
- The thresholds exist only in secondary sources. The university press release gives roughly 50 hours to move from acquaintance to casual friend, about 90 to friend, and more than 200 to close friend, and says hours spent working together count for less. [University of Kansas news, 2018](https://news.ku.edu/news/article/2018/03/06/study-reveals-number-hours-it-takes-make-friend) [S]
- A magazine summary of the same paper gives different figures by sample: students about 43, 57 and 119 hours; adults about 94, 164 and a further 100. It reports that small talk went with friendships growing more distant, that catching up, joking and serious conversation went with closeness, that time at work or school did not raise closeness, and that for adults watching films and playing video games together did. The author calls the figures approximations. [Greater Good Magazine, 2018](https://greatergood.berkeley.edu/article/item/how_long_does_it_take_to_make_a_friend) [S]
- A peer-reviewed paper describes the same study as estimating that more than 200 hours of contact turn a new acquaintance into a close friend, which agrees with the press release on the top threshold. [as described in Aknin & Sandstrom 2024](https://doi.org/10.1038/s44271-024-00075-8) [S]
- In two experiments with unacquainted same-sex pairs, the more the pair interacted the more they liked each other; the effect ran through perceived responsiveness, growing comfort, and feeling that they knew the other person. [Reis et al. 2011](https://doi.org/10.1037/a0022885) [A]
- In free-length first conversations (1–45 minutes, N=102), longer conversations produced more liking and enjoyment, about 0.03 scale points per minute. [Boothby et al. 2018](https://doi.org/10.1177/0956797618783714) [F]
- Commuters instructed to talk to a stranger reported a more positive commute the longer they talked (r=.43; average conversation 14.2 minutes). [Epley & Schroeder 2014](https://doi.org/10.1037/a0037323) [F]
- Across five preregistered experiments (N=1,093), people expected their enjoyment of a conversation with a new acquaintance to decline, but it stayed level or rose, and they chose less conversation time than was best for them. [Kardas, Schroeder & O'Brien 2022](https://doi.org/10.1037/pspi0000379) [A]
- Friendships decay without investment. Among 25 English school-leavers tracked for 18 months, emotional closeness to friends fell (b=−0.62) while closeness to family rose; only 48.6% of inner-circle friends were still inner-circle at the end, and most of the loss came in the first 9 months. Long-standing and close friendships were not protected. What prevented decline was doing more activities together (for men) and more frequent contact by talking (for women). [Roberts & Dunbar 2015](https://doi.org/10.1007/s12110-015-9242-7) [F]
- In the same study, adding more new friends went with a sharper drop in closeness to old ones, which the authors read as a fixed time budget. [Roberts & Dunbar 2015](https://doi.org/10.1007/s12110-015-9242-7) [F]
- New friendships can become close quickly. In that study the friends made in the first 9 months after leaving school were rated as close as the friends carried over from school (4.88 versus 4.82 on a 10-point scale), and the cost to old friendships appeared in the 9 months after that (time by friends-added interaction b=−0.22, p<.01). [Roberts & Dunbar 2015](https://doi.org/10.1007/s12110-015-9242-7) [F]
- In a US quota sample (N=4,812), young adults were the loneliest age group yet had as many friends and as much companionship as any group. They were satisfied with the number of friends and dissatisfied with the time spent with them. The authors attribute young-adult loneliness to rapid life change and missing routine. [Hall, Pennington & Holmstrom 2025](https://doi.org/10.1371/journal.pone.0334787) [F]
- The same authors offer a second reading: loneliness has a companionship part and an intimacy part, and young adults may have plenty of companions while lacking the intimacy of an established relationship. In their sample 39.6% had lost touch with a friend in the past year. [Hall, Pennington & Holmstrom 2025](https://doi.org/10.1371/journal.pone.0334787) [F]
- Their literature review states that friendships are most numerous between ages 15 and 25, that contact with friends peaks around age 20, and that lack of opportunity to interact was the largest factor in losing a tie over seven years. I did not read the studies behind these statements. [as described in Hall, Pennington & Holmstrom 2025](https://doi.org/10.1371/journal.pone.0334787) [S]
- In three US samples from 2022 and 2023 (students N=1,152; adult quota samples N=2,420 and N=2,243), about 76% were satisfied with how many friends they had, 51% to 58% were satisfied with the time they spent with them, and 37% to 47% said they were not as close to their friends as they would like. [Pennington, Hall & Holmstrom 2024](https://doi.org/10.1371/journal.pone.0305834) [F]
- In the same surveys 56% of students and 47% to 49% of adults agreed that it is difficult to make new friends, and 58% to 66% said it had been easier at another time of life. Among students 87% had made a new friend in the past year and 74% had lost touch with one, and students reported both more companionship and more loneliness than adults. These are quota and convenience samples, and the number of friends people listed shifted with question order. [Pennington, Hall & Holmstrom 2024](https://doi.org/10.1371/journal.pone.0305834) [F]
- Behavioural traces agree on repetition. In Halo: Reach, the longest run of consecutive games together averaged 1.25 for strangers, 10.2 for online friends and 13.2 for friends who also knew each other offline, and a logistic regression on that longest run, counts of runs of several lengths and games played identified self-reported friends with 98.7% accuracy (AUC 0.96). [Mason & Clauset 2013](https://doi.org/10.1145/2441776.2441820) [T]
- Brief contact with acquaintances also has value in its own right: students were happier and felt more belonging on days when they interacted with more classmates than usual. [Sandstrom & Dunn 2014](https://doi.org/10.1177/0146167214529799) [A]

### Inferences

- A casual-game app delivers time in small units. At 10–15 minutes a match, even the lowest threshold quoted for students (about 43 hours) is on the order of 200 matches with the same person. The realistic unit of friendship is therefore a pair that keeps meeting for weeks, and the product should be judged on whether it produces such pairs.
- Games are the right category of time. The secondary summaries of Hall place playing video games and hanging out among the activities that count, and work or study time among those that count less.
- The young-adult pattern in Hall, Pennington & Holmstrom suggests the unmet need is regular time with particular people, more than meeting additional people.

### Gaps

- Hall (2019) full text was not accessible; the hour thresholds, the two types of talk, and all effect sizes are known to me only through secondary summaries that disagree with each other. The hours are self-reported estimates from US samples, and no independent replication was found.
- No study was found that measures how hours of online voice play, as opposed to in-person time, convert into friendship.
- Roberts & Dunbar has 25 participants from one city; the gender difference in what prevents decay has not, to my knowledge from this search, been replicated in an Indian sample.

---

## 2. Self-disclosure and closeness: what makes question prompts work, and is there evidence for question-card games?

### Takeaway

The "fast friends" procedure works for what it was designed to do: produce a temporary feeling of closeness between strangers in under an hour. It has been replicated by an independent lab, works over video as well as face to face, and has been run online. The ingredients with direct support are reciprocity within the conversation (both people answer, taking turns), gradual escalation from light to personal, and responsiveness, including follow-up questions. Evidence for packaged question-card products is weak: two small uncontrolled pilots and one children's study in which questions were bundled with a collaborative game.

### Cited Findings

- Procedure: stranger pairs get 45 minutes with three sets of 12 prompts; one reads a prompt aloud and both answer, alternating who answers first; intensity rises within and across sets; later items turn to the partner and to "we"; pairs are told finishing is not important, and the task is introduced as a kind of sharing game. [Aron et al. 1997](https://doi.org/10.1177/0146167297234003) [F]
- Result: closeness was higher after the closeness prompts than after matched small-talk prompts (4.06 versus 3.25 on a 7-point composite, d=0.88, 50 pairs, p<.05). [Aron et al. 1997](https://doi.org/10.1177/0146167297234003) [F]
- Matching pairs on attitude agreement, and telling them they had been matched to like each other, made no difference to closeness (71 pairs). [Aron et al. 1997](https://doi.org/10.1177/0146167297234003) [F]
- Making closeness the stated goal did not change the overall result, with one tentative interaction: introvert pairs got as close as extravert pairs only when closeness was the explicit task. [Aron et al. 1997](https://doi.org/10.1177/0146167297234003) [F]
- The authors state that the aim is temporary closeness, that loyalty, dependence and commitment are unlikely to form this way, and that the closeness reached equals roughly the 30th percentile of students' closest relationships. In an uncontrolled follow-up about 7 weeks later, 57% of 58 pairs had spoken again and 35% had done something together. [Aron et al. 1997](https://doi.org/10.1177/0146167297234003) [F]
- Independent replication: strangers assigned to the closeness prompts reported more closeness than those given small-talk prompts or an unstructured chat, and the result did not differ between video chat and face to face. [Sprecher 2021](https://doi.org/10.1177/0265407521996055) [A]
- Turn-taking matters. Pairs who took turns disclosing liked each other more than pairs where one disclosed and the other listened and then swapped in a second conversation, most clearly after the first conversation; responsiveness, enjoyment and feeling liked carried the effect. [Sprecher & Treger 2015](https://doi.org/10.1111/pere.12090) [A]
- When disclosure is one-sided, the listener ends up liking the discloser more than the discloser likes the listener; the difference disappears once roles are swapped. [Sprecher, Treger & Wondra 2013](https://doi.org/10.1177/0265407512459033) [A]
- A meta-analysis found three separate links: people who disclose more intimately are liked more, people disclose more to those they already like, and people come to like those they have disclosed to. [Collins & Miller 1994](https://doi.org/10.1037/0033-2909.116.3.457) [A]
- People who ask more questions, especially follow-up questions, are liked more, and people do not expect this. In speed dating, more follow-up questions went with more second-date offers. [Huang et al. 2017](https://doi.org/10.1037/pspi0000097) [A]
- Strangers expect deep conversations to be more awkward than they are and feel more connected to a deep-conversation partner than to a shallow-conversation partner; the cause is expecting the other person to care less than they do. [Kardas, Kumar & Epley 2022](https://doi.org/10.1037/pspa0000281) [A]
- The content of a prompt may matter less than having one. In 10-minute stranger conversations, "interesting" and "mundane" prompts did not differ in what people learned, while a constrained topic produced somewhat more liking than an open-ended conversation (b=.48, p=.015; enjoyment p=.06). [Atir, Wald & Epley 2022](https://doi.org/10.1073/pnas.2206992119) [F]
- Short versions work: five fast-friends questions in at most 15 minutes produced enjoyment of 6.5–7.2 and liking of 6.7–7.4 on 9-point scales among 151 stranger pairs. [Kumar & Epley 2021](https://doi.org/10.1037/xge0000962) [F]
- A 15-minute video version with three 5-minute sets of rising intimacy and strict turn-taking (one asks, the other answers, then the same question is asked back) is the format used in a recent study of 71 student pairs. [Sprecher 2023](https://doi.org/10.1007/s12144-021-01466-4) [F]
- Field evidence on a commercial product: a facilitated virtual event built from two 17-minute one-question pair conversations, a small-group round and a short closing pair conversation. Among the 25 of 64 attendees who answered both surveys, loneliness fell (UCLA-8 18.83 to 17.58, d=0.48), and 12 of 20 who had hoped to make new friends said they had. There was no comparison group, 61% dropped out between surveys, and the affect measures compared "the past week" with "right now". [Mote, Gill & Fulford 2021](https://doi.org/10.2196/28002) [F]
- The authors of that study suggest, as speculation, that short, structured, time-limited conversations help because they remove the pressure to keep a conversation going skilfully and the decision about whether to see the person again. About a third of those who answered the first survey had depression scores in the high-risk range, and the study did not check whether any friendship lasted beyond the event. [Mote, Gill & Fulford 2021](https://doi.org/10.2196/28002) [F]
- A purpose-built cooperative question-card game ("Connections") was rated enjoyable and helpful, with pre-to-post drops in loneliness, low mood and anxiety in a community pilot; the abstract gives no sample size and no control group, and the authors call for controlled trials. [Van Bogart et al. 2023](https://doi.org/10.1089/g4h.2022.0245) [A]
- An online fast-friends session for 9–13-year-olds (131 pairs, randomised), combining personal questions with a collaborative game, produced more closeness and more interest in future contact than a control with neither. [Swerbenski et al. 2024](https://doi.org/10.1111/sode.12708) [A]
- A small phone-sensing pilot (36 people, 473 conversations) found people enjoyed conversations more when they themselves spoke a smaller share of the time. [Sandstrom et al. 2016](https://doi.org/10.1371/journal.pone.0158834) [A]

### Inferences

- A question-card game is the closest thing in the product to a well-tested laboratory procedure. The parts worth copying are structural: the same question for both players, alternating who answers first, a visible progression from light to personal, and permission to skip or stop.
- A card mechanic that invites one follow-up before the next card would encode the responsiveness finding. This is untested as a mechanic.
- Since prompt content mattered little in Atir, Wald & Epley, effort is probably better spent on turn structure and pacing than on finding cleverer questions.
- None of this shows that cards create friendships. Aron's own follow-up, with no control group, found only about a third of pairs did anything together afterwards.

### Gaps

- Sprecher et al. (2013), "Taking turns", the paper named in the brief, could not be read at any level; its design is represented here by two companion papers from the same lab read as abstracts.
- No controlled trial of a commercial question-card game was found, and no study of question prompts in Indian languages or samples.
- Optimal turn length and number of prompts per session are not established by anything read here.
- Aron (1997) was not preregistered and used small cells; the core contrast has been replicated, the introvert interaction has not been, as far as this search found.

---

## 3. Voice versus text versus video for bonding and trust

### Takeaway

Among strangers and reconnecting friends, hearing each other's voice produces more connection than typing, and adding video does not improve on voice. People expect voice to be more awkward than it turns out to be and choose text for that reason. One field experiment in an existing gaming community points the same way. The main cost of voice is exposure: voice reveals gender, and women speaking in competitive online games attract more abuse.

### Cited Findings

- Stranger pairs (N=302) answered five closeness questions by text chat, voice chat or video chat. Enjoyment was 6.50, 7.22 and 7.05; liking 6.69, 7.35 and 7.12; feeling they got to know the partner 5.38, 6.04 and 5.90 (9-point scales). Voice and video beat text; video did not beat voice. Differences in bond strength and awkwardness were not significant. A supplementary experiment (N=492, not read) is reported as replicating voice over text. [Kumar & Epley 2021](https://doi.org/10.1037/xge0000962) [F]
- Before talking, participants predicted no difference between media. Afterwards, connection had been underestimated (5.27 predicted, 6.15 actual, d=.85) and awkwardness overestimated (5.08 predicted, 3.37 actual, d=1.01). [Kumar & Epley 2021](https://doi.org/10.1037/xge0000962) [F]
- Reconnecting with an old friend by phone rather than email gave a stronger bond (5.27 versus 4.62, d=.40, p=.05) with no more awkwardness, although 67% had preferred email. Attrition was 49%, and phone differs from email in being live as well as spoken. [Kumar & Epley 2021](https://doi.org/10.1037/xge0000962) [F]
- Expected awkwardness predicted choice of medium more strongly than expected connection did (b=−.45 versus .22, N=101). [Kumar & Epley 2021](https://doi.org/10.1037/xge0000962) [F]
- Strangers who disagreed on a controversial topic (N=292) reported more understanding when speaking (4.95) or on video (4.79) than when writing (4.30), and less conflict (1.51 and 1.41 versus 1.93). Video was not better than audio alone; understanding was slightly lower with video. Understanding was higher for speech in three further experiments; the conflict effect held in one of the three. [Bevis, Schroeder & Yeomans 2026](https://doi.org/10.1038/s41467-026-71669-5) [P]
- Asked in advance, 83.9% chose to write, 7.3% to speak and 8.9% to video-chat, and people predicted speaking would be more awkward, more effortful and less enjoyable. [Bevis, Schroeder & Yeomans 2026](https://doi.org/10.1038/s41467-026-71669-5) [P]
- Four experiments (N=297, 607, 851 and 632 evaluators from a US online panel) had people watch, hear or read a stranger explaining a view on a divisive issue. When the evaluator disagreed, hearing the voice made the speaker seem more thoughtful and rational than reading the same words (d=0.55, 0.46, 0.36 and 0.34 across the four) and, less consistently, warmer (d=0.40, 0.26, 0.29 and 0.04). Adding video to the voice changed nothing, and the speaker's own written statement did no better than a transcript. Preregistered, with open data. [Schroeder, Kardas & Epley 2017](https://doi.org/10.1177/0956797617713798) [F]
- In the fourth experiment a text-to-speech voice reading the same words was rated lower on warmth than both the real voice and the plain transcript (d about 0.4); variation in pitch and pauses carried the advantage of a real voice. All four experiments were one-way judgments of recorded strangers talking about politics. They were not conversations, and liking was not measured. [Schroeder, Kardas & Epley 2017](https://doi.org/10.1177/0956797617713798) [F]
- A controlled field experiment added voice to existing World of Warcraft guilds: voice plus text increased liking and trust compared with text only, and protected against negative effects seen in text-only play. The abstract gives no sample size or effect size. [Williams, Caplan & Xiong 2007](https://doi.org/10.1111/j.1468-2958.2007.00306.x) [A]
- Observation across several online games concluded that voice makes play much more social while removing room for identity play and multitasking and creating uncertainty about who can hear what. [Wadley, Carter & Gibbs 2015](https://doi.org/10.1080/07370024.2014.987346) [A]
- For first meetings, video chat and face-to-face produced the same closeness and liking. [Sprecher 2021](https://doi.org/10.1177/0265407521996055) [A]
- For keeping up existing close ties (US quota sample, N=1,869), the number of close ties and face-to-face frequency were the robust predictors of lower loneliness. Voice-call frequency went with less loneliness and text or direct-message frequency with more, though the effect was tiny (ΔR²=.003). Texting was linked to frustration about keeping relationships up and not to satisfaction. [Hall, Dominguez & Mihailova 2023](https://doi.org/10.1007/s10902-022-00581-8) [F]
- The same study is less tidy than its abstract: once face-to-face contact was controlled, more voice calls with people outside the home went with more loneliness, plausibly because lonely people call more. It is cross-sectional. [Hall, Dominguez & Mihailova 2023](https://doi.org/10.1007/s10902-022-00581-8) [F]
- That paper's review cites a meta-analysis in which voice-call frequency had a small positive association with well-being (r=.10 across 9 studies) while online gaming, email, social media and online groups had none or a slightly negative one. It adds a caution: people use different media with closer and more distant ties, so medium and closeness are confounded. I did not read the meta-analysis. The survey itself was run in April and May 2021, in a pandemic year. [as described in Hall, Dominguez & Mihailova 2023](https://doi.org/10.1007/s10902-022-00581-8) [S]
- In a field experiment across 245 multiplayer matches and 1,660 players, a recorded female voice drew about three times as many negative comments as a male voice or no voice. [Kuznekoff & Rose 2013](https://doi.org/10.1177/1461444812458271) [A]
- Among 293 women who play online, harassment predicted withdrawing from games; coping included hiding gender and avoiding communication with other players; whether the company was seen to respond affected whether they stayed. [Fox & Tang 2017](https://doi.org/10.1177/1461444816635778) [A]
- Among young adults in Spain and the Netherlands sampled in daily life, the quality of an interaction predicted momentary well-being whether it was digital or face to face. [Elmer et al. 2026](https://doi.org/10.1177/00936502251341088) [A]

### Inferences

- Voice as the default for a friendship product is well founded, and a camera is not needed. The evidence gives no reason to add video for bonding.
- The barrier to voice is anticipated awkwardness, and that expectation is wrong on average. Anything that makes the first seconds of voice less exposed should raise uptake: a game already in progress, a prompt on screen, a short text or emoji warm-up. The specific devices are untested.
- Text remains useful for co-ordination and as a retreat, and its weakness is in carrying closeness.
- A synthetic or heavily processed voice may lose the advantage: a text-to-speech voice was rated colder than plain text in one experiment. Applying this to voice-changing filters is an extrapolation, since filters were not tested.
- Because voice exposes gender and accent, the harassment findings make safety controls a condition of using voice at all, particularly for women.

### Gaps

- No voice-versus-text experiment with Indian participants, with multilingual or code-mixed speech, or on low-bandwidth mobile audio was found.
- Williams et al. (2007) concerned existing guild-mates, not strangers, and I read only the abstract.
- Asynchronous voice (voice notes) was not tested in anything read.
- The harassment studies are from Western console and PC shooters around 2012–2016; no comparable Indian or casual-game data were found.

---

## 4. Playing games together: cooperation, competition, friends, strangers, and whether gaming friendships last

### Takeaway

Playing a game together raises liking and trust between strangers, in one study even with no communication at all, and one experiment found a social game more reliable than a social icebreaker at building trust. The design levers with the most support are interdependence (players need each other) and the conversation it produces. Whether a game is cooperative or competitive appears less decisive than is commonly assumed, though I could not read the main cooperative-versus-competitive paper. In observational data, strong in-game ties go with less loneliness and with staying in a game, a large number of weak contacts does not, and playing with friends goes with more helping and less sabotage. On whether online gaming friendships last, the readable evidence shows no harm to offline support and no clear gain.

### Cited Findings

- Experiment with paired online strangers and four versions of one game: cooperation and interdependence were distinct factors, and each improved play experience and social closeness. The closeness gain from interdependence was explained by an increase in conversational turns. The abstract gives no sample size. [Depping & Mandryk 2017](https://doi.org/10.1145/3116595.3116639) [A]
- Online experiment: a social game was more effective than a social (icebreaker) task at building interpersonal trust, and did so reliably, whereas trust after the icebreaker depended on several contingencies. [Depping et al. 2016](https://doi.org/10.1145/2967934.2968097) [A]
- Two laboratory experiments: cooperative online game experiences changed liking for a stranger partner even without any direct communication. [Dabbish 2008](https://doi.org/10.1145/1460563.1460620) [A]
- Survey of 234 players: interdependence and toxicity were the two strong predictors of in-game social capital, and cooperation appeared less important than common wisdom holds. In-game social capital went with less loneliness and more relatedness. [Depping, Johanson & Mandryk 2018](https://doi.org/10.1145/3242671.3242702) [A]
- Survey of 300 frequent World of Warcraft players (87% men, mean age 30.7): bonding ties in the game went with less loneliness (β=−.315), while bridging ties went with more (β=+.194), the opposite of the 2018 survey. [Mandryk et al. 2020](https://doi.org/10.3389/fpsyg.2020.02165) [F]
- In the same study, play that fits around the rest of life ("harmonious passion") predicted both kinds of tie, less loneliness (β=−.307) and higher wellbeing, partly through bonding ties. Compulsive play ("obsessive passion") also built ties but went with more loneliness (β=+.270). Cross-sectional; one game. [Mandryk et al. 2020](https://doi.org/10.3389/fpsyg.2020.02165) [F]
- Halo: Reach, 1,191 surveyed players linked to 2.4 million games: with more friends on the team, players gave more assists, committed fewer betrayals and performed better (kill-death ratio up to about 20% higher with an all-friend team). Friendship added almost nothing to predicting wins beyond skill (62.4% versus 62.2% accuracy). [Mason & Clauset 2013](https://doi.org/10.1145/2441776.2441820) [T]
- In the same data, players with one or two friends on the opposing team betrayed their own teammates far more often, close to double with two. Friend labels were reciprocated only 36.9% of the time for online friends and 60.9% for offline friends. The sample was self-selected, 95% male and from a competitive shooter. [Mason & Clauset 2013](https://doi.org/10.1145/2441776.2441820) [T]
- Logs of 51,104 players of a Taiwanese MMORPG (2003): at early and middle levels, the number of friends (people messaged privately on three or more separate days) predicted advancing (coefficients +0.53 to +0.61), while the number of other chat contacts predicted dropping out (−0.28 to −0.33). After the level cap, friends were the only remaining predictor of staying (+0.97). Correlational, one old game. [Park et al. 2017](https://arxiv.org/abs/1702.08005) [T]
- A longitudinal study of a representative sample of German social online players found that playing with online or offline friends was unrelated to perceived social support in either direction, at one time point and over time. [Domahidi et al. 2018](https://doi.org/10.1080/15213269.2016.1257393) [A]
- In a representative German sample, shy ("emotionally sensitive") players reported using online games differently and having different in-game friendship networks; the authors suggest games may let shy people make new friends and strengthen old ones. Cross-sectional. [Kowert, Domahidi & Quandt 2014](https://doi.org/10.1089/cyber.2013.0656) [A]
- A German telephone survey (2,550 players) found the stereotype of the lonely, socially inept online gamer was not fully supported, though more of it applied to the most heavily involved players. [Kowert, Festl & Quandt 2014](https://doi.org/10.1089/cyber.2013.0118) [A]
- Trepte, Reinecke & Juechems (2012) is described by a later paper as finding that bridging and bonding ties built in e-sports clans were both positively associated with offline social support, and that physical and social proximity mattered. I did not read the original. [as described in Mandryk et al. 2020](https://doi.org/10.3389/fpsyg.2020.02165) [S]
- In 23 pairs of strangers playing an online game together, models built on 75 behavioural features predicted how much affiliation a player reported towards the partner (up to 79.1% accuracy for high versus low, and 20.1% of variance), and features of verbal communication were the most useful. [Frommel et al. 2020](https://arxiv.org/abs/2003.03438) [A]
- For keeping up existing close relationships, a US survey grouped gaming with social networks and online communities as "lean media", which were strongly associated with frustration about relationship upkeep. [Hall, Dominguez & Mihailova 2023](https://doi.org/10.1007/s10902-022-00581-8) [F]
- A paid, professionally moderated gaming community on Discord reported falls in depression and anxiety scores over 60 days (d=0.52 and 0.60), with no control group, 64% loss to follow-up, two of three authors employed by the platform, and loneliness not measured despite the title. [Neu, Hull & Malgaroli 2026](https://doi.org/10.2196/82428) [P]

### Inferences

- For strangers, the useful question about a game mode is whether the two players need each other and have a reason to talk, more than whether it is labelled co-operative. Team Ludo, a two-person quiz against the clock, or question cards have that property; a silent free-for-all does not.
- Conversational turns per match is a plausible leading indicator of closeness, given the mediation result in Depping & Mandryk and the Frommel result. I read both only as abstracts.
- The split between bonding and bridging ties, and the friend versus non-friend result in Park et al., both argue against counting total connections as success. The valuable output is a small number of strong, repeated ties.
- The Halo betrayal pattern is a warning for mixed groups: when a player's friends are on the other side, strangers on their own side get treated worse.
- The harmonious-versus-obsessive result supports the product owner's rule from another direction: heavy, compulsive use went with more loneliness even among players who had made ties.

### Gaps

- Cooperative versus competitive play and liking: the paper most on point (Waddell & Peng 2014) could not be read at any level. Nothing read here tests whether a competitive casual game such as Ludo, with its capture mechanic, helps or harms liking between strangers.
- No study of casual mobile games, of Indian players, or of games played over voice between strangers on a phone was found.
- Whether online gaming friendships move offline: Trepte et al. (2012) was not readable; Mason & Clauset shows only that pairs who are friends both online and offline play together most.
- The Depping papers were read as abstracts only, so sample sizes and effect sizes for the two experiments are unknown to me.

---

## 5. Talking with strangers and the liking gap: first-match nerves, and what to show right after a game with a new person

### Takeaway

Conversations with strangers reliably go better than people expect. The original claim that people predict solitude will be more pleasant did not replicate in London; what holds up is that people worry about starting and assume the other person is not interested. After a first conversation, people underestimate how much the other person liked them, a finding now replicated by an independent lab and over video. One good conversation improves expectations only for a week or two; repeated experience changes them more durably, and reassurance or advice alone does little.

### Cited Findings

- Chicago commuters told to talk to a stranger had a more positive commute than those told to keep to themselves (trains d=0.63, N=97; buses d=0.56; cabs d=0.93), with no loss of productivity, while separate samples predicted the opposite. [Epley & Schroeder 2014](https://doi.org/10.1037/a0037323) [F]
- People rated their own interest in talking higher than other people's (3.11 versus 2.44, d=.44) and guessed that under half of strangers would be willing to talk; no participant who started a conversation reported being rebuffed. Being talked to was as positive as initiating, and personality did not moderate the benefit in any study. [Epley & Schroeder 2014](https://doi.org/10.1037/a0037323) [F]
- The authors conclude that people avoid strangers out of fear that the other person is uninterested, more than from a taste for solitude, and that lowering the barrier to starting should work better than trying to change personality. They point to receptions and icebreakers as customs that make everyone's interest known. Their stated limits: one conversation lasting from a few minutes to 40, and no repeated meetings with the same stranger. [Epley & Schroeder 2014](https://doi.org/10.1037/a0037323) [F]
- Replication status: London commuters also had a better experience when talking, but they had expected talking to be better too. The authors' revised account is that people expect trying to start a conversation to be less pleasant than having one, because they think others are uninterested. [Schroeder, Lyons & Epley 2022](https://doi.org/10.1037/xge0001118) [A]
- A mini meta-analysis of seven studies (N=2,304) found fears about one's own and the partner's enjoyment, liking and conversational skill were all overblown and were related to whether people talked. [Sandstrom & Boothby 2021](https://doi.org/10.1080/15298868.2020.1816568) [A]
- The liking gap: after 5-minute conversations between strangers, partners' actual liking exceeded what people thought (5.82 versus 5.17 on 7 points, N=36; second study N=84, b=−0.57). The gap did not shrink in conversations up to 45 minutes, and appeared in a UK general-public sample. [Boothby et al. 2018](https://doi.org/10.1177/0956797618783714) [F]
- Shy people showed the largest gap (1.14 scale points for the shyest third; not significant for the least shy). The gap was explained by people's negative thoughts about how they had come across. Observers watching the videos could see how much each person was liked, so the signals were being sent and missed. [Boothby et al. 2018](https://doi.org/10.1177/0956797618783714) [F]
- Among first-year suitemates the gap lasted from September until spring and closed by May, and a cash incentive for accuracy did not remove it. Not preregistered; data open. [Boothby et al. 2018](https://doi.org/10.1177/0956797618783714) [F]
- Replicated over video: after a 15-minute video conversation, people thought they were liked 4.75 while partners reported 5.42 (71 pairs, p<.001). One person's liking did not predict the other's estimate of being liked (r=.13, not significant), although actual liking was modestly mutual (r=.20). [Sprecher 2023](https://doi.org/10.1007/s12144-021-01466-4) [F]
- A pooled sample of stranger pairs from one lab's studies again found the liking gap across studies and conditions. [Sprecher 2026](https://doi.org/10.1080/00224545.2025.2576765) [A]
- People learned more from 10-minute conversations with strangers than they expected (for example 6.12 actual versus 4.66 expected, N=198), and also underestimated enjoyment and liking. A study of very short commuter conversations in London showed no significant underestimation. [Atir, Wald & Epley 2022](https://doi.org/10.1073/pnas.2206992119) [F]
- Awkwardness was overestimated in every medium, by about a full standard deviation (d=1.01). [Kumar & Epley 2021](https://doi.org/10.1037/xge0000962) [F]
- After a good conversation people became more optimistic about the next one, especially with the same person, but within one to two weeks expectations had returned to baseline, partly because the conversation was remembered as less positive than it had felt. [Atir & Epley 2026](https://doi.org/10.1037/pspa0000483) [A]
- A week-long scavenger-hunt game requiring a conversation with a stranger each day reduced fear of rejection and raised confidence, with effects lasting at least a week afterwards; expectations improved day by day. The abstract notes that earlier attempts to correct these fears had failed. [Sandstrom, Boothby & Cooney 2022](https://doi.org/10.1016/j.jesp.2022.104356) [A]
- People underestimate how much others who differ from them (in age, race, personality, job, background) want to connect, and this pessimism shapes whom they approach. [Cooney et al. 2026](https://doi.org/10.1037/pspa0000501) [A]
- In a representative English sample (N=1,738), a "Happy to Chat" badge made wearers seem friendlier and more open but did not significantly raise others' intention to start a conversation. Perceptions were measured online, not live behaviour. [Yen et al. 2026](https://doi.org/10.1007/s10902-026-01057-9) [A]
- Reaching out to a lapsed friend is treated like talking to a stranger: willingness was identical (4.6 versus 4.6), and people were far more willing to be contacted than to make contact (d=.70). [Aknin & Sandstrom 2024](https://doi.org/10.1038/s44271-024-00075-8) [F]

### Inferences

- First-match nerves are normal and mostly mistaken, yet telling users so is unlikely to help much. What has worked is removing the need to initiate (in the commuter studies people were assigned to talk) and giving a structure. A match that starts by itself, with a game and a first prompt already on screen, does both.
- Right after a first game, each player probably believes the other liked them less than is true, and this is strongest for shy users. An honest, private "I enjoyed that" from each side, shown to the other, would supply information that people demonstrably fail to pick up. This must be the other person's real response; inventing or inflating it would be a trick, and nothing here tests the feature.
- Because the reluctance is about initiating, a symmetric prompt shown to both players at once, where a rematch or friend request happens only if both tap, removes the risk of visible rejection.
- Because optimism fades in a week or two, the prompt for a next game belongs at the end of the first one.
- A status that says a user is open to playing may improve how they are seen without getting anyone to start, by analogy with the badge study.

### Gaps

- No study tested showing people their partner's actual liking, or any app-style intervention on the liking gap.
- The liking gap has not been tested in voice-only conversation, during a game, or in India.
- The commuter experiments instructed people to talk; partners' experiences were not measured in the original studies.
- I read the London replication, the mini meta-analysis and the scavenger-hunt study as abstracts only.

---

## 6. What turns a single meeting into a repeated relationship, and is there published evidence on re-matching, friend-add prompts or shared streaks?

### Takeaway

A first conversation leaves an impression that still predicts the relationship weeks later, but the path from one meeting to a relationship runs through more contact soon afterwards. Familiarity gained through live interaction raises liking, liking is modestly mutual, and seeing similarity makes people more willing to start. Each has limits: similarity information changes expectations more than outcomes, repeated exposure to a stimulus follows an inverted U, and people are poor at detecting that they are liked. I found no published experiment on re-matching, friend-adding prompts or shared streaks in a friendship or gaming app. What exists is observational: repeat play with the same people marks friendship and predicts staying, and streaks are weakly linked to fear of missing out among adolescents.

### Cited Findings

- Students' impressions of a randomly assigned classmate after a brief first-day conversation predicted the state of that relationship in week 9. [Sunnafrank & Ramirez 2004](https://doi.org/10.1177/0265407504042837) [A]
- Closeness created in one session converts poorly without follow-up: about 7 weeks after the fast-friends session, 35% of pairs had done something together. No control group. [Aron et al. 1997](https://doi.org/10.1177/0146167297234003) [F]
- Optimism after a good conversation is strongest about the same person and gone within one to two weeks. [Atir & Epley 2026](https://doi.org/10.1037/pspa0000483) [A]
- More live interaction produced more attraction between unacquainted pairs, through responsiveness, comfort and feeling known. [Reis et al. 2011](https://doi.org/10.1037/a0022885) [A]
- Mere exposure is not linear: a meta-analysis of 268 curves from 81 articles found liking rises with repeated exposure and then falls, for visual stimuli. These are stimulus-exposure studies, not live interaction. [Montoya et al. 2017](https://doi.org/10.1037/bul0000085) [A]
- Researchers who had disagreed about whether familiarity breeds liking or contempt jointly concluded that it depends on the stage and nature of the relationship. [Finkel et al. 2015](https://doi.org/10.1177/1745691614561682) [A]
- Similarity, meta-analysis of 313 studies: attraction correlated with actual similarity (r=.47) and perceived similarity (r=.39). Actual similarity mattered before and in short interactions, less after real interaction, and not significantly in existing relationships; perceived similarity mattered at every stage. [Montoya, Horton & Kirchner 2008](https://doi.org/10.1177/0265407508096700) [A]
- Shown profiles of supposed partners, people expected to like those sharing more traits (9 of 14 versus none: likeability 4.7 versus 4.1, d=.45). Shared music taste, ethical views and religion were the consistent drivers; shared occupation, region and ethnicity were not. Partners were computer-generated and no interaction took place. [Launay & Dunbar 2015](https://doi.org/10.1371/journal.pone.0129688) [F]
- In the same experiments shared hobbies did not raise expected liking (the coefficient was negative in the first experiment) and a shared joke preference made no difference. The authors suggest humour and hobbies may matter more for keeping a friendship than for starting one. Effects were modest, and ratings of wanting to interact again did not follow the similarity pattern cleanly. [Launay & Dunbar 2015](https://doi.org/10.1371/journal.pone.0129688) [F]
- Telling pairs beforehand that they were similar raised expected liking and enjoyment, but after 15 minutes of real conversation it had no significant effect on liking, closeness or enjoyment; it still raised perceived similarity. [Sprecher 2023](https://doi.org/10.1007/s12144-021-01466-4) [F]
- A person's own expectations predicted their own experience but not their partner's; very high expectations went with slightly lower liking afterwards. [Sprecher 2023](https://doi.org/10.1007/s12144-021-01466-4) [F]
- Limits of that study: most pairs were two women, the session was a single 15 minutes, and expectations were measured, not manipulated. [Sprecher 2023](https://doi.org/10.1007/s12144-021-01466-4) [F]
- Its review describes two older lines of work that I did not read: an experiment in which similarity information stopped affecting attraction after a 5-minute conversation, and several in which expecting to meet a stranger again raised how much people expected to like them. [as described in Sprecher 2023](https://doi.org/10.1007/s12144-021-01466-4) [S]
- Reciprocity of liking: an older experiment is described as showing that people led to believe a partner liked them disclosed more and were liked more in return. I did not read the original. [Curtis & Miller 1986, as described in Sprecher 2023](https://doi.org/10.1007/s12144-021-01466-4) [S]
- People wait for the other person. Only 27.8% and 36.8% sent a message to a lapsed friend they wanted to reconnect with, even with contact details and time set aside. Others predicted that 56.6% would. [Aknin & Sandstrom 2024](https://doi.org/10.1038/s44271-024-00075-8) [F]
- Persuasion did not help and practice did. Tips, encouragement and mindset instructions left sending rates unchanged (N=453 and 604). Three minutes spent messaging current friends first raised the rate from 31% to 53% (N=194, preregistered, d=.46). [Aknin & Sandstrom 2024](https://doi.org/10.1038/s44271-024-00075-8) [F]
- Familiarity predicted willingness to reach out (b=.63); a friend's birthday was rated the most legitimate reason to make contact. Samples were students and online panels in Canada, the UK and the US; the recipients' reactions were not measured. [Aknin & Sandstrom 2024](https://doi.org/10.1038/s44271-024-00075-8) [F]
- In two of those studies participants who sent the message reported more positive feeling afterwards than those who did not. The comparison is correlational. [Aknin & Sandstrom 2024](https://doi.org/10.1038/s44271-024-00075-8) [F]
- Friendships need upkeep through contact or shared activity, and decline fastest in the first months after circumstances change. [Roberts & Dunbar 2015](https://doi.org/10.1007/s12110-015-9242-7) [F]
- Conversations rarely end when either person wants; across 932 conversations the gap between desired and actual length averaged about half the conversation, and people could not tell when their partner wanted to stop. [Mastroianni et al. 2021](https://doi.org/10.1073/pnas.2011809118) [A]
- Where friendships start, in US surveys from 2022 and 2023: of the friends that students named, 65% were met through school, 20% through another friend and 6% online. For adults the main sources were school, work, family and other friends, and online was again about 6%. More than 40% of named friends lived in another town or further away, and voice calls were used at least monthly with 59% to 67% of them. [Pennington, Hall & Holmstrom 2024](https://doi.org/10.1371/journal.pone.0305834) [F]
- Published evidence from games, observational only: repeated consecutive play together identifies friends, and players arrange their play around chances to play with friends again. [Mason & Clauset 2013](https://doi.org/10.1145/2441776.2441820) [T]
- Friends, defined by repeated private contact on separate days, predicted retention; contacts who were not friends predicted leaving. [Park et al. 2017](https://arxiv.org/abs/1702.08005) [T]
- Streaks: among 2,483 Belgian adolescents (mean age 13.5), fear of missing out was associated with keeping Snapchat streaks, and the number and length of streaks correlated weakly with problematic smartphone use and lower self-control. The abstract offers friendship-building only as a possibility. Cross-sectional. [van Essen & Van Ouytsel 2023](https://doi.org/10.1016/j.teler.2023.100087) [A]
- An online session of personal questions plus a collaborative game increased children's interest in future contact with their partner. [Swerbenski et al. 2024](https://doi.org/10.1111/sode.12708) [A]

### Inferences

- The window after a good first match is short. A rematch offered at the end of the match, or a concrete next time, is more likely to turn into a second meeting than a reminder days later, when both people have reverted to assuming the other is not interested.
- Similarity is most useful as an opening: two or three real shared tastes shown at the start give people a reason to expect to get on and something to talk about. Filtering matches tightly on similarity is not supported, since similarity information did not change how real conversations went.
- For lapsed pairs, lowering the cost of the first move should work better than urging. The practice result suggests letting users do an easy version first, such as inviting a current friend, before a harder one.
- A streak that punishes a missed day works through fear of loss, and the only streak evidence found links streaks with fear of missing out. A plain record of shared history ("you have played 12 times") carries the familiarity signal without the penalty. Neither version has been tested for friendship outcomes.

### Gaps

- **No published experiment was found on re-matching, friend-add prompts, mutual opt-in, or shared streaks in a friendship or gaming app.** Platform companies may hold such data; none was located in the peer-reviewed sources searched.
- Propinquity: Back, Schmukle & Egloff (2008) has no abstract and could not be read; the classic housing studies were not consulted.
- The reciprocity-of-liking literature was reached only through one paper's review section.
- The streak study is of 13-year-olds on Snapchat and cannot say what streaks do to adult friendships.

---

## 7. Loneliness and the need for companionship among young adults in India

### Takeaway

There is no reliable prevalence figure for loneliness among young Indian adults. Two nationally sampled adult surveys give 30% and 19.2% for India because they ask different questions, and neither publishes India by age. Globally and in pooled multi-country data, young adults are the loneliest age group. Indian studies of students are convenience samples from single states or institutions, and one figure that reads like a prevalence (52%) is a median split. The better-supported points are qualitative: students living away from home, people who do not share the local language, and people who feel left out of conversations report more loneliness, and both men and women are affected.

### Cited Findings

- Gallup World Poll for Meta, June 2022 to February 2023, 142 countries, ages 15 and over, India n=2,006: 30% of Indians felt very or fairly lonely (14% very, 15% fairly), against 24% globally; men 31%, women 28%, with more women than men "very lonely" (16% versus 12%). 65% felt very or fairly connected. Single-item measures; funded by Meta. [Gallup & Meta 2023](https://www.gallup.com/analytics/509675/state-of-social-connections.aspx) [P]
- Same report, global by age: 27% of 19–29-year-olds very or fairly lonely, the highest of any group (65 and over: 17%). No India-by-age table is published. A news figure of "57% of Indians lonely" adds in the 28% who said "a little lonely". [Gallup & Meta 2023](https://www.gallup.com/analytics/509675/state-of-social-connections.aspx) [P]
- Same report, daily interaction in India versus globally: with friends or family living nearby 46% versus 58%; with people from work or school 21% versus 35%; with strangers 10% versus 16%; with neighbours 50% versus 46%. [Gallup & Meta 2023](https://www.gallup.com/analytics/509675/state-of-social-connections.aspx) [P]
- Eight-country survey, November 2023 to February 2024 (N=7,997; India n=969 by random-digit dialling of mobile phones in regional languages, response rate 16.7%, weighted on age and gender only): 19.2% of Indian adults (95% CI 16.0–22.3) said yes to having "felt alone at any time during the past 12 months", the lowest of the eight; the Philippines, Brazil and Nigeria were at 46–49%. [Abdalla et al. 2026](https://doi.org/10.1007/s00127-025-03029-5) [P]
- Same survey, pooled across the eight countries: 46.8% of 18–24-year-olds versus 30.4% of those 55 and over; 50.2% of the never-married versus 29.5% of the married; 41.4% in large cities versus 36.0% in rural areas; women 41.1%, men 36.6%. Loneliness went with about 2.8 times the odds of screening positive for depression. The authors flag possible cultural differences in how the single question is understood. [Abdalla et al. 2026](https://doi.org/10.1007/s00127-025-03029-5) [P]
- A scoping review of Indian loneliness research (search June 2024) found nine eligible studies, all prevalence studies in older adults (18.3% to 37.6%), and no prevalence study of people who are not elderly outside special contexts such as the pandemic. The review is weak (two databases, open-access papers only), and its central finding is the absence of data. [Muralikrishnan & Balasundaram 2025](https://doi.org/10.1007/s44192-025-00132-6) [F]
- 912 university students in five cities of Uttar Pradesh (convenience sample, mean age 21.5, 51% living away from home): four loneliness profiles and none low on every dimension. 31.4% were "social and emotional lonely", with the highest depression, anxiety and stress; 36.6% were high mainly on romantic loneliness. [Banerjee et al. 2026](https://doi.org/10.3390/ijerph23010050) [F]
- In that study socially isolated students were about twice as likely to be in the loneliest profile (OR 2.12), the two loneliest profiles contained more men than women, and extraversion did not predict profile. The authors suggest that in a family-centred culture, leaving home for university is itself a source of loneliness, and recommend peer networks and interest-based clubs for the socially lonely. [Banerjee et al. 2026](https://doi.org/10.3390/ijerph23010050) [F]
- 400 health-science undergraduates at one Bangalore institution (random sample within it, median age 20, from many states): 21.75% felt left out during conversations with friends, 16.25% felt ignored in college, 20% felt lonely even when talking with friends or family, and 35.75% felt more involved in social networks than in real life. [Mangali et al. 2025](https://doi.org/10.4103/ijcm.ijcm_201_23) [F]
- In that study higher loneliness scores went with not knowing the language used locally, feeling ignored or left out, bullying, exam stress, and being more involved in social media than real life; lower scores went with meeting friends in the city. Gender and place of origin were unrelated. [Mangali et al. 2025](https://doi.org/10.4103/ijcm.ijcm_201_23) [F]
- The headline "52% prevalence" in that paper uses the sample's own median score as the cut-off, so about half are classed as lonely by construction. This is my reading of the method section; the authors do not raise it. [Mangali et al. 2025](https://doi.org/10.4103/ijcm.ijcm_201_23) [F]
- Among 199 Indian university students surveyed online in late 2021, 29.1% met a depression cut-off (58.5% in Poland, 62.6% in the UK), and support from friends was associated with less depression regardless of loneliness. [Bokszczanin et al. 2023](https://doi.org/10.2147/prbm.s380318) [A]
- A roundtable report co-sponsored by Meta records participants' views that many Indian languages, Hindi included, lack a direct word for loneliness and that solitude carries positive spiritual meaning. It cites a 2017 youth survey in which 8% of Indian youth felt lonely quite frequently and 12% often felt depressed. This is opinion plus a figure I did not check at source. [Gloria 2022, Aspen Digital](https://www.aspeninstitute.org/wp-content/uploads/2025/05/Loneliness-in-India_1.18.22.pdf) [P]

### Inferences

- The case for the product in India should not lean on a prevalence number. The defensible statement is that somewhere between a fifth and a third of Indian adults report loneliness depending on the question asked, that young adults are the loneliest group wherever age is reported, and that Indian data by age do not exist.
- The Indian evidence that does exist points at transitions: leaving home to study or work, landing in a city where one does not speak the local language, having friends but feeling left out of conversations. That matches the US finding that young-adult loneliness reflects disrupted routine more than an absence of friends.
- Language is a practical matter for a voice product: matching on a shared spoken language follows directly from the Bangalore finding, though that rests on one institution.
- Since the word "lonely" translates unevenly and carries stigma, according to the roundtable participants, companionship framing ("people to play with") is the safer copy. This rests on opinion.
- Both sexes are affected, and the two studies that report sex differ in direction, so the evidence gives no basis for assuming the need lies mainly with men or mainly with women.

### Gaps

- No nationally representative loneliness estimate for Indians aged 18–29 was found. Neither national survey publishes India by age.
- The WHO Commission on Social Connection report (June 2025) was not read; I saw only search snippets and do not cite its figures.
- The 2017 youth survey behind the 8% figure, and the national ageing survey (ages 45 and over), were not read at source.
- No Indian study was found on making friends through games, on voice chat between strangers, or on harassment in voice chat.

---

## Source register

One entry per source, grouped by how much of it I read. Bibliographic details (authors, title, venue, volume, pages) were checked against the OpenAlex record for each DOI on 28 December 2026; author names are given as OpenAlex records them, which is sometimes fuller than the printed byline. Where a paper appeared online in an earlier year than its issue, both years are shown. The short label used in the sections above is the first author or authors plus the issue year.

### Read in full, directly [F]: 18

"In full" here means I read the whole main text directly, from the abstract to the end of the discussion, not through a summariser. Ten of the eighteen were first read with a part skipped, usually the introduction or literature review, and were completed on 28 December 2026. Reference lists were not read and no supplement was opened.

1. Erica J. Boothby, Gus Cooney, Gillian M. Sandstrom & Margaret S. Clark (2018). The Liking Gap in Conversations: Do People Like Us More Than We Think? *Psychological Science*, 29(11), 1742–1756. https://doi.org/10.1177/0956797618783714 — Read from a copy of the publisher PDF on a university faculty site (https://faculty.wharton.upenn.edu/wp-content/uploads/2020/05/The-Liking-Gap-in-Conversations.pdf). Read: the whole main text, pp. 1–13.
2. Amit Kumar & Nicholas Epley (2021). It’s surprisingly nice to hear you: Misunderstanding the impact of communication media can lead to suboptimal choices of how to connect with others. *Journal of Experimental Psychology: General*, 150(3), 595–607. https://doi.org/10.1037/xge0000962 — Read from the typeset online-first PDF on an author's site ([link](https://static1.squarespace.com/static/5394dfa6e4b0d7fc44700a04/t/5f5a8bd2bec7a45b9db0d41c/1599769555766/Kumar%20Epley%20%28in%20press%29%20Its%20surprisingly%20nice%20to%20hear%20you%20JEPG.pdf)). Read: the whole main text, pp. 1–11. Not read: the supplement, which holds the N=492 replication.
3. Stav Atir, Kristina A. Wald & Nicholas Epley (2022). Talking with strangers is surprisingly informative. *Proceedings of the National Academy of Sciences*, 119(34), e2206992119. https://doi.org/10.1073/pnas.2206992119 — Europe PMC full-text XML, PMC9407669. Read: the whole main text, including the methods of all seven experiments. Not read: supplement.
4. Nicholas Epley & Juliana Schroeder (2014). Mistakenly seeking solitude. *Journal of Experimental Psychology: General*, 143(5), 1980–1999. https://doi.org/10.1037/a0037323 — Read from the PDF on an author's faculty page (https://faculty.haas.berkeley.edu/jschroeder/Publications/Epley%26Schroeder2014.pdf). Read: the whole main text, PDF pp. 1–18. The appendix, a table of personality correlations, was only glanced at.
5. Arthur P. Aron, Edward Melinat, Elaine N. Aron, Robert Darrin Vallone & Renée J. Bator (1997). The Experimental Generation of Interpersonal Closeness: A Procedure and Some Preliminary Findings. *Personality and Social Psychology Bulletin*, 23(4), 363–377. https://doi.org/10.1177/0146167297234003 — Read from a scanned PDF copy on a third-party site (https://pdf.stafforini.com/aron-1997-experimental-generation-interpersonal.pdf). Read: the whole main text, pp. 1–13, including the appendix of instructions and prompts. Skipped: endnotes.
6. Lara B. Aknin & Gillian M. Sandstrom (2024). People are surprisingly hesitant to reach out to old friends. *Communications Psychology*, 2(1), 34. https://doi.org/10.1038/s44271-024-00075-8 — Europe PMC full-text XML, PMC11332216. Read: the whole main text. Not read: the two supplementary studies.
7. Sam G. B. Roberts & Robin I. M. Dunbar (2015). Managing Relationship Decay: Network, Gender, and Contextual Effects. *Human Nature*, 26(4), 426–450. https://doi.org/10.1007/s12110-015-9242-7 — Europe PMC full-text XML, PMC4626528. Read: the whole main text; some tables skimmed.
8. Jeffrey A. Hall, Natalie Pennington & Amanda J. Holmstrom (2025). Lonely and connected in emerging adulthood: The ambivalence of sociality in a time of transitions. *PLoS ONE*, 20(11), e0334787. https://doi.org/10.1371/journal.pone.0334787 — Europe PMC full-text XML, PMC12611146. Read: the whole main text. Not read: appendix of scale items.
9. Susan Sprecher (2023; online 2021). The role of expectations for liking and other positive Affiliative outcomes in the get-acquainted process that occurs over Computer-mediated video communication. *Current Psychology*, 42(2), 1044–1057. https://doi.org/10.1007/s12144-021-01466-4 — Europe PMC full-text XML, PMC7901865. Read: the whole main text. Not read: supplement.
10. Jacques Launay & Robin I. M. Dunbar (2015). Playing with Strangers: Which Shared Traits Attract Us Most to New People? *PLoS ONE*, 10(6), e0129688. https://doi.org/10.1371/journal.pone.0129688 — Europe PMC full-text XML, PMC4460138. Read: the whole main text.
11. Jasmine Mote, Kathryn Gill & Daniel Fulford (2021). “Skip the Small Talk” Virtual Event Intended to Promote Social Connection During a Global Pandemic: Online Survey Study. *JMIR Formative Research*, 5(9), e28002. https://doi.org/10.2196/28002 — Europe PMC full-text XML, PMC8462490. Read: the whole main text.
12. Regan Lee Mandryk, Julian Frommel, Ashley Armstrong & Daniel M. Johnson (2020). How Passion for Playing World of Warcraft Predicts In-Game Social Capital, Loneliness, and Wellbeing. *Frontiers in Psychology*, 11, 2165. https://doi.org/10.3389/fpsyg.2020.02165 — Europe PMC full-text XML, PMC7533578. Read: the whole main text.
13. Jeffrey A. Hall, Jess Dominguez & Teodora Mihailova (2023; online 2022). Interpersonal Media and Face-to-Face Communication: Relationship with Life Satisfaction and Loneliness. *Journal of Happiness Studies*, 24(1), 331–350. https://doi.org/10.1007/s10902-022-00581-8 — Europe PMC full-text XML, PMC9647761. Read: the whole main text. Not read: supplement.
14. Aditya Banerjee, Neena Kohli, Sarabjeet Kaur Chawla & Vrrinda Kohli (2026; online 2025). Multidimensional Loneliness Among University Students: A Latent Profile Approach. *International Journal of Environmental Research and Public Health*, 23(1), 50. https://doi.org/10.3390/ijerph23010050 — Europe PMC full-text XML, PMC12840607. Read: the whole article.
15. Navya Paulson Mangali, Bobby Joseph, Merlyn Joseph & Vilas Melrick Tellis (2025). Going through it Alone: A Cross-sectional Study on the Prevalence of Loneliness among Medical, Nursing, and Paramedical Students in a Health Science Academy in Bangalore, India. *Indian Journal of Community Medicine*, 50(4), 607–614. https://doi.org/10.4103/ijcm.ijcm_201_23 — Europe PMC full-text XML, PMC12364260. Read: the whole article; some table cells were garbled in extraction.
16. Niranjan Muralikrishnan & Sendilkumar Balasundaram (2025). Epidemiology of loneliness & social isolation, an emerging public mental health predicament in India: a scoping review. *Discover Mental Health*, 5(1), 3. https://doi.org/10.1007/s44192-025-00132-6 — Europe PMC full-text XML, PMC11746991. Read: the whole article.
17. Juliana Schroeder, Michael Kardas & Nicholas Epley (2017). The Humanizing Voice: Speech Reveals, and Text Conceals, a More Thoughtful Mind in the Midst of Disagreement. *Psychological Science*, 28(12), 1745–1762. https://doi.org/10.1177/0956797617713798 — Named in the brief. Read from the published version deposited in the University of California eScholarship repository (https://escholarship.org/uc/item/4bd9d03k). Read: the whole main text and notes. Not read: supplement.
18. Natalie Pennington, Jeffrey A. Hall & Amanda J. Holmstrom (2024). The American Friendship Project: A report on the status and health of friendship in America. *PLoS ONE*, 19(7), e0305834. https://doi.org/10.1371/journal.pone.0305834 — Europe PMC full-text XML, PMC11288408. Read: the whole main text; some demographic table rows skimmed. Not read: supplementary tables, peer-review history.

### Read in full through the fetch tool's extraction [T]: 2

The whole HTML text was fetched, but what I saw was the fetch tool's structured extraction of it, so numbers from these two are one step removed from the page.

1. Winter A. Mason & Aaron J. Clauset (2013). Friends FTW! Friendship, collaboration and competition in Halo: Reach. *Proceedings of the 2013 ACM Conference on Computer Supported Cooperative Work (CSCW '13)*, pp. 375–386. https://doi.org/10.1145/2441776.2441820 — Read as the arXiv HTML version (https://arxiv.org/abs/1203.2268, v2), through the fetch tool's extraction.
2. Kunwoo Park, Meeyoung Cha, Haewoon Kwak & Kuan-Ta Chen (2017). Achievement and Friends: Key Factors of Player Retention Vary Across Player Levels in Online Multiplayer Games. *Proceedings of the 26th International Conference on World Wide Web Companion (WWW '17 Companion)*, pp. 445–453. https://doi.org/10.1145/3041021.3054176 — Read as the arXiv HTML version (https://arxiv.org/abs/1702.08005, v1), through the fetch tool's extraction.

### Read in part, directly [P]: 5

1. Burint Bevis, Juliana Schroeder & Michael Yeomans (2026). Spoken disagreement is more constructive than written disagreement. *Nature Communications*, 17(1), 5792. https://doi.org/10.1038/s41467-026-71669-5 — Europe PMC full-text XML, PMC13332060. Read: Study 1, the start of Study 2, Study 6 and part of the discussion. Not read: Studies 3–5 in detail, methods section, supplement.
2. Salma M. Abdalla, Bernard F. Banda, Madison Pickerel, Samuel B. Rosenberg, Swati Sharma & Sandro Galea (2026). Loneliness, depression, and generalized anxiety across eight countries. *Social Psychiatry and Psychiatric Epidemiology*, 61(5), 909–924. https://doi.org/10.1007/s00127-025-03029-5 — Europe PMC full-text XML, PMC13156131. Read: methods, sample description, loneliness and depression results, the paragraphs on India, limitations. Not read: anxiety results in detail, supplementary tables.
3. Gallup & Meta (2023). The Global State of Social Connections. Report, 64 pp. https://www.gallup.com/analytics/509675/state-of-social-connections.aspx (PDF: https://www.gallup.com/file/analytics/513347/Gallup-Meta-Global%20State%20of%20Social%20Connections%20Report-2023.pdf) — Read: executive summary, methodology, the age table, every India row in the appendix tables, and the section on types of interaction. Funded by Meta; fieldwork by Gallup.
4. Christopher Neu, Thomas Derrick Hull & Matteo Malgaroli (2026). Gaming‑Based Community Intervention for Loneliness in Adult Gamers: Longitudinal Observational Study. *JMIR Formative Research*, 10, e82428. https://doi.org/10.2196/82428 — Europe PMC full-text XML, PMC12933167. Read: abstract, description of the programme, limitations, conflict-of-interest statement. Results taken from the abstract and limitations.
5. Gloria, K. (2022). Loneliness in India: Recognizing the role of history, technology, & culture. Aspen Digital, Ananta Centre and Meta roundtable report, 31 pp. https://www.aspeninstitute.org/wp-content/uploads/2025/05/Loneliness-in-India_1.18.22.pdf — Read: pp. 1–8 (foreword and executive summary). A rapporteur's account of expert roundtables, co-sponsored by Meta: treated as opinion.

### Abstract only [A]: 40

For each of these I read the verbatim abstract, obtained through the Europe PMC or OpenAlex API (the arXiv API for the one preprint), and nothing else. Any number quoted from them above is a number the abstract itself states.

1. Stav Atir & Nicholas Epley (2026). Fleeting generalization: How unstable belief updating keeps people overly pessimistic about talking to strangers. *Journal of Personality and Social Psychology*, 131(3), 422–443. https://doi.org/10.1037/pspa0000483
2. Anna Teresa Bokszczanin, Marek Palace, William M. Brown, Olga Gladysh, Rakhi P. Tripathi & Divya Shree (2023). Depression, Perceived Risk of COVID-19, Loneliness, and Perceived Social Support from Friends Among University Students in Poland, UK, and India. *Psychology Research and Behavior Management*, 16, 651–663. https://doi.org/10.2147/prbm.s380318
3. Nancy L. Collins & Lynn Carol Miller (1994). Self-disclosure and liking: A meta-analytic review. *Psychological Bulletin*, 116(3), 457–475. https://doi.org/10.1037/0033-2909.116.3.457
4. Gus Cooney, Erica J. Boothby, Jacquie D. Vorauer & Maurice E. Schweitzer (2026). People underestimate how much dissimilar others want to connect. *Journal of Personality and Social Psychology*. https://doi.org/10.1037/pspa0000501 — Advance online publication; no volume assigned when read.
5. Laura A. Dabbish (2008). Jumpstarting relationships with online games: evidence from a laboratory investigation. *Proceedings of the 2008 ACM Conference on Computer Supported Cooperative Work (CSCW '08)*, pp. 353–356. https://doi.org/10.1145/1460563.1460620
6. Ansgar E. Depping & Regan Lee Mandryk (2017). Cooperation and Interdependence: How Multiplayer Games Increase Social Closeness. *Proceedings of the Annual Symposium on Computer-Human Interaction in Play (CHI PLAY '17)*, pp. 449–461. https://doi.org/10.1145/3116595.3116639 — Named in the brief.
7. Ansgar E. Depping, Regan Lee Mandryk, Colby Johanson, Jason T. Bowey & Shelby C. Thomson (2016). Trust Me: Social games are better than social icebreakers at building trust. *Proceedings of the 2016 Annual Symposium on Computer-Human Interaction in Play (CHI PLAY '16)*, pp. 116–129. https://doi.org/10.1145/2967934.2968097 — Named in the brief.
8. Ansgar E. Depping, Colby Johanson & Regan Lee Mandryk (2018). Designing for Friendship: Modeling Properties of Play, In-Game Social Capital, and Psychological Well-being. *Proceedings of the 2018 Annual Symposium on Computer-Human Interaction in Play (CHI PLAY '18)*, pp. 87–100. https://doi.org/10.1145/3242671.3242702 — Named in the brief.
9. Emese Domahidi, Johannes Breuer, Rachel Kowert, Ruth Festl & Thorsten Quandt (2018; online 2016). A Longitudinal Analysis of Gaming- and Non-Gaming-Related Friendships and Social Support among Social Online Game Players. *Media Psychology*, 21(2), 288–307. https://doi.org/10.1080/15213269.2016.1257393
10. Timon Elmer, Aurelio Fernández, Jeffrey A. Hall & Marie Stadel (2026; online 2025). Day-to-day Social Interactions Online and Offline: The Interplay Between Interaction Mode, Interaction Quality, and Momentary Well-being. *Communication Research*, 53(5), 713–746. https://doi.org/10.1177/00936502251341088
11. Eli J. Finkel, Michael I. Norton, Harry T. Reis, Dan Ariely, Peter A. Caprariello, Paul Wolfe Eastwick, Jeana H. Frost & Michael R. Maniaci (2015). When Does Familiarity Promote Versus Undermine Interpersonal Attraction? A Proposed Integrative Model From Erstwhile Adversaries. *Perspectives on Psychological Science*, 10(1), 3–19. https://doi.org/10.1177/1745691614561682
12. Jesse Fox & Wai Yen Tang (2017; online 2016). Women’s experiences with general and sexual harassment in online video games: Rumination, organizational responsiveness, withdrawal, and coping strategies. *New Media & Society*, 19(8), 1290–1307. https://doi.org/10.1177/1461444816635778
13. Julian Frommel, Valentin Sagl, Ansgar E. Depping, Colby Johanson, Matthew K. Miller & Regan L. Mandryk (2020). Recognizing Affiliation: Using behavioural traces to predict the quality of social interactions in online games. arXiv preprint arXiv:2003.03438. https://arxiv.org/abs/2003.03438 — Abstract read through the arXiv API; any later proceedings version was not consulted.
14. Jeffrey A. Hall (2019; online 2018). How many hours does it take to make a friend? *Journal of Social and Personal Relationships*, 36(4), 1278–1296. https://doi.org/10.1177/0265407518761225 — Named in the brief. The hour thresholds are not in the abstract; they are known to me only from the two secondary summaries listed below.
15. Karen Huang, Michael Yeomans, Alison Wood Brooks, Julia Alexandra Minson & Francesca Gino (2017). It doesn’t hurt to ask: Question-asking increases liking. *Journal of Personality and Social Psychology*, 113(3), 430–452. https://doi.org/10.1037/pspi0000097
16. Michael Kardas, Amit Kumar & Nicholas Epley (2022). Overly shallow?: Miscalibrated expectations create a barrier to deeper conversation. *Journal of Personality and Social Psychology*, 122(3), 367–398. https://doi.org/10.1037/pspa0000281
17. Michael Kardas, Juliana Schroeder & Ed O’Brien (2022). Keep talking: (Mis)understanding the hedonic trajectory of conversation. *Journal of Personality and Social Psychology*, 123(4), 717–740. https://doi.org/10.1037/pspi0000379
18. Rachel Kowert, Emese Domahidi & Thorsten Quandt (2014). The Relationship Between Online Video Game Involvement and Gaming-Related Friendships Among Emotionally Sensitive Individuals. *Cyberpsychology, Behavior, and Social Networking*, 17(7), 447–453. https://doi.org/10.1089/cyber.2013.0656
19. Rachel Kowert, Ruth Festl & Thorsten Quandt (2014; online 2013). Unpopular, Overweight, and Socially Inept: Reconsidering the Stereotype of Online Gamers. *Cyberpsychology, Behavior, and Social Networking*, 17(3), 141–146. https://doi.org/10.1089/cyber.2013.0118
20. Jeffrey H. Kuznekoff & Lindsey M. Rose (2013; online 2012). Communication in multiplayer gaming: Examining player responses to gender cues. *New Media & Society*, 15(4), 541–556. https://doi.org/10.1177/1461444812458271
21. Adam M. Mastroianni, Daniel T. Gilbert, Gus Cooney & Timothy DeCamp Wilson (2021). Do conversations end when people want them to? *Proceedings of the National Academy of Sciences*, 118(10), e2011809118. https://doi.org/10.1073/pnas.2011809118
22. R. Matthew Montoya, Robert S. Horton, Jack L. Vevea, Martyna Citkowicz & Elissa A. Lauber (2017). A re-examination of the mere exposure effect: The influence of repeated exposure on recognition, familiarity, and liking. *Psychological Bulletin*, 143(5), 459–498. https://doi.org/10.1037/bul0000085
23. R. Matthew Montoya, Robert S. Horton & Jeffrey L. Kirchner (2008). Is actual similarity necessary for attraction? A meta-analysis of actual and perceived similarity. *Journal of Social and Personal Relationships*, 25(6), 889–922. https://doi.org/10.1177/0265407508096700
24. Harry T. Reis, Michael R. Maniaci, Peter A. Caprariello, Paul Wolfe Eastwick & Eli J. Finkel (2011). Familiarity does indeed promote attraction in live interaction. *Journal of Personality and Social Psychology*, 101(3), 557–570. https://doi.org/10.1037/a0022885
25. Gillian M. Sandstrom & Erica J. Boothby (2021; online 2020). Why do people avoid talking to strangers? A mini meta-analysis of predicted fears and actual experiences talking to a stranger. *Self and Identity*, 20(1), 47–71. https://doi.org/10.1080/15298868.2020.1816568 — Named in the brief.
26. Gillian M. Sandstrom & Elizabeth Warren Dunn (2014). Social Interactions and Well-Being: The Surprising Power of Weak Ties. *Personality and Social Psychology Bulletin*, 40(7), 910–922. https://doi.org/10.1177/0146167214529799
27. Gillian M. Sandstrom, Vincent W.-S. Tseng, Jean Marcel dos Reis Costa, Fabian Okeke, Tanzeem Choudhury & Elizabeth Warren Dunn (2016). Talking Less during Social Interactions Predicts Enjoyment: A Mobile Sensing Pilot Study. *PLoS ONE*, 11(7), e0158834. https://doi.org/10.1371/journal.pone.0158834 — Open access; only the abstract was read.
28. Gillian M. Sandstrom, Erica J. Boothby & Gus Cooney (2022). Talking to strangers: A week-long intervention reduces psychological barriers to social connection. *Journal of Experimental Social Psychology*, 102, 104356. https://doi.org/10.1016/j.jesp.2022.104356 — Named in the brief.
29. Juliana Schroeder, Donald Lyons & Nicholas Epley (2022). Hello, stranger? Pleasant conversations are preceded by concerns about starting one. *Journal of Experimental Psychology: General*, 151(5), 1141–1153. https://doi.org/10.1037/xge0001118
30. Susan Sprecher & Stanislav Treger (2015). The benefits of turn‐taking reciprocal self‐disclosure in get‐acquainted interactions. *Personal Relationships*, 22(3), 460–475. https://doi.org/10.1111/pere.12090
31. Susan Sprecher (2021). Closeness and other affiliative outcomes generated from the Fast Friends procedure: A comparison with a small-talk task and unstructured self-disclosure and the moderating role of mode of communication. *Journal of Social and Personal Relationships*, 38(5), 1452–1471. https://doi.org/10.1177/0265407521996055
32. Susan Sprecher (2026; online 2025). Liking gap(s) in getting-acquainted interactions. *The Journal of Social Psychology*, 166(5), 650–655. https://doi.org/10.1080/00224545.2025.2576765
33. Susan Sprecher, Stanislav Treger & Joshua Daniel Wondra (2013; online 2012). Effects of self-disclosure role on liking, closeness, and other impressions in get-acquainted interactions. *Journal of Social and Personal Relationships*, 30(4), 497–514. https://doi.org/10.1177/0265407512459033
34. Michael J. Sunnafrank & Artemio Ramirez (2004). At First Sight: Persistent Relational Effects of Get-Acquainted Conversations. *Journal of Social and Personal Relationships*, 21(3), 361–379. https://doi.org/10.1177/0265407504042837
35. Katherine L. Swerbenski, Kierin C. Barnett, Patricia G. Devine & Kristin Shutts (2024; online 2023). Making “fast friends” online in middle childhood and early adolescence. *Social Development*, 33(1), e12708. https://doi.org/10.1111/sode.12708
36. Karina Van Bogart, Jillian A. Johnson, Sibel Nayman, Jeremy J. Nobel & Joshua Morrison Smyth (2023). Iterative Design, Feasibility, and Preliminary Efficacy Testing for the Development of a Cooperative Card Game Intervention to Reduce Loneliness and Foster Social Connection. *Games for Health Journal*, 12(5), 377–384. https://doi.org/10.1089/g4h.2022.0245
37. Christina M. van Essen & Joris Van Ouytsel (2023). Snapchat streaks—How are these forms of gamified interactions associated with problematic smartphone use and fear of missing out among early adolescents? *Telematics and Informatics Reports*, 11, 100087. https://doi.org/10.1016/j.teler.2023.100087
38. Greg Wadley, Marcus Carter & Martin R. Gibbs (2015; online 2014). Voice in Virtual Worlds: The Design, Use, and Influence of Voice Chat in Online Play. *Human-Computer Interaction*, 30(3–4), 336–365. https://doi.org/10.1080/07370024.2014.987346
39. Dmitri C. Williams, Scott E. Caplan & Li Xiong (2007). Can You Hear Me Now? The Impact of Voice in an Online Gaming Community. *Human Communication Research*, 33(4), 427–449. https://doi.org/10.1111/j.1468-2958.2007.00306.x — Named in the brief.
40. Dorothy Ai-wan Yen, Jung Min Jang, Jingshan Yang, Ming-yao Jen & Christina Victor (2026). The Nudge Effect of “Happy to Chat” Badges: Evidence from England. *Journal of Happiness Studies*, 27(5), 81. https://doi.org/10.1007/s10902-026-01057-9

### Secondary only [S]: 8 items

These are other people's descriptions of a source, or search-result snippets. None is used as if it were the primary source.

1. University of Kansas News Service (6 March 2018). Study reveals number of hours it takes to make a friend. https://news.ku.edu/news/article/2018/03/06/study-reveals-number-hours-it-takes-make-friend — Press release about Hall (2019); source of the 50, 90 and 200-hour thresholds.
2. Newman, K. M. (25 May 2018). How long does it take to make a friend? Greater Good Magazine, University of California, Berkeley. https://greatergood.berkeley.edu/article/item/how_long_does_it_take_to_make_a_friend — Magazine summary of Hall (2019); source of the separate student and adult thresholds and the findings on types of talk.
3. Washington University in St. Louis, The Source (March 2026). Nearly half of young adults report loneliness in eight-country study. https://source.washu.edu/2026/03/nearly-half-of-young-adults-report-loneliness-in-eight-country-study/ — Press release about Abdalla et al. (2026); used only to find the paper, which I then read in part.
4. Sabine Trepte, Leonard Reinecke & Keno Juechems (2012; online 2011). The social side of gaming: How playing online computer games creates online and offline social support. *Computers in Human Behavior*, 28(3), 832–839. https://doi.org/10.1016/j.chb.2011.12.003 — Named in the brief. Not read at any level: no abstract in the open indexes and the publisher page refused automated fetches. Known to me only as described in Mandryk et al. (2020).
5. Susan Sprecher, Stanislav Treger, Joshua Daniel Wondra, Nicole Melissa Hilaire & Kevin Wallpe (2013). Taking turns: Reciprocal self-disclosure promotes liking in initial interactions. *Journal of Experimental Social Psychology*, 49(5), 860–866. https://doi.org/10.1016/j.jesp.2013.03.017 — Named in the brief. Not read: no abstract in the open indexes; seen only as a search-result snippet. Its design is represented in section 2 by two companion papers from the same laboratory.
6. Rebecca Coleman Curtis & Kim Miller (1986). Believing another likes or dislikes you: Behaviors making the beliefs come true. *Journal of Personality and Social Psychology*, 51(2), 284–290. https://doi.org/10.1037/0022-3514.51.2.284 — Known only as described in the literature review of Sprecher (2023).
7. Centre for the Study of Developing Societies (2017), youth survey — Known only as cited in Gloria (2022); the full title and the figures were not checked at source.
8. WHO Commission on Social Connection (2025), report on social connection and health — Seen only as search-result snippets; no figure from it is cited in these notes.

### Identified as relevant but not read at any level: 7

No abstract was available in the open indexes and the publisher pages refused automated fetches. Nothing in these notes is attributed to them.

1. Julia Crouse Waddell & Wei Peng (2014). Does it matter with whom you slay? The effects of competition, cooperation and relationship type among video game players. *Computers in Human Behavior*, 38, 331–338. https://doi.org/10.1016/j.chb.2014.06.017 — The main experiment on cooperative versus competitive play and relationship type.
2. Mitja D. Back, Stefan C. Schmukle & Boris Egloff (2008). Becoming Friends by Chance. *Psychological Science*, 19(5), 439–440. https://doi.org/10.1111/j.1467-9280.2008.02106.x — Propinquity: chance seating and later friendship.
3. Susan Sprecher (2014; online 2013). Initial interactions online-text, online-audio, online-video, or face-to-face: Effects of modality on liking, closeness, and other interpersonal outcomes. *Computers in Human Behavior*, 31, 190–197. https://doi.org/10.1016/j.chb.2013.10.029 — Text, audio, video and face-to-face first meetings compared.
4. Rachel Kowert, Jens Vogelgesang, Ruth Festl & Thorsten Quandt (2015; online 2014). Psychosocial causes and consequences of online video game play. *Computers in Human Behavior*, 45, 51–58. https://doi.org/10.1016/j.chb.2014.11.074 — Longitudinal study of online play and social outcomes.
5. Emese Domahidi, Ruth Festl & Thorsten Quandt (2014). To dwell among gamers: Investigating the relationship between social online game use and gaming-related friendships. *Computers in Human Behavior*, 35, 107–115. https://doi.org/10.1016/j.chb.2014.02.023 — Online game use and gaming-related friendships.
6. Sam G. B. Roberts & Robin I. M. Dunbar (2011; online 2010). The costs of family and friends: an 18-month longitudinal study of relationship maintenance and decay. *Evolution and Human Behavior*, 32(3), 186–197. https://doi.org/10.1016/j.evolhumbehav.2010.08.005 — Companion paper to Roberts & Dunbar (2015).
7. Richard L. Moreland & Scott R. Beach (1992). Exposure effects in the classroom: The development of affinity among students. *Journal of Experimental Social Psychology*, 28(3), 255–276. https://doi.org/10.1016/0022-1031(92)90055-o — Classroom mere-exposure experiment.

### Sites that refused automated access

SAGE Journals, Taylor & Francis Online, the ACM Digital Library, ScienceDirect, CORE, the University of Saskatchewan and University of Essex repositories, Harvard's DASH repository (rate limit) and the Wayback Machine refused or timed out on automated requests, and PubMed Central's own site shows a bot check. I did not work around any of these. Where a paper sat only on such a site, it is listed above as abstract-only or not read.

---

## Design implications

Each item names something an app like this could do, the test that would show whether it works, the sources behind it, and a strength rating. The rating describes the underlying research finding. No item has been tested as an app feature, in India, or in a casual mobile game, so every one of them is a hypothesis for the product to test.

Strength scale: **strong** means experiments replicated by more than one lab; **moderate** means at least one experiment, or several correlational studies that agree; **weak** means a single small or uncontrolled study, or evidence from a distant setting; **opinion** means reasoning by analogy or expert view.

### Getting a first match started

1. **Make live voice the default for a first match, keep text available, and do not add video for bonding.**
   Evidence: voice produced more liking and enjoyment than text between strangers, and video added nothing ([Kumar & Epley 2021](https://doi.org/10.1037/xge0000962) [F]; [Bevis et al. 2026](https://doi.org/10.1038/s41467-026-71669-5) [P]); adding voice raised liking and trust in gaming guilds ([Williams et al. 2007](https://doi.org/10.1111/j.1468-2958.2007.00306.x) [A]); a real voice made a stranger seem more thoughtful than the same words in text, with video adding nothing, and a synthetic voice seemed colder than text ([Schroeder, Kardas & Epley 2017](https://doi.org/10.1177/0956797617713798) [F]).
   Test: randomise new pairs to voice-on-by-default or text-first; compare mutual "play again" and repeat play within 7 days.
   Strength: strong for voice over text among Western strangers; weak for this audience and setting.

2. **Treat expected awkwardness as the barrier to voice, and lower it with structure, since reassurance is unlikely to do it.**
   Evidence: people chose text because they expected voice to be awkward, and awkwardness was overestimated by about a standard deviation ([Kumar & Epley 2021](https://doi.org/10.1037/xge0000962) [F]); 84% chose writing in advance ([Bevis et al. 2026](https://doi.org/10.1038/s41467-026-71669-5) [P]); tips and encouragement did not change behaviour in a related task ([Aknin & Sandstrom 2024](https://doi.org/10.1038/s44271-024-00075-8) [F]).
   Test: compare a cold voice room with one where the game and a first prompt are already running when voice connects; measure the share of users who speak in the first 30 seconds and who stay to the end.
   Strength: moderate for the mechanism; opinion for the specific design.

3. **Start the match for people, so that nobody has to be the one who initiates.**
   Evidence: the benefit of talking to strangers appeared when people were assigned to talk; being spoken to was as good as speaking first; people assume others are less interested than they are ([Epley & Schroeder 2014](https://doi.org/10.1037/a0037323) [F]); the worry is about starting ([Schroeder, Lyons & Epley 2022](https://doi.org/10.1037/xge0001118) [A]); a signal of openness alone did not raise intention to start a conversation ([Yen et al. 2026](https://doi.org/10.1007/s10902-026-01057-9) [A]). The commuter study's authors themselves recommend lowering the barrier to starting, as receptions and icebreakers do, over trying to change personality.
   Test: automatic pairing into a running game versus a lobby where one user must invite another; measure the share of new users who complete a first voice match.
   Strength: moderate.

4. **Match on a shared spoken language, and show two or three real things in common at the start.**
   Evidence: students unfamiliar with the local language, and those who felt left out of conversations, were lonelier ([Mangali et al. 2025](https://doi.org/10.4103/ijcm.ijcm_201_23) [F]); shared music taste, religion and ethical or political views raised expected liking, while shared hobbies and a shared joke did not ([Launay & Dunbar 2015](https://doi.org/10.1371/journal.pone.0129688) [F]); similarity information raised expectations before meeting ([Sprecher 2023](https://doi.org/10.1007/s12144-021-01466-4) [F]).
   Test: show real shared tastes on the pre-match card (music is the least sensitive of the traits that worked) versus a list of shared hobbies versus no card; measure match acceptance and talk in the first minute.
   Strength: moderate that similarity cues raise willingness; weak for language matching (one institution).

5. **Do not filter matches tightly on similarity, and never display similarity that is not real.**
   Evidence: stated similarity did not change liking after an actual conversation ([Sprecher 2023](https://doi.org/10.1007/s12144-021-01466-4) [F]); actual similarity matters less after interaction and not in existing relationships ([Montoya, Horton & Kirchner 2008](https://doi.org/10.1177/0265407508096700) [A]); attitude matching had no effect on closeness ([Aron et al. 1997](https://doi.org/10.1177/0146167297234003) [F]); people underestimate how much dissimilar others want to connect ([Cooney et al. 2026](https://doi.org/10.1037/pspa0000501) [A]).
   Test: similarity-weighted matching versus language-only matching; compare repeat-pair formation, not first-match acceptance.
   Strength: moderate.

### During the game

6. **Build the question-card game on the tested structure: the same question for both players, alternating who answers first, questions that deepen gradually, and freedom to skip or stop.**
   Evidence: [Aron et al. 1997](https://doi.org/10.1177/0146167297234003) [F] (d=0.88 against small talk); independent replication, including over video ([Sprecher 2021](https://doi.org/10.1177/0265407521996055) [A]); turn-taking beat one-sided disclosure ([Sprecher & Treger 2015](https://doi.org/10.1111/pere.12090) [A]); a 15-minute, three-stage version has been used over video ([Sprecher 2023](https://doi.org/10.1007/s12144-021-01466-4) [F]).
   Test: reciprocal escalating cards versus a shuffled deck versus free chat; measure a one-item closeness rating after the match and repeat play with the same partner.
   Strength: strong for closeness right after a session; weak for lasting friendship.

7. **Give every match a topic or task; do not spend heavily on finding cleverer questions.**
   Evidence: a set topic gave more liking than an open-ended chat, and "interesting" prompts did no better than mundane ones ([Atir, Wald & Epley 2022](https://doi.org/10.1073/pnas.2206992119) [F]); deeper talk was less awkward than expected ([Kardas, Kumar & Epley 2022](https://doi.org/10.1037/pspa0000281) [A]).
   Test: within the card game, vary depth and topic sets while holding the turn structure constant.
   Strength: moderate.

8. **Reward listening and follow-up questions more than talking.**
   Evidence: follow-up questions increased liking and people did not anticipate this ([Huang et al. 2017](https://doi.org/10.1037/pspi0000097) [A]); responsiveness carried the effect of interaction on liking ([Reis et al. 2011](https://doi.org/10.1037/a0022885) [A]; [Sprecher & Treger 2015](https://doi.org/10.1111/pere.12090) [A]); people enjoyed conversations more when they spoke a smaller share ([Sandstrom et al. 2016](https://doi.org/10.1371/journal.pone.0158834) [A], a small pilot).
   Test: a card mechanic that offers "ask one follow-up" before the next card, versus none; measure partner-rated liking.
   Strength: moderate for the finding; opinion for the mechanic.

9. **Prefer game modes where the two players need each other and have a reason to talk, and track conversational turns per match.**
   Evidence: interdependence and cooperation each raised closeness between strangers, with the interdependence effect explained by more conversational turns ([Depping & Mandryk 2017](https://doi.org/10.1145/3116595.3116639) [A]); a game built trust more reliably than an icebreaker ([Depping et al. 2016](https://doi.org/10.1145/2967934.2968097) [A]); cooperative play raised liking even without talk ([Dabbish 2008](https://doi.org/10.1145/1460563.1460620) [A]); interdependence predicted in-game social capital more than cooperation did ([Depping, Johanson & Mandryk 2018](https://doi.org/10.1145/3242671.3242702) [A]); features of talk best predicted affiliation between stranger pairs ([Frommel et al. 2020](https://arxiv.org/abs/2003.03438) [A]).
   Test: for new stranger pairs, team Ludo or a two-person quiz against the clock versus head-to-head play; compare talk, closeness rating and mutual "play again".
   Strength: moderate. All four sources were read as abstracts, and no study covers competitive casual board games.

10. **Treat safety as a condition of offering voice: opt-in microphone, instant mute and leave without penalty, visible and fast response to reports.**
    Evidence: a female voice drew about three times as many negative comments in multiplayer matches ([Kuznekoff & Rose 2013](https://doi.org/10.1177/1461444812458271) [A]); harassment predicted women leaving, and seeing the company respond mattered ([Fox & Tang 2017](https://doi.org/10.1177/1461444816635778) [A]); toxicity predicted lower in-game social capital ([Depping, Johanson & Mandryk 2018](https://doi.org/10.1145/3242671.3242702) [A]).
    Test: track reports per voice-minute and 30-day retention by gender; test whether telling a reporter what was done changes whether they return.
    Strength: moderate, from Western console and PC shooters; no Indian data.

### Right after a first match

11. **Ask each player privately whether they enjoyed the match, and show a "yes" to the other player. Use only the real answer.**
    Evidence: after a first conversation people underestimate how much they were liked, by 0.4 to 0.7 points on a 7-point scale, and most of all when shy ([Boothby et al. 2018](https://doi.org/10.1177/0956797618783714) [F]); the gap appears over video and people cannot judge how much they are liked ([Sprecher 2023](https://doi.org/10.1007/s12144-021-01466-4) [F]); independent replication ([Sprecher 2026](https://doi.org/10.1080/00224545.2025.2576765) [A]).
    Test: reveal versus no reveal; measure friend-request rate, acceptance, and second matches within 7 days, split by self-rated shyness.
    Strength: strong that the gap exists; the remedy is untested (opinion).

12. **Offer the rematch or friend request to both players at the same moment, and complete it only if both say yes.**
    Evidence: people were much more willing to be contacted than to make contact (d=.70), and observers predicted that 57% would message a lapsed friend when 28% and 37% did ([Aknin & Sandstrom 2024](https://doi.org/10.1038/s44271-024-00075-8) [F]); people assume others are uninterested ([Epley & Schroeder 2014](https://doi.org/10.1037/a0037323) [F]).
    Test: mutual blind opt-in versus a one-sided request the other person must accept or decline.
    Strength: moderate for the mechanism; opinion for the design.

13. **Prompt for the next game at the end of this one; do not wait for a later reminder.**
    Evidence: optimism about a new acquaintance faded within one to two weeks ([Atir & Epley 2026](https://doi.org/10.1037/pspa0000483) [A]); only 35% of pairs did anything together in the weeks after a closeness session ([Aron et al. 1997](https://doi.org/10.1177/0146167297234003) [F]); first impressions predicted the relationship nine weeks on ([Sunnafrank & Ramirez 2004](https://doi.org/10.1177/0265407504042837) [A]); older experiments, known to me only through a review, found that expecting to meet a stranger again raised expected liking ([as described in Sprecher 2023](https://doi.org/10.1007/s12144-021-01466-4) [S]).
    Test: an end-of-match "one more round" or "same time tomorrow" prompt versus a notification a day later; measure second matches with the same partner.
    Strength: moderate.

14. **Give matches natural stopping points and a mutual "one more round" choice, so nobody has to hang up on anyone.**
    Evidence: conversations almost never end when either person wants ([Mastroianni et al. 2021](https://doi.org/10.1073/pnas.2011809118) [A]); people expect enjoyment to fall with time and it does not ([Kardas, Schroeder & O'Brien 2022](https://doi.org/10.1037/pspi0000379) [A]); longer first conversations produced more liking ([Boothby et al. 2018](https://doi.org/10.1177/0956797618783714) [F]).
    Test: round-based sessions with a mutual continue prompt versus an open-ended room; measure session length and end-of-session ratings.
    Strength: moderate for the phenomenon; opinion for the design.

### Turning one match into a friendship

15. **Favour the same people again over a stream of new strangers, and count repeat pairs as the main success measure.**
    Evidence: more interaction with the same person produced more liking ([Reis et al. 2011](https://doi.org/10.1037/a0022885) [A]); friendship needs tens of hours ([Hall 2019](https://doi.org/10.1177/0265407518761225) [A], with thresholds from [S] sources only); friends predicted staying and non-friend contacts predicted leaving ([Park et al. 2017](https://arxiv.org/abs/1702.08005) [T]); long runs of play together identified friends ([Mason & Clauset 2013](https://doi.org/10.1145/2441776.2441820) [T]); strong ties, not many weak ones, went with less loneliness ([Mandryk et al. 2020](https://doi.org/10.3389/fpsyg.2020.02165) [F]).
    Test: weight matchmaking towards mutually opted-in past partners versus always-new partners; measure the number of partners a user has played with on three or more separate days.
    Strength: moderate (one experiment plus agreeing correlational data).

16. **Show shared history as a plain record, without a streak that breaks.**
    Evidence: familiarity predicted willingness to make contact ([Aknin & Sandstrom 2024](https://doi.org/10.1038/s44271-024-00075-8) [F]); the only streak study found links with fear of missing out and problematic phone use, and no demonstrated friendship benefit ([van Essen & Van Ouytsel 2023](https://doi.org/10.1016/j.teler.2023.100087) [A]).
    Test: "you have played 12 times" versus a daily streak counter versus nothing; measure repeat play and also self-reported pressure and regret.
    Strength: weak (adolescents, cross-sectional, another product).

17. **For pairs that have gone quiet, make the first move cheap and tie it to a real event; do not send guilt.**
    Evidence: only 28% and 37% messaged a lapsed friend they wanted to reconnect with; three minutes of practice raised the rate from 31% to 53% while persuasion did nothing; a birthday was the most accepted reason to get in touch ([Aknin & Sandstrom 2024](https://doi.org/10.1038/s44271-024-00075-8) [F]); friendships decay without contact or shared activity ([Roberts & Dunbar 2015](https://doi.org/10.1007/s12110-015-9242-7) [F]).
    Test: a one-tap invite shown when a past partner is actually online, versus a generic "we miss you" message; measure invitations sent and accepted.
    Strength: moderate for the reluctance and for practice; opinion for the prompt.

18. **Be honest about time: say that friendships take many sessions over weeks, and help pairs find a regular slot.**
    Evidence: hours together and leisure activity predicted friendship ([Hall 2019](https://doi.org/10.1177/0265407518761225) [A]); young adults were satisfied with how many friends they had and dissatisfied with time spent, and their loneliness tracked disrupted routine ([Hall, Pennington & Holmstrom 2025](https://doi.org/10.1371/journal.pone.0334787) [F]).
    Test: an optional recurring game time for a pair versus none; measure weeks in which the pair played.
    Strength: weak to moderate.

19. **Do not use time in the app as a success measure.**
    Evidence: compulsive play went with more loneliness even though it built ties, while play that fitted around life went with less ([Mandryk et al. 2020](https://doi.org/10.3389/fpsyg.2020.02165) [F]).
    Test: report loneliness and repeat-pair measures beside usage, and check that heavy users are not the loneliest.
    Strength: weak to moderate (cross-sectional, one PC game).

20. **Let friendships spread through existing friends, with friends kept on the same side.**
    Evidence: 13% to 20% of the friends people named were met through another friend, against about 6% met online ([Pennington, Hall & Holmstrom 2024](https://doi.org/10.1371/journal.pone.0305834) [F]); pairs who were friends offline as well as online played together most, and players with friends on the opposing team betrayed their own teammates more ([Mason & Clauset 2013](https://doi.org/10.1145/2441776.2441820) [T]).
    Test: tables that seat one pair of friends with another pair, friends as partners, versus stranger-only matching; measure new repeat pairs formed across the two pairs.
    Strength: weak (a descriptive US survey and one shooter game); the table design is opinion.

### Positioning for young adults in India

21. **Aim onboarding at transitions: a new city, a new college, a first job.**
    Evidence: Indian students away from home ([Banerjee et al. 2026](https://doi.org/10.3390/ijerph23010050) [F]); language and feeling left out ([Mangali et al. 2025](https://doi.org/10.4103/ijcm.ijcm_201_23) [F]); US young adults in transition ([Hall, Pennington & Holmstrom 2025](https://doi.org/10.1371/journal.pone.0334787) [F]).
    Test: onboarding that asks about a recent move and matches on city and language, versus generic onboarding.
    Strength: weak (convenience samples and a US analogue).

22. **Describe the product as company and play, not as a cure for loneliness, and do not quote a headline prevalence.**
    Evidence: estimates for India range from 19% to 30% depending on the question ([Abdalla et al. 2026](https://doi.org/10.1007/s00127-025-03029-5) [P]; [Gallup & Meta 2023](https://www.gallup.com/analytics/509675/state-of-social-connections.aspx) [P]); no figure exists for young Indian adults ([Muralikrishnan & Balasundaram 2025](https://doi.org/10.1007/s44192-025-00132-6) [F]); roundtable participants said the word translates poorly ([Gloria 2022](https://www.aspeninstitute.org/wp-content/uploads/2025/05/Loneliness-in-India_1.18.22.pdf) [P]).
    Strength: opinion for the wording; strong that the numbers are unsettled.

### Measures worth collecting

- One-item closeness to the partner after a match (the overlapping-circles item used by Aron and by Launay & Dunbar), asked sparingly.
- Each player's own enjoyment and their guess at the partner's, which gives the liking gap directly.
- Conversational turns and share of speaking time per match.
- Number of partners played with on three or more separate days, and time from first to second match with the same partner.
- A short loneliness scale at long intervals, to check that heavy users are not becoming lonelier.

### Popular claims the evidence does NOT support

- **"36 questions make strangers into lasting friends, or make people fall in love."** The original paper states that the aim was temporary closeness and that loyalty and commitment are unlikely to follow; its follow-up had no control group. [Aron et al. 1997](https://doi.org/10.1177/0146167297234003) [F]
- **"Video builds more connection than voice."** Two experimental programmes found video no better than voice, and in one case slightly worse for understanding. [Kumar & Epley 2021](https://doi.org/10.1037/xge0000962) [F]; [Bevis et al. 2026](https://doi.org/10.1038/s41467-026-71669-5) [P]
- **"It takes exactly 50, 90 and 200 hours to make a friend."** The figures are approximations from self-reported hours in one US study, and the two summaries I could read give different numbers for students and adults. [Hall 2019](https://doi.org/10.1177/0265407518761225) [A]; [Greater Good Magazine, 2018](https://greatergood.berkeley.edu/article/item/how_long_does_it_take_to_make_a_friend) [S]
- **"People everywhere expect talking to a stranger to be unpleasant."** That forecast did not replicate in London. The durable findings are that the experience is positive and that people worry about starting. [Schroeder, Lyons & Epley 2022](https://doi.org/10.1037/xge0001118) [A]
- **"One good conversation cures the fear of the next."** Expectations returned to baseline within one to two weeks. [Atir & Epley 2026](https://doi.org/10.1037/pspa0000483) [A]
- **"Tell people it will go well and they will reach out."** Tips, encouragement and reframing did not raise the share who made contact; brief practice did. [Aknin & Sandstrom 2024](https://doi.org/10.1038/s44271-024-00075-8) [F]
- **"Matching on similarity produces better friendships."** Similarity raises expectations before meeting; after real interaction its effect shrinks or vanishes. [Sprecher 2023](https://doi.org/10.1007/s12144-021-01466-4) [F]; [Montoya, Horton & Kirchner 2008](https://doi.org/10.1177/0265407508096700) [A]
- **"Shared hobbies are the best thing to show two strangers."** In the one experiment read, shared hobbies did not raise expected liking of a stranger, while shared music taste and shared values did. [Launay & Dunbar 2015](https://doi.org/10.1371/journal.pone.0129688) [F]
- **"Most new friendships now start online."** In US surveys from 2022 and 2023 about 6% of the friends people named had been met online; school, work, family and friends of friends were far more common. [Pennington, Hall & Holmstrom 2024](https://doi.org/10.1371/journal.pone.0305834) [F]
- **"More connections in the app means less loneliness."** Weak in-game ties went with more loneliness in one study, and non-friend contacts predicted leaving in another. [Mandryk et al. 2020](https://doi.org/10.3389/fpsyg.2020.02165) [F]; [Park et al. 2017](https://arxiv.org/abs/1702.08005) [T]
- **"Online gaming replaces real friendships", and equally "online gaming gives people the support they lack."** A longitudinal representative study found no relation to social support in either direction. [Domahidi et al. 2018](https://doi.org/10.1080/15213269.2016.1257393) [A]
- **"Co-operative play is the key ingredient."** In survey data interdependence and low toxicity mattered more than co-operation as such. [Depping, Johanson & Mandryk 2018](https://doi.org/10.1145/3242671.3242702) [A]
- **"Streaks build friendships."** No study read here shows that; the one study found weak links with fear of missing out and problematic use in adolescents. [van Essen & Van Ouytsel 2023](https://doi.org/10.1016/j.teler.2023.100087) [A]
- **"An 'open to chat' status will get people talking."** A badge improved how wearers were seen without raising intention to start a conversation. [Yen et al. 2026](https://doi.org/10.1007/s10902-026-01057-9) [A]
- **"57% of Indians are lonely", or "half of Indian students are lonely".** The first adds "a little lonely" to the survey's lonely categories; the second comes from a median split. [Gallup & Meta 2023](https://www.gallup.com/analytics/509675/state-of-social-connections.aspx) [P]; [Mangali et al. 2025](https://doi.org/10.4103/ijcm.ijcm_201_23) [F]
- **"Familiarity always increases liking."** For repeated exposure to a stimulus the curve rises and then falls; in live interaction the effect depends on the stage of the relationship. [Montoya et al. 2017](https://doi.org/10.1037/bul0000085) [A]; [Finkel et al. 2015](https://doi.org/10.1177/1745691614561682) [A]
- **"A gaming community treats loneliness."** The one evaluation found was uncontrolled, written partly by the platform's employees, and did not measure loneliness. [Neu, Hull & Malgaroli 2026](https://doi.org/10.2196/82428) [P]

