# Ethical and legal limits on engagement design for a social and casual-gaming app in India (position as of 27 December 2026)

**This is general research, not legal advice.** It records what the sources say and what I infer from them. Every provision quoted here should be checked against the official text by an Indian lawyer before a design decision is taken on it. All web pages were fetched on 27 December 2026.

## How much was read (honest count)

- **Read in full: 19 sources.** PROG Bill 2025 (as introduced), PROG Rules 2026, two PIB releases on the Rules, the Khaitan & Co note, the CCPA Dark Patterns Guidelines 2023, five PIB releases on dark patterns, five Google Play policy pages (User Generated Content, Child Safety Standards help article, Child Endangerment, Age-Restricted Content and Functionality, Families), Johannes et al. 2021, Zagal et al. 2013, Monge Roffarello et al. 2023.
- **Read substantially in full: 5 more** (all results, discussion and limitations; some front sections skipped): Vuorre et al. 2022, Frommel & Mandryk 2022, Sambasivan et al. 2019, Montag et al. 2019, Zendle & Cairns 2018.
- **Read in part: 11** (named sections only): DPDP Act 2023, DPDP Rules 2025, IT Rules 2021, Apple App Review Guidelines, Google Play Real-Money Gambling policy, Google Play Payments policy (one sentence), AdMob Families help page, Gray et al. 2018, Mathur et al. 2019, FTC staff report 2022, EU DSA Article 25 (via a mirror).
- **Secondary summary only: 8** (a tool summarised the page for me; I did not see the full text): SCC Online, Bar & Bench/Lex Consult, LiveLaw, two Chambers articles, Supreme Court Observer, Context (Thomson Reuters Foundation), FTC press release.
- **Abstract only: 4**: Lukoff et al. 2021, Pielot & Rello 2017, Katsaros et al. 2022, Matias 2019.
- **Named in the brief but not read** (nothing below is attributed to them): Snapchat-streak studies (e.g. van Essen & Van Ouytsel 2023), Fitz et al. 2019 on notification batching, Zendle, Meyer & Over 2019, ADL "Hate is No Game", Plan International, the LocalCircles survey itself, DSA recital 67, the Consumer Protection Act 2019 itself, the enacted text of the PROG Act, the CCPA's individual orders.

The read-depth of each source is in the source register at the end. Vendor and law-firm material is labelled as opinion where used.

---

## 1. Which engagement mechanics are classed as manipulative, by whom, and why

### Takeaway

The taxonomies agree on a core of deceptive or coercive patterns: false urgency and scarcity, shaming the "no" option, nagging, disguised ads, hidden costs, hard exits, and fake or impersonated social activity. Those are also the ones regulators have written into rules. The mechanics this app actually uses (streaks, daily missions, a random bonus, social notifications, a next-game loop) sit in a second, softer group that researchers call "seductive" rather than deceptive. The literature treats that group as context-dependent: harmful when it creates obligation, hides time, or cannot be switched off, and acceptable when it is optional and honest.

### Cited Findings

**Zagal, Björk & Lewis (2013), game dark patterns**

- They define a dark game design pattern as one used intentionally by a game's creator to cause negative experiences that are against players' interests and likely to happen without their consent. Intent and lack of informed consent are what separate it from merely bad design. [Zagal et al. 2013](http://www.fdg2013.org/program/papers/paper06_zagal_etal.pdf)
- Three groups, by what the player is cheated of: time (Grinding, Playing by Appointment), money (Pay to Skip, Pre-Delivered Content, Monetized Rivalries) and social capital (Social Pyramid Schemes, Impersonation). [Zagal et al. 2013](http://www.fdg2013.org/program/papers/paper06_zagal_etal.pdf)
- Playing by Appointment means the game, not the player, sets when play must happen. The authors say a return-visit mechanic is not bad in itself; it becomes problematic when missing the appointment costs something (their example is crops that wither), and the darkness is nullified if the appointments are not needed to progress. [Zagal et al. 2013](http://www.fdg2013.org/program/papers/paper06_zagal_etal.pdf)
- Social Pyramid Schemes are dark because progress depends on recruiting friends, who then play from social obligation. Inviting friends is not the problem. Impersonation covers messages claiming a friend did something they did not do, and posts or invitations sent in the player's name. [Zagal et al. 2013](http://www.fdg2013.org/program/papers/paper06_zagal_etal.pdf)
- They leave "psychological tricks" such as artificial scarcity as a grey area, and they exclude gambling from dark patterns on the ground that the player is complicit. They also argue a pattern stops being dark once players understand it and can consent. [Zagal et al. 2013](http://www.fdg2013.org/program/papers/paper06_zagal_etal.pdf)

**Gray, Kou, Battles, Hoggatt & Toombs (2018), UX dark patterns**

- From 118 practitioner-identified examples they derive five strategies: nagging, obstruction, sneaking, interface interference and forced action. [Gray et al. 2018](https://par.nsf.gov/servlets/purl/10057203)
- Nagging is a repeated intrusion unrelated to the user's task. Their lead example is a notification-permission dialog that offers only "OK" and a deferral, with no way to decline for good. [Gray et al. 2018](https://par.nsf.gov/servlets/purl/10057203)
- Obstruction includes the "roach motel" (easy in, hard out) and Intermediate Currency, where real money buys a virtual currency so the real cost is obscured. [Gray et al. 2018](https://par.nsf.gov/servlets/purl/10057203)
- Interface interference includes preselection, false hierarchy, disguised ads, trick questions and "toying with emotion" (their examples: a resetting countdown timer and a demeaning decline button). [Gray et al. 2018](https://par.nsf.gov/servlets/purl/10057203)
- Forced action includes Social Pyramid (recruiting required for features) and Gamification, where parts of a service can only be earned through repeated, possibly unwanted use; grinding is their example. [Gray et al. 2018](https://par.nsf.gov/servlets/purl/10057203)

**Mathur et al. (2019), shopping sites**

- A crawl of about 53,000 product pages on about 11,000 shopping sites found 1,818 dark-pattern instances of 15 types in 7 categories (Sneaking, Urgency, Misdirection, Social Proof, Scarcity, Obstruction, Forced Action), on about 11.1% of sites. 183 sites used outright deception. [Mathur et al. 2019](https://arxiv.org/abs/1907.07032)
- They explain why a pattern is manipulative on five dimensions: asymmetric (unequal burden on choices), covert (the effect is hidden), deceptive (induces false beliefs), hides information, and restrictive (removes choices). They link each type to a bias such as scarcity, default, framing, bandwagon or sunk cost. [Mathur et al. 2019](https://arxiv.org/abs/1907.07032)
- The study covers shopping sites and text interfaces only. It did not study games. [Mathur et al. 2019](https://arxiv.org/abs/1907.07032)

**Monge Roffarello, Lukoff & De Russis (2023), attention-capture damaging patterns**

- A systematic review of 43 HCI papers defines an attention-capture damaging pattern as a recurring interface pattern that exploits psychological vulnerabilities to capture attention, often leaving users having lost track of their goals and of time and control, and later regretting it. [Monge Roffarello et al. 2023](https://doi.org/10.1145/3544548.3580729)
- Five identifying criteria: exploits known biases (variable rewards are named), automates the experience so no decision is needed, makes users lose track of goals, makes them lose their sense of time and control, and leads to regret. [Monge Roffarello et al. 2023](https://doi.org/10.1145/3544548.3580729)
- Eleven patterns: Infinite Scroll, Casino Pull-to-refresh, Neverending Autoplay, Guilty Pleasure Recommendations, Disguised Ads and Recommendations, Recapture Notifications, Playing by Appointment, Grinding, Attentional Roach Motel, Time Fog, Fake Social Notifications. [Monge Roffarello et al. 2023](https://doi.org/10.1145/3544548.3580729)
- The paper gives Snapchat streaks as an example of Playing by Appointment, and full-screen mobile games that hide the phone's clock as a possible example of Time Fog. Time Fog rests on one paper. [Monge Roffarello et al. 2023](https://doi.org/10.1145/3544548.3580729)
- Recapture Notifications are sent to pull back a user who has left and usually carry unimportant information. Fake Social Notifications include messages sent in a user's name and notices about activity the user never engaged with. [Monge Roffarello et al. 2023](https://doi.org/10.1145/3544548.3580729)
- Autoplay is damaging when it is neverending: no stopping cue, and the off switch hidden or absent. The authors note it can also be useful. [Monge Roffarello et al. 2023](https://doi.org/10.1145/3544548.3580729)
- Four of the eleven are deceptive (Disguised Ads, Attentional Roach Motel, Time Fog, Fake Social Notifications) and are called strong candidates for regulation. Seven are seductive, and the authors say drawing the line there is hard because users sometimes want to be seduced. They endorse treating these patterns as things to use with care, not as things never to use, and say more time in an app does not by itself show harm. [Monge Roffarello et al. 2023](https://doi.org/10.1145/3544548.3580729)
- Their suggested alternatives: let users switch off distracting features, show the expected time cost, let users save things for later, and keep ads clearly marked. [Monge Roffarello et al. 2023](https://doi.org/10.1145/3544548.3580729)

**FTC staff report (September 2022)**

- The report describes dark patterns as "design practices that trick or manipulate users into making choices they would not otherwise have made and that may cause harm", and says they are stronger in combination. [FTC 2022](https://www.ftc.gov/system/files/ftc_gov/pdf/P214800%20Dark%20Patterns%20Report%209.14.2022%20-%20FINAL.pdf)
- Appendix A lists, among others: false activity messages, false low-stock and high-demand messages, baseless countdown timers, roadblocks to cancellation, "Immortal Accounts" (hard or impossible to delete), Intermediate Currency (its example is coins in kids' apps), disguised ads, bait and switch, Auto-Play "in a manner that is unexpected or harmful", Nagging (including "Yes / Not Now" prompts), forced registration, "Pay-to-Play or Grinding" (a free version made so laborious that the player is induced to pay), friend spam and social pyramid schemes, confirm shaming, preselection. [FTC 2022](https://www.ftc.gov/system/files/ftc_gov/pdf/P214800%20Dark%20Patterns%20Report%209.14.2022%20-%20FINAL.pdf)
- It says firms that target a specific audience such as children must consider how that audience perceives their design, and that consent to charges must be an affirmative, unambiguous act by the account holder. [FTC 2022](https://www.ftc.gov/system/files/ftc_gov/pdf/P214800%20Dark%20Patterns%20Report%209.14.2022%20-%20FINAL.pdf)
- The Commission voted 5–0 on 15 September 2022 to release it. [FTC press release](https://www.ftc.gov/news-events/news/press-releases/2022/09/ftc-report-shows-rise-sophisticated-dark-patterns-designed-trick-trap-consumers) (secondary summary)

**EU Digital Services Act, Article 25 (Regulation (EU) 2022/2065, 19 October 2022)**

- Text as read on a third-party mirror, not on EUR-Lex:
  > "1. Providers of online platforms shall not design, organise or operate their online interfaces in a way that deceives or manipulates the recipients of their service or in a way that otherwise materially distorts or impairs the ability of the recipients of their service to make free and informed decisions."
  
  Paragraph 3 names three practices for possible Commission guidelines: giving more prominence to certain choices, repeatedly asking for a choice already made (especially by pop-ups), and "making the procedure for terminating a service more difficult than subscribing to it". Paragraph 2 excludes practices already covered by the Unfair Commercial Practices Directive or the GDPR. [DSA Art. 25 mirror](https://www.eu-digital-services-act.com/Digital_Services_Act_Article_25.html); official text at [EUR-Lex](https://eur-lex.europa.eu/eli/reg/2022/2065/oj)

**Montag, Lachmann, Herrlich & Zweig (2019), theory paper**

- A theoretical paper, by its own description not a systematic review and partly speculative. It links six app features to usage: endless scrolling and autoplay (no natural stopping point, time distortion), endowment and mere-exposure effects in slow-progress games, social pressure (read receipts, guild schedules), personalised feeds, social comparison and reward (likes, high-score boards), and unfinished-task tension in hard game levels. [Montag et al. 2019](https://europepmc.org/article/PMC/PMC6679162)
- The authors say it is very hard to know how much any one feature prolongs use, because outside researchers lack platform data. [Montag et al. 2019](https://europepmc.org/article/PMC/PMC6679162)

**How the app's mechanics map onto these taxonomies**

| Mechanic in the app | Classed as | By whom | When it counts as manipulative |
|---|---|---|---|
| Daily streak | Playing by Appointment | Zagal 2013; Monge Roffarello 2023 | When missing a day loses something the user needs or values; not when optional |
| Daily missions | Grinding / Gamification / engagement rewards | Zagal 2013; Gray 2018; Frommel & Mandryk 2022 (section 6) | When repetition is required to stay competitive or is designed to push a purchase (FTC "Pay-to-Play or Grinding") |
| Random bonus points | Variable reward (an exploited bias, not a named pattern) | Monge Roffarello 2023; Montag 2019 | When it drives compulsive checking; a paid version would be a loot box |
| Earned coins | Not Intermediate Currency, because nothing is bought | Gray 2018; FTC 2022 | Would become one if coins were sold |
| Social notifications | Recapture Notifications; Fake Social Notifications / Impersonation | Monge Roffarello 2023; Zagal 2013 | When sent to restart a session with unimportant content, or when fabricated or sent in a user's name |
| Friends row, invites | Social Pyramid Scheme; friend spam | Zagal 2013; Gray 2018; FTC 2022 | When progress or rewards depend on recruiting, or contacts are messaged without real consent |
| Next-game loop | Neverending Autoplay; Auto-Play | Monge Roffarello 2023; FTC 2022 | When the next game starts with no stopping cue and no way to turn it off |
| Ads with a paid removal | Disguised ads; nagging; false urgency; confirm shaming; bait and switch | All taxonomies; CCPA (section 2) | When ads blend with content, the close button misleads, or the upsell uses pressure or shame |
| Logout and account deletion | Roach Motel / Immortal Accounts | Gray 2018; FTC 2022; Monge Roffarello 2023; DSA Art. 25(3)(c) | When leaving is harder than joining |
| Full-screen play hiding the clock | Time Fog | Monge Roffarello 2023 (one source paper) | When time awareness is deliberately reduced |

### Inferences

- The product owner's three rules (no fake scarcity, no guilt messages, nothing that makes leaving hard) correspond to the patterns every taxonomy and both regulators agree on: false urgency/scarcity, confirm shaming, and roach motel. They are the least contested part of the field.
- The owner's rules do not yet cover the "seductive" group. On the sources read, the tests to apply to streaks, missions, the next-game loop and notifications are: is it optional, is anything lost by skipping it, is there a visible stopping point, can the user turn it off, and is every social signal true.
- The DSA does not bind an India-only service. It is useful as a statement of where a major regulator draws the line.

### Gaps

- Gray et al. 2018: the background and discussion were not read. Mathur et al. 2019: only the abstract, contribution summary, taxonomy and results table were read. FTC 2022: sections I–IV were read only in excerpts.
- DSA recital 67 and the small-enterprise exemption were not read. Article 25 was read on a mirror because EUR-Lex returned no content to my tools.
- The gallery site named in the Monge Roffarello paper (attentioncapture.com) served unrelated gambling content on 27 December 2026. Do not link to it.
- None of these taxonomies measures harm. They classify. Evidence on harm is in section 6.

---

## 2. India: CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023

### Takeaway

India has a binding list of 13 "specified dark patterns", in force since 30 November 2023 and enforced under the Consumer Protection Act 2019. By 2026 the CCPA was issuing penalties, including against an education platform whose users include minors. Most of the listed patterns are tied to purchases or commercial gain, so they bite hardest on this app's ad-removal purchase, its ads and its permission prompts. Whether they reach engagement mechanics with no purchase attached is unsettled.

### Cited Findings

- **Source and date.** Guidelines for Prevention and Regulation of Dark Patterns, 2023, F. No. CCPA-1/1/2023-CCPA(Reg), issued by the Central Consumer Protection Authority under section 18 of the Consumer Protection Act 2019, dated and in force 30 November 2023. [CCPA Guidelines 2023](https://www.ccpa.doca.gov.in/files/The%20Guidelines%20for%20Prevention%20and%20Regulation%20of%20Dark%20Patterns,%202023_1732707717.pdf)
- **Definition** (clause 2(e)):
  > "any practices or deceptive design pattern using user interface or user experience interactions on any platform that is designed to mislead or trick users to do something they originally did not intend or want to do, by subverting or impairing the consumer autonomy, decision making or choice, amounting to misleading advertisement or unfair trade practice or violation of consumer rights"
- **Who is covered** (clause 3): "(i) all platforms, systematically offering goods or services in India; (ii) advertisers; (iii) sellers." A "user" is any person who accesses or avails any computer resource of a platform. [CCPA Guidelines 2023](https://www.ccpa.doca.gov.in/files/The%20Guidelines%20for%20Prevention%20and%20Regulation%20of%20Dark%20Patterns,%202023_1732707717.pdf)
- **Prohibition** (clause 4): "No person, including any platform, shall engage in any dark pattern practice." Clause 5 deems engaging in any Annexure 1 practice to be a dark pattern. Clause 2(i) lets the CCPA add patterns. Clause 7 makes the CCPA's interpretation final. The Annexure's illustrations are guidance only, not binding interpretation. [CCPA Guidelines 2023](https://www.ccpa.doca.gov.in/files/The%20Guidelines%20for%20Prevention%20and%20Regulation%20of%20Dark%20Patterns,%202023_1732707717.pdf)
- **The 13 specified patterns** (Annexure 1), with the wording that matters for this app: [CCPA Guidelines 2023](https://www.ccpa.doca.gov.in/files/The%20Guidelines%20for%20Prevention%20and%20Regulation%20of%20Dark%20Patterns,%202023_1732707717.pdf)
  1. **False Urgency**: "falsely stating or implying the sense of urgency or scarcity so as to mislead a user into making an immediate purchase or taking an immediate action, which may lead to a purchase". Includes false popularity and overstated scarcity.
  2. **Basket sneaking**: adding items at checkout without consent, including by pre-ticked boxes.
  3. **Confirm shaming**: "using a phrase, video, audio or any other means to create a sense of fear or shame or ridicule or guilt in the mind of the user so as to nudge the user to act in a certain way that results in the user purchasing a product or service from the platform or continuing a subscription of a service, primarily for the purpose of making commercial gains by subverting consumer choice".
  4. **Forced action**: "forcing a user into taking an action that would require the user to buy any additional goods or subscribe or sign up for an unrelated service or share personal information in order to buy or subscribe to the product or service originally intended". Illustrations include forcing users to share contacts or social networks, and making privacy settings hard to change.
  5. **Subscription trap**: cancellation made impossible or complex, the cancel option hidden, payment details forced for a free trial.
  6. **Interface interference**: "a design element that manipulates the user interface in ways that (a) highlights certain specific information; and (b) obscures other relevant information… to misdirect a user from taking an action as desired". Illustrations: a light-coloured "No", and an "X" that opens another ad.
  7. **Bait and switch**.
  8. **Drip pricing**, including where "a product or service is advertised as free without appropriate disclosure of the fact that the continuation of use requires in-app purchase".
  9. **Disguised advertisement**: "posing, masking advertisements as other types of content such as user generated content or new articles or false advertisements, which are designed to blend in with the rest of an interface in order to trick customers into clicking on them".
  10. **Nagging**: "a dark pattern practice due to which a user is disrupted and annoyed by repeated and persistent interactions, in the form of requests, information, options, or interruptions, to effectuate a transaction and make some commercial gains, unless specifically permitted by the user". Illustrations include a "constant request to turn on or accept notifications or cookies with no option to say 'NO'".
  11. **Trick question**. 12. **SaaS billing**. 13. **Rogue malwares**.
- **Legal footing.** The government treats dark patterns as "unfair trade practices" under the Consumer Protection Act 2019. [PIB, 8 Dec 2023](https://www.pib.gov.in/PressReleasePage.aspx?PRID=1983994); [PIB, 22 Jul 2025](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2146813)
- **Advisory of 5 June 2025.** The CCPA told e-commerce platforms to self-audit for dark patterns within three months and encouraged self-declarations. It had already issued notices in some cases, and a Joint Working Group was formed. [PIB, 7 Jun 2025](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2134765)
- **Reach beyond marketplaces.** After 26 platforms filed self-declarations, the CCPA urged all other e-commerce platforms, service providers and app developers to follow. [PIB, 20 Nov 2025](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2191948)
- **Penalties, June 2026.** The CCPA fined PhysicsWallah ₹5 lakh (pre-selected ₹10 donation as basket sneaking; emotional messaging as confirm shaming; "free" courses requiring a mobile number or email as forced action) and McAfee ₹1 lakh ("Renew Now" against "Accept Risk" as confirm shaming, interface interference, trick question and forced action). It relied on CPA 2019 sections 2(9), 2(28) and 2(47) and E-Commerce Rules 4(3) and 4(9), and noted that many of the education platform's users are students, including minors. [PIB, 3 Jun 2026](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2268302)
- The CCPA's stated standard in that release: "Consumer consent cannot be assumed through pre-selected options and must always be obtained through a clear and affirmative action". [PIB, 3 Jun 2026](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2268302)
- **Later orders (secondary, law-firm viewpoint, opinion).** A September 2026 article reports seven platforms penalised and two given corrective directions, about ₹20 lakh in total and ₹1–7 lakh each, including a coaching site fined for a recurring 24-hour countdown timer as false urgency and an airline made to change a "No I will take risk" decline label. It gives the statutory ceilings as ₹10 lakh for a first contravention and ₹50 lakh for later ones under CPA section 21. Its advice: defaults unselected, neutral opt-out wording with comparable prominence, urgency claims backed by evidence, and leaving no harder than joining. [Bar & Bench / Lex Consult, 1 Sep 2026](https://www.barandbench.com/law-firms/view-point/from-nudge-to-notice-what-indias-dark-pattern-orders-mean-for-digital-business)

### Inferences

- The app is a "platform… systematically offering… services in India" on any ordinary reading, and it sells one thing (ad removal). I infer the Guidelines apply to it. The Google ads shown in the app also bring the "advertisers" limb and the disguised-advertisement pattern into play.
- False urgency, confirm shaming and nagging are each worded around a purchase, a subscription or "commercial gains". A guilt message whose only aim is to bring a user back to a free game is not plainly within the confirm-shaming wording. It could still be argued to fall within the general definition in clause 2(e) or the nagging wording, because return visits earn ad revenue. This is a lawyer question, not a safe harbour.
- The nagging illustration matches a common mobile pattern exactly: asking again and again for notification permission with no real "No".
- The owner's existing rules already satisfy patterns 1, 3 and 5 in spirit. The unaddressed exposures are in the ad experience (patterns 6, 7, 9), the "free" positioning with a paid ad removal (pattern 8), permission prompts (pattern 10) and contact access for friend-finding (pattern 4).

### Gaps

- I did not read the Consumer Protection Act 2019, the E-Commerce Rules 2020 or any CCPA order. The penalty ceilings come from a law-firm article.
- Search results (not read) mentioned press reports of nine platforms fined in August 2026 and a December 2026 report naming a different list of companies. The two lists conflict and neither is verified.
- I found no CCPA action against a game or social app for an engagement-only mechanic.
- Whether the CCPA has added patterns under clause 2(i) since 2023 was not checked beyond the PIB releases.

---

## 3. India: DPDP Act 2023 and DPDP Rules 2025 (children's data)

### Takeaway

Under Indian data law a child is anyone under 18. Once the children's provisions commence, the app must have a parent's verifiable consent before processing any personal data of an under-18 user, and must not track, behaviourally monitor or target ads at them. As of December 2026 those duties are not yet in force; the Rules put them 18 months after 14 November 2025, which is mid-May 2027. An app that does not ask age cannot show it is complying. This is the largest unaddressed legal exposure in the product as described.

### Cited Findings

- **Act and date.** Digital Personal Data Protection Act 2023 (Act 22 of 2023), Gazette of India 11–12 August 2023. [DPDP Act 2023](https://www.meity.gov.in/static/uploads/2024/06/2bf1f0e9f04e6fb4f8fef35e82c42aa5.pdf)
- **Child** (section 2(f)): "an individual who has not completed the age of eighteen years". [DPDP Act 2023](https://www.meity.gov.in/static/uploads/2024/06/2bf1f0e9f04e6fb4f8fef35e82c42aa5.pdf)
- **Consent standard** (section 6(1)): consent "shall be free, specific, informed, unconditional and unambiguous with a clear affirmative action". [DPDP Act 2023](https://www.meity.gov.in/static/uploads/2024/06/2bf1f0e9f04e6fb4f8fef35e82c42aa5.pdf)
- **Section 9** as published in 2023: [DPDP Act 2023](https://www.meity.gov.in/static/uploads/2024/06/2bf1f0e9f04e6fb4f8fef35e82c42aa5.pdf)
  > "(1) The Data Fiduciary shall, before processing any personal data of a child or a person with disability who has a lawful guardian obtain verifiable consent of the parent of such child or the lawful guardian, as the case may be, in such manner as may be prescribed."
  >
  > "(2) A Data Fiduciary shall not undertake such processing of personal data that is likely to cause any detrimental effect on the well-being of a child."
  >
  > "(3) A Data Fiduciary shall not undertake tracking or behavioural monitoring of children or targeted advertising directed at children."
  
  Section 9(4) allows exemptions for prescribed classes and purposes. Section 9(5) lets the government notify an age above which a "verifiably safe" fiduciary is exempt.
- **Rules and date.** Digital Personal Data Protection Rules 2025, G.S.R. 846(E), dated 13 November 2025, published 14 November 2025. [DPDP Rules 2025](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf)
- **Commencement** (Rule 1): Rules 1, 2 and 17–21 on publication; Rule 4 one year later; and "(4) Rules 3, 5 to 16, 22 and 23 shall come into force eighteen months after the date of publication of this Gazette." Rule 10 (parental consent) and Rule 12 (exemptions) are in the last group. [DPDP Rules 2025](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf)
- **How parental consent is verified** (Rule 10(1)): the fiduciary must adopt "appropriate technical and organisational measures to ensure that verifiable consent of the parent is obtained before the processing of any personal data of a child" and must use due diligence to check that the person claiming to be the parent is an identifiable adult, by reference to "(a) reliable details of identity and age of the individual available with the Data Fiduciary; or (b) details of identity and age, voluntarily provided— (i) by the individual; or (ii) through a virtual token mapped to such details, which is issued by an authorised entity." The Rule gives four illustrations, including a child who declares she is a child and a Digital Locker token. [DPDP Rules 2025](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf)
- **Exemptions** (Rule 12 and Fourth Schedule). Sections 9(1) and 9(3) do not apply to listed classes (health, education, crèche and transport providers) and listed purposes. The purposes include processing "For confirmation by the Data Fiduciary that the Data Principal is not a child and observance of due diligence under rule 10", and ensuring that harmful information, services or advertisements are not accessible to a child. There is no exemption for games or social apps. [DPDP Rules 2025](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf)
- **Enforcement status (secondary, a law-student article, opinion).** As of a report dated 1 August 2026 the Data Protection Board had no chairperson or members. Substantive duties, including verifiable parental consent, start around 13 May 2027, and penalty exposure is not engaged before then. The article places breaches of the children's provisions in the ₹200 crore penalty tier. [LiveLaw, 10 Sep 2026](https://www.livelaw.in/lawschool/articles/compliance-without-court-what-dpdpa-board-vacancy-means-may2027-549463)
- **Proposal to shorten the timeline (secondary, law-firm explainer, opinion).** In January 2026 MeitY proposed cutting the period from 18 to 12 months, focused on Significant Data Fiduciaries. The article describes a proposal, not a final rule. [Chambers / S.S. Rana, 23 Feb 2026](https://chambers.com/articles/meity-plans-to-cut-short-dpdp-compliance-timeline-and-notify-cross-border-restrictions-for-sdfs)
- **October 2026 correction (secondary, law-firm article, opinion).** A Removal of Difficulties Order dated 5 October 2026 changed the section 9 wording to "child or of a person with disability", described as editorial, and "audit" to "data audit" in section 10. It is said to add no new obligations. [Chambers / King Stubb & Kasiva, 13 Oct 2026](https://chambers.com/articles/dpdp-act-govt-issues-removal-of-difficulties-order-2026-on-consent-and-data-audits)

### Inferences

- Email verification at sign-up does nothing to establish age. Once section 9 applies, an app that has under-18 users and has not asked will be processing children's data without parental consent.
- Neither the Act nor the Rules, in the parts I read, says in terms that every user's age must be verified. The duty is triggered by processing a child's data. In practice the fiduciary must know who is a child, and the Fourth Schedule expressly permits processing to confirm that a user is not a child. So an age gate is the practical minimum, and its strength is a risk decision.
- Two workable routes follow. Route A: make the service 18+, ask for age at sign-up, and act on signals that a user is younger. Route B: admit under-18s with a verified parent's consent and give them a mode with no behavioural analytics and no personalised ads. Route A is far simpler and also fits the app-store position on stranger chat (section 5).
- Section 9(3) bears directly on the ad stack. Personalised Google ads and behavioural analytics on an under-18 user would be "targeted advertising" and "tracking or behavioural monitoring". Analytics used to tune engagement mechanics for a child could also raise section 9(2).
- Section 9(2) is the closest thing in Indian law to a general duty not to harm a child's wellbeing through design. It has no gaming carve-out. How regulators will read "detrimental effect" for streaks and notifications is unknown.

### Gaps

- I read only sections 2(f), 6, 9 and 33 of the Act and Rules 1, 2, 10, 12 and the Fourth Schedule. I did not read the Schedule of penalties, the notice requirements (Rule 3), or the notification bringing the Act's sections into force.
- The exact commencement date of section 9 is not confirmed from a primary source. The Rules give 18 months from 14 November 2025. Secondary sources say 13 or 14 May 2027; one search snippet (not read) gave 13 March 2027.
- Whether the January 2026 shortening proposal was finalised, and whether the Board has since been constituted, is not established. Nothing I read after September 2026 says either happened.
- I did not find any notification under section 9(5) of a lower age for "verifiably safe" services.

---

## 4. India: online gaming law (PROG Act 2025 and PROG Rules 2026)

### Takeaway

The 2025 Act bans online money games and promotes "online social games". On the wording, this app's games are online social games so long as nothing is staked and the coins cannot be bought, cashed out or used outside the app. Registration is not required unless the government notifies a category. One duty does apply now: every provider of an online social game must run a working grievance redressal mechanism. The Act's constitutional challenge is pending in the Supreme Court.

### Cited Findings

- **Status and dates.** The Promotion and Regulation of Online Gaming Act 2025 is Act 32 of 2025. I read the Bill as introduced (Bill No. 110 of 2025, Gazette 20 August 2025), not the enacted text. [PROG Bill 2025](https://egazette.gov.in/WriteReadData/2025/265615.pdf)
- The Rules are the Promotion and Regulation of Online Gaming Rules 2026, G.S.R. 303(E), 22 April 2026: "They shall come into force on the 1st day of May, 2026." [PROG Rules 2026](https://egazette.gov.in/WriteReadData/2026/271974.pdf)
- Parliament passed the Act on 21 August 2025 and it received assent on 22 August 2025. The government announced on 22 April 2026 that it would take effect on 1 May 2026. A challenge, *Head Digital Works v Union of India*, T.C.(C) No. 2484/2025, is pending before a three-judge bench; the page was last updated 27 November 2026 and does not mention a stay. [Supreme Court Observer](https://www.scobserver.in/cases/challenge-to-the-promotion-and-regulation-of-online-gaming-act-2025/) (secondary summary)
- **Online money game** (section 2(1)(g) of the Bill):
  > "an online game, irrespective of whether such game is based on skill, chance, or both, played by a user by paying fees, depositing money or other stakes in expectation of winning which entails monetary and other enrichment in return of money or other stakes; but shall not include any e-sports"
- **Online social game** (section 2(1)(i)): an online game which
  > "(i) does not involve staking of money or other stakes or participation with the expectation of winning by way of monetary gain in return of money or other stakes; (ii) may allow access through payment of a subscription fee or one-time access fee, provided that such payment is not in the nature of a stake or wager; (iii) is offered solely for entertainment, recreation or skill-development purposes; and (iv) is not an online money game or e-sport"
- **Other stakes** (section 2(1)(j)):
  > "anything recognised as equivalent or convertible to money and includes credits, coins, token or objects or any other similar thing, by whatever name called and whether it is real or virtual, which is purchased by paying money directly or by indirect means or as part of, or in relation to, an online game"
- **Duties and penalties in the Bill.** Offering an online money game is prohibited (section 5), with up to three years' imprisonment and a fine up to ₹1 crore (section 9). Section 8(3): "Every person offering, organising or facilitating any online game shall comply with the directions, orders, guidelines or codes of practice issued by the Central Government or the Authority". Non-compliance can bring a penalty up to ₹10 lakh and suspension or cancellation of registration (section 12). The preamble says money games "often use manipulative design features, addictive algorithms, bots and undisclosed agents". [PROG Bill 2025](https://egazette.gov.in/WriteReadData/2025/265615.pdf)
- **When a game's status must be determined** (Rule 8(1)): only where the Authority directs it on its own motion, the game is offered as an e-sport, or the government notifies a category of online social games. [PROG Rules 2026](https://egazette.gov.in/WriteReadData/2026/271974.pdf)
- **Factors for that determination** (Rule 9): whether fees, deposits or other stakes are paid at any stage; whether there is an expectation of winning monetary or other enrichment; how payments are used; the revenue model; and "(e) the manner in which rewards, benefits or in-game assets may be transferred, redeemed, monetised or used outside the game environment". [PROG Rules 2026](https://egazette.gov.in/WriteReadData/2026/271974.pdf)
- **Registration** (Rule 12(1)) is needed only where the government notifies it, having regard to risk of harm to users including children, scale, financial transactions and country of origin, or for e-sports. A provider must not present a game as determined or registered when it is not (Rule 15). [PROG Rules 2026](https://egazette.gov.in/WriteReadData/2026/271974.pdf); [PIB, 22 Apr 2026](https://pib.gov.in/PressReleasePage.aspx?PRID=2254606)
- **Grievance redressal** (Rule 20(1)):
  > "Every online game service provider offering an online social game or an e-sport, shall establish and maintain a functional grievance redressal mechanism for redressal of grievances from any user…"
  
  A user may appeal to the Online Gaming Authority of India within 30 days, and then to an Appellate Authority. [PROG Rules 2026](https://egazette.gov.in/WriteReadData/2026/271974.pdf)
- **User safety features** (Rule 2(1)(i)) are safeguards "having regard to the nature and risk associated with the online social game", against "financial, psychological, social, security related or content related risks". The Explanation lists "age verification or age gating mechanisms, time restrictions, parental controls, user reporting and grievance redressal mechanisms, counselling support, and fair-play and integrity monitoring tools." The Authority may issue directions and codes of practice on these (Rule 6(4)). An application for registration must state the target age group, revenue model and safety features (Rule 23). [PROG Rules 2026](https://egazette.gov.in/WriteReadData/2026/271974.pdf)
- **Official framing.** The government describes online social games as casual games for entertainment, learning or social interaction that are "generally considered safe", and lists protection from addictive design among the aims of the safety features. [PIB, 30 Apr 2026](https://pib.gov.in/PressReleasePage.aspx?PRID=2256973); [PIB, 22 Apr 2026](https://pib.gov.in/PressReleasePage.aspx?PRID=2254606)
- **Contested point: are the safety features mandatory?** The PIB release says the Rules prescribe mandatory user safety features. A law-firm note (opinion) reads the Rules as not imposing a general duty to implement each feature in every game; on its reading, details are furnished when applying for registration. The same note says the Act displaced, to the extent of conflict, the 2023 gaming amendments to the IT Rules, and warns that marketing mini-games, gamified contests and loyalty leaderboards may need re-evaluation. [PIB, 22 Apr 2026](https://pib.gov.in/PressReleasePage.aspx?PRID=2254606); [Khaitan & Co, 29 Apr 2026](https://www.khaitanco.com/sites/default/files/2026-04/29%20April%202026_ERGO_Online%20Gaming%20Rules_2026.pdf)
- **IT Rules 2021 (as updated 6 April 2023), Rule 3(2).** An intermediary must prominently publish the name and contact details of a Grievance Officer and a complaint mechanism. The officer must "acknowledge the complaint within twenty-four hours and resolve such complaint within a period of fifteen days", with certain removal requests resolved within 72 hours. Content showing an individual's private areas, nudity, sexual acts, or impersonation including morphed images must be acted on within 24 hours of the individual's complaint. [IT Rules 2021](https://www.meity.gov.in/static/uploads/2024/02/Information-Technology-Intermediary-Guidelines-and-Digital-Media-Ethics-Code-Rules-2021-updated-06.04.2023-.pdf)

### Inferences

- **Coins.** The definition of "other stakes" requires the thing to be "purchased by paying money directly or by indirect means". Coins earned only by playing, never sold and never redeemable, do not meet it. With no fees, deposits or stakes and no monetary winnings, the games fall outside "online money game" and inside "online social game". This is my reading of the Bill's wording, not a ruling.
- **Random bonus points.** A random bonus awarded after a game, with nothing paid or staked for it, involves no "staking of money or other stakes" and no monetary gain. Chance alone does not make a money game; the definition turns on stakes and enrichment, "irrespective of" skill or chance.
- **Ad-removal purchase.** A one-time payment that removes ads is not a stake or wager. The definition even allows a one-time access fee. The risk would arise if the purchase were bundled with coins, boosts or a chance-based reward, because coins obtained "by indirect means… in relation to an online game" start to look purchased.
- **What must stay true.** Rule 9(e) makes transferability and redemption a named factor. Coins should remain non-purchasable, non-transferable between users, non-redeemable for anything of money's worth, and unusable outside the app. Prizes with real-world value, paid entry and coin gifting between users are the changes most likely to alter the classification.
- **Duties now.** Rule 20 applies to every provider of an online social game, registered or not. Section 8(3) means any future direction or code of practice from the Authority on safety features will bind the app.
- **IT Rules.** A service that lets users exchange chat and voice is, on the usual reading, an "intermediary", so Rule 3 due diligence and the Grievance Officer timelines would apply alongside Rule 20. I did not read the IT Act definition, so this is an inference.

### Gaps

- The enacted Act was not read line by line; quotes are from the Bill as introduced. A corrigendum dated 28 August 2025 exists and was not read.
- The Act's own commencement notification was not read. The 1 May 2026 date for the Act comes from a secondary source; the Rules' date is from the Gazette.
- I do not know whether the government has notified any category of online social games for registration or determination, or whether the Authority has issued any direction or code of practice since May 2026.
- The outcome of the Supreme Court challenge, and any hearing after August 2026, is not known.
- The IT Rules text read is the April 2023 consolidation. Later amendments were not checked.
- State laws were not researched.

---

## 5. App-store policy: stranger chat, child safety, random rewards, ads

### Takeaway

Both stores tolerate chat inside a game but are hostile to apps whose core is connecting strangers. Apple lists random or anonymous chat among uses that can be removed without notice. Google requires apps whose core function is randomly connecting strangers to block minors, and applies its child-safety standards to social and random-chat apps whether or not children use them. Reporting, blocking, moderation and published contact details are required on both. Odds-disclosure rules attach to randomised items that are purchased, which the app's free bonus is not.

### Cited Findings

**Google Play**

- Apps with user-generated content must make users accept terms before creating content, define and prohibit objectionable content, moderate it, and provide an in-app system for reporting and blocking both content and users. Apps with one-to-one interaction must let users block each other. Monetisation features must have safeguards so they do not encourage objectionable behaviour. Apps lacking safeguards against threats, harassment or bullying, particularly toward minors, and apps that keep failing to address complaints, are violations. [Google Play UGC policy](https://support.google.com/googleplay/android-developer/answer/9876937)
- The Child Safety Standards policy applies to anonymous and random chat apps and to apps in the Social and Dating categories. A random chat app is one whose core functionality is randomly connecting users to talk with people they do not know. Requirements: published standards against child sexual abuse and exploitation, an in-app feedback mechanism, action on abuse material, compliance with child-safety laws, and a named child-safety contact. The policy says the presence or absence of child users is irrelevant. [Child Safety Standards help article](https://support.google.com/googleplay/android-developer/answer/14747720); [Child Endangerment policy](https://support.google.com/googleplay/android-developer/answer/9878809)
- Apps whose core functionality is to randomly connect users with strangers, and anonymous-communication apps, are among those required to use Play Console tools to block minors. No effective date is shown on the page. [Age-Restricted Content and Functionality](https://support.google.com/googleplay/android-developer/answer/16302250)
- The Target Audience and Content declaration must be accurate. If children are in the audience the Families requirements apply, and social apps focused on chatting with strangers or anonymously must not target children. Ads shown to children or users of unknown age must come from certified ad SDKs, with no interest-based advertising or remarketing. For those audiences the policy also bars ads that cannot be closed after five seconds, interstitials at launch, emotionally manipulative tactics to push ad viewing or purchases, and failing to distinguish virtual coins from real money. [Families policy](https://support.google.com/googleplay/android-developer/answer/9893335)
- AdMob offers an age-treatment setting for mixed-audience apps and says its tools do not relieve the publisher of legal obligations. [AdMob help](https://support.google.com/admob/answer/6223431) (read in part)
- Apps offering randomised virtual items obtained through a purchase, including loot boxes, must disclose the odds before that purchase. [Payments policy](https://support.google.com/googleplay/android-developer/answer/9858738) (one sentence read)
- The gambling policy bars wagering with real money, including items bought with money, for a prize of real-world value. For game apps, loyalty gamification or variable rewards tied to a qualifying monetary transaction are not allowed. Apps showing gambling ads must not show them to under-18s. [Real-Money Gambling, Games, and Contests](https://support.google.com/googleplay/android-developer/answer/9877032) (about three-quarters read)

**Apple (App Review Guidelines, last updated 16 October 2026)**

- Guideline 1.2: apps with user-generated content must have a method for filtering objectionable material, a mechanism to report offensive content with timely responses, the ability to block abusive users, and published contact information. Apps that end up used primarily for Chatroulette-style experiences, random or anonymous chat, or bullying, among other things, are listed as unacceptable on the App Store and liable to removal with no notice. [Apple guidelines](https://developer.apple.com/app-store/review/guidelines/)
- Guideline 2.3.6: age-rating questions must be answered honestly. Guideline 5.1.4: apps outside the Kids Category must not imply that children are the main audience. [Apple guidelines](https://developer.apple.com/app-store/review/guidelines/)
- Guideline 3.1.1: loot boxes or other mechanisms that provide randomised virtual items for purchase must disclose the odds of each item type before purchase. [Apple guidelines](https://developer.apple.com/app-store/review/guidelines/)
- Guideline 2.5.18: interstitial ads must be clearly marked, must not trick users into tapping, and need visible close or skip buttons. Apps with ads must let users report inappropriate ads. [Apple guidelines](https://developer.apple.com/app-store/review/guidelines/)
- Guideline 4.5.4: push notifications must not be required for the app to work, and must not be used for promotion or direct marketing unless the user has explicitly opted in and can opt out in the app. [Apple guidelines](https://developer.apple.com/app-store/review/guidelines/)
- Guideline 5.1.1(v): an app that supports account creation must offer account deletion within the app. Guideline 5.1.1(iv): apps must not manipulate or force people into unnecessary data access. [Apple guidelines](https://developer.apple.com/app-store/review/guidelines/)
- Guideline 5.6: apps must not prey on users, trick them into unwanted purchases, or engage in other manipulative practices inside or outside the app. [Apple guidelines](https://developer.apple.com/app-store/review/guidelines/)

### Inferences

- The decisive question for both stores is whether stranger matching is the app's "core functionality" or primary use. An app presented, built and used as games with friends, where matched play is one mode and talk happens around a game, is in a different position from one that leads with meeting strangers by voice. Store listing text, screenshots, onboarding and actual usage all feed that judgement. The risk is real either way, and because Apple reserves removal with no notice it is a business-continuity risk.
- Restricting stranger matching to adults, and friends-only play for anyone not confirmed adult, satisfies Google's minor-blocking rule if it applies and lowers the Apple risk. It also lines up with the DPDP position in section 3.
- The random bonus is not purchased, so neither store's odds-disclosure rule is triggered. If the bonus is ever tied to a purchase, or the ad-removal purchase is given a chance-based extra, Apple 3.1.1, Google's Payments policy and Google's variable-reward rule for game apps all come into play.
- Apple 4.5.4 draws a line through the notification plan: a friend's invitation or message is a service notification; a "come back and play" nudge reads as promotion and needs explicit opt-in.
- If the Play listing is in a Social category, the Child Safety Standards apply by category. If it is in a Games category, they may still apply through the random-chat definition. Publishing the standards and naming a contact is cheap and removes the doubt.

### Gaps

- Google's content-rating (IARC) policy, its Ads policy for general audiences, and its Play Console age-signal tooling were not read. The Payments and gambling policies were read only in part.
- Only the listed Apple sections were read. Apple's age-rating tiers and any India-specific storefront rules were not checked.
- Store policies change without notice. Apple's page is dated 16 October 2026; Google's pages carry no dates.
- I found no published enforcement example for a game app with stranger voice matching on either store.

---

## 6. Evidence on harm and benefit

### Takeaway

The best data on adults says time spent playing has little or no effect on wellbeing, while the quality of motivation matters: play that feels chosen goes with better wellbeing, and play that feels compelled goes with worse. That supports designing for volition and against designing for obligation. Evidence on the specific mechanics is thinner. Daily rewards and streaks have one mixed-methods survey showing both benefit and a minority experience of obligation. The random-reward evidence concerns paid loot boxes and is correlational. No source I read tested this app's combination of mechanics, Indian users, or under-18s.

### Cited Findings

**Play time and wellbeing**

- Johannes, Vuorre & Przybylski (2021) linked publisher telemetry to surveys for two games (471 and 2,756 players with telemetry; adults in the US, UK and Canada; a two-week window during the pandemic). Objective play time had a small positive association with affective wellbeing, with R² about 0.01. Felt autonomy, relatedness and enjoyment were positively related to wellbeing, and extrinsic motivation negatively. The authors call the work exploratory and correlational and say the effect is below their smallest effect of interest. Response rates were 0.21% and 1.75%, and two publishers provided in-kind data. [Johannes et al. 2021](https://europepmc.org/article/PMC/PMC8074794)
- Vuorre, Johannes, Magnusson & Przybylski (2022) followed 38,935 adult players of seven games over three waves in six weeks, with telemetry from seven publishers. Recruitment emails went to English-speaking players in eight countries including India. An extra hour of daily play changed affect by an amount not credibly different from zero (95% interval −0.09 to 0.16 on a 13-point scale), and life satisfaction likewise. Wellbeing did not predict later play time. [Vuorre et al. 2022](https://europepmc.org/article/PMC/PMC9326284)
- In the same study intrinsic motivation predicted higher later life satisfaction (0.18, interval 0.08 to 0.32) and probably higher affect. Extrinsic motivation pointed negative, with intervals that include zero. The authors conclude that the quality of play may matter more than its quantity, and that limiting or promoting play by time alone seems to bring neither benefit nor harm. [Vuorre et al. 2022](https://europepmc.org/article/PMC/PMC9326284)
- Limits the authors state: seven games only; total time is a crude measure; causal claims are tentative; initial response rates were 0.1–3.0%; the sample was 77% male with a median age of 34 and all reported being 18 or over; and results were sensitive to assumptions about who dropped out. Dropouts were younger and reported more extrinsic motivation and lower life satisfaction. [Vuorre et al. 2022](https://europepmc.org/article/PMC/PMC9326284)

**Daily rewards, missions and streaks**

- Frommel & Mandryk (2022) surveyed 178 players recruited on Amazon Mechanical Turk about "engagement rewards" (daily logins, daily quests, streaks, event rewards) across 115 games. Most experiences were positive: enjoyment, a sense of accomplishment, motivation, and a way for non-paying players to progress. [Frommel & Mandryk 2022](https://research-portal.uu.nl/ws/files/140472596/3549489.pdf)
- A second theme was the bad experience of missing out: annoyance, disappointment and frustration, worse when a streak was lost or the player fell behind others. A third, rarer but intense, was obligation: rewards felt like a chore or a job, led to late-night play, and in one case a streak of over 800 days was described as close to compulsive. Some players read the mechanic as deliberate manipulation. [Frommel & Mandryk 2022](https://research-portal.uu.nl/ws/files/140472596/3549489.pdf)
- Quantitatively, collecting rewards as a by-product of play one would do anyway was associated with intrinsic motivation and harmonious passion. Playing in order to get the reward was associated with external regulation, amotivation and obsessive passion. Effects were small (the models explained about 2–10% of variance). [Frommel & Mandryk 2022](https://research-portal.uu.nl/ws/files/140472596/3549489.pdf)
- Their design recommendations: reduce the cost of missing out (let rewards accumulate, give catch-up routes, use streaks that do not reset on a missed day, and tell players so); keep rewards as optional bonuses not tied to progression or energy gates; use them to help non-paying players. They accept this may cut daily logins and argue it protects long-term retention. [Frommel & Mandryk 2022](https://research-portal.uu.nl/ws/files/140472596/3549489.pdf)
- Limits: cross-sectional, self-reported, single coder, and a question about missing out that may have primed negative answers. The authors say they cannot show causation and do not extend the findings to wellbeing. [Frommel & Mandryk 2022](https://research-portal.uu.nl/ws/files/140472596/3549489.pdf)

**Random rewards**

- Zendle & Cairns (2018) surveyed 7,422 adult gamers recruited through Reddit. Spending on paid loot boxes was linked to problem-gambling severity (η² = 0.054), far more strongly than other in-game spending (η² = 0.004). The authors cannot tell whether loot boxes lead to problem gambling or attract people who already have it. [Zendle & Cairns 2018](https://europepmc.org/article/PMC/PMC6248934)
- That study covered only loot boxes paid for with real money. The authors say unpaid openings were not examined and need separate study. [Zendle & Cairns 2018](https://europepmc.org/article/PMC/PMC6248934)

**Attention capture, autoplay and notifications**

- The attention-capture review links variable rewards, removal of stopping points and recapture notifications to loss of control and regret, drawing mainly on studies of social media and video apps rather than games. [Monge Roffarello et al. 2023](https://doi.org/10.1145/3544548.3580729)
- In a survey of 120 US users, autoplay and recommendations mainly undermined the sense of agency, while search and playlists supported it. [Lukoff et al. 2021](https://arxiv.org/abs/2101.11778) (abstract only)
- In a 30-person study, a day without notifications left participants less distracted and more productive, but also less connected and sometimes anxious about not being responsive. [Pielot & Rello 2017](https://arxiv.org/abs/1612.02314) (abstract only)

**Contested or weak points to keep in view**

- The "addiction" framing of everyday phone and app use is itself debated, as the attention-capture review notes. Frommel & Mandryk note that classifying gaming as a disorder is controversial among games scholars. [Monge Roffarello et al. 2023](https://doi.org/10.1145/3544548.3580729); [Frommel & Mandryk 2022](https://research-portal.uu.nl/ws/files/140472596/3549489.pdf)
- Montag et al. present their mechanisms as theory and call their claim about designers' intent speculative. [Montag et al. 2019](https://europepmc.org/article/PMC/PMC6679162)
- The play-time studies cover adults who volunteered, over weeks, in seven or fewer mostly premium games. They say nothing direct about minors, heavy or problematic players, India-specific samples, or free ad-funded mobile games with daily mechanics.

### Inferences

- Taken together, the motivational finding (Johannes, Vuorre) and the reward finding (Frommel) point the same way: the same mechanic is fine when it rewards play the user wanted anyway, and harmful when it becomes the reason to play. That gives a usable design test for streaks and missions.
- Time in app is a poor measure of both success and harm. Measures of regret, sense of control and whether sessions end when the user meant them to are closer to what the literature says matters. This is my synthesis of the review's suggestion, not a tested metric.
- A free, small random bonus has no direct evidence of harm in what I read. The evidence concerns paid loot boxes. The bonus does use variable reward, which the attention-capture review names as an exploited bias, so keeping it small, non-purchasable and not the reason to start another game is a precaution, not an evidence-backed requirement.
- A streak freeze and a streak that does not reset on one missed day follow directly from Frommel & Mandryk's recommendation.

### Gaps

- No Snapchat-streak study was read. A search result described a survey of about 2,500 Belgian early adolescents finding weak links between streak engagement, fear of missing out and problematic smartphone use; I could not open the paper and attribute nothing to it.
- Fitz et al. 2019 on batching notifications and Zendle, Meyer & Over 2019 on adolescents and loot boxes were not obtained.
- I found no experiment that removes or softens a streak or daily mission and measures wellbeing, and no study of these mechanics in Indian users.
- Evidence on minors is absent from everything read in full.
- Colour, sound and animation effects on arousal or mood were outside this brief and are not covered.

---

## 7. Safety in voice and stranger-matching

### Takeaway

For women in India, unwanted contact from male strangers is the normal consequence of any feature that lets strangers reach them, and almost none of it is reported to platforms. That makes default settings matter far more than reporting tools. India-specific numbers for harassment in voice chat were not found; what exists is qualitative research, journalism and non-Indian studies. Evidence for mitigations is experimental but comes from text platforms. Evidence for automated voice moderation is vendor-reported only.

### Cited Findings

- Sambasivan et al. (2019) interviewed 199 people who identified as women in India, Pakistan and Bangladesh in 2017–18, plus six NGO staff. They did not sample for abuse victims. 72% reported online abuse. 66% reported cyberstalking, meaning constant unwanted contact from male strangers; it was 73% among Indian participants. [Sambasivan et al. 2019](https://elie.net/publication/they-dont-leave-us-alone-anywhere-we-go-gender-and-digital-abuse-in-south-asia.pdf)
- Unwanted contact arrived through any connection feature: friend requests (55%), calls and messages (34%), even the messaging function of a classifieds app. Strangers posed as women to get into friend lists and women-only groups. [Sambasivan et al. 2019](https://elie.net/publication/they-dont-leave-us-alone-anywhere-we-go-gender-and-digital-abuse-in-south-asia.pdf)
- Impersonation (15%) and leaks of personal content (14%) were less common but most damaging. A fully clothed photo, a name or a phone number in the wrong context could cause reputational harm, coercion or violence. Younger, low-income, rural, LGBTQ+ and disabled participants reported more abuse. [Sambasivan et al. 2019](https://elie.net/publication/they-dont-leave-us-alone-anywhere-we-go-gender-and-digital-abuse-in-south-asia.pdf)
- Only 2% had reported abuse to a platform and 1% to police; 47% turned to family or friends. Barriers were low awareness of reporting tools, a belief that platforms would not understand, and vocabulary: participants said "blocking" where apps say "report abuse", and "eve-teasing" for sexual harassment. NGO staff described slow, canned responses and reviewers who could not read local languages. [Sambasivan et al. 2019](https://elie.net/publication/they-dont-leave-us-alone-anywhere-we-go-gender-and-digital-abuse-in-south-asia.pdf)
- Coping was mostly self-restriction: limiting what they shared (59%), checking for mutual contacts before accepting anyone (56%), using non-face profile photos (41%), blocking (26%), and occasionally male identities (6%). Participants preferred women-only and closed groups. [Sambasivan et al. 2019](https://elie.net/publication/they-dont-leave-us-alone-anywhere-we-go-gender-and-digital-abuse-in-south-asia.pdf)
- The authors recommend region-aware defaults, safety education, local vocabulary, flexible identity (for example non-face photos), faster and more culturally informed moderation, and links to NGOs. [Sambasivan et al. 2019](https://elie.net/publication/they-dont-leave-us-alone-anywhere-we-go-gender-and-digital-abuse-in-south-asia.pdf)
- A 2023 news feature reports Indian women gamers being abused, including rape threats, when they speak on voice chat, and women-only tournaments being set up as safe spaces. It cites a Lumikai figure that 43% of India's 507 million gamers are female and a LocalCircles survey in which 86% of urban Indian women internet users were concerned about trolling, harassment or abuse. [Context / Thomson Reuters Foundation, 15 May 2023](https://www.context.news/digital-divides/indian-girl-gamers-fight-keyboard-warriors-and-online-abuse) (secondary summary; journalism)
- In a randomised field experiment across 2,190 discussions in a 13-million-member science forum, posting the community rules at the top of a discussion raised newcomers' rule compliance by more than 8 percentage points and newcomer participation by about 70%. [Matias 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6525516/) (abstract and significance statement only)
- In a randomised experiment on Twitter, prompting users to reconsider a post flagged as offensive led to 6% fewer offensive posts, with fewer offensive posts later and fewer offensive replies. [Katsaros et al. 2022](https://arxiv.org/abs/2112.00773) (abstract only)
- Apple and Google both require blocking, reporting and moderation for user-generated content, and Google names insufficient safeguards against harassment as a violation (section 5). [Google Play UGC policy](https://support.google.com/googleplay/android-developer/answer/9876937); [Apple guidelines](https://developer.apple.com/app-store/review/guidelines/)
- The IT Rules require action within 24 hours on an individual's complaint about intimate or impersonating content (section 4). [IT Rules 2021](https://www.meity.gov.in/static/uploads/2024/02/Information-Technology-Intermediary-Guidelines-and-Digital-Media-Ethics-Code-Rules-2021-updated-06.04.2023-.pdf)

### Inferences

- Since reporting was almost never used, a design that relies on reports will miss most abuse. Protection has to sit in defaults: who can reach whom, what a stranger can see, and what carries over after a match ends.
- The findings suggest these defaults for matched strangers: no direct message, call or friend request without both sides agreeing; no persistent contact route after the game unless both opt in; no exposure of phone number, email or real name; avatars and display names that do not require a face or gender; and block as the most visible action, worded as users say it.
- Voice reveals gender in a way text does not. Letting a player join matched games with voice off by default, or with text and stickers only, and still play fully, addresses the pattern described in the journalism. This is a reasoned inference, not a tested intervention.
- Showing short room rules when a matched game starts, and a reconsider prompt on abusive text, are the two mitigations with experimental support. Both were tested in text settings among mostly Western users, so their effect in Indian voice rooms is unknown.
- Friends-only and women-only room options match the preferences reported in the South Asian study. Women-only spaces carry an impersonation risk the same study documents.
- A stranger-matching flow that pressures users to add each other, or rewards adding strangers, works against all of the above and also resembles the Social Pyramid pattern.

### Gaps

- No India-specific prevalence figure for harassment in voice chat or in games was found. The 86% figure is about concern among women internet users generally, and I did not read the survey.
- Sambasivan et al. is qualitative, from 2017–18, and about social media broadly. Its percentages describe the sample and are not population estimates; the authors think they are underestimates.
- Independent evidence on automated voice moderation was not found. Search results showed only vendor case studies (for example a claimed 70% drop in toxic voice incidents at one company, bundled with other changes). Treat these as marketing.
- ADL's gaming harassment surveys, Plan International's report and other large surveys were not read.
- The Matias and Katsaros papers were read as abstracts only.
- Indian criminal law on harassment and the POCSO Act were outside what I read and matter for any incident involving a minor.

---

## Design implications

Strength labels: **binding rule** (statute, rule or statutory guideline in force), **binding from commencement** (enacted, not yet in force), **policy requirement** (app-store rule), **strong / moderate / weak evidence**, **opinion**. Where a binding rule's application to this app rests on my reading, that is said.

### (a) Must do and must not do

| # | Requirement | Provision or policy | Strength |
|---|---|---|---|
| 1 | Keep coins impossible to buy, transfer, redeem or use outside the app. No paid entry, stakes, or prizes with money's worth. Do not bundle coins or chance rewards with the ad-removal purchase. | PROG Act s. 2(1)(g), (i), (j), s. 5; PROG Rules r. 9(e) | Binding rule; classification is my reading of the Bill text |
| 2 | Run a working grievance redressal mechanism for users, and be ready for appeals to the Authority. | PROG Rules r. 20(1) | Binding rule |
| 3 | Publish a Grievance Officer's name and contact and a complaint route in the app; acknowledge in 24 hours, resolve in 15 days; act within 24 hours on intimate or impersonation content. | IT Rules 2021 r. 3(2) | Binding rule; applies if the app is an intermediary (my inference); 2023 text |
| 4 | Do not describe the app as registered or determined by the gaming Authority. Follow any direction or code of practice it issues. | PROG Rules r. 15; PROG Act s. 8(3), s. 12 | Binding rule |
| 5 | No false urgency or scarcity: no fake timers, fake "players waiting" counts or invented limited offers, above all near the ad-removal purchase. | CCPA Guidelines cl. 4–5, Annexure 1(1) | Binding rule |
| 6 | No shame, fear or guilt wording on declining the purchase; decline options neutral and equally visible. | CCPA Annexure 1(3), 1(6) | Binding rule |
| 7 | No repeated prompts for notification permission or purchase without a real, lasting "No". | CCPA Annexure 1(10) | Binding rule where linked to commercial gain |
| 8 | Ads clearly marked and never styled as game content, friend activity or system messages. Close buttons must close. | CCPA Annexure 1(9), 1(6), 1(7); Apple 2.5.18 | Binding rule; policy requirement |
| 9 | Do not call anything "free" if continued use needs a purchase. No pre-ticked boxes or pre-selected add-ons anywhere. Showing the ad-removal price up front is the safe reading. | CCPA Annexure 1(8), 1(2); CCPA statement of 3 June 2026 | Binding rule; the up-front price point is my reading |
| 10 | Do not make contact-list access or friend invitations a condition of using the app. | CCPA Annexure 1(4) illustrations; Apple 5.1.1(iv) | Binding rule (by illustration); policy requirement |
| 11 | Before the DPDP children's provisions commence (Rules: 18 months from 14 November 2025), establish each user's age band. Then either keep under-18s out, or obtain verifiable parental consent before processing their data. | DPDP Act s. 2(f), s. 9(1); DPDP Rules r. 10, r. 12, Fourth Schedule Part B | Binding from commencement |
| 12 | For any under-18 user: no tracking, no behavioural monitoring, no targeted advertising, and no processing likely to harm their wellbeing. | DPDP Act s. 9(2), 9(3) | Binding from commencement |
| 13 | Consent for data use must be a clear affirmative act, specific and informed. | DPDP Act s. 6(1) | Binding from commencement |
| 14 | In-app reporting and blocking of users and content; terms accepted before chat; stated content rules; active moderation and timely responses; published contact details; a filter for objectionable text. | Google Play UGC policy; Apple 1.2 | Policy requirement |
| 15 | Publish child-safety standards, provide an in-app way to raise concerns, and name a child-safety contact. | Google Play Child Safety Standards / Child Endangerment | Policy requirement where the app is in Social or is a random-chat app |
| 16 | If matching strangers is the core function, block minors using Play Console tools. Declare the target audience accurately; do not target children with stranger chat. | Google Play Age-Restricted Content; Families policy | Policy requirement |
| 17 | Do not let the app become, or present itself as, primarily random or anonymous chat. | Apple 1.2 | Policy requirement; removal risk |
| 18 | Offer account deletion inside the app. | Apple 5.1.1(v) | Policy requirement |
| 19 | The app must work with push off. Promotional or re-engagement pushes only after explicit opt-in, with an in-app opt-out. | Apple 4.5.4 | Policy requirement |
| 20 | If any randomised reward is ever sold, disclose odds before purchase. Do not tie variable rewards to a monetary transaction. | Apple 3.1.1; Google Payments and gambling policies | Policy requirement (not triggered by a free bonus) |
| 21 | Answer store age-rating questions honestly, including for stranger voice chat. | Apple 2.3.6 | Policy requirement |

### (b) Advisable, with the evidence

| # | Recommendation | Evidence | Strength |
|---|---|---|---|
| 1 | Make streaks and missions optional bonuses for play the user wanted anyway. Nothing needed for progress should depend on them. | Frommel & Mandryk 2022; Zagal 2013 on when appointment play stops being dark; Vuorre 2022 and Johannes 2021 on volitional versus compelled play | Moderate |
| 2 | Soften loss: a streak that survives a missed day, a streak freeze, rewards that accumulate, a catch-up route, and telling users these exist. | Frommel & Mandryk 2022 recommendations | Moderate (one survey, N = 178) |
| 3 | Do not treat time in app as the goal or as the harm measure. Track regret, sense of control and whether sessions end when intended. | Vuorre 2022 (no meaningful average effect of time); Monge Roffarello 2023 | Strong for adults on time; opinion on the alternative metrics |
| 4 | Give the next-game loop a visible stopping point: an end screen with equal "play again" and "done" options, no auto-start countdown, and a setting to turn any auto-queue off. | Monge Roffarello 2023 (Neverending Autoplay); FTC Appendix A (Auto-Play); Lukoff 2021 | Weak to moderate; from video apps |
| 5 | Send only true social notifications about real actions by real people. Never invent activity or message others in a user's name. Give per-type controls. | Zagal 2013 (Impersonation); Monge Roffarello 2023 (Fake Social and Recapture Notifications); FTC Appendix A | Moderate for the classification; fabricated messages are deceptive on every taxonomy |
| 6 | Keep "come back" notifications rare, off unless opted in, and free of loss or guilt framing. | Monge Roffarello 2023; Pielot & Rello 2017; Apple 4.5.4 | Weak evidence; policy requirement on Apple |
| 7 | Keep the random bonus small, free, non-purchasable, not ad-gated, and not the stated reason to start another game. Say plainly that it is random and has no cash value. | Zendle & Cairns 2018 (paid loot boxes only; unpaid unstudied); Monge Roffarello 2023 on variable reward | Weak; precautionary |
| 8 | Do not make progress or rewards depend on recruiting friends or adding strangers. | Zagal 2013 and Gray 2018 (Social Pyramid) | Moderate for the classification |
| 9 | Keep the device clock or elapsed time visible during play, and make logout and deletion as easy as sign-up. | Monge Roffarello 2023 (Time Fog rests on one paper; Attentional Roach Motel); DSA Art. 25(3)(c) as a benchmark | Weak (Time Fog); moderate (exit ease) |
| 10 | Limit stranger matching to confirmed adults; friends-only play otherwise. | Google and Apple positions (section 5); DPDP s. 9 | Policy-driven; advisable even where not strictly required |
| 11 | For matched strangers, default to no follow-up contact unless both agree; expose no phone, email or real name; allow non-face avatars and no required gender. | Sambasivan et al. 2019 | Moderate (qualitative, N = 199, 2017–18) |
| 12 | Let users play matched games with voice off, or text and stickers only, without penalty. | Context/TRF reporting; Sambasivan 2019 on self-restriction | Weak; reasoned inference |
| 13 | Make "Block" the most visible safety action, in words users use, with reporting in Indian languages and fast, human, non-canned responses. | Sambasivan et al. 2019 (2% platform reporting; vocabulary mismatch) | Moderate |
| 14 | Show short room rules at the start of a matched game. | Matias 2019 | Moderate (randomised, text forum; abstract only) |
| 15 | Prompt users to reconsider text flagged as abusive before it is sent. | Katsaros et al. 2022 | Moderate (randomised, Twitter; abstract only) |
| 16 | Offer friends-only and women-only rooms, with checks against impersonation. | Sambasivan et al. 2019; Context/TRF | Weak to moderate |
| 17 | Treat automated voice moderation as unproven until tested in the app's own languages. | Vendor case studies only | Opinion (vendor claims) |
| 18 | Audit every release against a checklist built from the CCPA's 13 patterns and the 11 attention-capture patterns. | CCPA advisory of 5 June 2025 (self-audit); Monge Roffarello 2023 | Opinion, supported by the regulator's own advice |

### (c) Open questions for a lawyer

1. **Classification.** On the enacted PROG Act text, are play-earned, non-purchasable, non-redeemable coins outside "other stakes", and are the games "online social games"? Does a random bonus of points change anything? Would any planned feature (coin gifting, prizes, sponsored tournaments, coins bundled with ad removal, rewarded ads) change it?
2. **Registration and codes.** Has the government notified any category of online social games for registration or determination under Rules 8 and 12? Has the Online Gaming Authority issued any direction or code of practice on user safety features, age gating or time restrictions? Are the "user safety features" mandatory for an unregistered social game, given the conflict between the PIB release and the law-firm reading?
3. **Supreme Court challenge.** What is the current status of the PROG Act challenge, and does any interim order affect social games?
4. **Rule 20 in practice.** What must a compliant grievance mechanism contain (named officer, timelines, records), and how does it interact with the IT Rules Grievance Officer duty?
5. **Intermediary status.** Is the app an intermediary, or a social media intermediary, under the IT Act and the IT Rules as amended to date? Which due-diligence duties apply to voice chat that is not recorded?
6. **DPDP dates.** On what exact date do sections 6 and 9 and Rules 3, 10 and 12 commence? Was the proposed shortening adopted? Is the Board constituted?
7. **Age assurance.** Is a self-declared date of birth enough to rely on for an 18+ service, or is stronger assurance expected? What must be done on learning a user is under 18? What does "verifiable" parental consent require in practice for a small developer?
8. **Ads and analytics.** Once section 9(3) applies, do Google's ad and analytics settings for under-18 or unknown-age users meet it? Does contextual advertising to a child count as "targeted advertising directed at children"?
9. **Section 9(2).** Could streaks, daily missions, random bonuses or re-engagement notifications be treated as processing "likely to cause any detrimental effect on the well-being of a child"?
10. **CCPA scope.** Do the Dark Patterns Guidelines reach engagement mechanics with no purchase attached, such as a streak-loss message or a return nudge in an ad-funded app? Is the app an "e-commerce entity" under the E-Commerce Rules 2020?
11. **Voice chat.** What consent, notice and retention rules apply if voice is recorded or analysed for moderation? What are the reporting duties for child sexual abuse material or grooming under Indian law?
12. **Store positioning.** Given Apple 1.2 and Google's random-chat rules, how should stranger matching be scoped, described and age-limited to stay clearly on the "game with chat" side?
13. **Web version.** Do the same duties apply to the web app, where no store policy operates, and does offering it outside India bring in other regimes such as the EU DSA?

---

## Source register

Read-depth key: **Full** = whole main text; **Most** = all results, discussion and limitations, some front sections skipped; **Part** = named sections; **Secondary** = tool-generated summary of the page; **Abstract** = abstract only.

| Source | Year / date | Depth | URL |
|---|---|---|---|
| Promotion and Regulation of Online Gaming Bill 2025, Bill No. 110 of 2025, Gazette of India Extraordinary Part II s. 2 (enacted as Act 32 of 2025) | 20 Aug 2025 | Full (Bill as introduced) | https://egazette.gov.in/WriteReadData/2025/265615.pdf |
| Promotion and Regulation of Online Gaming Rules 2026, G.S.R. 303(E) | 22 Apr 2026; in force 1 May 2026 | Full (English text) | https://egazette.gov.in/WriteReadData/2026/271974.pdf |
| PIB, "Promotion and Regulation of Online Gaming Rules, 2026", Release ID 2254606 | 22 Apr 2026 | Full | https://pib.gov.in/PressReleasePage.aspx?PRID=2254606 |
| PIB Backgrounder, "A New Era of Online Gaming Governance", Release ID 2256973 | 30 Apr 2026 | Full | https://pib.gov.in/PressReleasePage.aspx?PRID=2256973 |
| Khaitan & Co ERGO, "The Future of Online Gaming is Here – Online Gaming Rules 2026" (law firm; opinion) | 29 Apr 2026 | Full | https://www.khaitanco.com/sites/default/files/2026-04/29%20April%202026_ERGO_Online%20Gaming%20Rules_2026.pdf |
| SCC Online, "PROG Rules 2026 key highlights" (used for cross-checking only) | 25 Apr 2026 | Secondary | https://www.scconline.com/blog/post/2026/04/25/promotion-and-regulation-of-online-gaming-rules-2026-key-highlights/ |
| Supreme Court Observer, "Challenge to the Promotion and Regulation of Online Gaming Act, 2025" | updated 27 Nov 2026 | Secondary | https://www.scobserver.in/cases/challenge-to-the-promotion-and-regulation-of-online-gaming-act-2025/ |
| CCPA, Guidelines for Prevention and Regulation of Dark Patterns 2023, F. No. CCPA-1/1/2023-CCPA(Reg) | 30 Nov 2023 | Full (English text) | https://www.ccpa.doca.gov.in/files/The%20Guidelines%20for%20Prevention%20and%20Regulation%20of%20Dark%20Patterns,%202023_1732707717.pdf |
| PIB Release ID 1983994 (guidelines issued) | 8 Dec 2023 | Full | https://www.pib.gov.in/PressReleasePage.aspx?PRID=1983994 |
| PIB Release ID 2134765 (advisory, self-audit) | 7 Jun 2025 | Full | https://www.pib.gov.in/PressReleasePage.aspx?PRID=2134765 |
| PIB Release ID 2146813 (Rajya Sabha reply) | 22 Jul 2025 | Full | https://www.pib.gov.in/PressReleasePage.aspx?PRID=2146813 |
| PIB Release ID 2191948 (self-declarations) | 20 Nov 2025 | Full | https://www.pib.gov.in/PressReleasePage.aspx?PRID=2191948 |
| PIB Release ID 2268302, "CCPA Acts Against Dark Patterns on Digital Platforms" | 3 Jun 2026 | Full | https://www.pib.gov.in/PressReleasePage.aspx?PRID=2268302 |
| Bar & Bench / Lex Consult, "From nudge to notice" (law firm; opinion) | 1 Sep 2026 | Secondary | https://www.barandbench.com/law-firms/view-point/from-nudge-to-notice-what-indias-dark-pattern-orders-mean-for-digital-business |
| Digital Personal Data Protection Act 2023 (Act 22 of 2023) | 11–12 Aug 2023 | Part (ss. 2(f), 6, 9, 33) | https://www.meity.gov.in/static/uploads/2024/06/2bf1f0e9f04e6fb4f8fef35e82c42aa5.pdf |
| Digital Personal Data Protection Rules 2025, G.S.R. 846(E) | 13–14 Nov 2025 | Part (rr. 1, 2, 10, 12, Fourth Schedule) | https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf |
| LiveLaw, "Compliance Without Court: What DPDPA Board's Vacancy Means For May 2027" (student article; opinion) | 10 Sep 2026 | Secondary | https://www.livelaw.in/lawschool/articles/compliance-without-court-what-dpdpa-board-vacancy-means-may2027-549463 |
| Chambers / S.S. Rana & Co, "MeitY plans to cut short DPDP compliance timeline…" (law firm; opinion) | 23 Feb 2026 | Secondary | https://chambers.com/articles/meity-plans-to-cut-short-dpdp-compliance-timeline-and-notify-cross-border-restrictions-for-sdfs |
| Chambers / King Stubb & Kasiva, "DPDP Act: Govt Issues Removal of Difficulties Order 2026…" (law firm; opinion) | 13 Oct 2026 | Secondary | https://chambers.com/articles/dpdp-act-govt-issues-removal-of-difficulties-order-2026-on-consent-and-data-audits |
| Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules 2021, updated 6 Apr 2023 | 2021 / 2023 | Part (r. 2 definitions, r. 3(2)) | https://www.meity.gov.in/static/uploads/2024/02/Information-Technology-Intermediary-Guidelines-and-Digital-Media-Ethics-Code-Rules-2021-updated-06.04.2023-.pdf |
| Google Play, User Generated Content policy | fetched 27 Dec 2026 | Full | https://support.google.com/googleplay/android-developer/answer/9876937 |
| Google Play, Child Safety Standards help article | fetched 27 Dec 2026 | Full | https://support.google.com/googleplay/android-developer/answer/14747720 |
| Google Play, Child Endangerment policy | fetched 27 Dec 2026 | Full | https://support.google.com/googleplay/android-developer/answer/9878809 |
| Google Play, Age-Restricted Content and Functionality | fetched 27 Dec 2026 | Full | https://support.google.com/googleplay/android-developer/answer/16302250 |
| Google Play, Families policy | fetched 27 Dec 2026 | Full | https://support.google.com/googleplay/android-developer/answer/9893335 |
| Google Play, Real-Money Gambling, Games, and Contests | fetched 27 Dec 2026 | Part (about three-quarters) | https://support.google.com/googleplay/android-developer/answer/9877032 |
| Google Play, Payments policy | fetched 27 Dec 2026 | Part (one sentence) | https://support.google.com/googleplay/android-developer/answer/9858738 |
| Google AdMob Help, "Comply with Google Play's Families Policy using AdMob" | fetched 27 Dec 2026 | Part | https://support.google.com/admob/answer/6223431 |
| Apple, App Review Guidelines | updated 16 Oct 2026 | Part (1.2, 1.3, 2.3.6, 2.5.18, 3.1.1, 4.5.4, 5.1.1, 5.1.4, 5.3, 5.6) | https://developer.apple.com/app-store/review/guidelines/ |
| Zagal JP, Björk S, Lewis C. "Dark Patterns in the Design of Games." Foundations of Digital Games 2013 | 2013 | Full | http://www.fdg2013.org/program/papers/paper06_zagal_etal.pdf |
| Gray CM, Kou Y, Battles B, Hoggatt J, Toombs AL. "The Dark (Patterns) Side of UX Design." CHI 2018. DOI 10.1145/3173574.3174108 | 2018 | Part (abstract, method, full results) | https://par.nsf.gov/servlets/purl/10057203 |
| Mathur A, Acar G, Friedman MJ, Lucherini E, Mayer J, Chetty M, Narayanan A. "Dark Patterns at Scale: Findings from a Crawl of 11K Shopping Websites." Proc. ACM HCI (CSCW) 2019. arXiv 1907.07032 | 2019 | Part (abstract, findings summary, taxonomy, Table 1) | https://arxiv.org/abs/1907.07032 |
| Monge Roffarello A, Lukoff K, De Russis L. "Defining and Identifying Attention Capture Deceptive Designs in Digital Interfaces." CHI 2023. DOI 10.1145/3544548.3580729 (author copy read) | 2023 | Full | https://doi.org/10.1145/3544548.3580729 |
| FTC Bureau of Consumer Protection, "Bringing Dark Patterns to Light", Staff Report | Sep 2022 | Part (background, excerpts, conclusion, Appendix A) | https://www.ftc.gov/system/files/ftc_gov/pdf/P214800%20Dark%20Patterns%20Report%209.14.2022%20-%20FINAL.pdf |
| FTC press release, "FTC Report Shows Rise in Sophisticated Dark Patterns…" | 15 Sep 2022 | Secondary | https://www.ftc.gov/news-events/news/press-releases/2022/09/ftc-report-shows-rise-sophisticated-dark-patterns-designed-trick-trap-consumers |
| Regulation (EU) 2022/2065 (Digital Services Act), Article 25 | 19 Oct 2022 | Part (Art. 25 only, via third-party mirror) | https://www.eu-digital-services-act.com/Digital_Services_Act_Article_25.html |
| Johannes N, Vuorre M, Przybylski AK. "Video game play is positively correlated with well-being." R. Soc. Open Sci. 8:202049. DOI 10.1098/rsos.202049 | 2021 | Full | https://europepmc.org/article/PMC/PMC8074794 |
| Vuorre M, Johannes N, Magnusson K, Przybylski AK. "Time spent playing video games is unlikely to impact well-being." R. Soc. Open Sci. 9:220411. DOI 10.1098/rsos.220411 | 2022 | Most (measures and analysis subsections skipped) | https://europepmc.org/article/PMC/PMC9326284 |
| Frommel J, Mandryk RL. "Daily Quests or Daily Pests? The Benefits and Pitfalls of Engagement Rewards in Games." Proc. ACM HCI 6 (CHI PLAY), Art. 226. DOI 10.1145/3549489 | 2022 | Most (related work and method detail skipped) | https://research-portal.uu.nl/ws/files/140472596/3549489.pdf |
| Montag C, Lachmann B, Herrlich M, Zweig K. "Addictive Features of Social Media/Messenger Platforms and Freemium Games against the Background of Psychological and Economic Theories." Int. J. Environ. Res. Public Health 16(14):2612 | 2019 | Most (introduction skipped) | https://europepmc.org/article/PMC/PMC6679162 |
| Zendle D, Cairns P. "Video game loot boxes are linked to problem gambling: Results of a large-scale survey." PLoS One 13(11):e0206767 | 2018 | Most (introduction and design skipped) | https://europepmc.org/article/PMC/PMC6248934 |
| Sambasivan N, Batool A, Ahmed N, Matthews T, Thomas K, Gaytán-Lugo LS, Nemer D, Bursztein E, Churchill E, Consolvo S. "'They Don't Leave Us Alone Anywhere We Go': Gender and Digital Abuse in South Asia." CHI 2019. DOI 10.1145/3290605.3300232 | 2019 | Most (related work and part of method skipped) | https://elie.net/publication/they-dont-leave-us-alone-anywhere-we-go-gender-and-digital-abuse-in-south-asia.pdf |
| Lukoff K, Lyngs U, Zade H, Liao JV, Choi J, Fan K, Munson SA, Hiniker A. "How the Design of YouTube Influences User Sense of Agency." arXiv 2101.11778 | 2021 | Abstract | https://arxiv.org/abs/2101.11778 |
| Pielot M, Rello L. "Productive, Anxious, Lonely – 24 Hours Without Push Notifications." arXiv 1612.02314 | 2016/2017 | Abstract | https://arxiv.org/abs/1612.02314 |
| Katsaros M, Yang K, Fratamico L. "Reconsidering Tweets: Intervening During Tweet Creation Decreases Offensive Content." arXiv 2112.00773 | 2021/2022 | Abstract | https://arxiv.org/abs/2112.00773 |
| Matias JN. "Preventing harassment and increasing group participation through social norms in 2,190 online science discussions." PNAS 116(20):9785–9789. DOI 10.1073/pnas.1813486116 | 2019 | Abstract and significance statement | https://pmc.ncbi.nlm.nih.gov/articles/PMC6525516/ |
| Context (Thomson Reuters Foundation), "Indian girl gamers fight keyboard warriors and online abuse" (journalism) | 15 May 2023 | Secondary | https://www.context.news/digital-divides/indian-girl-gamers-fight-keyboard-warriors-and-online-abuse |
