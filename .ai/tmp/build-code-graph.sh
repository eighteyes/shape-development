#!/usr/bin/env bash
# build-code-graph.sh
# Populate .ai/know/code-graph.json for the shape-development plugin from verified source evidence.
# Responsibilities:
#   - Create package/module/external-dep entities for every executable file in the repo
#   - Link modules to the node builtins they actually import (verified by rg, not inferred)
#   - Attach source-file references and cross-graph code-link references back to spec entities
set -euo pipefail
cd "$(dirname "$0")/../.."
G=".ai/know/code-graph.json"
k() { know -g "$G" "$@"; }

# ---------- packages ----------
k add package shape-board '{"name":"shape-board","description":"Board engines, 20 HTML templates, workflows and tests under skills/shape-board","path":"skills/shape-board"}'
k add package shape-board-test '{"name":"shape-board/test","description":"Synthetic keydown drivers and regression tests for the boards","path":"skills/shape-board/test"}'
k add package shape-board-workflows '{"name":"shape-board/workflows","description":"Haiku-fan question generators for board seeding and depth","path":"skills/shape-board/workflows"}'
k add package intent-shape-workflows '{"name":"intent-shape/workflows","description":"Lens-fan probe and sift workflows for the shape interrogation loop","path":"skills/intent-shape/workflows"}'
k add package flight-trajectory '{"name":"flight-trajectory","description":"Headless DAG walking engine and its schema contract","path":"skills/flight-trajectory"}'

# ---------- external deps (node builtins, verified by import scan) ----------
k add external-dep node-http '{"name":"node:http","description":"Node builtin HTTP server used by both board servers","version":"builtin"}'
k add external-dep node-fs '{"name":"node:fs","description":"Node builtin filesystem access for payload and template reads","version":"builtin"}'
k add external-dep node-url '{"name":"node:url","description":"Node builtin fileURLToPath for resolving module-relative paths","version":"builtin"}'
k add external-dep node-path '{"name":"node:path","description":"Node builtin path joining and resolution","version":"builtin"}'
k add external-dep node-child-process '{"name":"node:child_process","description":"Node builtin process spawning; serve-live.mjs spawns claude -p for generation","version":"builtin"}'
k add external-dep node-assert '{"name":"node:assert/strict","description":"Node builtin strict assertions used by the board regression tests","version":"builtin"}'

# ---------- modules: board servers ----------
k add module serve '{"name":"serve.mjs","description":"One-shot board server: injects payload at the sentinel, serves the template, blocks on POST /submit, exits","path":"skills/shape-board/serve.mjs"}'
k add module serve-live '{"name":"serve-live.mjs","description":"Persistent live channel: spawns claude -p for server-side depth generation and reconcile; endpoints /flush /reconcile /inject /poll /finish /cost","path":"skills/shape-board/serve-live.mjs"}'
k add module serve-static '{"name":"serve-static.sh","description":"Durable static board that survives the agent session using standalone templates","path":"skills/shape-board/serve-static.sh"}'

# ---------- modules: workflows ----------
k add module flight-trajectory-engine '{"name":"flight-trajectory.js","description":"Headless DAG walker: bootstraps state, iterates waves of cheap gates, parked gates, parallel legs, serial integration, then reports status","path":"skills/flight-trajectory/flight-trajectory.js"}'
k add module shape-interrogator '{"name":"shape-interrogator.js","description":"Fans 8 lenses over shape elements via parallel haiku, sifts to a curated batch of at most 10 questions","path":"skills/intent-shape/workflows/shape-interrogator.js"}'
k add module adjacent-possible '{"name":"adjacent-possible.js","description":"Fans 12 lenses via haiku, sifts into a hot lane of at most 4 plus a cold lane and a dropped count","path":"skills/intent-shape/workflows/adjacent-possible.js"}'
k add module depth-questions '{"name":"depth-questions.js","description":"Generates two-tier conditional follow-ups through a 9-agent haiku fan","path":"skills/shape-board/workflows/depth-questions.js"}'
k add module start-49 '{"name":"start-49.js","description":"Generates a 49-question seed: one haiku picks 7 themes, 7 haiku each nest 6 follow-ups","path":"skills/shape-board/workflows/start-49.js"}'

# ---------- modules: tests ----------
k add module monkey '{"name":"monkey.mjs","description":"Synthetic keydown driver for board.html; renders the screen after each keystroke and checks tree-depth, multi-select and submit guards","path":"skills/shape-board/test/monkey.mjs"}'
k add module monkey2 '{"name":"monkey2.mjs","description":"Second board driver covering additional keystroke paths","path":"skills/shape-board/test/monkey2.mjs"}'
k add module monkey-grid '{"name":"monkey-grid.mjs","description":"Grid-board driver asserting pick-and-advance and the unanswered-is-not-a-pick guarantee","path":"skills/shape-board/test/monkey-grid.mjs"}'
k add module tree-depth-test '{"name":"tree-depth.test.mjs","description":"Asserts tree-depth expansion behaviour of the Q&A board","path":"skills/shape-board/test/tree-depth.test.mjs"}'
k add module live-test '{"name":"live.test.mjs","description":"Asserts live-board generation and reconcile behaviour","path":"skills/shape-board/test/live.test.mjs"}'

# ---------- package membership ----------
k link package:shape-board module:serve module:serve-live module:serve-static package:shape-board-test package:shape-board-workflows
k link package:shape-board-test module:monkey module:monkey2 module:monkey-grid module:tree-depth-test module:live-test
k link package:shape-board-workflows module:depth-questions module:start-49
k link package:intent-shape-workflows module:shape-interrogator module:adjacent-possible
k link package:flight-trajectory module:flight-trajectory-engine

# ---------- verified import edges ----------
k link module:serve external-dep:node-http external-dep:node-fs external-dep:node-url external-dep:node-path external-dep:node-child-process
k link module:serve-live external-dep:node-http external-dep:node-fs external-dep:node-url external-dep:node-path external-dep:node-child-process
k link module:monkey external-dep:node-fs
k link module:monkey2 external-dep:node-fs
k link module:monkey-grid external-dep:node-fs
k link module:tree-depth-test external-dep:node-fs external-dep:node-url external-dep:node-path external-dep:node-assert
k link module:live-test external-dep:node-fs external-dep:node-url external-dep:node-path external-dep:node-assert

# ---------- cross-graph links back to spec entities ----------
k add graph-link serve-spec '{"spec_entity":"component:board-server","graph":"spec-graph.json","status":"complete"}'
k add graph-link serve-live-spec '{"spec_entity":"component:live-board-server","graph":"spec-graph.json","status":"complete"}'
k add graph-link engine-spec '{"spec_entity":"component:leg-engine","graph":"spec-graph.json","status":"complete"}'
k add graph-link interrogator-spec '{"spec_entity":"component:shape-interrogator","graph":"spec-graph.json","status":"complete"}'
k add graph-link adjacent-spec '{"spec_entity":"component:adjacent-possible","graph":"spec-graph.json","status":"complete"}'
k add graph-link depth-spec '{"spec_entity":"component:depth-generator","graph":"spec-graph.json","status":"complete"}'
k add graph-link test-spec '{"spec_entity":"component:board-harness","graph":"spec-graph.json","status":"complete"}'

k link module:serve graph-link:serve-spec
k link module:serve-live graph-link:serve-live-spec
k link module:flight-trajectory-engine graph-link:engine-spec
k link module:shape-interrogator graph-link:interrogator-spec
k link module:adjacent-possible graph-link:adjacent-spec
k link module:depth-questions graph-link:depth-spec
k link module:start-49 graph-link:depth-spec
k link package:shape-board-test graph-link:test-spec

echo "code-graph build complete"
