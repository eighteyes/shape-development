<!--
name: dag-contract
description: The data contract between explore-latent (producer) and flight-trajectory (consumer)
responsibilities:
  - Define the DAG-mode output schema explore-latent emits
  - Define the mode flag (prose-only vs prose+DAG)
  - Fix who produces each field and who consumes it (no orphan fields)
-->

# explore-latent → flight-trajectory: DAG Contract

Single source of truth for the structured artifact explore-latent emits in DAG mode and
flight-trajectory consumes. Both skills link here; neither redefines it.

## Mode flag

explore-latent has two emit modes. flight-trajectory is NOT guaranteed to be downstream.

- `prose` — default for terminal/human use. The PATH.md ledger + scout proposals as today. No DAG.
- `prose+dag` — emitted when in-pipeline. Same prose, PLUS the structured graph below.

**Default-on rule:** emit `prose+dag` automatically when an intent-shape doc is present AND
unbounded forks remain on the frontier. Prose-only only when explicitly terminal. (Rationale:
an optional mode chosen under load never gets chosen; the downstream tool starves.)

## What explore-latent emits (whole tree)

explore-latent is the cartographer. It emits **all charted paths**, commits to none, and
records pruned branches so a failed gate can reroute.

```
graph:
  target:      string            # the bounded destination (from intent-shape)
  inviolates:  [string]          # the walls (from intent-shape) — gates check against these
  paths:       [path]            # every charted route; non-reconverging
  pruned:      [pruned_branch]   # walked-and-rejected, kept for reroute (NOT deleted)
  source:      {shape_doc, path_md} | null  # optional; provenance back to intent-shape doc
                                            # and PATH.md that produced this graph
```

```
path:
  id:        string              # e.g. "projection-grammar/A"
  archetype: string              # bricoleur | risk-first | contrarian | steward | saboteur | greedy | conventional
  thesis:    string              # one line — the fundamental bet this path makes
  nodes:     [node]              # ordered by depends_on
```

```
node:
  id:             string
  description:    string         # the milestone
  depends_on:     [id]           # see honesty clause below — artifact/fact consumption only
  hypothesis:     string         # the assumption this milestone validates
  mvt:            string         # cheapest poke that tests it — HARD fidelity ceiling for the consumer
  inviolate_lean: string         # which wall this leans on vs risks (descriptive: human/auditor-read,
                                 # NOT engine-consumed — the engine checks gate-level inviolate_touched)
  is_gate:        bool           # explore-latent already flags "the fork that matters most"
  gate:           gate | null    # present only when is_gate = true
  done_condition: string         # REQUIRED for non-gate nodes; human-checkable completion test
                                 # (e.g. "prototype loads in browser with no console errors")
  mutates:        bool           # true = this leg writes repo files; engine routes via worktree isolation
  context:        string         # front-loaded briefing for cold-start: file paths, seed-inventory
                                 # pointers, prior-decision one-liners; leave blank only for root probes
```

```
gate:
  options:           [{label, leads_to: nodeId | 'ABANDON', summary}]
                                 # typed fork objects — label shown to human; leads_to is the next
                                 # node id to activate (or 'ABANDON' to terminate the path);
                                 # summary is one sentence on the bet each option makes
  what_youll_know:   string      # signal available at this point
  decision_criteria: string      # what separates the options
  inviolate_touched: string      # which wall the choice can breach
  reversibility:     cheap | expensive
  artifact:          {kind: 'proto-buddy' | 'file' | 'none', brief}
                                 # what the human reviews at this gate to make the triad call.
                                 # brief is one sentence on what it demonstrates.
                                 # 'proto-buddy' → engine AUTHORS a .html tab into
                                 #   .ai/flight/<pathId>/artifacts/ during the parking wave.
                                 # 'file' → the deliverable named in brief already exists on disk
                                 #   (a prior leg produced it); the engine generates nothing — the
                                 #   conductor surfaces brief at harvest for the human to open.
                                 # 'none' → decision-only gate; no artifact.
```

```
pruned_branch:
  from_node:  id                 # where it forked off
  summary:    string             # one line — what it was, why rejected
  resurrectable: bool            # can a failed gate reroute here
```

## depends_on honesty clause

`depends_on` is an artifact-consumption contract, not a narrative ordering device.

**Rules:**
1. List only nodes whose artifact or proven fact this node literally cannot start without.
2. Narrative order ("A runs before B so B reads better") is not a dependency. Omit the edge.
3. Same-file writers MUST be ordered via depends_on — parallel file mutators conflict.
   Note: `mutates:bool` is invisible to the auditor (no file list), so THIS is an
   authoring-time obligation the DAG author must self-enforce: before emitting, list which
   legs write each shared source file and chain them, or designate one owner leg for that file.
4. **Sequential-resource allocators MUST be ordered too** — legs that each mint the next number
   in a shared sequence (migration files `NNNN_*.sql`, port numbers, fixture ids) collide exactly
   like same-file writers: parallel legs blind to each other all allocate the same number. Chain
   them via depends_on, or designate ONE leg to own that resource (e.g. one leg writes all
   migrations for the wave). Renumber-at-integration is the fallback, not the plan. (Earned:
   ele-resurrection trunk, 4 legs each wrote `0009_*.sql` — 3ab36f62.)
5. Non-file writers that happen to precede this node need no depends_on edge unless #1 applies.
6. **Chain-smell:** width == 1 across more than 5 consecutive nodes = every node is listed as
   dependent on the prior. The validator flags this and blocks handoff until the architect
   confirms each edge is a genuine artifact dependency ("is B truly blocked by A's artifact,
   or just narrated after it?").

Consequence: honest depends_on graphs have width > 1 on any path long enough to benefit from
overnight parallelism. A perfectly linear 8-node path is almost certainly a documentation
artifact, not a structural constraint.

## Field provenance (every field has a producer that already reasons it)

  field               producer reasons it today as…
  description         the milestone in PATH.md / scout proposal
  depends_on          milestone order + fork points in the path
  hypothesis          "the assumption each milestone validates" (scout brief)
  mvt                 "how to poke it cheaply" (scout brief)
  inviolate_lean      "which inviolate you lean on vs risk" (scout brief)
  is_gate / gate      forks explore-latent flags as "the fork that matters most"
  reversibility       "expensive-to-reverse" annotations already in prose
  pruned              the seen-paths memory ledger
  done_condition      milestone acceptance test — scout brief states it as "how you'll know this
                      is done"; conductor uses it as the leg's HARD completion check
  mutates             build-vs-probe distinction — scout already separates "poke" (read-only) from
                      "build" (writes files); mutates: true triggers worktree isolation in engine
  context             seed inventory refs + armed-step context — conductor reads intent-shape doc
                      and PATH.md at arm time; engine injects context into each leg's cold-start
                      prompt so headless legs don't start blind
  artifact            poke-shape routing — conductor picks proto-buddy vs file vs none from gate
                      reversibility + hypothesis; expensive gates default to proto-buddy when the
                      hypothesis is web-testable, file when the artifact is a deliverable, none
                      for decision-only gates

## Dropped

Fields evaluated and rejected. One-line reason each. Do not re-propose without naming a new consumer.

**From the original handoff:**
- `effort: int` — the consumer (navigator/executor) does no critical-path math. No consumer.
- five generation strategies — between-path divergence is explore-latent's archetypes, not the
  consumer's job. Within one path, fan-out is ~1.5 (near-linear); ordering is trivial. No consumer.
- `is_proof_point` / `is_experiment` tags — no consumer reads them.

**Newly evaluated and rejected:**
- per-gate notify policy — policy is flight-level (`notifyPolicy` arg on the engine), not per-gate;
  splitting authority between DAG fields and runtime args creates two sources of truth.
- per-node model / effort — engine inherits `legModel` / `legEffort` from flight args; per-node
  overrides add a DAG-editing surface for no behavioral gain the args can't already provide.
- `touches: [path]` file lists — worktree isolation is triggered by `mutates: bool`, not a file
  list; explicit path lists go stale, aren't enforced by the engine, and duplicate what the leg
  already knows. Validator uses `mutates` to flag ordering obligations; it needs no path inventory.

## Consumer guarantees

flight-trajectory MUST handle:
1. `prose`-only input (no DAG) — degrade gracefully, do not hard-fail.
2. A whole tree of N paths — path selection is the consumer's gate-0, not explore-latent's job.
3. `mvt` as a hard ceiling — never elaborate a leg past the test it describes.
4. `pruned` branches as live reroute candidates when a gate fails.
5. `done_condition` as the completion assertion — leg passes only when this condition holds; engine
   surfaces failures as BLOCKED(done_condition), never silently marks a leg DONE.
6. `mutates: true` legs run under `isolation: 'worktree'`; integrate agent cherry-picks each
   `commit_ref` serially; conflict → BLOCKED(integration), never silent merge.
7. `gate.options` as typed objects — `leads_to` drives branch activation; `label` + `summary`
   surface to the human at harvest; engine never reads bare string options.
