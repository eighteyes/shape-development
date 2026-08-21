# Human Review

## boost: gate-board documented — 2026-08-21

**Pattern.** When a generator is stochastic, put the SETTING on the board row and
its repeated takes in that row's columns.

**Mechanism.** Take-variance becomes visible in the same gesture that judges the
setting. One take per row measures noise: three takes of one blend spanned the
whole judgement range, while two genuinely different settings differed by a
sixth of that. A row that shows all three lets the eye separate the setting from
the sampling.

**What was built.** `gate-board.html` already existed and was in use by
`voicelab.py gate`, but had no entry in this skill's template list, so it was
invisible to any agent reading SKILL.md. Added the entry: gesture, keys, payload
and return contract, the stochastic-row finding, and two worked examples.

**Filed.** Playbook rule in `meta/hitl`, tagged `[boost] [hitl] [board]
[gate-board] [variance] [stochastic] [judgement]`.

**Session.** 4f3de876

**Check.**

- [ ] Confirm the documented keys match `gate-board.html` — I read the template's
      payload text and `voicelab.py cmd_gate`, but did not drive the keydown
      handler.
- [ ] Decide whether `gate-board` deserves a monkey test like its siblings.


## intent-shape — interrogation batches capped at 10, concern-grouped (2026-07-10)

Session: b145455b-dc11-4d0a-814d-352af79f08ce (kitty foyer, ~/ai)
Commit: uncommitted (working tree on top of 80dab33)

Change: shape-interrogator's Sift stage now clusters surviving questions by concern, serves at most 10 from the 1-3 hottest clusters (depth over breadth), and names deferred clusters in `held_concerns[]`. Sift runs at effort:high. SKILL.md stop rule now requires empty `held_concerns` plus one full-probe flush round if the doc converges while concerns remain held.

- [ ] Review sift prompt changes:
```
rg -n "CLUSTER|held_concerns|AT MOST 10" skills/intent-shape/workflows/shape-interrogator.js
```
- [ ] Review SKILL.md loop contract (step 1 batch cap, step 8 stop rule):
```
rg -n "capped at 10|held_concerns" skills/intent-shape/SKILL.md
```
- [ ] Syntax re-check (workflow body runs inside an async fn, so wrap before node --check):
```
{ echo 'async function wf(){'; sed 's/^export const meta/const meta/' skills/intent-shape/workflows/shape-interrogator.js; echo '}'; } > /tmp/si.mjs && node --check /tmp/si.mjs && echo OK
```
- [ ] Field-test: run one interrogation round on a real shape doc; confirm batch ≤10, questions ordered by concern, `held_concerns` non-empty on a rich doc.
- [ ] Watch point: shape-board (`serve.mjs`) does not render the new `concern` field — grouping is carried by batch ordering only. Decide whether the board should show concern headers.

## Requirements section + fit check (Shape Up borrow) (2026-07-28, uncommitted)
Session: kip-foyer 2026-07-28 evening

- [ ] intent-shape: new §4 Requirements (flat, all required, cap 9, binary test) — no tier vocabulary left:
```
rg -n "Must|Nice|Out" skills/intent-shape/SKILL.md | grep -iv "must be\|must \|nice"
rg -n "### 4. Requirements" -A 8 skills/intent-shape/SKILL.md
```
- [ ] Phase 3 now renders docs/VISION.md + docs/REQUIREMENTS.md + CLAUDE.md @-load (no parti paste):
```
rg -n "Phase 3" -A 12 skills/intent-shape/SKILL.md
```
- [ ] explore-latent fit-check matrix (binary, notes-for-❌, appealable kills):
```
rg -n "Fit check" -A 6 skills/explore-latent/SKILL.md
```
- [ ] flight-trajectory gate-0 leads with the matrix:
```
rg -n "fit-check" skills/flight-trajectory/SKILL.md
```

## know graph installed and populated (2026-08-13)

Branch: shape-grid-board
Session: 5cfde07d-b76e-4a12-a379-f40aaa29a20f
Relayed from session `kip` via estate missive 20260813-092550-97721.

`know init` installed the graph tooling. Both graphs were populated from code evidence
alone — the `/know:prepare` QA gate was skipped by explicit instruction, so no entity in
either graph carries answers about intent that the code does not already show.

- [ ] Both graphs pass validation

      RUN
          cd /Users/god/projects/shape-development
          know -g .ai/know/spec-graph.json check validate 2>&1 | tail -3
          know -g .ai/know/code-graph.json check validate 2>&1 | tail -3

      LOOK AT
          The last line of each block.

      PASS
          `✓ Graph validation passed!` appears twice.

      FAIL
          Any line beginning `✗` or a non-empty `Errors:` section. A `Warnings:` line
          reading `Found N entities/references not in graph` is expected — those are leaf
          nodes with no outgoing edges, not missing entities.

- [ ] Graph sizes match what was reported

      RUN
          cd /Users/god/projects/shape-development
          know -g .ai/know/spec-graph.json check stats 2>&1 | rg 'Total Entities|Total References|Total Dependencies'
          know -g .ai/know/code-graph.json check stats 2>&1 | rg 'Total Entities|Total References|Total Dependencies'

      LOOK AT
          The Value column of both blocks.

      PASS
          Spec reads 44 entities, 28 references, 86 dependencies.
          Code reads 18 entities, 26 references, 57 dependencies.

      FAIL
          Code-graph dependencies reading 0. That is know's own signal for a graph with
          entities but no edges, which is unusable.

- [ ] Code-graph import edges match the real imports

      RUN
          cd /Users/god/projects/shape-development
          rg -o "node:[a-z_/]+" skills/shape-board/serve.mjs | sort -u
          jq -r '.graph["module:serve"].depends_on[] | select(startswith("external-dep:"))' .ai/know/code-graph.json

      LOOK AT
          The five specifiers in the first block against the five `external-dep:` lines in
          the second.

      PASS
          First block: node:child_process, node:fs, node:http, node:path, node:url.
          Second block: the same five, prefixed `external-dep:node-`.

      FAIL
          Any count other than five in either block, or a name present in one and not the
          other. Every edge was written by hand, so a mismatch is a transcription error.
          Note that `rg -n "^import "` does NOT work here — serve.mjs wraps its `node:fs`
          import across two lines, so a line-anchored grep silently omits it.

- [ ] Cross-graph coverage is component-level, not feature-level

      RUN
          cd /Users/god/projects/shape-development
          know graph cross coverage --spec-graph .ai/know/spec-graph.json --code-graph .ai/know/code-graph.json 2>&1 | rg -A 4 'Spec → Code'

      LOOK AT
          The Feature and Component rows.

      PASS
          Component reads 11/ 11 (100.0%). Feature reads 0/ 5 (0.0%).

      FAIL
          Component below 100%. The Feature row reading 0/5 is the known gap described
          below, not a failure.

- [ ] The build scripts reproduce the graphs from empty

      RUN
          cd /Users/god/projects/shape-development
          ls .ai/tmp/build-spec-graph.sh .ai/tmp/build-code-graph.sh .ai/tmp/build-cross-links.sh

      LOOK AT
          Whether all three paths resolve.

      PASS
          Three paths print, no `No such file`.

      THEN
          Re-running them appends to the existing graphs rather than replacing them.
          Truncate both graph files to `{"meta":{},"references":{},"entities":{},"graph":{}}`
          first if you want a clean rebuild.

### Decisions needing you

**`.ai/codemap.json` is an empty artifact and is committed.** It reports 0 files, 0 classes,
0 functions. `know gen codemap` maps JavaScript to an ast-grep ruleset declaring
`language: typescript`, which matches no `.js` or `.mjs` file, and it exits 0 regardless.
Playbook rule `know/codemap` already records this, including an `sgconfig.yml` workaround
that maps typescript to `*.js`/`*.mjs`. A future session reading this file may take
`files: 0` as evidence the repository holds no code. Decide whether to delete it, apply the
sgconfig workaround and regenerate, or leave it with this note as its warning.

**No `feature` entity carries a `code-link`.** Coverage was established at `component`
instead, where all 11 map to their implementing modules. Feature-level links are derivable
from the component links but were not written. Decide whether feature-level coverage is
wanted before `know graph cross coverage` is used as a gate anywhere.

**The 20 HTML board templates are `interface` references, not code entities.** `know` has
no entity type for a static template and the templates hold no importable structure, so
they do not appear in the code graph. Decide whether they should be modelled as modules.

**`know init` wrote `CLAUDE.md` and a graph-protection hook.** The repository had no
CLAUDE.md before this. The hook blocks direct file edits to the graph JSON, so all future
changes must route through the `know` CLI. Confirm both are wanted.
