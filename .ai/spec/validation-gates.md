# Validation Gates (VGs) — spec

One-line: every inviolate and anti-shape carries an executable check, authored at shape time, bound to DAG nodes at explore time, and run by the flight harness — not self-reported by legs — at leg boundaries.

## Problem

Inviolates and anti-shapes are the rules that bound a build, but today they travel as prose:

- `graph.inviolates: [string]` (dag-contract.md:34) is injected into leg prompts as text (flight-trajectory.js:100). Compliance is asserted by the leg, never verified.
- Anti-shapes do not travel at all. They exist only in the intent-shape template (template.md:16-19); the DAG has no field for them.
- `done_condition` is checked against the leg's own `{done: true}` report. The builder verifies itself.

An LLM leg can report success it did not achieve. Rules without harness-run checks do not constrain hallucinated completion or scope creep.

## Principle

A rule is valid only if it has a check. The check is data (a keyed, structured field), not prose. Checks are executed by the harness; the leg's self-report is never the ground truth. Handing checks to the leg up front as a build target is useful but secondary — independent execution after the leg is the load-bearing part.

## Check schema

```
check:
  id:        string            # INV-1, DONT-2 — stable, referenceable
  statement: string            # the human sentence (from the shape doc)
  kind:      machine | human
  polarity:  must-hold | must-be-absent   # inviolate | anti-shape
  scope:     every-leg | terminal | node:<id>
  assert:    string            # machine → command, exit 0 = pass
                               # human   → yes/no question, "yes" = pass
  origin:    shape | learned:<nodeId>     # founding vs collected in flight
```

Anti-shapes are checks with `polarity: must-be-absent` — assert-absent tests (e.g. `rg -q '<forbidden>' && exit 1`). These are the creep limiters and the highest-value automation targets because creep is silent.

## Touch-point 1 — intent-shape (author)

template.md gains an inline check field on each rule:

```
## Inviolates
1. [Inviolate.] *Would kill: [x].*  `check: machine|human · <assert>`

## Anti-shapes
- [Failure mode.] *Temptation: [y].*  `check: machine|human · <assert>`
```

Forcing function: a rule that cannot state a check is a preference and moves to the scaffolding register. The human-check escape hatch is load-bearing — felt-quality inviolates ("no enterprise smell") stay as human gates rather than being dropped or reduced to theater greps.

## Touch-point 2 — dag-contract (registry)

Replace `graph.inviolates: [string]` with `graph.checks: [check]`. Inviolates and anti-shapes unify in one registry, distinguished by polarity. Nodes gain:

```
node.checks: [id]    # which registry checks apply at this node
```

Binding rule: founding checks are bound by explore-latent while narrowing (it already reads inviolates per node via `inviolate_lean`); learned checks bind to every node downstream of the node that emitted them.

## Touch-point 3 — explore-latent (coverage audit)

deps-auditor gains two flags, run before handoff:

- unenforceable: a `kind: machine` check with no runnable `assert`
- unenforced: a registry check bound to zero nodes

Both surface before any leg builds.

## Touch-point 4 — flight-trajectory (harness execution)

- Remove the prose injection at flight-trajectory.js:100.
- Leg prompt receives its bound checks up front (build target).
- On leg completion the ENGINE executes the leg's bound machine-checks and believes only exit codes. Leg is DONE only when `done_condition` holds AND all bound machine-checks pass. A failed check blocks as `BLOCKED(<check-id>)` at the leg boundary.
- Human checks batch into parked.md alongside gates, resolved in the existing batch flow. Default scoping: machine checks `every-leg` (cheap, no attention cost), human checks `terminal` or gate-adjacent (rare, to avoid rubber-stamp decay).

## Visit, collect, learn

The registry is living, not frozen at shape time:

- Visit — every leg runs the accumulated checks bound to it.
- Collect — the leg report schema gains `learned_checks: [check]`: truths discovered during the build ("parser must survive empty input") become new registry entries with `origin: learned:<nodeId>`.
- Learn — the scribe folds `learned_checks` into `graph.checks` between waves; later legs inherit them. A failing check is signal either way: the build drifted, or the rule was wrong — checkpoint log records which.

## Known limits

- Machine checks catch honest drift, not motivated evasion (a leg can rename the forbidden thing). Tripwire, not wall. Honest drift is the majority failure mode.
- Human-check volume must stay low; historical gate data shows 14-16% rubber-stamp rates on existing stops. A gate answered reflexively is worse than no gate.
- Theater-check risk: a grep that passes while the rule's spirit fails. Mitigation is the human escape hatch plus review of `origin: shape` checks at gate checkpoints.

## Build order (minimal → full)

1. Minimal: carry anti-shapes into the DAG and harness-run their machine checks at leg boundaries. Most value, smallest surface.
2. Registry: full `graph.checks` schema, node binding, coverage audit.
3. Living suite: `learned_checks` collection and scribe fold-in.

## Open decisions

- Registry location: single source in dag.json (current spec) vs separate checks.yaml referenced by both shape doc and DAG.
- Whether explore-latent auto-binds founding checks from `inviolate_lean` or binding is confirmed at arm time.
