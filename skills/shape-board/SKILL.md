---
name: shape-board
description: Serve a keyboard-driven data board that lets a human dispose of LLM output outside the console — a Q&A board (multiple-choice cards over a doc), a grid-board (one row per item, shared answer columns, 1-5 picks and advances) or a path-board (N candidate paths/plans/options as side-by-side columns, strike losers). Blocks until the human submits, returns their dispositions as JSON. Use instead of AskUserQuestion whenever there are ≥3 items to compare or answer in parallel — an interrogation/convergence loop, comparing candidate plans, sorting options to make a decision, or sweeping one batch where every item takes the same small answer set. Triggers on "shape-board", "path-board", "grid-board", "serve the board", "board these options/paths", "board these decisions", "same answers for all of them", "compare these side by side", "interrogation board".
---

# shape-board — keyboard data boards for disposing of LLM output

The board is the non-isolated alternative to `AskUserQuestion`: it holds a whole
batch of items in spatial context beside the source, and the human drives it
entirely by keyboard. The calling loop owns convergence; this skill owns **one
round** — present, collect, return.

**Two engines.** `serve.mjs` is the **one-shot** engine (serve → block on one submit → `exit 0`);
`serve-live.mjs` is the **persistent live channel** whose depth is generated ahead server-side by
`claude -p` (haiku), with a periodic sonnet reconcile that prunes/rewrites the open set, shown through
a scrolling-window list (see *Live channel*, seed δ). Default to one-shot; reach for live when the goal
is a no-downtime interview that deepens on demand.

**One-shot engine (`serve.mjs`), many board patterns.** `serve.mjs` is payload+render-agnostic:
it injects the payload into a template, serves it, blocks on one POST, echoes the
result to stdout. `WK_BOARD_TEMPLATE` selects the template:
- `board.html` (default) — **Q&A board**: multiple-choice cards over a doc.
- `grid-board.html` — **uniform-answer table**: one row per item, one column per SHARED answer;
  `1-5` picks that column and ADVANCES to the next row. Reach for it the moment every item takes
  the *same* small answer set (≤5 columns) — a close/hold/never sweep over twenty panes is one
  screen here and twenty cards on the Q&A board. Cards carry the question; this carries the
  batch. **An untouched row is never a decision**: it rides out in `unanswered[]` with
  `choice:null`, and the first `⏎` arms (`⏎ again to submit — N still open`) rather than
  submitting while any row is open — so silence cannot be read as a pick. `head.meta` adds
  display-only columns (who, class, cost) beside the label. `batch[].anchor` ports seed alpha's
  context-follow from the Q&A board: give a row an anchor string that appears in `docText` and the
  doc pane scrolls that section into view and flashes it as the row takes focus — the way to carry
  a paragraph of evidence per row when the label cell is `white-space:nowrap` and holds one line. `0` clears without advancing.
  Payload: `{docText:"", head:{title,frontier,columns:[{key,label}],meta?:[{key,label}]},
  batch:[{label, audio?:[url...], meta?:{key:val}, note?, choice?}]}` (`choice` re-enters a prior
  answer, so a relaunch resumes). **Rows carry audio**: `space` plays the row, media served as
  duel-board (`WK_BOARD_STATIC`). Reach for THIS over tag-board whenever a media batch takes one
  answer from five or fewer — tag-board's leader-key quasimode is friction at that width, and its
  toggles do not advance. This line was missing once and cost a re-served board mid-sitting. Returns `{dispositions:[{label,choice,choice_label,choice_index,note,escalate}],
  by_choice, unanswered, escalated}`. Test: `node test/monkey-grid.mjs` drives the real keydown
  handler and asserts both guarantees (pick-and-advance, unanswered-is-not-a-pick).
  **Worked example:** `herdr-closeout` boards its close candidates this way.
- `path-board.html` — **path-board**: N candidate paths/plans/options as side-by-side
  columns; strike losers (whole path or per-milestone), customize, escalate. Use when
  comparing ≥3 whole routes the human narrows by ELIMINATION, not selection.
**Reading a board's result.** The final submit is written to `WK_BOARD_OUT` **and** echoed
to stdout, so setting that variable is enough on its own. Both paths carry the same JSON.
Capturing stdout still works and remains the safe habit for any one-off `node serve.mjs`
you type inline — capture through a temp file and move on success, since redirecting
straight onto the result path truncates the previous run's result at launch, before this
run has anything to write. Writing the submit to `WK_BOARD_OUT` landed after two sittings
were nearly lost to stdout-only delivery; an older copy of `serve.mjs` still echoes it to
stdout alone.

- `gate-board.html` — **N-per-row accept-and-crown**: one row per SUBJECT carrying up to five
  playable samples of it; `1-5` play and TOGGLE each sample, `⇧1-5` crown the best of the row,
  `x` rejects the whole row, `a` passes all. Reach for it when each subject is represented by
  SEVERAL samples and the question is both *which samples are usable* and *which one represents
  the subject*. The layout is the finding: put the SETTING on the row and its repeated takes in
  the columns whenever the generator is stochastic, so take-variance is visible in the same
  gesture that judges the setting — three takes of one blend spanned the whole judgement range
  while two different settings differed by a sixth of that, so one-take-per-row would have
  measured noise. An `x` is a verdict, not an absence: a rejected row is distinguishable from a
  row the human never reached. Payload: `{docText:"", head:{title, frontier, meta?:[{key,label}]},
  batch:[{label, audio:[url...], meta?}]}`. Returns `{dispositions:[{label, passed_index:[i],
  crown_index, unusable}]}`. Media serving as duel-board (`WK_BOARD_STATIC`).
  **Worked examples:** `voicelab.py gate` (clone renders per performer) and the roster blend board
  in `~/projects/ai-jank/gwa_rip_voices/.ai/gwa/` (9 tag blends x 3 takes).
- `tag-board.html` — **quasimode tag board**: one row per item, an UNBOUNDED tag vocabulary
  reached by key sequence rather than by column. Reach for it when the answer set is larger
  than five, or still growing — grid-board's 1-5 is faster and should win whenever the
  answers are few and fixed. The leader key (`head.leader`, default `t`) opens a quasimode;
  letters then resolve to one tag by SHORTEST UNIQUE PREFIX, so adding a colliding tag
  lengthens what must be typed and never breaks a key already in the human's hand. Tags
  TOGGLE and do not advance, since an item may carry several. `N` mints a tag mid-pass —
  name plus keys — which returns in `new_tags` for the caller to persist; a taxonomy meets
  its gaps while it is being applied, not before. `x` unusable · `0` clear · `c` note ·
  `e` escalate · `Escape` cancels a half-typed sequence · `⏎` arms then submits.
  Payload: `{docText:"", head:{title, frontier, leader?, tags:[{seq,label}], meta?:[{key,label}]},
  batch:[{label, audio?:[], meta?, tags?:[], note?}]}`. Returns `{dispositions:[{label, tags,
  tag_labels, unusable, note, escalate}], by_tag, unanswered, unusable, escalated, new_tags}`.
  Test: `node test/monkey-tag.mjs` drives the real keydown handler and asserts that a letter
  typed inside the quasimode never fires its board key.
  **Fold verdicts onto row states.** Three verdicts plus a growing vocabulary do not fit any
  column budget. When one answer implies a verdict — a tag IS the keep — the remaining
  verdicts ride `unusable[]` and `unanswered[]`, neither of which can be misread as a pick.
  Splitting into two sequential boards instead replays every clip and cuts one listen in two.
- `matrix-board.html` — **comparison matrix**: options (rows) × criteria (columns) grid,
  2D cell navigation. Strike an option (row), drop a criterion (column), flag a dealbreaker
  cell, note a cell, elevate an option. Use for compare-across decisions over a shared
  criteria set. Payload: `{docText:"", head:{title,frontier,criteria:[...]}, batch:[{label, cells:[...]}]}`
  (batch = option-rows; criteria in head). Returns `{dispositions:[{option,struck,struck_cells,notes,escalate}], dropped_criteria, invalidated, escalated}`.
- `exec-board.html` — **command-approval HITL**: captured commands/code blocks; approve (a) the
  ones to run, reject (x), note, escalate. Default PENDING — nothing runs from the page; the AGENT
  executes only `approved[]` out-of-band (offer≠commit). Payload: `{docText:"", head:{title,frontier}, batch:[{cmd, lang?, note?, danger?}]}`. Returns `{dispositions, approved, rejected, escalated}`.
- `quad-board.html` — **2×2 quadrant**: place items into four quadrants across two axes (1-4 assign,
  0 unplace). Positioning is the gesture. Payload: `{docText:"", head:{title,frontier,axes:{x,y},quadrants?:[4]}, batch:[{label,note?}]}`. Returns `{dispositions:[{label,quadrant,note}], by_quadrant, escalated}`.
- `venn-board.html` — **Venn (2 sets)**: assign each item to a region — A-only (a), B-only (b),
  both (i), neither (n). Payload: `{docText:"", head:{title,frontier,sets:{a,b}}, batch:[{label,note?}]}`. Returns `{dispositions:[{label,region,note}], by_region, escalated}`.
- `transcript-board.html` — **transcript review**: display turns (role+text); mark (space/m) the
  keepers, note, escalate. Review-and-extract, not editing. Payload: `{docText:"", head:{title,frontier}, batch:[{role, text}]}`. Returns `{dispositions, marked:[{i,role,text}], escalated}`.
- `know-viz.html` — **graph-board**: a dependency graph rendered as nodes-by-type in columns with SVG depends_on edges; flag nodes (m), question dependencies (q), note, escalate — dispose-to-refine external context. Payload: `{docText:'', head:{title,frontier,types:[]}, batch:[{id,type,name,description,depends_on:[]}]}`. Returns `{dispositions, flagged, questioned, escalated}`.
- `breadboard-board.html` — **Shape Up breadboard**: places/affordances/wiring — Places as columns, Affordances (ui/code) as nodes, wires_to as SVG edges (solid=control, dashed=data); comment (c), flag, question wiring, strike, escalate. Payload: `{docText:'', head:{title,frontier,places:[]}, batch:[{id,place,kind,name,control,description,wires_to:[{to,flow}]}]}`. Returns `{dispositions, comments, flagged, struck, questioned, escalated}`.
- `duel-board.html` — **best-of-N ELO ranker** ("quick voter") / general **swipe-sort surface**: the go-to board for any Tinder-style rapid disposal over a media or candidate batch (images, clips, audio, options) — not just ranking. Sort a batch into a total ranking by many small rounds where the human crowns the best of `N` contenders shown together (audio and/or text), instead of one absolute pass. The reusable gesture grammar that makes it fast: **LOW keys preview, HIGH keys commit** — auditioning a card can never accidentally dispose of it, one keypress commits, and undo makes mistakes cheap. Reach for this whenever the human must rapidly judge and dispose of media candidates by feel. `N = head.perRound` (default 2 = classic pairwise duel; larger `N` culls faster — the winner beats all others, so each round yields `N-1` pairwise ELO results). Client-side ELO, **asymmetric by default** (`head.winK` 16, `head.lossK` 48): a loss costs three times what a win pays, so weak candidates sink fast while the top stays packed — which is where the judging is hard. The next group is the `N` least-compared items (jittered), drawn from **one tag cohort** when items carry `tags` (like judged against like; `G` toggles). Cohort choice favours the tags of high-rated survivors, so the kinds you keep crowning get more airtime. It ignores any tag covering >60% of the pool (`head.cohortCeiling`) because such a tag separates nothing, and **auto-disables when the eligible tags together reach under half the pool** (`head.cohortCoverage`) — otherwise a sliver tag pits the same handful against each other forever while the body of the pool is never drawn. No full pass required — a live standings rail updates every round; the human submits whenever satisfied. Use to rank ≥ ~10 items where absolute scoring drifts but relative "which is better" is easy — especially **media** (voices, images, clips) that must be experienced, not read.
  Keys: `1..N` play card i (repeat-press toggles between its samples) · `(N+1)..0` crown card i · `↑` **tie mode** (toggle on → crown-keys multi-select co-winners → `↑` commits: they tie at top and each beats the rest; `↓` cancels) · `↓` skip round / cancel any mode · `X` **eliminate mode** (crown-keys mark, `X` commits — marked cards leave the pool for good, are never drawn again and never enter `ranking`) · `A` **more-audio mode** (same marking gesture; records "send me more samples of this one" WITHOUT scoring or advancing) · `G` cohort pairing on/off · `U`/`Backspace` **undo** last vote (restores ratings, eliminations and the exact group) · `Space` stop audio · `N` note · `E` escalate · `⏎` finish. Payload: `{docText:"", head:{title,frontier,perRound?,winK?,lossK?,cohortCeiling?,cohortCoverage?}, batch:[{label, audio?:[url...], text?, tags?:[], note?, rating?, eliminated?, moreAudio?}]}`. Returns `{dispositions:[{label, rating, tags, wins, losses, ties, weak, comparisons, note, escalate, eliminated, more_audio}] (survivors rank-sorted, eliminated trailing), ranking:[label...] (survivors only), votes:[{type, winner?|winners?, over?|cards?}], escalated, eliminated:[label...], more_audio:[label...]}`. Test: `node test/monkey-duel.mjs` drives the real keydown handler and asserts asymmetric scoring, elimination-stays-eliminated, more-audio-does-not-score, cohort discipline and undo.
  **Elimination replaced all-weak.** `X` used to demote every contender at once; nobody used it, and `↓` skip already covers "none of these deserve a round". Banishment is the gesture that actually shrinks the problem: ranking cost grows with pool size, so the cheapest round is the one never run.
  **Media serving:** set `WK_BOARD_STATIC=<dir>`; `audio[]`/`img` URLs are paths under it (e.g. `/aeriva-a.m4a`). serve.mjs then serves that dir (byte-range for `<audio>` seeking, traversal-guarded). Text-only rounds need no static root.
  **Reference launcher:** `~/projects/vta2/.ai/voice-duel/` (gen-payload.mjs + launch.sh) ranks 186 voice samples best-of-5 — the worked example this board was built from.
- `voice-explorer.html` — **dimension explorer**: one measured batch viewed through many named
  dimensions, one at a time. The left rail lists the dimensions (each with its two poles in plain
  words); the right pane is the batch ranked by the active one, every row carrying a sparkline of
  where it sits in the corpus range. `←→` switches dimension and re-sorts instantly — the gesture is
  *re-view the same set through a different lens*, which is what makes a many-featured batch
  navigable without a scatter plot or a legend. Quality **gates** hide unusable items (with their
  excluded count always shown, never a silent filter), and a preference filter hides a named
  sub-population. Complements duel-board: the explorer is for **understanding the space and setting
  filters**, the duel is for **ranking what survives**. Keys: `←→` dimension · `↑↓` item · `1-5` play
  sample i (LOW = preview) · `Space` stop · `K` keep · `X` cut · `P` star (HIGH/letters = commit) ·
  `R` reverse sort · `G` toggle quality gates · `F` toggle preference filter · `C` note · `E`
  escalate · `U`/`Backspace` undo · `PgUp`/`PgDn` page (a screenful in list, a decile-stride in
  scatter) · `Home`/`End` jump to the ends · `⏎` submit. **Scoring** rides alongside: `]`/`[`
  nudge a 0-10 score, `⇧1-5` set 2/4/6/8/10, `\` unrate — deliberately NOT the number keys, so
  auditioning an item can never change its rating. Score is injected as the first dimension, so it
  sorts, thresholds and plots like any measurement, and colours the scatter on a sequential ramp
  (unrated renders as a hollow ring — absence of a judgement is not a low one). Cards accept
  `kept`/`cut`/`promoted`/`note`/`score` on input, so a relaunch to pick up a template edit resumes
  rather than discarding the human's work. Payload: `{docText:"", head:{title, frontier,
  dimensions:[{key,label,desc,low,high,group,dp,preferHigh}]}, batch:[{label, audio?:[url...],
  values:{key:num}, tags?:[], gateFail?:[reason]}]}`. Returns `{dispositions:[{label, kept, cut,
  promoted, note, escalate, values}], shortlist, cut, promoted, escalated, filters, lastDimension}`.
  Media serving as duel-board (`WK_BOARD_STATIC`).
  **Reference launcher:** `~/projects/ai-jank/gwa_rip_voices/.ai/gwa/explore.sh` (+
  `gen_explorer_payload.py`, `dimensions.py`) explores 691 voices across 22 acoustic dimensions —
  `dimensions.py` is the worked example of the pattern that makes this board readable: a single
  table mapping each machine feature to a human label, a one-line meaning, and its two poles.
- **forced-choice pair board** (`make-pair-board.py` → `grid-board.html`) — **which of two**, one row per item carrying BOTH candidates. `space` toggles between them; the order is randomised per row so position carries no information; `1-4` are first / second / same / both bad. Reach for it whenever the question is WHICH, not WHETHER. Judging each candidate on its own keep/reject column measures ACCEPTABILITY: when both candidates are fine it returns keep for everything and says nothing about which to ship — measured, sixteen takes and sixteen keeps, zero information, where the same clips under a forced choice split 4-2-2 and yielded a sign test. `same` and `both bad` stay first-class, since inventing a preference where none exists is the other way to get a meaningless number. Build with `python3 $SKILL/make-pair-board.py --dir-a A --dir-b B --stage-dir staged -o p.json --key-out k.json`, then serve `staged` as `WK_BOARD_STATIC`. The two directories must share filenames; unmatched files are reported and skipped. The key records which variant sat in which slot, since the payload must not.
- `leaderboard-board.html` — **competition leaderboard**: display a ranking (duel-board's output feeds straight in) and dispose of it. Top-3 podium + full standings with score, W-L-T record, and an inline score sparkline bar. `↑↓` focus · `Space`/`M` mark keeper (shortlist) · `X` cut · `P` promote (star) · `C` note · `E` escalate · `⏎` submit. Sorts by score desc. Payload: `{docText:"", head:{title,frontier}, batch:[{label, score?|rating?, wins?, losses?, ties?, weak?, comparisons?, note?}]}`. Returns `{dispositions:[{label, rank, score, marked, cut, promoted, note, escalate}], shortlist, cut, promoted, escalated}`. Pipe a duel: run duel-board → feed its `dispositions` (or `ranking`) as this board's `batch` to review and act on the result.

- `tour-board.html` — **field / hyperspace tour**: an n-dimensional batch projected to a 2-D point
  cloud and rotated through hyperspace, so structure reveals itself by MOTION rather than by a
  pre-chosen axis. Use when the batch has many measured dimensions and nobody yet knows which
  combination matters — the complement to voice-explorer, which needs its dimensions named in
  advance. The payoff gesture is **freeze-and-name** (`P`): the human watches until a view separates
  the cloud meaningfully, freezes it, and names it; the frozen basis leaves in the result as
  per-dimension weights. That is a human-authored latent dimension the machine could not have
  labelled. Lenses (cheap keys, lose nothing): `Space` tour/freeze · `O` **seek** — projection
  pursuit hill-climbs to the most structured plane, multi-start · `1-9` pull the view toward raw
  dimension i · `←→` snap through saved/named views · `[`/`]` speed · `R` new random angle ·
  `S` scale mode · `F` tag filter. Dispositions (letters): `P` name view · `L` link two points ·
  `W` push onto an ordered walk (`⇧W` pop) · `K` keep · `X` cut · `C` note · `E` escalate ·
  `U` undo · `⏎` submit. Payload: `{docText:"", head:{title, frontier, scale?:'center'|'z',
  dims:[{key,label}], projections?:[{name,basis:{dim:{u,v}}}]}, batch:[{label, values:{key:num},
  tags?:[], kept?, cut?, note?}]}`. Returns `{dispositions:[{label,kept,cut,note,escalate}],
  projections:[{name, basis:{dim:{u,v}}, note}], links:[{from,to,note}], walk:[label...], kept,
  cut, escalated, lastBasis, dims}`. Named projections re-enter as `head.projections` on a relaunch.
  **Two findings are baked in — do not "simplify" them back out:**
  (1) **default scaling is centering, NOT z-scoring.** Z-scoring makes the cloud isotropic and
  deletes the variance that both PCA and pursuit search on; on a 3-cluster synthetic where signal
  dims carried 12x the noise dims' variance, z-scoring dropped pursuit *below random search*. `z`
  stays available via `head.scale` for genuinely mixed units, and `S` flips it live so the choice
  is visible rather than buried.
  (2) **the seek index is NEGATIVE KURTOSIS** of the sphered projection, chosen by bake-off against
  ground-truth cluster separation — negative-entropy "clumpiness" scored rho 0.175 / 7-of-20
  cold-start climbs because it chases outliers, while negative kurtosis scored rho 0.643 / 20-of-20.
  Plain kurtosis is *anti*-correlated (rho -0.643). Sub-Gaussian is the multimodality signal.

- `tour-board-standalone.html` — **server-free tour**: the same board as `tour-board.html`, built to
  run with nothing behind it. Two differences and no others. (1) It still takes an injected payload
  at the sentinel, but **falls back to a built-in synthetic batch** (3 clusters planted in dims 2 and
  5 of 8, seeded so it is identical every load) when opened with none — so a bare `file://` open, a
  static host, or a published artifact all give a working board. (2) `⏎` **always renders the result
  JSON on screen** with a copy button, and *additionally* POSTs to `/submit` when there is an origin
  to post to. Written as a page fragment (no html/head/body wrapper) so it publishes as an artifact
  as-is. Use it to show the board to someone, to hand a board to a human who is not sitting in front
  of a running agent (they copy the JSON back), or to publish one. For the normal agent loop use
  `tour-board.html` — this variant's on-screen panel is dead weight there. Payload and return
  contract are identical to tour-board, plus `head.projections` re-entry.

## Durable boards — `serve-static.sh` (the board outlives the agent)

`serve.mjs` is one-shot by design: it blocks on a single submit, exits, and dies with the agent that
spawned it. That is right for the agent loop and wrong for every other use — showing a board to
someone, leaving one open while you think, handing one to a human who is not in front of an agent.
Those need the board to outlive the conversation.

```bash
"$SKILL/serve-static.sh" tour-board-standalone.html                 # demo fallback, auto port, opens
"$SKILL/serve-static.sh" tour-board-standalone.html paths.json      # real payload; human copies JSON back
"$SKILL/serve-static.sh" tour-board-standalone.html --port 8731     # pin it so the tab stays put
"$SKILL/serve-static.sh" --stop
```

It stages the template (injecting a payload at the sentinel if given), serves it with `nohup` +
`disown` so the process **reparents to PID 1** and survives the caller being reaped, writes a
pidfile, and prints the URL. The trade is explicit: a static host has no `/submit`, so dispositions
come back through the template's on-screen JSON panel. The script **refuses any template without
that panel** rather than let a board POST into the void — only `tour-board-standalone.html`
qualifies today. Everything is validated and staged to a temp file **before** the running board is
stopped, so a typo'd payload or a wrong template name leaves the board you were using untouched.

## Remote control — a second process drives the board

A running board can be steered by something that is not the browser in front of
it. Built for the C100 macro pad (`c100-grid --remote URL` in the `c100`
project points a pad app at a live board), but the channel is generic: anything
that can speak HTTP can read the board's current state and queue it a
keystroke.

**Off by default, and named plainly.** Set `WK_BOARD_REMOTE=1` on `serve.mjs`
to turn it on; both endpoints below 404 when it is unset. A board serving
something private must not grow a control channel just because the feature
exists.

**The endpoints**, both gated on `WK_BOARD_REMOTE`:

```
GET  /state
  → before any checkpoint has landed:
      { head: <payload.head>, batch: <payload.batch> }
  → once at least one checkpoint has landed:
      { head: <payload.head>, dispositions: <last checkpoint's dispositions>,
        focus: <last checkpoint's focus, or 0> }

POST /remote   { key: "ArrowDown" }
  → queues one keystroke; { ok: true } (or 400 on bad JSON / missing key)

GET  /remote
  → drains and returns the queue: { keys: [...] }   (page-side poll only)
```

**How it works, in two sentences.** The page already POSTed `/checkpoint` on
every render with the exact payload it would submit, so the server just holds
the last one in memory and serves it back as `/state` — the page learned
nothing about being mirrored. A remote key arrives at `POST /remote`, sits in
an in-memory queue, and is drained by the page's own `GET /remote` poll and
dispatched through its existing `keydown` listener as a genuine
`KeyboardEvent` — so a remote press cannot drift from a typed one; there is no
second copy of the key logic to fall out of sync.

**Only `grid-board.html` has the page-side poll** (`pollRemote()`, on a
250ms `setInterval`, the same cadence as its own checkpoint debounce). Every
other template answers `/state` — the read half is one-way against them — but
posts to `/remote` go nowhere: nothing on those pages drains the queue.

**The limit a caller will hit.** grid-board has no jump-to-row. Digits, `x`
and `e` all act on `state[focus]` — the page's own cursor — moved only by
`ArrowUp`/`ArrowDown`. A remote caller that wants row N has to send that many
`ArrowUp`/`ArrowDown` presses first, then the disposition key. Flag keys
(`head.flags`) are not in grid-board's keyboard vocabulary at all (only
digits, `x`, `e`, `0`, the arrows and Enter fire), so a remote caller has no
way to set one.

**Worked example** — serve a grid-board with the gate on, read its state, post
a key, watch focus move. Something has to have the page open and polling
(`/remote` is one-way against a page nobody loaded — see above), so leave the
browser auto-open on:

```bash
cat > /tmp/remote-demo.json <<'EOF'
{"docText":"","head":{"title":"demo","columns":[{"key":"y","label":"yes"},{"key":"n","label":"no"}]},
 "batch":[{"label":"row one"},{"label":"row two"},{"label":"row three"}]}
EOF
WK_BOARD_REMOTE=1 WK_BOARD_PORT=8931 WK_BOARD_TEMPLATE=grid-board.html \
  node "$SKILL/serve.mjs" /tmp/remote-demo.json > /tmp/remote-demo.result.json 2>/tmp/remote-demo.log &
sleep 2                                                                # let the page load and start polling
curl -s http://localhost:8931/state                                  # {"head":...,"batch":[...]}, no checkpoint yet
curl -s -X POST http://localhost:8931/remote -d '{"key":"1"}' \
  -H 'Content-Type: application/json'                                 # {"ok":true}
sleep 1                                                                # page polls /remote, picks column 1, checkpoints
curl -s http://localhost:8931/state                                  # dispositions present, row one -> "y", focus:1
kill %1
```

Verified against the running server: `/state` moved from `batch` (no
checkpoint yet) to `dispositions` with row one's `choice:"y"` and `focus:1`
after the single posted `"1"`.

**This directory is not version-controlled.** An edit to `serve.mjs` or a
template here has nothing to roll back to — check what you are about to
overwrite before you save over it.

## Composition, not templates

`SHAPE-layers.md` defines the three layers every board is built from — **view** (how data becomes
marks), **lens** (changes what is shown, commits nothing, owns the cheap keys), **dispose** (what
the human asserts, owns the letters). The governing law is that a lens can never lose work; if a
control can, it is a disposition and belongs on a letter. Read it before adding a board or a key.
It supersedes `SHAPE-primitives.md`, whose flat twelve-primitive list had no slot for the lens
layer and was consequently bypassed by every board built after it.

## Responsive floor — 700px, no horizontal page scroll

A board is read in a browser snapped to half a monitor, beside a terminal. **700px
wide is the floor.** Phone and tablet are out of scope; do not add breakpoints for
them. The single test: at 700px the page has no horizontal scrollbar and nothing
is clipped.

**Every layout track needs a zero floor or an explicit minimum you have checked
against 700.** A bare `1fr` or `2fr` grid track carries a min-content floor, so a
wide table inside it pushes the whole grid past the viewport and the scrollbar
appears on `<body>` rather than on the pane that owns the overflow.

    bad   grid-template-columns: minmax(320px,1.1fr) 1.5fr
    good  grid-template-columns: minmax(240px,1.1fr) minmax(0,1.5fr)

**Flex columns shrink; they do not hold a floor each.** `flex:1 0 300px` with
`min-width:300px` multiplies: three columns demand 900px before the gutters. Use
`flex:1 1 0` with a minimum small enough that the expected column count fits, and
let the container's `overflow-x:auto` absorb anything beyond that.

    bad   .col { flex:1 0 300px; min-width:300px }
    good  .col { flex:1 1 0;     min-width:200px }

**Overflow belongs to the pane, not the page.** The scrolling element is the doc
pane, the table wrap, or the column strip. A table that cannot shrink gets
`overflow:auto` on its own wrapper, so the header and footer stay put.

**Fixed-geometry diagrams scale, they do not scroll.** Absolutely positioned
artwork at fixed px (a venn, a field plot) cannot reflow. Step it down with `zoom`
at width breakpoints rather than handing the reader a scrollbar on a picture.

**No `<meta name="viewport">` is required.** These boards are desktop-browser
tools. The tag only affects mobile rendering, which is out of scope.

**Check the arithmetic, not the vibe.** Add up the minimums along the widest row —
doc floor plus every column plus every gutter. If the total exceeds 700, the board
breaks; the browser will not tell you until someone is mid-sitting.

## Writing the cards — every question stands alone

The human reads one card at a time, in a browser, possibly hours after the work
that produced it. Assume they carry no context. No card may depend on having read
a previous card, this session's chat, or the code.

**Each card restates its own subject.** No pronoun pointing outward — no "it",
"this", "that approach", "the above". Name the thing every time, even where the
repetition reads clumsy on the page.

    bad   Should it also handle the empty case?
    good  Should parseWindow() return null when the input string is empty?

**Plain-language cap.** No jargon, acronym, or project-coined term without a gloss
of three words or fewer, inline, the first time it appears on that card. A term
that cannot be glossed in three words does not belong in the question — put it in
`docText` and ask about its effect instead.

    bad   Keep the frontier latent, or queue it?
    good  Keep unasked follow-up questions hidden until needed, or show all now?

**Choice labels name an outcome, not a term of art.** The human picks what
happens, not what it is called.

    bad   [ Eager ]  [ Lazy ]  [ Hybrid ]
    good  [ Load everything at startup ]  [ Load each item on first use ]
          [ Load the first page at startup, the rest on scroll ]

**`what_changes` states what becomes true if that choice is picked** — one clause,
concrete, same plain register. Never a restatement of the label.

**Push context into `docText`, never into the question.** The doc pane is the
context channel and it is on screen the whole time. Background, prior decisions,
definitions, and the shape so far go there; the card carries the ask alone. Set
`anchor` to the doc element the card probes so the human sees the subject without
the question having to describe it.

    docText   ...windowing: the board shows N cards at a time, appending more
              as the human answers...
    anchor    "windowing:1"
    card      Should the window grow past 12 cards when answers come fast?

A card needing a sentence of setup is two things: an addition to `docText`, and a
shorter question.

**Check before serving.** Read each card as though it is the only thing you have
seen from this project. If you cannot answer it, or cannot tell what picking a
given choice does, rewrite it.

## Q&A board — contract

```
in   { docText, head?:{title,frontier}, batch:[ { q, choices:[ { label, what_changes } ], anchor?, id?, parent?, tier? } ] }
out  { dispositions:[ ... ], escalated:[q_text], explained:[q_text], asked:[q_text], extended:[{branch,q,levels}], expanded:[id], frontier:{answered,open,latent,total} }
```

- `docText` — the current (in-memory) shape doc, inlined. Never a path; the loop
  holds the live doc and need not flush to disk.
- `batch[].anchor` — OPTIONAL. The doc element a question probes, e.g.
  `"inviolate:2"`. Display-only: it labels the card so the human sees which element
  is under the knife. No cross-card behavior.

`dispositions[]` entries, one per card:

```
{ q, picks, pick_indices } choices picked — arrays (multi-select; a single pick is a 1-element array)
{ q, custom }              free-text answer
{ q, skip:true }           skipped (also the default for untouched active cards)
{ q, escalate:true }       human hit escalate — route this q to a Workshop transform
{ q, explain:true }        human wants agent to elaborate on this item (also in explained[])
{ q, ask:true }            human wants an interactive Q&A thread on this item (also in asked[])
```

`explained[]` — the `q` of every explain-requested item; caller re-enters chat with expanded context
on each, then may offer a follow-up board with the expansion inlined.

`asked[]` — the `q` of every ask-requested item; caller ends the board loop and opens an
interactive back-and-forth in the main console, scoped to that item.

Cards are **multi-select**: `1`-`5` toggle choices on/off, so a card can carry several
picks. `picks[]` holds the chosen labels, `pick_indices[]` the 0-based indices (sorted).
`s`/`c`/`e` are exclusive — they clear any picks.

`escalated[]` — the `q` of every escalate; the caller routes each to a **thought-wright**
Workshop transform (fork into framings / adjudicate A vs B / lens), the board does not.
See the `thought-wright` skill for verb selection and re-boarding protocol.

### Decision-tree depth (seed γ) — prebake a tree, walk it as a linear queue

Give a card `id`, `parent` (another card's `id`), and `tier` (0-based depth) to make the batch a
tree. The board renders it not as a nested outline but as a **flat, append-only queue**: only
**roots** (`parent==null`) are queued at first; every deeper card is **latent** — prebaked but not
yet in the list. The polarity is **depth over breadth**: author 100 questions easy→brutal down each
branch, the human answers ~10 by drilling only where it matters. A flat payload (no `id`/`parent`/`tier`)
is just the all-roots case — every card queued from the start — so old payloads are unchanged.

Expansion is **immediate**, driven by the answer:

- **Answering a branch** (a pick or custom answer on a card that has children) **expands it on the
  spot** — its prebaked children append to the **END** of the queue (never nested inline) with a
  `↳ parent` breadcrumb, and the answered card **collapses to a one-line receipt**. `x` on a branch
  does the same reveal without answering (expand at any depth, to peek ahead).
- **`x` on a leaf** (no prebaked children) sets a **growth request** — nothing to reveal client-side,
  so it rides out as `{ q, extend:1, branch:id }` and an `extended:[{branch,q,levels}]` summary. The
  caller consumes this as the **llm cycle**: generate that branch's children next round, a re-offer,
  never a commit.
- **Enter only submits.** It is guarded: if any queued card is still unanswered, the first Enter arms
  (`⏎ again to submit — N still open`) and any other key cancels; it commits immediately only when
  nothing is open. This kills the cold-board and reflex double-tap submits.

The footer shows the live **frontier**: `answered / open / latent` (plus `N growth` when leaf growth
requests are pending). The result echoes `frontier:{answered,open,latent,total}` and `expanded:[id]`
(branches whose children were appended). Dispositions are emitted for **queued cards only** — cards
never appended were never shown, so they are omitted (not defaulted to skip).

Author the batch in any order — the board queues roots first and appends children by `parent` as the
human expands. The caller owns tree growth: prebaked depth reveals for free, and a leaf's `extend`
request is the signal to generate more.

## path-board — contract

```
in   { docText:"", head:{ title, frontier, forks:[{id,text}] },
       batch:[ { id, archetype, grade, thesis, milestones:[{m,note}],
                 leans, risks, trades, forkFrom } ] }
out  { dispositions:[ { id, archetype, struck, struck_milestones:[m], custom, escalate } ],
       invalidated:[id],   // whole paths struck
       escalated:[id] }    // paths sent to a Workshop transform
```

Polarity is **elimination, not selection**: the human strikes LOSERS with territory
knowledge; whatever survives un-struck carries forward. Do not ask it to pick a winner.
(`docText` must be `""` — the header context rides in `head`; the engine still validates
`docText` as a string.)

## Invoke

Both boards run through the same engine; `WK_BOARD_TEMPLATE` picks the board. Paths
below use `$SKILL` = this skill's directory (where this SKILL.md lives, e.g.
`~/.claude/skills/shape-board`).

```bash
# Q&A board (default template)
node "$SKILL/serve.mjs" /tmp/qa.json > /tmp/qa.result.json

# path-board (columns)
WK_BOARD_TEMPLATE=path-board.html node "$SKILL/serve.mjs" /tmp/paths.json > /tmp/paths.result.json
```

Run `serve.mjs` in the **background** so the agent is not locked while the human works —
you are notified when they submit. The server opens the browser (`open`; set
`WK_BOARD_NO_OPEN=1` for headless) and blocks on a single POST /submit fired by
<kbd>Enter</kbd>; diagnostics go to stderr, the `{dispositions, …}` object to stdout.

Port defaults to `0` — the OS assigns a free ephemeral port and the actual URL is printed
to stderr. Do NOT pin `WK_BOARD_PORT` to a fixed value: it becomes a global singleton and a
stale board from another project will squat it and steal the human's submit (960ff902).
**To stop the URL moving on every relaunch within one session, set `WK_BOARD_SESSION=<key>`**
instead of pinning a port: the port is derived deterministically from the key into 49152–65535,
so it is stable across relaunches for that session but distinct per session/project (no global
singleton), and falls back to an ephemeral port if the derived one is busy. This is the sanctioned
way to get a stable tab; `WK_BOARD_PORT` remains for the rare case you truly need an exact number.
`node` may be shadowed by a broken nvm shell function — use an absolute node path (e.g.
`/opt/homebrew/bin/node`) if it loops on `_load_nvm`.

## Keyboard reference

Q&A board:
```
1-5   toggle choice N (multi-select)   s   skip
c     custom (free-text)               e   escalate → Workshop transform
x     expand a branch now (any layer); on a leaf = request growth from the agent
a     ask → agent opens Q&A on item    ?   explain → agent elaborates item
↑ ↓   move between cards               ⏎   submit (arms first if any card is still open)
```
(Answering a branch expands it immediately — children append to the end of the queue with a breadcrumb. Enter only submits.)

grid-board:
```
1-5   pick that column, advance a row   0   clear the row (does not advance)
↑ ↓   move without answering            c   note                e  escalate
⏎     submit (arms first while any row is still open)
```

path-board:
```
← →   move between paths (columns)     space  strike a milestone (invalidate step)
↑ ↓   move between milestones          x      strike the whole path (invalidate route)
c     customize (steer note)           e      escalate → Workshop
⏎     submit
```

## Live channel — generated depth, scrolling window (LIVE mode, seed δ)

A second engine, `serve-live.mjs` + `board-live.html`, runs the board as a **persistent channel**
instead of a one-shot. The human answers a shallow seed layer while depth is **generated ahead** of
them, so the interview never stalls. It holds standing state (the opposite trade from the one-shot
engine), chosen for one reason: **no downtime**. Use it for a live interview that deepens on demand;
use the one-shot `serve.mjs` for a fixed batch the caller composes.

```
WK_BOARD_GEN=claude node "$SKILL/serve-live.mjs" seed.json 2>server.log > result.json   # persistent — exits only on /finish
```
Generation and reconcile both default to **sonnet** (goal-steered, sharp). Override per role with
`WK_BOARD_GEN_MODEL=haiku` (cheaper/faster frontier) or `WK_BOARD_RECON_MODEL`. `$SKILL/seed.json` is a
canonical steered seed — copy it, replace `docText` + `head.northStar` with your project's, keep 5-10
simple flat seed questions.

**Seed** is the same shape (`{docText, head?, batch:[{id,q,choices}]}`); `head` may declare
`{maxDepth, width, northStar, minContext, sections}`. Seed SHOULD be 5-10 dead-simple flat questions (no `parent`) — the
width hides generation latency. `head.maxDepth` sets where threads bottom out (fuzzy→2, shaping→3,
spec-ready→4-5; default 3). `head.width` sets the reconcile cadence (default = seed count).

**Steering (`head.northStar` + docText).** This is what makes the board a *context-control* tool. A
one-line `head.northStar` goal — "produce a build-ready one-page shape: what it is, who for, the core
interaction, riskiest assumption, definition of done" — is injected verbatim into BOTH the generation
and reconcile prompts (via `steer()`), alongside the live shape doc. Every generated question is told
to drive toward the goal and skip anything that doesn't; reconcile drops off-goal questions. The
generator is also told the N follow-ups must form a coherent SET covering the parent from distinct
angles, not N restatements. Without a `northStar` the board still works (questions just aren't goal-
biased). For higher-quality authoring set `WK_BOARD_GEN_MODEL=sonnet` (slower per layer; the seed
width covers it) instead of the default haiku.

**The list + the window (the human's model).** All eligible questions — seeds plus generated children
whose parent has been answered — form one continuous ordered list, answered and open alike. The
`.cards` pane is a **scrolling window** over it: as the focus descends, answered questions glide up and
out of view (native smooth-scroll, never deleted); `↑`/scroll brings them back to retrieve and
re-answer. A generated child stays hidden in the **reserve** until its parent is answered, then joins
the list. Threads end at `maxDepth`.

**Generation is server-side** (`WK_BOARD_GEN=claude`). The instant the human answers a card AND moves
off it, the page POSTs `/flush`; the server spawns `claude -p --model $WK_BOARD_GEN_MODEL` (haiku) with
the parent + its committed answer + all prior answers as context + an avoid-list of asked questions,
and queues the flat `{questions:[...]}` result for the page's next `/poll`. No external Monitor or
workflow — the server is the channel to Claude. (Move-off, not on-select, is deliberate: the child is
generated from the FINAL answer, so it is answer-influenced.)

**Reconcile is the smart-gardener pass** (`WK_BOARD_RECON_MODEL=sonnet`). It fires automatically every
`head.width` answers OR on demand (`r`), POSTing `/reconcile {answered, open, sections}`; sonnet returns
`{drop, rewrite, sections, conflicts}`: **prune** redundant/off-goal OPEN questions, **rewrite** weak
wording, maintain a **sectioned shape doc**, and **flag contradictions**. Pruned questions leave the
list (still in the `d` depth-view, tagged `pruned`); answered questions are never touched.

**Sectioned shape doc.** The left doc pane is an addressable set of sections. Keys are seeded from
`head.sections` (each `{key,title}`) and/or derived by sonnet from the `northStar` clauses. Each reconcile
rewrites a section's text ONLY when its driving questions have closed (no speculation), returns the full
set every pass, and the client merges by key and flags what changed. Conflicts render as a banner + a
`⚠` footer badge. A `filled/total sections` count in the pane doubles as a convergence signal.

**Other controls.** `v` vetoes a question with a one-line reason that steers generation away from it
(`vetoes` → the gen prompt's negative-steering list). `x` force-deepens past the depth cap. `head.minContext`
(default 3) holds ALL generation until the first N answers set the frame. `GET /cost` and the footer show a
running token/USD tally across every `claude -p` spawn.

Endpoints: `POST /flush` (deepen one card) · `POST /reconcile` (prune/rewrite the open set) ·
`POST /inject {questions}` (queue externally-generated follow-ups) · `GET /poll` (page pulls queued
questions ~1s) · `POST /finish` (human's `⏎` with nothing open → final JSON to stdout, exit 0).

Env: `WK_BOARD_GEN=claude` enables server-side generation; `WK_BOARD_GEN_MODEL` (default haiku),
`WK_BOARD_RECON_MODEL` (default sonnet), `WK_BOARD_MAX_DEPTH` (overrides `head.maxDepth`),
`WK_BOARD_PORT`, `WK_BOARD_CHAN` (flush-file dir). Keyboard: `1-5` toggle · `s/c/e/a/?` dispositions ·
`x` force-deepen now · `d` full-depth inspector · `↑↓` scroll/retrieve · `⏎` finish.

**Agent-side:** launch it detached and wake on `result.json`, with a persistent Monitor:

```
Monitor({
  command: 'until [ -s result.json ]; do curl -s -o /dev/null --max-time 2 "$URL" || { echo "CHANNEL GONE"; exit 1; }; sleep 3; done; echo "FINISHED result.json"',
  description: 'shape-board live channel',
  persistent: true,
  timeout_ms: 1000,
})
```

`persistent: true` is REQUIRED, and no `timeout_ms` substitutes for it — the channel's whole
reason to exist is a no-downtime interview, and `timeout_ms` caps at 3600000ms (one hour), so any
timed watch dies on a long interview. One `/finish` is the only wake, so the command exits
after it. A stale-tab-safe port still matters (see seed β). Generation and reconcile are
self-contained in the server; the agent need only serve and read `result.json` on exit.

## Async loop — many one-shot boards, agent off the console (seed β)

The engine is one-shot by design (serve → block → submit → `exit 0`). "Async" is NOT a
persistent server — it is the AGENT running async around a *sequence* of one-shot boards.
This keeps the engine host-agnostic (no standing state) and makes the offer≠commit invariant
hold for free: each board is an offer, and between boards the agent only *composes the next
offer* — it never commits on the human's behalf.

The loop (the human never returns to the chat console between rounds):

```
1. write payload-N.json
2. serve it DETACHED (see below), then verify it answers and that its ppid is 1
3. wait on the RESULT FILE, not on the process
4. read result-N.json  (the structured disposition)
5. COMPOSE payload-(N+1).json from it — a fresh OFFER (never a commit)
6. go to 2, until the human's disposition ends the loop
```

**Hard invariant:** step 5 is *re-offer only*. An agent that acts on a disposition instead of
re-boarding it violates inviolate #1 (the human's Enter is the only commit).

### Serve it detached — `run_in_background: true` is NOT sufficient

The board waits on a human, and a human takes minutes to hours. Anything the harness owns is
reaped long before that. **`run_in_background: true` reaps the board too** — it is not just a
manual-`nohup` problem. The kill arrives as `status: killed` on a log whose last line reads
"waiting for human submit", which is indistinguishable from a crash and is not one, and the
result file is left empty — which reads as *the human submitted nothing* rather than as the
board never having survived to be answered.

Detach it and prove it:

```bash
nohup ./run-board.sh payload.json result.json >/dev/null 2>&1 &   # inner script does the node call
disown
until curl -s -o /dev/null --max-time 1 "$URL"; do sleep 1; done   # it answers
ps -o ppid= -p <pid>                                               # prints 1, or it is still reapable
```

`~/dotfiles/scripts/serve-detached <port> <cmd...>` does the double-fork for you (`--stop` to
kill). Whichever route: **`ppid=1` is the check, and it is not optional.** `nohup cmd &` alone
only reparents once the launching shell exits.

**Check `ppid` on the SERVER, not on the wrapper.** `nohup run-board.sh & disown` reparents the
*wrapper* to init while `node` stays a child of it, inside the process group the harness reaps —
so the wrapper reads `ppid=1`, the check passes, and the board still dies mid-wait. The tell is a
`board.log` whose last line is "waiting for human submit" beside a zero-byte result. `pgrep -f
'serve.mjs.*<your-payload>'` and read THAT pid's ppid. macOS has no `setsid(1)`, so the reliable
route is a double-fork into a new session:

```python
import os, sys
if os.fork() > 0: sys.exit(0)
os.setsid()
if os.fork() > 0: sys.exit(0)
os.environ["WK_BOARD_OUT"] = "<abs path>"      # survives without a shell redirect
os.execv("/opt/homebrew/bin/node", ["node", "<skill>/serve.mjs", "<payload>"])
```

Setting `WK_BOARD_OUT` matters here: with no shell holding the redirect, it is the only path the
submit lands on. (782a7088)

Then wake on the result file. Do NOT wait on the process — you no longer own it, so its exit
is not your signal. Arm ONE persistent Monitor over the whole sequence rather than a fresh
watch per round:

```
Monitor({
  command: 'D=<DIR>; while true; do for f in "$D"/result-*.json; do [ -s "$f" ] && [ ! -e "$f.seen" ] && ! pgrep -f "serve.mjs.*$(basename $(dirname $f))" >/dev/null && { : > "$f.seen"; echo "READY $f"; }; done; curl -s -o /dev/null --max-time 2 "$URL" || echo "BOARD GONE — no server on $URL"; sleep 3; done',
  description: 'shape-board results in <DIR>',
  persistent: true,
  timeout_ms: 1000,
})
```

`persistent: true` is REQUIRED and is the whole point; no `timeout_ms` substitutes for it. The
board waits on a human, and a human takes minutes to hours — the same reason `run_in_background:
true` reaps the board reaps a timed watch. The default deadline is 5 minutes and the MAXIMUM is
3600000ms — one hour — so a timed watch dies on a long round whatever you set, and a killed watch
is silent in exactly the way a thinking human is. `timeout_ms` is ignored under `persistent` but
the schema demands a value; pass anything.

**Gate on the SERVER EXITING, not on the result file being non-empty.** `serve.mjs` writes
`WK_BOARD_OUT` atomically on every `/checkpoint` (serve.mjs:129), so that file goes non-empty at
the human's FIRST keypress and holds a mid-sitting snapshot from then on. A monitor testing only
`[ -s "$f" ]` fires immediately and reads a board with most rows still `choice:null` — which is
indistinguishable from a board the human submitted blank. Seven fully-rated boards were read as
empty or barely-rated across one session on exactly this, and the session stopped work believing
the human had rejected everything. `serve.mjs` exits after its one submit, so the `pgrep` leg
above is the real signal; the non-empty test alone is a false green. Cousin of
`hitl/submit-goes-to-stdout`, which is the same mechanism seen from the write side.

The `.seen` marker is what makes one arm cover N rounds: each result announces itself once, so
step 6 loops without re-arming. `TaskStop` it when the human's disposition ends the loop.

**Silence is not success.** An empty `result-N.json` reads as "the human submitted nothing"
whether the board is waiting or dead. The `curl` leg is not optional — without it a board that
never came up is indistinguishable from one nobody has answered yet.

Never re-serve without checking for a prior result first (see the truncation note under Health):
a relaunch that reuses the same redirect target destroys a completed round before anyone reads it.

**New-tab per round:** with the OS-assigned port each round opens a fresh tab. This is the
safe default — do NOT pin `WK_BOARD_PORT` to force same-tab refresh, as a fixed port is a
cross-project singleton that lets a stale board steal the submit (960ff902). If same-tab
reuse is genuinely wanted, that is a deliberate caller opt-in that accepts the collision risk
and must guard the port itself (`lsof` first).

## Context-follow — the doc pane tracks focus (seed α, Q&A board)

On the Q&A board, `batch[].anchor` is no longer display-only: if the anchor text appears in
`docText`, focusing that card scrolls the left doc pane to the matching section and flashes it.
Author anchors as substrings of `docText` to light them up; anchors absent from the doc are a
graceful no-op. Keyboard-driven (rides the existing `↑↓` focus), commits nothing.

## Display principles (Tufte)

Boards are context-CORRECTION surfaces — the value is the *delta* between the model's
categorization and the human's. So render the model's guess densely and honestly enough
that the wrong placement jumps out at a glance. Every new pattern honors these:

- **Maximize data-ink.** Show disposition with weight/opacity, not loud chips or color-shouting.
  Struck = dimmed/line-through, not red-screamed. Reserve the one bright accent for *focus only*.
- **Small multiples.** Identical frames, one variable differing — the eye scans the row. (path-board
  columns already are this; lean in.)
- **Direct labeling, never legends.** Label on the mark, data on the page.
- **Smallest effective difference.** State via subtle contrast; don't raise the volume past what the
  eye needs to separate items.
- **Micro/macro.** Support both the glance (which column is crowded) and the detail (the one flagged node).
- **No hover / no mystery-meat.** Tufte's ban on tooltips IS the no-mouse keyboard inviolate — allies,
  not tensions. Translate his *static-print* density to keyboard-live navigation (small multiples,
  data-ink, sparklines survive; a raw 900-number print table does not).

> **Sparklines — the sharpest single lever.** Give quantitative cells word-sized inline graphics
> (a tiny bar/trend) instead of flat text: the matrix's `$1999`/`18h` cells become a field of small
> marks and the outlier stands out instantly. That is Tufte density and delta-spotting in one move —
> the highest-leverage upgrade to any board carrying numbers.

## Persisting & self-improvement

This skill is meant to **grow through use**. A board is a `<template>.html` + a payload contract; every
real session is a chance to bank a new one or harden an old one. When a board is invoked, the agent
carries this protocol:

- **Persist new boards.** If a session produces a genuinely new board pattern (new gesture, new payload
  shape) or a reusable launcher, save it INTO this skill dir: the `*.html` template beside its siblings,
  a one-line entry in the template list above (name → gesture → payload/return), and — if it has a worked
  example — a pointer to the launcher (as duel-board points to `voice-duel/`). A board that only lived in
  one session and was never saved is a board rebuilt from scratch next time; don't pay that twice.
- **Harden through friction.** When a control is remapped, a key collides, or a gesture confuses the human
  mid-session, fold the fix back into the template AND note the failure mode under **Health** so the next
  agent skips the bruise. Treat each "that's busted" as a durable lesson, not a one-off patch.
- **Capture the learning, not just the fix.** Append a dated line to this skill's `HUMAN_REVIEW.md`
  (what changed, why, session-id) so the skill's evolution is auditable and the reasoning survives.
- **Templates cache at boot.** `serve.mjs` reads the template ONCE at startup and serves that string; a
  browser refresh will NOT pick up edits to a `*.html` template — the server must be restarted. Always
  relaunch after editing a template.

## Health

- **Pick the template from the shape of the ANSWERS, not the shape of the batch.** Before
  choosing a board, list each item's answer set and count the DISTINCT sets. **One set for every
  item → grid-board. More than one → the Q&A board (`board.html`), where each card carries its own
  choices.** Never mix them on one surface. The tell that you have got this wrong: you start
  writing an on-page paragraph explaining which items do not fit the columns. That paragraph is
  not mitigation — it hands the author's unsolved problem to the human mid-gesture, and it leaves
  an unanswerable row looking identical to an answerable one. Eleven blocked panes were boarded on
  a uniform Land/Verify/Park/Drop grid when four of them were three-way inner choices (`pick M, D
  or T`; `patch the regex OR add --json`); no column named either alternative, so those four rows
  could only ever return a semantically empty answer. `e`/escalate is NOT a substitute for a
  column that names the real option. **Corollary — when a result comes back with one value in
  every row, suspect the BOARD before the human.** A surface that can only produce uniformity
  will. (session 23f66da5; rule in `pb meta workflow`, authoring cousin of the uniform-column
  rule in `meta/failure-modes`.)

- **Board the ARTEFACT, not the thing that contains it.** A judgement about a defect —
  noise, an artefact, a seam — does not need the whole work it sits inside. Two boards asking
  for a room-tone rating over 45-60s musical renders were abandoned by the human as taking too
  long ("i can't do duels for noise, takes too long"); extracting each render's quietest four
  seconds, normalising them to one level so only character carried signal, and boarding those
  got a full answer in sixteen seconds. The extraction is also the sharper instrument: the
  isolated floors ranked the conditions differently from the full renders, and the difference
  was the finding — a louder floor made of quiet VOICE masks room tone that a quieter floor
  exposes. **Normalise the extracts**, or the loudest one is identifiable and the blind measures
  nothing. Ask what the human is actually listening FOR, then serve only that.

- **Never `pkill` a served board before reading its result.** A submit is unrecoverable human
  work and the server writes it on the human's Enter, not on exit. Check `WK_BOARD_OUT` (and the
  serve log's last line) FIRST — "waiting for human submit" means nothing landed and the kill is
  safe; anything else means you are about to destroy a sitting. This session killed a duel while
  swapping instruments and only checked afterwards that it had been empty.

- **A relaunch wiped the previous run's result** — a launcher that does
  `node serve.mjs payload.json > result.json` truncates `result.json` the instant the
  server STARTS, not when it submits. Any relaunch (to pick up a template edit, to
  change a payload) therefore destroys the prior round's dispositions BEFORE they can
  be read back in. This ate a completed 186-voice duel ranking and, separately, a set of
  explorer marks. **Always write through a temp and move on success:**
  `node serve.mjs payload.json > result.json.partial && mv result.json.partial result.json`.
  The bug is silent — the file is simply empty afterwards, which reads as "the human
  submitted nothing" rather than as data loss, and it is a strong candidate for the
  earlier unexplained "0 votes" report. Both reference launchers are now fixed.

- **A stale result file from a PREVIOUS run was parsed as this run's submit.** The launcher pre-cleared it with `rm -f`, but `rm` is aliased to `trash`, which rejects `-f` and no-ops — printing `# Un-recognized argument -f` that reads as harmless noise. `WK_BOARD_OUT` and the redirect target then still held yesterday's dispositions, complete and well-formed, so `test -s` said SUBMITTED and the JSON parsed cleanly. The labels were the tell, and only because they were checked. **Never gate on the result file existing — gate on it being NEWER than the board's launch**, or move the old one aside by path before serving. `/bin/rm -f` bypasses the alias. (78554b10)

- **Blank cards / "docText must be a string"** — payload malformed; the server
  prints the reason to stderr and exits 1 before serving.
- **Browser did not open** — visit the URL printed on stderr manually.
- **Nothing returns** — the human has not hit Enter yet; the process blocks by
  design until one submit arrives.
- **Template edits not showing** — `serve.mjs` caches the HTML at boot; restart the server (a page
  refresh serves the stale copy). See *Persisting & self-improvement*.
- **duel-board: votes not registering / standings not moving** — usually **tie mode**: `↑` enters a
  mode where crown-keys only *select* co-winners and ratings do not move until `↑` commits. The mode
  banner in the header shows when it is active; `↓` cancels. Submitting from tie mode with nothing
  committed yields zero votes. The board carries an on-screen action HUD (bottom-left) that echoes the
  last key and action — read it to distinguish "key not received" from "mode swallowed it".
