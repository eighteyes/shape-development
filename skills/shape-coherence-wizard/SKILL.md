---
name: shape-coherence-wizard
description: "Coherence guardian: checks intent (CLAUDE.md) vs know (.ai/know/) vs code for drift, triages divergences. FIRE UNPROMPTED on re-litigated decisions, forced requests, contradicted inviolates, orphan specs. Not for clean feature work, debugging (vent), or greenfield (intent-shape)."
---

# shape-coherence-wizard — three-layer coherence guardian

Watch whether a project's **intent**, its **spec (know)**, and its **docs/code** still say the same thing. When they diverge, surface it and triage — never silently reconcile.

> Grounding: this skill operationalizes the software reflexion model (Murphy/Notkin 1995) and the erosion/drift distinction (Perry & Wolf 1992) for a three-layer stack no prior tool checks together. Full taxonomy, signal catalog, and citations in `references/method.md`. Read it when a call is load-bearing.

The core move is **reflexion at each seam**: hold the upper layer as the intended model, the lower as the actual, and classify every relationship as **convergence** (agree), **divergence** (lower has something the upper forbids or never asked for), or **absence** (upper demands something the lower lacks). Two failure modes, two detectors: **erosion** = a hard violation of a stated rule; **drift** = locally-sensible choices that globally stop cohering with the parti. Run all steps in one firing.

## Step 0 — Announce

One line: `🧙 shape-coherence-wizard: <ten-word summary of what triggered the check>`. Then proceed. Name the felt trigger — "this request fights the code" beats "checking coherence."

## Step 1 — Detect the layers (the "if exists" gate)

> Dispatch this detection pass to the `Explore` subagent (haiku). Give it the target project root and ask it to: grep CLAUDE.md for a Shape/parti/inviolates block (match on content, not a fixed title); check whether `.ai/know/` exists and list its contents if present; confirm the repo root exists. Explore returns a presence summary: `{ intent: bool, know: bool, code: bool, intentSnippet?: "<first 200 chars of parti block>" }`. The main thread reads the summary and routes to the correct seam check — do not re-read the files inline.

The skill is generic. It checks only the seams whose layers are present. Detect, in the target project root:

    intent   →  a parti/inviolates block in CLAUDE.md. Detect by grepping for a
                Shape/parti/inviolate section (headers drift; match on content,
                not a fixed title). Producer: the intent-shape skill.
    know     →  a .ai/know/ directory (spec-graph.json, code-graph.json,
                decisions.md, build-progress.json). Producer: the `know` CLI.
    code     →  the repo itself: README/docs + source.

Report which layers exist. Then check only the live seams:

    intent + know + code   →  full: intent↔know AND know↔code
    intent + code (no know) →  direct: intent↔code
    know  + code (no intent)→  spec: know↔code only  (flag: no intent layer to anchor "why")
    code only              →  HALT. Nothing to check against. Offer intent-shape.

Do not invent a layer that isn't there. A missing intent layer is not a pass — it means the "why" is unanchored; say so.

## Step 2 — Run reflexion at each live seam (delegate the volume)

Hold the thread, not the tapestry. Dispatch a subagent per seam — the reads are volume; you keep the verdict. Each subagent returns divergences and absences only (convergences are the silent majority; do not enumerate them).

**Seam A — intent ↔ know.** Does the spec graph serve the parti? For each know feature/objective, does it trace to an intent clause, or is it building something the shape never asked for (divergence)? For each inviolate, does the spec honor it, or does a contract/feature cross it (erosion)? Does the parti imply a capability the spec omits (absence)?

**Seam B — know ↔ code.** Bidirectional traceability (NASA SWE-064 pattern):
- **Absence / orphaned requirement** — a know feature marked built with no code that implements it, or `build-progress.json` claiming done where the code isn't there.
- **Divergence / orphaned code** — a subsystem the spec graph never mentions. Per SWE-064: orphan code is not automatically wrong; it triggers mandatory triage (Step 3) — is it needed? Then add the spec. Not? Then remove.
- **Erosion** — code that violates a stated contract/dependency rule (`know check validate` is the authoritative check here — run it, don't reinvent it).

**Direct seam (no know) — intent ↔ code.** The intent-shape brownfield gap-audit: Missing (parti implies it, code lacks it) and Violating (code breaks an inviolate). Every finding must trace to a specific parti clause, inviolate #, or anti-shape bullet. Untraceable findings are aesthetic preference — drop them.

For each finding, classify **erosion vs drift** and cite the exact anchor (file:line on the code side, clause/feature-id on the upper side). No anchor, no finding.

## Step 3 — Triage each divergence (interactive, one at a time)

This is the payload. Never auto-reconcile. For each finding, surface an `AskUserQuestion` fork routing to one of three resolutions — the classic "which layer is wrong?" question:

- **Code bug** — the code is wrong; intent/spec are right. → the fix is in the code.
- **Stale spec** — the code is right; the spec/know drifted behind it. → update the spec (`know` edit / decisions.md entry), or retro-add the missing spec for orphan code.
- **Vision change** — reality moved; the *intent itself* should change. → route to `intent-shape` (warm mode) to re-stamp the parti/inviolate. This is the rarest and most important: it is the product genuinely evolving, not an error.

One finding per question. Hold the rest, roll forward as the user answers (per the one-question-at-a-time rule). Order findings **erosion before drift** (hard violations before soft incoherence) and highest-anchor-confidence first.

## Step 4 — Reconcile (propose, do not apply)

Per the user's routing, stage — never auto-apply — the concrete reconciliation:
- Code bug → describe the edit or hand to a dev agent; the user approves.
- Stale spec → draft the `know` command / decisions.md entry; the user runs or approves it.
- Vision change → invoke intent-shape warm mode on the specific clause.

Reconciliation methods classify as **minimise / prevent / repair** (de Silva & Balasubramaniam 2012) — name which you're doing. A repair fixes today's divergence; a prevent (e.g. proposing a `know check validate` gate or an ArchUnit-style rule) stops the class. Offer the prevent when a divergence is the third of its kind.

## Step 5 — Bill it

Write a concise entry to `HUMAN_REVIEW.md` in the project root: date, session-id, the seams checked, findings by {erosion, drift} × {code bug, stale spec, vision change}, and what was staged. Human review steps only — no automated tests. Follow the project's HUMAN_REVIEW convention.

## Anti-patterns (do not do these)

- **Do not lead with stale docs.** "Your documentation is old" was empirically refuted (0-3) as the dominant drift signal. Docs lagging code is noise unless it hides a real intent/spec contradiction. Lead with the forced-in friction and the rule violations.
- **Do not enumerate convergences.** The layers agreeing is the silent baseline. Report only what diverges.
- **Do not reconcile silently.** The user owns the "which layer is wrong" call every time. You detect and route; they decide.
- **Do not fabricate the intent layer.** If there's no parti, the "why" seam is unanchored — say so and offer intent-shape. Don't infer a vision to check against.
