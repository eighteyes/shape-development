# shape-board — the three layers

A board is not a template. A board is a **composition**: one view, zero or more lenses, and a
set of dispositions. This page defines only the three layers and the law that separates them.
It deliberately does not enumerate a full primitive kit — the previous attempt
(`SHAPE-primitives.md`, one flat list of twelve) was specced and then bypassed by every board
built after it. The layers are re-cut here because the flat list had no slot for the thing the
shipped boards kept re-inventing: a control that changes the view without touching the human's
work.

## The law

Every control belongs to exactly one layer, and the layer determines its key cost.

	layer	touches	reversible	key cost
	view	how data becomes marks	n/a — declared per board, not driven	none
	lens	what is shown	totally — holds no state a human can lose	cheapest keys (digits, arrows, space)
	dispose	what the human asserts	only via explicit undo	letters

**A lens can never lose work.** That is the definition, not a design goal. If a control can
destroy something the human did, it is a disposition wearing a lens costume and it must move to
the letters. This is the honest form of the preview/commit split that duel-board and
voice-explorer each discovered independently and encoded as folklore ("LOW keys preview, HIGH
keys commit").

**Correction to `SHAPE-primitives.md`.** That spec reserved digits globally for screen-switching
and forbade any primitive from claiming them. Two shipped boards break the rule to spend digits
on preview, and they are right to: preview is a lens, and lenses have earned the cheap keys.
Digits are reserved for **lenses**, not for screens. A board needing more than one screen
declares it in the view layer.

## view — how data becomes marks

Declared once per board. Not driven by the human; it is the substrate the lenses act on.

	list	rows in one column, ranked by the active lens
	columns	small multiples side by side, one per candidate
	grid	rows x cols, two-axis cell focus
	field	points at continuous 2-D coordinates derived by a lens
	graph	nodes with edges
	stream	an ordered sequence read start to end

Existing boards map cleanly: path-board and duel-board are `columns`, matrix and quad are `grid`,
voice-explorer and leaderboard are `list`, know-viz and breadboard are `graph`, transcript is
`stream`. `field` was the missing one — it is what a continuous projection requires, and
`tour-board.html` is the first board built against these layers rather than described by them.

## lens — changes what is shown, commits nothing

	sort	reorder by a measure
	select-dimension	choose which measure is active (voice-explorer's arrows)
	project	map n dimensions to 2 coordinates via a basis (the tour)
	gate	hide items failing a stated quality rule, count always visible
	filter	hide a named sub-population
	threshold	hide items below a value on the active measure
	preview	render an item in its own medium (play audio, show image)
	scale	change how dimensions are normalised before projection (center / z)
	seek	search the projection space for a plane that shows structure

Two rules hold across all of them:

- **No silent hiding.** Any lens that removes items from view shows the removed count. A filtered
  board that looks empty must say why.
- **No confirmation, no undo.** A lens needs neither. If it seems to need one, re-read the law.

## dispose — what the human asserts

	mark / cut / promote	three-way keep-cut-star over a batch
	strike	kill an item, optionally with a reason
	place	assign to a bucket, quadrant, region, or cluster
	label	apply one of a fixed label set
	score	set a value per item
	crown	pick the winner of a shown group (relative, not absolute)
	link	assert an edge between two items
	push	append an item to an ordered walk
	name	attach a human name to a lens state — the lens becomes a returned artifact
	note	free text on an item, a region, or a lens state
	escalate	route this item out of the board for a transform

`name` is the layer's newest and least obvious member. Most dispositions are assertions about
**items**; `name` is an assertion about a **lens**. When a human freezes a projection and names it,
the basis vector leaves the board as data. That is how a machine-rendered space becomes a
human-authored dimension without the machine ever authoring meaning.

## Composition contract

A board declares its view, lists the lenses it offers, and lists the dispositions it accepts. The
return JSON carries one key per disposition kind used — item-keyed for item dispositions, and a
top-level array for lens dispositions.

```
board  { view, lenses:[...], dispositions:[...] }
in     { docText, head:{ title, frontier, ...view-specific }, batch:[ { label, ... } ] }
out    { dispositions:[ {label, ...per-item} ], ...one key per lens-disposition kind }
```

Read as compositions:

	voice-explorer	list   + select-dimension, gate, filter, threshold, preview + mark/cut/promote, score, note
	duel-board	columns+ preview                                          + crown, note
	leaderboard	list   + sort                                             + mark/cut/promote, note
	path-board	columns+ —                                                + strike, note
	tour-board	field  + project, seek, scale, filter                     + name, link, push, mark/cut, note

## Adoption

Do not port existing templates to satisfy this page. They are already correct compositions; the
page describes them, it does not oblige them. New boards are built against the layers, and an
existing template is re-cut only when it is being changed anyway for its own reasons.
