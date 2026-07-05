# Focus Timer — Intent-shape

> *Worked example. A consumer software product (mobile + desktop) for committing to chunks of focused work.*

## Intent-shape

*The work earns the rest.* I commit to a chunk of work, set the timer, and put the phone face down. When the timer ends, the rest is mine — and the system reflects that back to me, plainly. If I bail in the middle, the rest doesn't count, and the record is honest about that. The discipline is voluntary. The bookkeeping is not.

## Inviolates

1. **Bailing forfeits the session.** Would kill: any "pause and resume" feature, any grace period, any "I had a good reason" override.
2. **The user's own commitment is the only accountability the system enforces.** Would kill: shared sessions, friend visibility, accountability partners, public streaks.
3. **The system records, it does not encourage.** Would kill: "great job!" messages, animated celebrations, motivational copy, badges, levels.
4. **The bookkeeping is honest about failures.** Would kill: hiding bailed sessions from the history, "soft" failures that don't show up in the record, automatic re-tries.

## Anti-shapes

- **Don't gamify focus.** *Temptation:* dopamine via streaks, badges, levels. Turns the tool into the thing being optimized; the work becomes secondary.
- **Don't add "pause" buttons that preserve the session through interruption.** *Temptation:* making users feel less guilty about real interruptions. Compromises the inviolate that bailing forfeits.
- **Don't show productivity analytics.** *Temptation:* charts and trends *look* like data, but they optimize for the chart instead of the work, and they make sessions a means to a graph.
- **Don't soften the language around failure.** *Temptation:* "you'll get 'em next time!" feels kind. It's also dishonest — and the dishonesty erodes trust in the bookkeeping over time.

## Reference set

**This:**
- A bare countdown clock with no progress bar or animation. *Why:* the lack of granular feedback keeps attention on the work, not the timer.
- A history view that lists sessions plainly, with bailed sessions shown the same as completed ones, with no judgment. *Why:* the record is just the record.
- The "I bailed" button is the same size and weight as the "I finished" button. *Why:* both are valid outcomes and the system treats them as equally valid records.

**Not this:**
- A meditation app that shows flowers blooming as the timer progresses. *Why:* turns the timer into the experience, makes the work secondary.
- Pomodoro apps with tomato animations and "you've completed 5 in a row!" messages. *Why:* gamifies the discipline, dilutes the felt earning of rest.
- Productivity apps with charts showing "your most focused day" or "your weekly average." *Why:* makes the chart the goal; you start picking sessions to feed the chart.

## Scaffolding register

- Choice of mobile platform (iOS, Android, web, desktop)
- Visual design / color scheme / typography
- Whether sessions are user-configurable durations or fixed presets
- Sound for timer end (or no sound)
- Local-only vs. cloud sync of session history
- Specific copy for the "I bailed" and "I finished" buttons
- Login / authentication flow (or lack of one)
- Pricing model (free, paid, freemium)
- Whether the timer can run in the background
- Notifications when a session starts or ends
- Whether sessions can be tagged with what work was done

---

## Changelog

### Cycle 1

- **Inviolate Stress:** What if a 30-second grace period existed where dismissing an interruption didn't count as bailing? **Verdict:** Project survives in features but the felt experience erodes — the inviolate that bailing forfeits is real. **Update:** Sharpened inviolate #1 to explicitly forbid grace periods.
- **Adversary:** A bad actor wants to keep all features but ruin the felt earning of rest. They'd add positive reinforcement to completed sessions — sounds, colors, "great job." **Verdict:** Confirms inviolate #3. **Update:** None, but added concrete reference: "no positive reinforcement on completion — the timer ending is its own signal."
- **Wishlist:** Cut "calendar view of sessions across days." Sharper or duller? **Verdict:** Sharper. The calendar was on the wishlist but it pushes toward optimization. **Update:** Calendar moved out of consideration entirely; left as scaffolding only if it shows sessions plainly without aggregating.
- **Anti-Shape Watch:** What's pulling at you now? *Wanting to add a "current streak" counter on the home screen.* On the list? Yes — falls under "don't gamify." **Update:** None.

### Cycle 2

- **Adversary:** What features would the adversary preserve while making the system feel like Pomodoro? **Verdict:** They'd add session counts, daily targets, and visible progress between sessions. **Update:** Added anti-shape: "no visible progression between sessions — each session is its own thing."
- **Inviolate Stress:** What if "team mode" let colleagues see each other's active sessions? **Verdict:** Violates inviolate #2 directly. The project survives features but loses the felt-quality of private commitment. **Update:** None, but added concrete example: "team visibility, accountability partners, shared streaks."
- **Wishlist:** Cut session-tagging (what was worked on). Sharper or duller? **Verdict:** Roughly equal. Tagging is scaffolding — useful but not essential. **Update:** Confirmed in scaffolding register.

### Cycle 3

- **Scaffolding Test:** Is "single-player only" inviolate or scaffolding? Test: the project survives multi-user only if multi-user means *separate users*, not *connected users*. The aloneness of the commitment is the felt thing. **Verdict:** "No connected sessions" is inviolate; the multi-user/single-user distinction is scaffolding. **Update:** Sharpened inviolate #2 to: "No mechanism in the system makes one user's session visible to another."
- **Anti-Shape Watch:** What's pulling at you now? *Wanting to add an "intent" field at session start — what the user plans to work on.* New temptation. **Update:** Added anti-shape: "Don't pre-commit the user to a specific output. The commitment is to the time, not the deliverable."
- **Probe with unmapped framing:** What about during a session — should the system surface anything visually if the user looks at it, or stay completely blank? *(This isn't quite Peak Frame, isn't quite Adversary — it's a question about the* duration *of the experience, not the peak or the threats.)* **Verdict:** Stay minimal: the timer, nothing else. **Update:** Added reference. **Candidate lens:** *The Duration lens — what does the user see during the experience, between start and peak frame? Worth adding to deck?*

### Coverage after cycle 3

- Lenses applied: Inviolate Stress (×2), Adversary (×2), Wishlist (×2), Anti-Shape Watch (×2), Scaffolding Test (×1)
- Lenses under-applied: Parti (0 — implicit throughout but never explicitly), Peak Frame (0 — *probe more next cycle*)
- Inviolates probed: #1 (×1), #2 (×2), #3 (×1), #4 (×0 — *needs probing*)
- Candidate lenses surfaced: 1 (Duration) — flagged for consideration

---

## Done check

After 3 cycles, the rubric is mostly converged. Inviolate #4 hasn't been directly probed and Peak Frame lens hasn't been applied. One more focused cycle should close the gap. The candidate Duration lens is a real find — worth adding to the deck if it gets reached for again on another project.
