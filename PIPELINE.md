# The pipeline — shape → reqs → fit → know → todos → build

Six stages. Each writes an artifact; the next stage reads it. Nothing is held in memory — the files carry the chain.

  stage   verb      artifact                          tense    tool
  Shape   is        docs/VISION.md                    shall    intent-shape
  Reqs    needs     docs/REQUIREMENTS.md              shall    intent-shape (§4)
  Fit     options   .ai/latent/explore/<slug>/PATH.md would    explore-latent
  Know    record    .ai/know/spec-graph.json          is       know CLI
  Todos   queue     TODO.md (root) + .ai/plan|know    will     todone / handoffs
  Build   build     code (+ .ai/flight/<path>/)       is       flight-trajectory / mega-build

## Stage by stage

**1. Shape** — what the thing is and what would kill it.
Intent-shape produces the four sections: parti, inviolates (forbid), anti-shapes (temptations), requirements (demand). Full working doc at `.ai/intent-shape/<project>.md`; distilled human render at `docs/VISION.md`, auto-loaded via CLAUDE.md `@docs/VISION.md`.

**2. Reqs** — the binary demands.
`docs/REQUIREMENTS.md`: flat R-list, max 9, every entry required (no tiers — tradeable means not a requirement; "not this" is an anti-shape or non-goal). Each row is scoreable ✅/❌ by a stranger. Unknowns land in `docs/QUESTIONS.md`.

**3. Fit** — judgment applied, not a document layer.
Explore-latent fans scout paths, then crosses them against the rows: fit-check matrix (rows = inviolates + requirements, columns = candidate paths, cells binary, every ❌ explained in Notes). Lives in PATH.md; re-read at flight gate-0. The architect picks a path here.

**4. Know** — the picked decisions become spec.
The chosen path's decisions and requirement dispositions enter the know graph (`know add`, decisions/constraints/features). Know speaks *is*: what the system is committed to, traceable to code. Product-wizard later audits the seams (intent↔know, know↔code) and flags drift.

**5. Todos** — the picked path becomes queued work.
Three placements by kind:
- `TODO.md` in the project root — the checklist itself: what's queued, in what order. One glance answers "what's next here."
- `.ai/know/` — details for feature work: the todo's spec lives with the feature entity it implements, traceable to the graph.
- `.ai/plan/<name>/` — details for non-know work: chores, migrations, infra, anything that isn't a spec'd feature.
Cross-project scheduling still goes through todone (`todone add "..." -p PROJECT`, `→ ships: GOAL-ID`): todone answers *when* across projects, TODO.md answers *what next* inside one. Todos speak *will*: committed, not yet real.

**6. Build** — fly the path.
Flight-trajectory (DAG mode) or mega-plan/mega-build executes. Cheap gates auto-decide; expensive gates park for the human. Reality feeds back: a poke that breaks the shape routes to intent-shape warm mode; a spec drift routes through shape-coherence-wizard.

## The one memory hook

**is → needs → options → record → queue → build.**
If you forget where something belongs, ask its tense: *shall* (shape/reqs) · *would* (fit) · *is* (know) · *will* (todos) · *is again* (build).

## Entry question for any new idea

"Do the four sections exist yet?"
- No → intent-shape (cold-start).
- Yes, decision in front of you → intent-shape warm mode (probe the four sections).
- Yes, path unknown → explore-latent.
- Path picked → know, then build.

## Worked example (lia-lucid-agents, 2026-07-28)

- Shape: `docs/VISION.md` (7 inviolates, 7 anti-shapes)
- Reqs: `docs/REQUIREMENTS.md` (R1–R9)
- Fit: `.ai/latent/explore/shape-gap-close/PATH.md` — 4 scout paths, matrix caught bricoleur's estop-hold failing R5/I2; architect picked "gate later" (R4 → R3 → R5)
- Know: decision + risk-classification constraints entered in `.ai/know/spec-graph.json`
- Todos: pending — first item is the R4 benefit_claim backfill (root TODO.md entry; details in `.ai/know/` since it's feature work)
- Build: not started
