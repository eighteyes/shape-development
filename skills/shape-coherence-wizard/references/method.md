# shape-coherence-wizard — method & grounding

Research-grounded backbone for the coherence check. Every claim below survived 3-vote adversarial verification (deep-research, 2026-07-06, session 08dfdf88) unless flagged. Cite these when a finding is contested.

## The computational skeleton — reflexion model

Murphy, Notkin & Sullivan, *Software Reflexion Models: Bridging the Gap between Design and Implementation* (FSE 1995; IEEE TSE 2001). https://dl.acm.org/doi/10.1145/222132.222136

An engineer defines an idealized high-level model + a declarative mapping to the source; a tool computes where the two agree and disagree, classifying every relationship into exactly three:

- **Convergence** — source agrees with the model. (The silent majority. Do not enumerate.)
- **Divergence** — source has an interaction the model does NOT contain. (Built something unasked.)
- **Absence** — the model has an arc NOT found in the source. (Asked, not built.)

This is the canonical intended-vs-actual taxonomy. shape-coherence-wizard applies it at each *seam* (intent↔know, know↔code) rather than once. No prior art runs a three-layer reflexion — that is this skill's contribution (open question, unverified as novel, but no counter-example found).

## The two failure modes — erosion vs drift

Perry & Wolf, *Foundations for the Study of Software Architecture* (ACM SIGSOFT SEN, 1992). https://www.researchgate.net/publication/2815761

Architecture = **{Elements, Form, Rationale}**. Rationale = design intent (the "why"), a first-class component that can drift independently of the other two.

- **Erosion** — decay from DIRECT VIOLATIONS of the architecture. Increases problems and brittleness. → a *violation detector*: hard rule-breaks (code crosses an inviolate, breaks a contract).
- **Drift** — decay from INSENSITIVITY / inattention. Modifications that are NOT violations but introduce inconsistencies → inadaptability, loss of coherence and clarity of form (which obscures the architecture and makes it *easier* to violate later). → a *coherence detector*: locally-sensible choices that globally stop cohering with the parti.

Load-bearing implication (verified): **a coherence agent cannot detect intent-drift unless the parti/inviolates are externalized as explicit, checkable constraints.** Undocumented intent is by definition undetectable drift. This is why the skill requires the CLAUDE.md `## Shape` stamp to check the intent seam — and why "no intent layer" is an unanchored-why, not a pass. It also validates the intent-shape stamp pattern.

## Drift-signal catalog (erosion symptoms, 4 categories)

Li, Liang et al., systematic mapping over 73 studies (2022). https://arxiv.org/pdf/2112.10934

1. **Structural** — architectural smells, undesired/cyclic dependencies, code-anomaly agglomeration.
2. **Violation** — direct breaches of architectural rules.
3. **Quality** — high defect rate, lost functionality.
4. **Evolution** — rigidity, fragility, declining productivity.

Detection families (same study): consistency-based **34%** (of which ~56% is Architecture Conformance Checking), evolution-based 22.5%, defect-based 15%. ACC = comparing implemented vs intended against specified rules/constraints — operationalized by **ArchUnit** (imports bytecode, evaluates layer/dependency/cycle rules as ordinary unit tests, so a structural violation fails the build). https://www.archunit.org/userguide/html/000_Index.html — the model for a prevent-class reconciliation.

## Orphan detection — bidirectional traceability

NASA SWE-064 (NPR 7150.2), *Bidirectional Traceability Between Software Design and Software Code*. https://swehb.nasa.gov/display/7150/SWE-064

Mandates two-way traceability, surfacing both directions:
- **Spec'd-but-not-built** (orphaned requirement) — design element unfulfilled in code.
- **Built-but-not-spec'd** (orphaned code) — source lacking a parent design element. Triggers a MANDATORY team-plus-assurance review to decide necessity; missing spec added retroactively, or the code removed. → this is exactly the interactive triage in Step 3.

Design pattern (MEDIUM confidence — single-author 2026 preprint, ReqToCode, not validated): embed traceability as a compile-time structural property so a broken trace is a broken build; removed requirements marked deprecated (not deleted) to expose affected references. Treat as inspiration, not proven practice.

## Reconciliation methods

de Silva & Balasubramaniam, erosion-control survey (JSS 2012). https://www.sciencedirect.com/science/article/abs/pii/S0164121211002044

Three generic categories → six strategies:
- **Minimise** — process-oriented conformance, architecture evolution management.
- **Prevent** — design enforcement, architecture-to-implementation linkage, self-adaptation.
- **Repair** — architecture restoration = recovery / discovery / reconciliation.

Name which you're doing (Step 4). Repair fixes today's divergence; prevent stops the class.

## The SENSE signal — what actually triggers a review

- **Verified (medium, single small-n source n=63, ICSA 2024):** the strongest empirical detection practice is human-in-the-loop **code review (73% of developers)**. The concrete felt trigger is a reviewer/implementer noticing code the architecture **"no longer supports,"** or functionality that must be **"forcefully incorporated"** / forced in unnaturally. This is the in-the-moment signal that intent and code have diverged — it is the primary auto-fire cue in the skill description.
- **REFUTED — do not use as leading indicators:**
  - "Stale/missing docs is the DOMINANT drift signal" — killed **0-3**. Docs lagging code is noise unless it hides a real contradiction.
  - "Brittleness / resistance-to-change is the observable symptom of decay" — killed **1-2**.
  - "Orphan code detectable via change-detection when code changes without requirement updates" — killed **1-2**.

## Coverage gaps (honest limits)

Two requested areas produced NO surviving verified claims — the skill's weakest-grounded seams:
- **Living documentation / contract testing** (Pact, Gherkin/Cucumber, executable specs as drift signals) — no verified claims. The know↔code contract check leans on `know check validate`, not this literature.
- **Product-vision coherence** (Amazon Working Backwards/PRFAQ, Melissa Perri's Build Trap, Jobs-to-be-Done) — no verified claims. The intent seam is grounded in Perry & Wolf's Rationale, NOT in product-management frameworks. If the vision-drift detection feels thin, that is why — it is the least-evidenced part and a candidate for a future research pass.
