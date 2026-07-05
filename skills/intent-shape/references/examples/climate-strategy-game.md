# Climate Negotiation Game — Intent-shape

> *Worked example. A turn-based strategy game where players represent nations facing a shared climate crisis. Demonstrates the methodology applied to a project whose intent-shape is a lesson the system teaches through play.*

## Intent-shape

*No one wins alone.* Each player represents a nation, making decisions in their own national interest — investment, extraction, diplomacy, military posture. The climate model runs underneath, indifferent to who acted out of necessity vs. greed. By mid-game the players see, in unforgiving numbers, that the strategies that maximize their individual scores produce a world none of them want to live in. The lesson lands not through tutorial text but through the tally screen at the end: the leaderboard winners are still climate losers, and they sit with that.

## Inviolates

1. **Pure self-interest cannot win.** Would kill: any victory condition reachable through individual optimization, any "wide moat" strategy that succeeds while the climate collapses.
2. **The climate model is not a balance lever.** Would kill: tuning climate response to make recovery feel possible against the science, hidden parameters that soften consequences for engagement reasons.
3. **The lesson lands without being preached.** Would kill: tutorial pop-ups explaining the moral, endgame text that moralizes, NPC characters who lecture the player.
4. **Cooperation is a player choice, not a mechanic.** Would kill: hard-coded alliance systems, "trust" stats, mechanical bonuses for cooperation that turn it into another form of optimization.

## Anti-shapes

- **Don't add cosmetic rewards for "good" play.** *Temptation:* badges or unlocks for low-emissions strategies. Turns the lesson into another optimization target.
- **Don't include cartoonish "evil" players or factions.** *Temptation:* easy antagonists let the player off the hook for their own choices.
- **Don't tutorialize the climate science.** *Temptation:* players will misunderstand the model. The misunderstanding is part of the lesson — they discover what the model actually does through play.
- **Don't add a "diplomacy panel" that abstracts negotiation into number-trading.** *Temptation:* diplomacy is hard to design; abstracting it into resource trades makes development easier and removes the felt difficulty of cooperation.
- **Don't add a "post-game retrospective" that explains what went wrong.** *Temptation:* designers want to make sure the lesson "lands." Players sitting with the tally screen for two minutes lands harder than any explanation.

## Reference set

**This:**
- *Pandemic* (the cooperative board game) — players cooperate or all lose. The system doesn't moralize; the loss is the lesson. *Why:* mechanics carry the message without text.
- *This War of Mine* — moral choices have lasting weight; no narrator explains them. *Why:* felt cost is the teaching.
- *Spec Ops: The Line* — the game's critique of player choices is delivered through gameplay consequences, not cutscenes. *Why:* the medium does the work.

**Not this:**
- *Civilization*'s "Future Tech" tree — climate appears as one of many tech tree items. *Why:* makes existential threat into a checkbox; structurally cannot land the lesson.
- Eco-themed serious games with explicit "save the planet" win conditions and tutorial-driven moralizing. *Why:* preaches the lesson rather than letting it land. Players resent being lectured and reject the message.
- *Plague Inc.* — system-driven, but the player is positioned outside society as the antagonist. *Why:* lets the player feel detached. The intent-shape requires the player to be implicated.

## Scaffolding register

- Number of nations represented (2, 4, 6, 8…)
- Specific climate model parameters and equations
- Turn length and total game length
- 2D vs. 3D vs. abstract visualization
- Whether multiplayer is online, hotseat, or single-player vs. AI
- UI for displaying climate data
- Specific scientific data sources and their currency
- Single-player AI opponent design
- Whether nations are real (USA, China, Brazil) or fictional
- Soundtrack and audio design
- Specific economic mechanics (taxation, trade, resource extraction)
- Map projection and geography
- Diplomatic actions available (treaties, sanctions, coalitions)
- Whether the game has a campaign mode or only one-off sessions

---

## Changelog

### Cycle 1

- **Inviolate Stress:** What if a "diplomatic resolution" path let a coalition of 4+ nations agree to binding emissions cuts and unlock a "shared victory" ending? **Verdict:** Violates inviolate #4 (cooperation as mechanic) and softens inviolate #1 (no individual optimization wins). **Update:** Sharpened inviolate #4 to explicitly forbid "shared victory" mechanics — cooperation must be a player choice with no mechanical reward beyond what individual play would produce.
- **Adversary:** Players quit at turn 30 because the climate model feels unsalvageable. The pressure is to soften the early decay curve. **Verdict:** Softening the curve gives the adversary an opening — it makes the model a lever, violating inviolate #2. **Update:** Added reference: "the model is not a balance lever; engagement is solved through pacing of *information*, not through softening *consequences*." Added scaffolding entry: "pacing of when climate data becomes visible to the player."
- **Anti-Shape Watch:** What's pulling at you now? *Adding an "advisor" character who comments on the player's choices each turn.* On the list? Yes — falls under "don't tutorialize." **Update:** None.
- **Scaffolding Test:** Is "real-world nations" essential or scaffolding? Test: the lesson lands either way. **Verdict:** Scaffolding. **Update:** Confirmed in register.

### Cycle 2

- **Wishlist:** Add a multiplayer chat channel during play — cut or keep? **Verdict:** Keep. Players can negotiate, lie, betray; chat is the venue for cooperation-as-choice. Aligns with inviolate #4. **Update:** Added scaffolding entry: "multiplayer communication channels."
- **Adversary:** What scoring components would the adversary add to undermine the lesson while keeping all features? They'd add a "future generations" component that rewards low long-term damage. **Verdict:** This violates inviolates #1 and #4 — turns long-term thinking into optimization. **Update:** Added anti-shape: "don't add scoring components for behaviors the lesson is supposed to teach."
- **Inviolate Stress:** Is "no preaching" actually load-bearing? What if a single end-of-game text card said "consider your choices"? **Verdict:** Even that erodes the inviolate. The end screen has to be just data. **Update:** Added concrete reference: "the end screen is the leaderboard and the climate tally. Nothing else."
- **Wishlist:** A player who dominates economically can buy carbon offsets from poorer nations who then can't develop. Cut from the model? **Verdict:** Keep — this *is* the lesson. The player's discomfort is the work. **Update:** Added reference: "the model permits choices the player will regret. The regret is the work."

### Cycle 3

- **Wishlist:** Add an option for "narrative campaign mode" with a story arc and characters — cut or keep? **Verdict:** Tension — campaigns risk preaching but also risk making the game feel hollow as pure simulation. **Update:** Permitted in scaffolding, with constraint: campaigns must not include narrators or characters who comment on player choices. The story is in the world, not in commentary on the player.
- **Adversary:** Adversary adds a "climate denial" faction that can win by simply ignoring the model. **Verdict:** Violates inviolate #2 (model is not negotiable). **Update:** None.
- **Probe with unmapped framing:** What does the *post-game silence* feel like — the two minutes a player sits with the tally screen? Is it designed for, or just a gap before the next thing? *(This is a question about a non-interactive moment, which Peak Frame doesn't quite cover — the peak isn't the active play, it's the contemplation after.)* **Verdict:** Critical to the design. The silence is where the lesson lands. **Update:** Added inviolate hint: "the end screen is held, not skipped past." Promoted reference: "the lesson lands in the silence after, not the play during." **Candidate lens:** *The Aftermath lens — what happens in the user's experience after the active engagement ends? Worth adding to deck?*

### Coverage after cycle 3

- Lenses applied: Inviolate Stress (×2), Adversary (×3), Wishlist (×3), Scaffolding Test (×1), Anti-Shape Watch (×1)
- Lenses under-applied: Parti (0), Peak Frame (0 — partially covered by Aftermath candidate)
- Inviolates probed: #1 (×2), #2 (×3), #3 (×2), #4 (×2)
- Candidate lenses surfaced: 1 (Aftermath)

---

## Done check

After 3 cycles the rubric has stabilized. The Aftermath candidate lens is interesting — it's adjacent to Peak Frame but distinct: Peak Frame is about the *climactic moment*, Aftermath is about *what happens after the experience ends*. For projects whose lesson lands post-experience, this is a different lens. Worth adding if it gets reached for on another project.
