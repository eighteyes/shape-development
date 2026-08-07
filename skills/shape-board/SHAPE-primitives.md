# shape-board — primitive spec

One-line: the AI authors an ephemeral, keyboard-driven interface per turn by composing from a fixed set of disposition primitives; the human operates it; the board blocks until submit and returns dispositions as JSON.

Reference mockup: SHAPE-demo.html (four screens — explore/matrix/place/rank — on the grammar below).

## Invariants

- Two panels, one human / one AI. AI authors content; human disposes.
- Ephemeral: interfaces are generated per turn, not persisted or reused.
- Keyboard-only. No mouse, no drag.
- Closed component vocabulary. The AI composes freely from the kit; the kit itself is fixed. Every primitive declares a serialize shape, preserving the block-until-JSON contract.

## Interaction grammar

Four input classes carry all interaction. The first three are global and never yield to a primitive; the last two are primitive-local.

	tab	toggle focus between the two panels. Focus determines which panel the letter keys act on. AI panel = read/scroll (context, preview payload, framing). Human panel = act (dispose).
	#	digit keys 1-9 jump between numbered screens/topics within the turn. ALWAYS screen-switch — a primitive may never claim digits. This is the rule the first draft got wrong.
	a-z	letter keys address targets within the focused screen. Every selectable item carries a hint letter (fzf/vimium style). Letters navigate and activate per context.
	arrows	spatial navigation inside the focused primitive (move a matrix cell, move the place quadrant highlight). Local to the primitive; never global.
	space	set / drop / cycle the focused value inside the primitive (cycle a matrix score, drop the current item into the highlighted quadrant). Local to the primitive.
	enter	submit — serialize all screens to one JSON blob and return.

Key budget: at most 26 lettered targets per screen. Overflow spills to a new `#` screen — a forcing function against cramming.

## Primitives

Core six the two legacy modes could not express are marked (core). Each entry: what it is · key-map · serialize shape.

	choice	pick among options for one decision · a-z select · {selected: id} or {selected: [ids]}
	rank	order N items · a-z append next in order · ordered [ids]
	matrix	(core) rows x cols grid; cell = checkbox / score / label · a-z pick row · arrows move the focused cell (row/col) · space cycles the cell value · {rows, cols, cells: {"row|col": value}}
	group	(core) sort items into named clusters · a-z pick item, then key the target cluster · {cluster: [ids]}
	place	(core) drop items into a 2D quadrant by two axes · a-z pick who · arrows move the quadrant highlight · space drops the current item, auto-advances · {id: quadrant-name}
	classify	(core) card stream; each renders example content beside a fixed label set; read then label, advance · a-z select label for the focused card · {id: label} or {id: {label, note}}
	explore	(core) fuzzy-filterable list + live preview of focused item; hunt-and-preview over a large set · a-z hint-toggle, type to filter, tab-into-preview · {selected: [ids]}
	tree	(core) hierarchical node navigation, read-only selection; structure carries meaning · a-z hint-jump visible nodes, arrows expand/collapse · {checked: [ids], expanded: [ids]} — parent-check semantics (all-children vs indeterminate) declared per turn
	scale	likert or continuous value per item · a-z pick item, space/arrows set value · {id: value}
	pair	compare/merge two items ("these are the same") · a-z select the pair · {merged: [[id, id], ...]}
	strike	kill an item with optional reason · a-z select, prompt for reason · {struck: [{id, reason}]}
	freetext	freeform annotation zone · tab into panel, type · {note: string} or attached per-item

## Composition

The AI emits a per-turn UI spec: an ordered set of numbered screens, each holding one or more primitives from the kit. The board renders whatever it is handed. Because each primitive's serialize shape is fixed, any combination parses back cold into one JSON blob at submit.

Two-stage flows are native: `explore` to filter a large set, then hand survivors to `classify`, `rank`, or `group`. `classify` can pre-fill an AI guess per card so the human confirms/corrects rather than cold-labels.

## Axes of the kit

- touch-every-item: classify, matrix, scale, group
- find-the-few: explore, tree
- compare/converge: rank, pair, place, choice
- annotate: freetext, strike (reason)

## Build notes (from the demo)

- The digit-overload bug: any primitive that consumes 1-9 traps the human on that screen. Digits must be reserved for screen-switch globally. Spatial input goes to arrows, value-set to space.
- explore's filter box competes with a-z hints — only capture letters into the filter while it holds focus; a-z toggles picks otherwise.
- matrix cell addressing is the thorniest render contract (two-axis focus + value cycle); place quadrant highlight (2x2 via arrow bits) is second.
