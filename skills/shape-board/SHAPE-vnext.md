# shape-board LIVE — v-next shape

Source: self-interview session 2026-07-15 (34 answers over a 53-question tree; sonnet generation, north-star steered). Session cost $2.09. Deliberate early answers weighted over the satisficing tail.

## Purpose
The LIVE board serves three overlapping uses, in priority order: idea-shaping (pulling structure from a fuzzy idea), context-control (assembling clean context for an agent), and spec-building. Idea-shaping and context-control earn the design budget; spec-building is a byproduct of doing them well.

## Primary output
A structured JSON object an agent can act on without follow-up questions. "Sufficient detail for this stage" means every north-star key is covered and the JSON carries no unresolved gaps.

## Core interaction
Questions generating ahead of the human, steered by the north-star. The first three answers set the frame the rest of the session follows; they are the highest-leverage moment.

## Riskiest assumption
That north-star steering plus answer-choice constraint reliably pulls latent structure from a fuzzy idea. The assumption fails if the north-star is loose, or if generation fires before three answers establish a frame — in either case questions probe broadly and surface only gaps the human already knew.

## Weaknesses, prioritized
1. Question quality — fix first. A slow sharp question is preferred to a fast weak one.
2. Generation latency — material only when the human outpaces the queue.

## Build items (surfaced by the session)
- Living shape doc: the reconcile pass maintains a running summary shown in the doc pane, so the framing accumulates in view. [built]
- Contradiction detection: the reconcile pass flags when two answers conflict. Unflagged contradictions are the primary satisficing failure mode. [built]
- Veto-with-reason: rejecting a question captures a one-line reason that steers subsequent generation, rather than a silent skip. [built]
- Minimum-context gate: no depth-2 question generates until at least three questions are answered. [built]
- North-star ownership: infer the north-star from the first three answers, then surface it for confirmation. When a teammate runs a session, they either set it at start or the board infers it. [deferred — needs a confirmation flow; the shipped seed already carries a north-star]

## Definition of "the next version is better"
Questions are visibly sharper; the human rarely feels the urge to skip or reject; sessions converge in fewer turns; others adopt it. Guard: the three convergence signals (queue stabilises, reconcile produces no rewrites, north-star keys all covered) can fire together as a false positive — a coincidence of signals is not proof of completeness.

## Runs
Local browser, unchanged.
