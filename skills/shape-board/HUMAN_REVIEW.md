# shape-board — Human Review

## duel-board: eliminate, asymmetric ELO, tag cohorts, more-audio — 2026-08-14
session: cedaa4a1-e5cf-4a25-9214-783cd38d395f

- **Why:** ranking 600 voices by even-handed ELO is ~1,385 rounds of listening. The board also
  drew strictly from the least-compared front, so at 600 items nobody is heard twice until round
  120 — pure exploration, no convergence, and the human saw no repeat winners at all. Both are the
  same defect: the board was built to produce a total ranking, but the human wants the best few.
- **`X` is now eliminate, replacing all-weak** (unused; `↓` skip already covers "none of these").
  Marked cards leave the pool for good, never redraw, and never enter `ranking` — they trail the
  dispositions struck through so undo has a target. Shrinking the pool is the only move that beats
  the superlinear cost of ranking it.
- **Scoring is asymmetric** (`winK` 16, `lossK` 48): a loss costs three times a win. Losers sink
  out of contention fast; the top stays packed, which is where the discrimination is wanted.
- **Cohort pairing** draws each round from ONE tag, chosen by the mean rating of its live members
  plus an unheard bonus — so the kinds the human keeps crowning get more airtime. Two guards, both
  found against real data rather than reasoned: a tag covering >60% of the pool separates nothing
  and is skipped; and if the eligible tags together cover under half the pool, cohorting disables
  itself. The gwa voice set is exactly that case — 186/186 tagged `approved`, 177 `F`, leaving only
  `varies` (12) and `M` (7) eligible. Without the coverage guard the board would have pitted those
  19 against each other forever while 167 voices were never drawn.
- **`A` requests more audio** for marked cards — a request, not a judgement, so it neither scores
  nor advances the round. Rides out as `more_audio:[label]`.
- **Reconcile is deliberately partial.** `vta2/.ai/voice-duel/gen-payload.mjs` now joins the
  explorer's TAGS by label (1:1, 186/186 matched) but NOT its rating. The human does not trust that
  metric; importing it would seed the ordering it is supposed to be judged against. Tags steer
  pairing, duels earn the order.
- **Test:** new `test/monkey-duel.mjs` drives the real keydown handler through the render output —
  19 checks covering asymmetry, elimination persistence over 25 redraws, more-audio inertness,
  cohort discipline, undo, and the submit contract. All pass.

### Checklist
- [ ] Run the duel board and confirm eliminate removes a voice permanently:
```
node ~/.claude/skills/shape-board/test/monkey-duel.mjs
```
Expect `all checks passed` and a `never drawn again over 25 rounds` line.

- [ ] Confirm the real voice batch falls back to global pairing (its tags cannot cohort):
```
cd /Users/god/projects/vta2/.ai/voice-duel && ./launch.sh
```
Expect the footer to read `186 voices ... 186 tagged` and the header to show NO `◆ cohort:` line.
If a cohort line appears, the coverage guard has regressed.

## Durable board launcher (serve-static.sh) — 2026-08-04
session: 5510fdd6-acd2-4edb-9fb6-fa0194b7f4d5

- **Why:** `serve.mjs` couples a board's lifetime to the agent's — it blocks on one submit, exits, and gets reaped when the harness reaps the caller. A board served for a human to *look at* kept evaporating mid-review. The launcher decouples the two: `nohup` + `disown`, so the server reparents to PID 1 and survives both the shell and the agent. Verified by reading `ppid=1` off the running process, not by assuming.
- **The trade is made explicit rather than hidden.** A static host has no `/submit`, so dispositions return via the template's on-screen JSON panel. The script refuses any template lacking that panel (greps for the panel id) instead of letting a board POST into the void — that would have reproduced the silent "human submitted nothing" data loss already recorded under Health. Only `tour-board-standalone.html` qualifies today.
- **A defect in the first cut, found by testing rather than reading:** it stopped the running board *before* validating the new one, so a typo'd payload killed the board the human was using and left nothing. Same shape as the result-truncation bug under Health. Restructured to stage to a temp file and validate template, payload, and port up front; nothing is stopped until the replacement is known good. Regression-tested with both a malformed payload and an ineligible template — the running board survived both.
- Also handles: auto port selection (8731-8760, treating its own running port as reusable), `--port` pinning, `--stop` via pidfile with an `lsof` fallback, `--no-open` for headless, and a clean error for malformed JSON instead of a Python traceback.

### Checklist
- [ ] Start a board and confirm the URL responds:
```
~/.claude/skills/shape-board/serve-static.sh tour-board-standalone.html --no-open
```
- [ ] Confirm it is genuinely detached — the parent PID must be 1, not a shell:
```
ps -p "$(cat ${TMPDIR:-/tmp}/shape-board-static/.pid)" -o pid=,ppid=,comm=
```
- [ ] Close the terminal that launched it, then reload the URL — the board is still there
- [ ] Try to serve a template with no result panel; it must refuse and change nothing:
```
~/.claude/skills/shape-board/serve-static.sh leaderboard-board.html --no-open
```
- [ ] With a board running, relaunch with a deliberately broken payload and confirm the ORIGINAL survives:
```
echo '{ not json' > /tmp/bad.json
~/.claude/skills/shape-board/serve-static.sh tour-board-standalone.html /tmp/bad.json --no-open
```
- [ ] Serve with a real payload and confirm the page shows `docText`, not the demo prose
- [ ] `serve-static.sh --stop` takes it down and the port is released

## Server-free tour variant (tour-board-standalone.html) — 2026-08-01
session: 5510fdd6-acd2-4edb-9fb6-fa0194b7f4d5

- **Why:** the tour was published as a hosted page for visual review, which required a copy that runs with no `serve.mjs` behind it. Rather than leave that copy in a scratchpad as a one-off fixture, it is banked here as a template — per this skill's own persistence rule, a board that lived in one session and was never saved is a board rebuilt from scratch next time.
- **Dual-mode, which is what makes it a template rather than a demo.** It keeps the `/*__SHAPE_BOARD_PAYLOAD__*/` sentinel like every sibling, and falls back to a built-in seeded synthetic batch only when nothing is injected. So `serve.mjs` drives it normally, and a bare `file://` open still gives a working board.
- **Submit is additive, not replaced.** `⏎` always renders the result JSON on screen with a copy button, and *also* POSTs to `/submit` when `location.protocol` is http(s). That covers the case the normal engine cannot: handing a board to a human who has no agent attached, who copies the JSON back by hand.
- Written as a page fragment (no html/head/body wrapper) so it publishes as an artifact unmodified. Single-theme dark is deliberate — a light ground destroys the read on a point cloud.
- **One demo-honesty fix worth keeping if this is ever re-skinned:** it originally opened on the principal plane, which on this synthetic lands on the answer instantly, so the page handed over the result before the human pressed anything while the copy beside it claimed finding it was the exercise. It now opens on a random plane (separation ~3) and the seek resolves it (~9.4). The principal plane is one press of `←` away.
- Verified in both modes headlessly (raw fallback + injected payload, including `head.projections` re-entry and the POST branch), plus a live `serve.mjs` round-trip that wrote the posted JSON to the result file. Browser-rendered but not yet human-reviewed for layout at narrow widths.

### Checklist
- [ ] Open the file directly with no server at all — a working demo board should appear:
```
open ~/.claude/skills/shape-board/tour-board-standalone.html
```
- [ ] Click the field, press `O`; the cloud resolves from a shapeless blob into three separated clusters
- [ ] Confirm the rail's gold/blue bars for `dimension 2` and `dimension 5` are the two long ones once it settles
- [ ] Press `P`, name it, then `⏎`; the JSON panel appears with `projections[0].basis` carrying per-dimension weights
- [ ] Press `←` — the view snaps to the principal plane and the named view is reachable with `→`
- [ ] Now drive the SAME template through the server and confirm it behaves as a normal board:
```
cd ~/.claude/skills/shape-board
WK_BOARD_TEMPLATE=tour-board-standalone.html node serve.mjs <payload.json> > /tmp/std.json.partial && mv /tmp/std.json.partial /tmp/std.json
```
- [ ] With a payload injected, the context pane shows `docText` (not the demo prose) and the header shows `head.title`
- [ ] `⏎` in served mode both shows the panel AND exits the server; `/tmp/std.json` holds the result
- [ ] Narrow the window below 900px — rail stacks above the field, no horizontal page scroll

## Three-layer spec + tour-board (SHAPE-layers.md, tour-board.html) — 2026-08-01
session: 5510fdd6-acd2-4edb-9fb6-fa0194b7f4d5

- **Why:** the template zoo had grown to 14 hand-written boards, each re-deriving the same gestures. `SHAPE-primitives.md` (Jul 18) had already tried to fix this with one flat list of twelve primitives, and every board built afterwards ignored it. Diagnosis: the flat list had no slot for a control that changes the VIEW without touching the human's work, which is what the shipped boards kept re-inventing as folklore ("LOW keys preview, HIGH keys commit").
- **`SHAPE-layers.md`** re-cuts the vocabulary into three layers — view / lens / dispose — governed by one law: *a lens can never lose work*, therefore lenses own the cheap keys (digits, arrows, space) and dispositions own the letters. Explicitly corrects the primitives spec's "digits are globally reserved for screen-switch" rule. Deliberately does NOT enumerate a full kit, and explicitly forbids retrofitting existing templates — they are already correct compositions.
- **`tour-board.html`** is the first board built against the layers: `field` view + project/seek/scale/filter lenses + name/link/push/mark/cut/note dispositions. n-dim batch → 2-D point cloud rotated through hyperspace (grand tour). Payoff gesture is freeze-and-name (`P`) — the frozen basis leaves as per-dimension weights, i.e. a human-authored latent dimension.
- **Two empirical findings are load-bearing; a future agent must not "simplify" them out.** Both were caught only by testing against a synthetic with known ground truth (3 clusters in 8 dims, signal confined to d2/d5):
  - *Z-scoring was the wrong default and failed silently.* It flattened a 12x variance signal to nothing; PCA returned a near-arbitrary plane (top loads d6/d4/d1, separation 1.49 vs median radius 1.40) and pursuit fell BELOW random search (sep 0.48/0.75/0.07). Default is now centering-only; `z` is opt-in via `head.scale` and flippable live on `S`, which turns a hidden modelling assumption into a visible one.
  - *The first pursuit index was backwards.* Binned negative-entropy "clumpiness" is maximised by one far outlier plus a squashed bulk, so it hunts outliers. Bake-off over 900 random planes (Spearman vs ground-truth separation) + 20 cold-start climbs: minmax neg-entropy 0.175 / 7-of-20 · sd-sphered 0.386 / 10-of-20 · MAD-sphered 0.426 / 0-of-20 · kurtosis **-0.643** / 0-of-20 · **negative kurtosis 0.643 / 20-of-20 (shipped)**. Sub-Gaussian is the multimodality signal.
- Pursuit is multi-start (5 restarts, best by index). Added before the index was fixed and kept afterwards: it did not rescue the bad index (5/8 cold starts still failed), but it is cheap insurance on harder data.
- Verified headlessly: the client script was run in a node vm with a DOM shim, real keystrokes driven through the actual keydown handler, and the POST body captured. Not visually reviewed in a browser — see checklist.

### Checklist
- [ ] Generate a payload with known structure and serve it:
```
cd ~/.claude/skills/shape-board
WK_BOARD_TEMPLATE=tour-board.html node serve.mjs <payload.json> > /tmp/tour.json.partial && mv /tmp/tour.json.partial /tmp/tour.json
```
- [ ] Board opens: left rail lists every dimension with two signed bars (gold = screen-x contribution, blue = screen-y); right pane shows a moving point cloud
- [ ] `Space` freezes and resumes the rotation; HUD reads `❚❚ frozen` / `▶ touring`
- [ ] `O` runs seek: HUD reads `◎ seeking`, banner counts `restart n/5`, cloud visibly separates, ends on `best of 5 — P to name it`
- [ ] `S` flips scale mode; HUD shows `scale:z` / `scale:center` and the cloud reshapes; pressing it twice returns to the original view
- [ ] `1`-`9` pull the view toward that raw dimension; that dimension's gold bar grows to full width
- [ ] `P` prompts for a name; the name appears under "named" in the rail and becomes reachable with `←→`
- [ ] `L` on one point then `L` on another draws a blue edge; `W` on several points draws a purple polyline in order
- [ ] `F` with tagged data hides a sub-population AND prints "N hidden by filter: tag" top-left (never a silent hide)
- [ ] `U` undoes the last letter-gesture; confirm lens keys (space/digits/arrows/S/O/F) are NOT in the undo stack
- [ ] `⏎` submits; `/tmp/tour.json` carries `projections[].basis` with per-dimension `{u,v}` weights

## Breadboard viz (breadboard-board.html) — 2026-07-28
session: e47eb54b-8e13-4c40-b510-eeeb025c7bcc

- New board template: a Shape Up breadboard borrowed from rjs/shaping-skills. Places as columns, Affordances (ui/code) as nodes, wiring (wires_to) as SVG edges — solid=control, dashed=data. Modeled on know-viz.html (SVG graph-board, not mermaid — a full keyboard comment-board needs per-node gestures mermaid can't carry).
- Gestures: `c` comment (primary), `m` flag, `q` question wiring, `x` strike, `e` escalate, `⏎` submit. POST `{dispositions, comments, flagged, struck, questioned, escalated}`.
- Payload: `{docText:'', head:{title,frontier,places:[]}, batch:[{id,place,kind:'ui'|'code',name,control,description,wires_to:[{to,flow:'control'|'data'}]}]}`. Registered in SKILL.md board list.
- Built by dev agent; deviation: quadratic-bezier edges instead of straight lines (cross-place wires tangle straight). Minor: submit `comments`/`dispositions` rely on index alignment (same pattern as know-viz).
- Purpose in the chain: explore-latent + mega-brainstorm/plan/build will CALL this viz (WK_BOARD_TEMPLATE=breadboard-board.html) as a flow-poke. Part of the shaping-borrows plan (.ai/plan/shaping-borrows in the Patches repo).

### Checklist
- [ ] Serve: `cd ~/.claude/skills/shape-board && WK_BOARD_TEMPLATE=breadboard-board.html node serve.mjs <payload.json>` (payload needs docText:"", head.places[], batch[] with wires_to)
- [ ] Open URL: places render as columns; affordances as nodes with ui/code badges; wires as SVG edges (solid control, dashed data)
- [ ] `←/→` moves across place columns; `↑/↓` over affordances; focused node's edges highlight
- [ ] `c` prompts a comment on the focused affordance; footer count increments
- [ ] `x`/`m`/`q`/`e` toggle strike/flag/question/escalate with visible markers
- [ ] `⏎` submits; body replaces with "Submitted"; POST carries the dispositions

## Path-board windowed columns (path-board.html) — 2026-07-28
session: e47eb54b-8e13-4c40-b510-eeeb025c7bcc · (untracked copy — no commit id)

- Request (via txlit/voice-to-ass): the path-board ("Kanban" screen) gets too busy with too many paths/columns on screen at once.
- Change: windowed columns. Only `VIS` paths render at a time (default 3; payload `head.visibleCols` overrides), centred on the focused column via `windowRange()`. `←/→` and number-jump recompute the window so it slides/recenters. Off-screen paths condense to left/right `.gutter` spines listing their numbers (struck ones lined through). Footer shows `path N/P · showing lo–hi of P`.
- Behaviour: when path count ≤ VIS, no gutters and all columns show — identical to prior behaviour (backward compatible). Column-building refactored into `colEl(i)`; no change to strike/customize/escalate/submit semantics.
- Chosen approach: "Windowed columns" (user-selected from 3 offered: collapse-to-headers / hide-struck / windowed). Change `VIS` default at path-board.html (const near meta) or pass `head.visibleCols` to tune how many show.
- Note: earlier same-session change (hide-subtree `h` in board-live.html) was a MISTARGET — user meant path-board, not the depth-view tree — but chose to keep it. Both changes stand.

### Checklist
- [ ] Serve: `cd ~/.claude/skills/shape-board && WK_BOARD_TEMPLATE=path-board.html node serve.mjs <payload.json>` (payload needs `docText:""`, `head`, and a `batch` of 6+ paths each with archetype/thesis/grade/milestones/leans/risks/trades/forkFrom)
- [ ] Open URL: only 3 columns render; footer reads `showing 1–3 of N`
- [ ] `→` repeatedly → window slides; left gutter accrues hidden path numbers, right shrinks
- [ ] Number key (e.g. `5`) → focus jumps to that path, window recenters
- [ ] `x` on a path → struck; its number is lined-through in the gutter once off-screen
- [ ] Payload with ≤3 paths → no gutters, all columns show (no regression)

## Depth-view hide-subtree toggle (board-live.html) — 2026-07-27
session: e47eb54b-8e13-4c40-b510-eeeb025c7bcc · (untracked copy — no commit id)

- Request (via txlit/voice-to-ass): the depth-view tree gets unwieldy at depth; add a toggle to show only the options directly related to the selected node.
- Change: new `h` key, active ONLY in depth-view (`d`). When on, `renderDebug` shows the focused node (`focusId`) + its DIRECT children only; grandchildren-and-deeper and unrelated branches are hidden. State var `hideSubtree`; footer shows `h hide subtree` / `h show all`; a one-line banner names the focused node while active.
- Interpretation chosen: "directly related" = direct children only (not the full first-level subtree, not ancestors). Flip the `visible` predicate at board-live.html:301 if a different scope is wanted.
- Known limit: depth-view is read-only for navigation (handler returns early except d/h), so the collapse pivots on whatever node was focused BEFORE entering depth-view. In-depth-view focus movement was NOT added (out of scope) — flag if wanted.
- Source-of-truth note: edited ~/.claude/skills/shape-board/board-live.html (the live, running copy). The git-tracked copy at ~/projects/thought-wright/skills/shape-board/ is stale (07-18 snapshot, lacks board-live.html entirely). Re-sync/commit is a separate task.

### Checklist
- [ ] Serve tree view: `cd ~/.claude/skills/shape-board && WK_BOARD_TEMPLATE=board-live.html node serve.mjs <payload.json>` (payload needs a nested `batch` with parent chains 3+ deep)
- [ ] Open the printed URL, press `d` → full depth dump visible (all depths, all branches)
- [ ] Press `h` → collapses to focused node + its direct children only; deeper + unrelated branches gone; footer reads `h show all`
- [ ] Press `h` again → full tree returns; footer reads `h hide subtree`
- [ ] `h` does nothing outside depth-view (no console error)

## Token/cost cut + bounded context — 2026-07-15
session: 31a37cfc-70ba-4419-b6d7-b392fceb707a

- ROOT CAUSE (corrected): the ~33k tokens/call was NOT our accumulated payload — it is fixed `claude -p` per-spawn overhead (global CLAUDE.md + skills + tool schemas). Cost = number of spawns, not prompt size.
- FIX: `LEAN_FLAGS` on every spawn — `--safe-mode --exclude-dynamic-system-prompt-sections --disallowedTools "<all>"`. Measured 32,876 → 13,785 input tokens; steady-state cost ~73% lower. Keeps the DEFAULT cached system prompt on purpose — a custom `--system-prompt` breaks the cache and costs MORE (fresh tokens ≈ 10× cache-reads). `--bare` breaks auth; not used.
- Bounded context (secondary): generation now carries the SHAPE DOC (not the transcript) + open-only avoid-list, so per-call context stays flat as the interview grows. New `/shape` endpoint incrementally rewrites the touched section after each answer; reconcile judges OPEN questions against the shape doc (no transcript).

### Checklist
- [ ] `grep "COST GEN" /tmp/board.log` shows ~13-14k input tokens per call (not ~33k)
- [ ] Generation still produces good questions despite `--safe-mode` (no CLAUDE.md/skills)
- [ ] Answer a question → its section updates (SHAPE log line) without a full reconcile
- [ ] Tests green: `cd ~/.claude/skills/shape-board && node --test test/`


## v-next build items (from the self-interview) — 2026-07-15
session: 31a37cfc-70ba-4419-b6d7-b392fceb707a · shape doc: SHAPE-vnext.md

Built the four items surfaced by shape-board interviewing itself (north-star inference deferred).
- Living shape doc: SECTIONED — reconcile returns `sections:[{key,title,text}]`, keys seeded from `head.sections` + derived from the north-star; each section rewritten in place only when its driving questions close; client merges by key, flags changes, shows `filled/total`. (Superseded the earlier single `shapeDoc` blob.)
- Contradiction detection: reconcile returns `conflicts:[{a,b,note}]`; client shows a banner above the list + `⚠ N conflict` footer badge.
- Veto-with-reason: `v` prompts a reason, prunes the question, and sends the reason to generation as negative steering (`vetoes` in /flush → `vetoList` in genPrompt).
- Min-context gate: no depth generates until `head.minContext` (default 3) questions are answered; `x` overrides it.

### Checklist
- [ ] Answer 3+ questions → reconcile (auto at width, or press `r`) → left doc pane fills with a running shape doc
- [ ] Feed a contradiction (e.g. "draft" then "production-ready") → after reconcile a red conflicts banner appears + footer shows `⚠`
- [ ] Press `v` on a question → prompted for a reason → the card leaves; later generated questions avoid that angle
- [ ] Fresh board: no `/flush` generation fires until the 3rd answer (watch `grep FLUSH /tmp/board.log`)
- [ ] `curl :7337/reconcile` returns `shapeDoc` + `conflicts` keys
- [ ] Tests green: `cd ~/.claude/skills/shape-board && node --test test/`


## Steering + nub + manual controls + cost tracking — 2026-07-15
session: 31a37cfc-70ba-4419-b6d7-b392fceb707a

- North-star steering: `head.northStar` + docText injected into gen AND reconcile prompts (`steer()` in serve-live.mjs). Coherent-set instruction added to gen.
- Generation default flipped to **sonnet** (`WK_BOARD_GEN_MODEL` default; haiku still available). Canonical steered `seed.json` shipped in the skill.
- Left nub: green (`--pick`) when answered, grey (`--skip`) when not.
- `r` = manual reconcile now; `x` = force-deepen overriding the depth cap (client `force` + server honors `item.force`).
- Cost/token tally across every `claude -p` spawn → `GET /cost`, footer display, per-call `COST` log line. Measured: ~$0.06 per sonnet gen layer.

### Checklist
- [ ] Nub is grey on unanswered cards, turns green when answered
- [ ] `r` triggers a reconcile immediately (footer shows `⚙ reconciling…`)
- [ ] `x` on a card at max depth still generates deeper (overrides `⌁ end of thread`)
- [ ] Footer shows running `$X · N tok · M calls`; `curl :7337/cost` matches
- [ ] Deeper questions bend toward the seed's `head.northStar`
- [ ] Tests green: `cd ~/.claude/skills/shape-board && node --test test/`


## Scrolling-window list + sonnet reconcile — 2026-07-15
session: 31a37cfc-70ba-4419-b6d7-b392fceb707a · commit: (uncommitted)

Reworked the LIVE board to a single continuous list viewed through a scrolling pane (superseding the earlier fade/eviction attempts — no pop, no fade, no delete). Files: `board-live.html` (rewritten), `serve-live.mjs` (added `/reconcile`, shared `spawnClaude`), `test/live.test.mjs` (updated: full-list render, scroll-out + retrieve, reconcile).

Behavior:
- One ordered list = every ELIGIBLE question (seed OR parent answered), answered and open alike. Answered questions are never removed.
- The `.cards` pane is the window; native `scroll-behavior:smooth` glides answered questions up and out of view as the focus descends. `↑`/mouse scroll back to retrieve and re-answer them.
- Scroll fires ONLY when the focus moves (`lastScrolledId` guard) — poll ticks and manual scroll-up are not yanked back.
- Every full tree-width of answers (`head.width`, default = seed count) fires `POST /reconcile` → `claude -p --model sonnet` → `{drop, rewrite}`: prunes redundant/weak OPEN questions (still visible in the `d` depth-view, tagged `pruned`) and rewrites weak wording. Answered questions never touched.

### Checklist

- [ ] Board loads (refresh the tab), the whole seed list is present and scrollable
```
open http://localhost:7337
```
- [ ] Answer a card, arrow down → the answered card scrolls UP and out of view smoothly (no pop, no fade), stays collapsed in the list
- [ ] Press `↑` (or scroll up) → earlier answered questions come back into view; focusing one re-expands its choices to re-answer
- [ ] Press `d` → full-depth inspector lists every question with status tags (answered/open/reserve/pruned/end) + answers; `d` again exits
- [ ] After ~8 answers, footer shows `⚙ reconciling…`, then some open/reserve questions get pruned or sharpened
- [ ] Reconcile endpoint returns drops + rewrites for redundant/weak input
```
curl -s -X POST http://localhost:7337/reconcile -H 'Content-Type: application/json' \
 -d '{"answered":[{"q":"What are you making?","a":"A tool"}],"open":[{"id":"o1","q":"Who is it for?","depth":1},{"id":"o2","q":"Who is the primary user?","depth":1},{"id":"o3","q":"whats the thing about the stuff?","depth":1}]}'
```
- [ ] Reconcile fires on the real sonnet model, not haiku
```
grep RECON /tmp/board.log
```
- [ ] All unit tests green
```
cd ~/.claude/skills/shape-board && node --test test/
```

### Watch points
- The pane's window is the viewport height (~a screenful), not clamped to exactly 10 cards. Pin it with a `max-height` on `#list`/`.cards` if an exact 10-tall window is wanted.
- Reconcile latency ~5-30s (sonnet); runs async, does not block scrolling.
- `focusId` keeps the highlight stable across list mutations (appends, prunes); scroll only follows deliberate focus moves.
- Reconcile never prunes the focused card or any answered card (guarded in `applyReconcile`).

## 2026-07-31 — duel-board added (best-of-N ELO "quick voter")
Session: 982cec43-4921-43d2-8a5e-5da6a4ad9271

New board `duel-board.html` + engine support + self-improvement protocol. Built live against 186 voice
samples (best-of-5). Evolution captured as it was driven:
- serve.mjs gained an env-gated static media route (`WK_BOARD_STATIC`) with byte-range + traversal guard,
  so audio/image boards can serve their files. Text boards unaffected.
- Iterated controls under live use: pairwise → best-of-N (`head.perRound`); per-clip sample toggle on the
  play key; tie as a MODE (multi-select co-winners, commit on second ↑); `U`/Backspace undo (snapshots
  full state + group before each vote); `X` all-weak.
- Added a "Persisting & self-improvement" section to SKILL.md instructing agents to bank new boards,
  harden through friction, and log learnings here each use.

### Watch points
- **Template caches at boot** — serve.mjs reads the html once; editing a template needs a server restart,
  not a browser refresh. (Now documented under Health.)
- **Zero-votes-on-submit** was reported ("live board wasn't updating"). Root cause UNCONFIRMED — most
  likely tie-mode swallowing crown-keys without commit. Added an on-screen action HUD (bottom-left) that
  echoes last key + action + any thrown error, so the next session distinguishes "key not received" from
  "mode swallowed it" from "render threw". Headless sim confirms crown/undo mutate + restore correctly;
  the gap is real-DOM behavior the stub can't see.

## 2026-07-31 — voice-explorer template added
Session: 84c49267-5f25-4bb0-be98-f5fc4d740634

Added `voice-explorer.html`: a dimension-explorer board for a batch carrying many
measured features. The gesture is re-viewing one set through many named lenses
(`←→` switches dimension and re-sorts) rather than disposing of a queue.

Design notes worth keeping:
- Sparkline bars are scaled to the p2-p98 range of the WHOLE batch, not the
  filtered view, so a bar does not move when a filter is toggled. A bar that
  shifted under filtering would make position meaningless.
- Filters show their excluded counts in the panel. A filter that hides items
  without saying how many reads as "there were none".
- The dimension poles ("breathy → clear") carry more than the label does: a
  sort is only actionable if the direction is named in words.
- Keeps the duel-board grammar: number keys preview, letters commit.

Watch points:
- Template caches at boot; restart the server after editing (existing gotcha).
- 5 samples max per item are reachable by keyboard (keys 1-5). Items with more
  clips than that are not fully auditionable from the board.

## 2026-07-31 — result-file truncation (data loss), scoring added
Session: 84c49267-5f25-4bb0-be98-f5fc4d740634

Launchers redirected the server's stdout directly onto their result file. The
shell truncates on redirect setup, i.e. when the server starts, so every
relaunch destroyed the previous round's dispositions before anything could read
them. Confirmed loss: `~/projects/vta2/.ai/voice-duel/result.json` (0 bytes, a
completed 186-voice duel ranking) and one round of explorer marks. Neither was
committed anywhere, so neither is recoverable.

This is also a plausible root cause for the earlier unexplained "duel submitted
with 0 votes" report: an empty result file is indistinguishable from an empty
submission.

Fixed in both `~/projects/vta2/.ai/voice-duel/launch.sh` and
`.ai/gwa/explore.sh` by writing to `<result>.partial` and moving on success.
Recorded under Health in SKILL.md.

- [ ] Confirm no other launcher in the estate uses `> result.json` directly:
      `rg -n 'serve\.mjs.*>\s*\S+result' ~/projects ~/.claude/skills`
- [ ] Decide whether board results should be committed, given they are the only
      record of human judgement and are currently gitignored everywhere.

## 2026-07-31 — ported to source; explorer paging + scoring
Session: 84c49267-5f25-4bb0-be98-f5fc4d740634

Ported duel-board, leaderboard-board and voice-explorer plus serve.mjs and
SKILL.md into BOTH source copies (~/projects/thought-wright and
~/projects/eighteyes-plugins/plugins/thought-wright).

The handoff's worry that a copy would clobber source-side divergence did not
hold on inspection: the two source copies were byte-identical to each other,
live's serve.mjs was a strict superset (the 4 differing lines were the import
block and PORT line that live REPLACED with the static-route and session-port
versions), and all 12 source-only SKILL.md lines were stale — including the
retracted "reuse WK_BOARD_PORT across rounds" advice that the live copy now
warns against as a singleton hazard. So the port was a copy, not a merge.

Verified: node --check on both ported serve.mjs; a headless audio board served
FROM the thought-wright copy returned 200 on a clip, 206 on a range request,
and exited 0 on submit.

- [ ] Confirm which source copy is canonical and whether the two should be
      linked rather than kept as parallel duplicates.
- [ ] The two SKILL.md copies differed from each other before this; they are now
      identical. Check nothing project-specific was lost.

## grid-board — uniform-answer table (2026-08-06)

Session: `b91d30a3-b354-4a29-8c62-61094ed9bcf3`

New board for batches where every item takes the SAME small answer set. One row per
item, one column per answer, `1-5` picks the column and advances the row. Requested
for `herdr-closeout`, which now boards its close candidates instead of asking pane by
pane in chat.

The board carries one safety property deliberately, because its first consumer closes
terminal panes: an untouched row is not a decision. It returns `choice:null` in
`unanswered[]`, and the first `⏎` arms rather than submits while any row is open. That
is what lets closeout use a batch surface without breaking its never-batch inviolate —
only rows explicitly marked `close` are acted on.

Verified: `node test/monkey-grid.mjs` drives the real keydown handler through the
stubbed DOM (same method as `monkey.mjs`) — 21 checks, all passing, covering
pick-and-advance, `0` clearing without advancing, an out-of-range key staying inert,
the Enter arm-then-commit guard, and `unanswered[]` surviving submit. Separately served
through `serve.mjs` headless: payload injected at the sentinel, 3-column `meta` and the
`docText` pane rendered, and a POSTed submit round-tripped to the caller's stdout.

- [ ] Drive it by hand once — the monkey test asserts the logic, not that the table is
      readable at twenty rows with a long `cost` column.
- [ ] Decide whether `escalate` on a closeout row should mean anything more specific
      than "ask me about this one in chat".

## 2026-08-07 — answer-set count is now the template gate (session 23f66da5)

Served `grid-board` over eleven items where four took three-way inner choices no
column named. The mismatch was spotted while authoring and documented in `docText`
rather than fixed; the result came back uniform-column-one and was unusable. Added
a Health entry making the rule explicit: count DISTINCT answer sets first — one set
→ grid-board, more than one → `board.html`, never mixed. The tell is finding
yourself writing an on-page paragraph about which items do not fit; that paragraph
is proof the template is wrong. Corollary recorded: a uniform result should
implicate the board before the human, because a surface that can only produce
uniformity will. Playbook rule at `pb meta workflow` `[board-design]`.

## 2026-08-13 — the async-loop section instructed the reaping trap (session dfee1cc3)

Served an 18-row `grid-board` and lost it twice while the human was still reading.
Both deaths arrived as `status: killed` on a log whose last line read "waiting for
human submit", and left `result.json.partial` empty — the shape of a crash, and of
a human who submitted nothing. Neither was true: `run_in_background: true` reaps the
board, and the "Async loop" section said to serve it exactly that way.

The detach rule was already in the playbook in three forms (`pb meta hitl`, since
270e214b), including one that names `run_in_background` specifically. Following the
skill correctly is what defeated it — skill text is not playbook-checked, so a skill
can carry an instruction the store has already retired.

Rewrote the async loop: serve detached, verify the board answers AND that its `ppid`
is 1, then wake on the RESULT FILE rather than on a process no longer owned. Added
the note that a relaunch over a live redirect target destroys a completed round.
New playbook rule at `pb meta hitl` `[consultation-order]`.

## forced-choice pair board — 2026-08-18

Added `make-pair-board.py` and an entry in the template list.

A blind test of two TTS blend recipes was boarded as sixteen independent rows,
each answered keep or reject. Every one came back keep, because both recipes
were acceptable and nothing in the surface made the human choose between them.
The board measured acceptability where the question was preference.

Rebuilt as eight rows, each carrying both candidates for one line, order
randomised per row: the same clips split 4-2 with two marked unusable, which is
a sign test rather than a wall of keeps.

The generator stages both variants into one directory with `A_`/`B_` prefixes so
a single `WK_BOARD_STATIC` serves them, records slot assignment in the key
rather than the payload, and reports unmatched filenames instead of silently
pairing the wrong things.

Session: 4f3de876

- [ ] Confirm the pattern earns a place, or delete it
- [ ] Decide whether `same` and `both bad` should be the standard fourth and
      third columns for every comparison board, not just this one

## grid-board: per-clip play indicator — 2026-08-19

A row carrying two clips gave no sign of which one was sounding. On a
forced-choice pair board that is disabling: the human hears a difference and
cannot say which side it came from, so the answer is a guess about position.

`grid-board.html` now renders `1 2` beside the ♪ on any row with more than one
clip, lights the sounding index green, and clears it when playback ends or
stops. Rows with a single clip are unchanged.

Note: `test/monkey-grid.mjs` fails on this repo at HEAD, before and after this
change, on a DOM stub missing `pickhint`. The change was verified by parsing the
inline script and by grepping the served HTML from a running server instead.

Session: 4f3de876

- [ ] Fix or retire `test/monkey-grid.mjs` — it cannot currently gate anything
- [ ] Decide whether the same indicator belongs on duel-board, which also
      cycles several clips per card
