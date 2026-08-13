#!/usr/bin/env bash
# build-spec-graph.sh
# Populate .ai/know/spec-graph.json for the shape-development plugin from code evidence.
# Responsibilities:
#   - Create user/objective/feature/action/workflow/component/operation entities
#   - Link them along the allowed chain: project -> user -> objective -> feature -> action -> component -> operation
#   - Attach references (business-logic, interface, constraint, acceptance-criterion, configuration, data-model)
set -euo pipefail
cd "$(dirname "$0")/../.."
G=".ai/know/spec-graph.json"
k() { know -g "$G" "$@"; }

# ---------- users ----------
k add user developer '{"name":"Developer","description":"Human driving a 0-to-1 project who needs the shape articulated before code exists"}'
k add user agent '{"name":"Coding Agent","description":"Claude Code session that loads a skill and executes its workflow on the developers behalf"}'

# ---------- objectives ----------
k add objective articulate-shape '{"name":"Articulate project shape","description":"Externalize the inviolate gestalt of a project before implementation"}'
k add objective chart-path '{"name":"Chart the path","description":"Map a bounded projects option-space into a validated DAG of milestones"}'
k add objective drive-build '{"name":"Drive a long build","description":"Walk one path of the DAG to completion, stopping only for decisions that matter"}'
k add objective dispose-output '{"name":"Dispose of LLM output","description":"Decide on a batch of generated items outside the chat console, by keyboard"}'
k add objective hold-coherence '{"name":"Hold coherence","description":"Detect and triage drift between stated intent, the spec graph, and the code"}'

k link user:developer objective:articulate-shape objective:chart-path objective:drive-build objective:dispose-output objective:hold-coherence
k link user:agent objective:dispose-output objective:hold-coherence

# ---------- features ----------
k add feature intent-shape '{"name":"intent-shape","description":"Four-section shape doc (parti, inviolates, anti-shapes, requirements) in cold-start or warm mode, then plant the seed primitive"}'
k add feature explore-latent '{"name":"explore-latent","description":"Fan scout subagents across archetypes, aggregate a possibility menu with a fit-check matrix, emit a validated dag.json"}'
k add feature flight-trajectory '{"name":"flight-trajectory","description":"Conductor plus headless leg-engine that walks a dag.json in parallel waves bounded by minimum-viable-tests"}'
k add feature shape-board '{"name":"shape-board","description":"Keyboard-driven HTML board server that blocks until a human submits dispositions as JSON"}'
k add feature shape-coherence-wizard '{"name":"shape-coherence-wizard","description":"Reflexion across three seams (intent-know, know-code, intent-code) that triages erosion versus drift"}'

k link objective:articulate-shape feature:intent-shape
k link objective:chart-path feature:explore-latent
k link objective:drive-build feature:flight-trajectory
k link objective:dispose-output feature:shape-board
k link objective:hold-coherence feature:shape-coherence-wizard

# ---------- the pipeline as a workflow ----------
k add workflow shape-pipeline '{"name":"Shape pipeline","description":"Six stages keyed to tense: Shape (shall), Reqs (shall), Fit (would), Know (is), Todos (will), Build (is). Documented in PIPELINE.md"}'
k link feature:intent-shape workflow:shape-pipeline

# ---------- actions ----------
k add action run-cold-start '{"name":"Run cold start","description":"Build the four-section shape doc from nothing when shape is not yet articulated"}'
k add action run-warm-mode '{"name":"Run warm mode","description":"Probe an existing shape against a decision currently in front of the developer"}'
k add action emit-vision-docs '{"name":"Emit vision docs","description":"Render docs/VISION.md and docs/REQUIREMENTS.md from the shape doc"}'
k add action fan-scouts '{"name":"Fan scouts","description":"Dispatch scout subagents across archetypes: conventional, risk-first, contrarian, greedy, steward, saboteur, bricoleur, chaotic"}'
k add action emit-dag '{"name":"Emit DAG","description":"Write a validated dag.json plus handoff after the fit-check matrix converges"}'
k add action pick-path '{"name":"Pick path at gate-0","description":"Human selects one route through the possibility graph before the engine arms"}'
k add action fly-legs '{"name":"Fly legs","description":"Build each milestone in parallel waves, bounded by its minimum-viable-test"}'
k add action serve-board '{"name":"Serve board","description":"Inject a payload into an HTML template and serve it on a port until the human submits"}'
k add action submit-dispositions '{"name":"Submit dispositions","description":"Human posts choices to /submit; the server returns them as JSON and exits"}'
k add action check-seams '{"name":"Check seams","description":"Compare intent, know graph, and code for divergence"}'
k add action triage-divergence '{"name":"Triage divergence","description":"Classify each finding as code bug, stale spec, or vision change and route it"}'

k link feature:intent-shape action:run-cold-start action:run-warm-mode action:emit-vision-docs
k link feature:explore-latent action:fan-scouts action:emit-dag
k link feature:flight-trajectory action:pick-path action:fly-legs
k link feature:shape-board action:serve-board action:submit-dispositions
k link feature:shape-coherence-wizard action:check-seams action:triage-divergence
k link workflow:shape-pipeline action:run-cold-start action:emit-vision-docs action:fan-scouts action:emit-dag action:fly-legs

# ---------- components ----------
k add component shape-template '{"name":"Shape template","description":"Blank four-section shape document at skills/intent-shape/assets/template.md"}'
k add component shape-interrogator '{"name":"Shape interrogator","description":"Workflow that fans meta4 and decompose lenses then sifts to a curated batch of at most 10 questions"}'
k add component adjacent-possible '{"name":"Adjacent possible","description":"Workflow that fans 12 lenses via haiku and sifts into a hot lane (max 4) plus a cold lane"}'
k add component dag-contract '{"name":"DAG contract","description":"Schema authority for dag.json consumed by the flight-trajectory engine"}'
k add component leg-engine '{"name":"Leg engine","description":"Headless DAG walker in flight-trajectory.js: waves of cheap gates, parked expensive gates, parallel legs, serial integration"}'
k add component board-server '{"name":"Board server","description":"One-shot server serve.mjs that injects payload at the sentinel, blocks on POST /submit, then exits"}'
k add component live-board-server '{"name":"Live board server","description":"Persistent channel serve-live.mjs that spawns claude -p for server-side depth generation and reconcile"}'
k add component board-templates '{"name":"Board templates","description":"20 HTML board templates covering Q&A, comparison, exploration, and domain-specific dispositions"}'
k add component depth-generator '{"name":"Depth generator","description":"Workflows depth-questions.js and start-49.js that fan haiku agents to seed and deepen question trees"}'
k add component board-harness '{"name":"Board test harness","description":"Synthetic keydown drivers under skills/shape-board/test that render the board screen after each keystroke"}'
k add component coherence-method '{"name":"Coherence method","description":"Formal reflexion grounding with the erosion versus drift taxonomy at skills/shape-coherence-wizard/references/method.md"}'

k link action:run-cold-start component:shape-template
k link action:run-warm-mode component:shape-interrogator component:adjacent-possible
k link action:emit-vision-docs component:shape-template
k link action:fan-scouts component:adjacent-possible
k link action:emit-dag component:dag-contract
k link action:pick-path component:dag-contract
k link action:fly-legs component:leg-engine
k link action:serve-board component:board-server component:board-templates component:live-board-server component:board-harness
k link action:submit-dispositions component:board-server component:depth-generator
k link action:check-seams component:coherence-method
k link action:triage-divergence component:coherence-method

# ---------- operations ----------
k add operation inject-payload '{"name":"Inject payload","description":"Replace the sentinel /*__SHAPE_BOARD_PAYLOAD__*/ null in a template with the JSON payload"}'
k add operation block-on-submit '{"name":"Block on submit","description":"Hold the process open until POST /submit arrives, then write dispositions and exit"}'
k add operation session-port '{"name":"Resolve session port","description":"Choose an OS-assigned, session-stable, or pinned port for the board server"}'
k add operation traversal-guard '{"name":"Static traversal guard","description":"Reject any resolved static path that escapes STATIC_DIR"}'
k add operation reconcile-tree '{"name":"Reconcile question tree","description":"Prune and rewrite pending questions after each human answer on the live board"}'
k add operation park-gate '{"name":"Park expensive gate","description":"Defer a costly decision for human batch resolution instead of auto-deciding in-run"}'
k add operation auto-decide-gate '{"name":"Auto-decide cheap gate","description":"Resolve a low-cost gate serially inside the run without stopping for the human"}'
k add operation sift-batch '{"name":"Sift question batch","description":"Cluster probe output by concern, serve the hottest clusters, name the rest in held_concerns"}'
k add operation fit-check '{"name":"Fit check","description":"Score each candidate path against the requirements matrix before the DAG is emitted"}'

k link component:board-server operation:inject-payload operation:block-on-submit operation:session-port operation:traversal-guard
k link component:live-board-server operation:reconcile-tree operation:inject-payload
k link component:leg-engine operation:park-gate operation:auto-decide-gate
k link component:shape-interrogator operation:sift-batch
k link component:adjacent-possible operation:sift-batch operation:fit-check
k link component:depth-generator operation:sift-batch

# ---------- references ----------
k add business-logic tense-pipeline '{"value":"PIPELINE.md keys each stage to a grammatical tense as a memory hook: Shape (shall), Reqs (shall), Fit (would), Know (is), Todos (will), Build (is again). Entry question is: do the four sections exist yet?"}'
k add business-logic erosion-vs-drift '{"value":"Erosion is a hard violation of a stated inviolate. Drift is locally sensible but globally incoherent. Erosion routes to a fix; drift routes to triage."}'
k add business-logic batch-cap '{"value":"Interrogation batches are capped at 10 questions. Deferred clusters are named in held_concerns[] rather than dropped."}'
k add business-logic gate-cost-split '{"value":"Cheap gates auto-decide serially in-run. Expensive gates park for human batch resolution. The engine returns NEEDS_INPUT when any gate is parked."}'
k link feature:intent-shape business-logic:batch-cap
k link workflow:shape-pipeline business-logic:tense-pipeline
k link feature:shape-coherence-wizard business-logic:erosion-vs-drift
k link feature:flight-trajectory business-logic:gate-cost-split

k add constraint requirements-cap '{"value":"intent-shape section 4 holds a flat R-list of at most 9 requirements. All are required and each has a binary test."}'
k add constraint hot-lane-cap '{"value":"adjacent-possible sifts 12 lenses into a hot lane of at most 4 items plus a cold lane."}'
k link feature:intent-shape constraint:requirements-cap
k link component:adjacent-possible constraint:hot-lane-cap

k add interface qa-board '{"value":"board.html — multi-choice cards over a document with tree-depth expansion and a context-follow left pane"}'
k add interface grid-board '{"value":"grid-board.html — one row per item, shared answer columns, keys 1-5 pick and advance"}'
k add interface path-board '{"value":"path-board.html — N candidate paths as side-by-side columns; strike a milestone or a whole route"}'
k add interface comparison-boards '{"value":"matrix-board, quad-board, venn-board, duel-board, leaderboard-board — options scored against criteria, quadrants, set regions, ELO duels, standings"}'
k add interface exploration-boards '{"value":"tour-board, tour-board-standalone, voice-explorer, know-viz, breadboard-board, transcript-board, exec-board — hyperspace tours, dimension sparklines, dependency graphs, breadboards, transcript review, command approval"}'
k link feature:shape-board interface:qa-board interface:grid-board interface:path-board interface:comparison-boards interface:exploration-boards

k add data-model dag-json '{"value":"dag.json — the possibility graph emitted by explore-latent and consumed by flight-trajectory. Schema defined in skills/flight-trajectory/dag-contract.md. Nodes are milestones and gates; each leg carries a minimum-viable-test."}'
k add data-model board-payload '{"value":"Board payload JSON injected at the sentinel. Templates post the human dispositions back to /submit as JSON."}'
k add data-model seed-json '{"value":"skills/shape-board/seed.json — canonical seed template for the live board channel"}'
k link feature:explore-latent data-model:dag-json
k link feature:flight-trajectory data-model:dag-json
k link feature:shape-board data-model:board-payload data-model:seed-json

k add configuration live-board-models '{"value":"serve-live.mjs reads GEN_MODEL and RECON_MODEL for generation and reconcile, tracks cost, and bounds expansion by MAX_DEPTH"}'
k add configuration board-channel '{"value":"serve-live.mjs takes PORT and CHAN; endpoints are POST /flush, /reconcile, /inject, /poll, /finish and GET /cost"}'
k link component:live-board-server configuration:live-board-models configuration:board-channel

k add acceptance-criterion board-regression '{"value":"skills/shape-board/test — monkey.mjs, monkey2.mjs, monkey-grid.mjs, tree-depth.test.mjs, live.test.mjs drive synthetic keydowns and assert screen state, including the unanswered-is-not-a-pick guarantee on the grid board"}'
k link component:board-harness acceptance-criterion:board-regression

echo "spec-graph build complete"
