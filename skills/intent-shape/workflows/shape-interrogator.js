// shape-interrogator.js — single fan+sift pass for the intent-shape interrogation loop
// One line: fan meta4+decompose lenses across every shape element and return a curated
//           Q&A batch; caller owns the loop and convergence check.
// Responsibilities:
//   - parse parti / inviolates / anti-shapes from the shape doc
//   - probe each element × lens in parallel (haiku), one question + choices per pair
//   - sift: deduplicate, filter already-answered, cluster by concern, serve ≤10 from
//     the hottest clusters (depth over breadth); name deferred clusters in held_concerns
//   - return the curated batch; never decide anything

export const meta = {
  name: 'shape-interrogator',
  description: 'Fan meta4+decompose lenses across every shape element; return one curated Q&A batch',
  phases: [
    { title: 'Probe', detail: 'parallel haiku probes: one question per shape-element × lens' },
    { title: 'Sift',  detail: 'deduplicate, filter already-answered, count new questions' },
  ],
}

// ---- Lenses ----

const LENSES = [
  { key: 'metaphor-shift',    set: 'meta4',     framing: 'If the core idea were expressed through a completely different metaphor or analogy, what would change about its boundaries or purpose?' },
  { key: 'adjacent-domain',   set: 'meta4',     framing: 'What does a neighboring domain (different industry, discipline, or medium) do with the same core problem — and what would shift if that approach applied here?' },
  { key: 'scale-up',          set: 'meta4',     framing: 'If this existed at 10× or 100× the current scale, what would become impossible to avoid confronting?' },
  { key: 'scale-down',        set: 'meta4',     framing: 'If this were reduced to its absolute minimum viable form — one person, one session, one page — what is the irreducible core?' },
  { key: 'medium-shift',      set: 'meta4',     framing: 'If the delivery format changed entirely (e.g. physical→digital, async→sync, tool→ritual), which aspects of the intent-shape survive and which dissolve?' },
  { key: 'inversion',         set: 'decompose', framing: 'What is the direct opposite of this element? Does the opposite reveal what this element is truly protecting or producing?' },
  { key: 'subtraction',       set: 'decompose', framing: 'If this element were removed entirely, what would the project become? Is the result more honest, more focused, or broken?' },
  { key: 'combination',       set: 'decompose', framing: 'What would result from combining this element with the one it most tensions against in the shape?' },
  { key: 'adversary-ruin-it', set: 'decompose', framing: 'If someone wanted to honor the letter of this element while killing its spirit, how would they do it? What does that reveal about what it actually protects?' },
]

// ---- Schemas ----

const PROBE = {
  type: 'object',
  required: ['question', 'choices', 'already_answered'],
  properties: {
    question: {
      type: 'string',
      description: 'One precise, answerable question about this element through this lens',
    },
    choices: {
      type: 'array', minItems: 2, maxItems: 4,
      items: {
        type: 'object',
        required: ['label', 'what_changes'],
        properties: {
          label:        { type: 'string', description: 'Short option label (3–8 words)' },
          what_changes: { type: 'string', description: 'One sentence: what shifts in the shape if this option is chosen' },
        },
      },
    },
    already_answered: {
      type: 'boolean',
      description: 'true if the current doc already answers this question clearly — even implicitly',
    },
  },
}

const SIFT = {
  type: 'object',
  required: ['questions', 'new_count', 'summary', 'held_concerns'],
  properties: {
    questions: {
      type: 'array', maxItems: 10,
      description: 'The served batch: at most 10 deduped questions from the hottest concern clusters, ordered by concern — preserve all probe fields verbatim',
      items: {
        type: 'object',
        required: ['question', 'choices', 'element_type', 'element_index', 'lens', 'anchor', 'concern'],
        properties: {
          question:      { type: 'string' },
          choices:       { type: 'array', items: { type: 'object', required: ['label', 'what_changes'], properties: { label: { type: 'string' }, what_changes: { type: 'string' } } } },
          element_type:  { type: 'string', enum: ['parti', 'inviolate', 'anti-shape'] },
          element_index: { type: 'integer' },
          lens:          { type: 'string' },
          anchor:        { type: 'string', description: 'grouping key: "${element_type}:${element_index}" — e.g. "inviolate:2"; board uses this to grey out sibling questions when their shared anchor is modified by a pick' },
          concern:       { type: 'string', description: '2-4 word label for the tension cluster this question belongs to; questions sharing a concern appear adjacent on the board' },
        },
      },
    },
    held_concerns:   { type: 'array', items: { type: 'string' }, description: 'Concern clusters noticed this round but deliberately deferred to a later round — named so nothing is silently dropped' },
    new_count:       { type: 'integer', description: 'Number of questions in the served batch (max 10)' },
    summary:         { type: 'string', description: 'One sentence: what territory this round covered and what tension surfaced most' },
    poke_candidates: {
      type: 'array',
      description: 'Questions that are empirical or experiential (does this feel right? would this land emotionally?) — cannot be resolved by interrogation alone; route to a prototype/poke list, not a board card',
      items: {
        type: 'object',
        required: ['q', 'element_type', 'element_index'],
        properties: {
          q:             { type: 'string' },
          element_type:  { type: 'string', enum: ['parti', 'inviolate', 'anti-shape'] },
          element_index: { type: 'integer' },
        },
      },
    },
  },
}

// ---- Args ----

let a = args
if (typeof a === 'string') a = JSON.parse(a)
let { doc, docPath, round = 0, dirty_element_ids, asked_ledger = [] } = a

if (!doc && docPath) {
  doc = await agent(
    `Read the file at ${docPath} and return its EXACT, COMPLETE contents as your final message. No commentary, no code fences, no truncation — the raw text only.`,
    { label: 'load-doc', model: 'haiku', effort: 'low' }
  )
}

if (!doc || typeof doc !== 'string') {
  return { questions: [], new_count: 0, summary: 'missing required arg: doc', held_concerns: [], round, stats: { elements: 0, pairs_probed: 0, raw_probes: 0, new_questions: 0 } }
}

// ---- Parse shape doc into elements ----
// Extracts parti, inviolates, and anti-shapes from the intent-shape template format.
// Sections begin at ## headings; content ends at the next ## or EOF.

const sectionMap = {}
const secRe = /^##\s+(.+)$/gm
let secMatch, prevKey, prevEnd
while ((secMatch = secRe.exec(doc)) !== null) {
  if (prevKey !== undefined) sectionMap[prevKey] = doc.slice(prevEnd, secMatch.index).trim()
  prevKey = secMatch[1].toLowerCase().replace(/[^a-z0-9]+/g, '-')
  prevEnd = secMatch.index + secMatch[0].length
}
if (prevKey !== undefined) sectionMap[prevKey] = doc.slice(prevEnd).trim()

const partiText   = sectionMap['intent-shape'] || sectionMap['parti'] || sectionMap['shape'] || doc.slice(0, 400)
const invRaw      = sectionMap['inviolates']  || sectionMap['inviolate'] || ''
const antiRaw     = sectionMap['anti-shapes'] || sectionMap['anti-shape'] || ''

const inviolates = invRaw.split('\n').map(l => l.replace(/^[\d\-*. ]+/, '').trim()).filter(l => l.length > 8)
const antiShapes  = antiRaw.split('\n').map(l => l.replace(/^[-*. ]+/, '').trim()).filter(l => l.length > 8)

const elements = [
  { type: 'parti',      index: 0, text: partiText },
  ...inviolates.map((text, i) => ({ type: 'inviolate',  index: i, text })),
  ...antiShapes.map((text, i) => ({ type: 'anti-shape', index: i, text })),
]

// Dirty-element filter: on round > 0, only re-probe elements whose text changed since last round.
// Unchanged elements are settled law — re-probing them restarts convergence artificially.
const probeElements = (round > 0 && dirty_element_ids && dirty_element_ids.length > 0)
  ? elements.filter(el => dirty_element_ids.includes(`${el.type}:${el.index}`))
  : elements

if (round > 0 && dirty_element_ids) {
  log(`Round ${round}: dirty-element filter — probing ${probeElements.length}/${elements.length} changed elements`)
}

// Build element × lens pairs, capped so sync body stays fast
const MAX_PAIRS = 54  // 6 elements × 9 lenses at most; cap prevents sync-body blowup on large docs
const pairs = []
outer: for (const el of probeElements) {
  for (const lens of LENSES) {
    if (pairs.length >= MAX_PAIRS) break outer
    pairs.push({ el, lens })
  }
}

log(`Round ${round}: ${probeElements.length} elements × ${LENSES.length} lenses → ${pairs.length} pairs`)

// ---- Phase 1: Probe (parallel haiku, one per element×lens) ----
// Barrier is earned: sift must deduplicate across the FULL probe set before any question
// reaches the architect. A partial sift would pass duplicates through.

phase('Probe')

const rawProbes = await parallel(
  pairs.map(({ el, lens }) => () =>
    agent(
      `You are interrogating one element of a project's intent-shape document through a design lens.

FULL SHAPE DOC (read for context; do not restate it):
---
${doc}
---

ELEMENT UNDER SCRUTINY (${el.type} #${el.index}):
${el.text}

LENS — ${lens.key}:
${lens.framing}

YOUR JOB:
Generate ONE precise, answerable question about this specific element through this lens.
Rules:
- Specific to THIS element (not a generic question any project could answer)
- Reveals something about the element's true boundaries, purpose, or tensions
- 2–4 concrete answer choices, each pointing to a meaningfully different direction
- Do NOT deep-dive, do NOT write analysis, do NOT explain the lens — just the question and choices
- Set already_answered:true ONLY if the current doc already states or clearly implies the answer

Structured output only.`,
      {
        model: 'haiku',
        schema: PROBE,
        label: `probe:${el.type}[${el.index}]:${lens.key}`,
        phase: 'Probe',
      }
    ).then(r => r
      ? { question: r.question, choices: r.choices, element_type: el.type, element_index: el.index, lens: lens.key, anchor: `${el.type}:${el.index}`, already_answered: r.already_answered }
      : null
    )
  )
)

const validProbes = rawProbes.filter(Boolean)
const unanswered  = validProbes.filter(p => !p.already_answered)
log(`Probe done: ${validProbes.length} probes, ${unanswered.length} not yet answered`)

// ---- Phase 2: Sift ----

phase('Sift')

const skippedLedger = asked_ledger.filter(e => e.disposition === 'skip').map(e => e.q)
const ledgerSection = skippedLedger.length > 0
  ? `\nPREVIOUSLY DECLINED (architect skipped these tensions — do NOT re-serve near-duplicate questions):\n${JSON.stringify(skippedLedger, null, 2)}\n`
  : ''

const sifted = await agent(
  `You are a question curator for a shape-interrogation session.

You have ${validProbes.length} raw questions generated by probing a project's intent-shape document.
${unanswered.length} were flagged as not-yet-answered by their probes.
${ledgerSection}
SHAPE DOC:
---
${doc}
---

RAW QUESTIONS (JSON):
${JSON.stringify(validProbes, null, 2)}

YOUR JOB — in this order:
1. Drop all questions where already_answered:true
2. Drop any question whose answer is clearly derivable from the doc (even if not flagged)
3. Drop near-duplicates of questions the architect has already declined (see PREVIOUSLY DECLINED above)
4. Deduplicate: if two questions probe the same tension, keep the sharper, more specific one
5. Separate EMPIRICAL questions (feel-tests: "would this land emotionally?", "does this feel right?", "would users prefer X or Y?") into poke_candidates — route those to a prototype/poke list, not the board
6. CLUSTER the survivors by concern — the underlying tension they probe, not the element or lens they came from. Give each cluster a 2-4 word concern label.
7. SELECT depth over breadth: pick the 1-3 hottest concern clusters — the tensions most load-bearing for this shape RIGHT NOW — and serve AT MOST 10 questions total, drawn from those clusters, ordered so questions sharing a concern sit adjacent. Answering questions costs the architect real effort; a tight batch on the deepest tensions beats a wide scatter. Concerns you noticed but did not serve go in held_concerns by name — later rounds pick them up; nothing is silently dropped.
8. Within the served batch, prefer the most PRECISE questions — ones whose answer pins down a specific boundary or wording, not ones inviting an essay.
9. Preserve all served questions VERBATIM — do not rewrite them; add only the concern label
10. Set new_count to the number of served questions (max 10, excluding poke_candidates)
11. Write a one-sentence summary of what territory this round covered and what tension surfaced most

Do NOT generate new questions. Do NOT reorder choices. Preserve all fields exactly.
Structured output only.`,
  { schema: SIFT, label: 'sift', phase: 'Sift', effort: 'high' }
)

const out = sifted || { questions: [], new_count: 0, summary: 'sift agent returned null', held_concerns: [] }

log(`Sift done: ${out.new_count} served (max 10) — held concerns: ${(out.held_concerns || []).join(', ') || 'none'} — ${out.summary}`)

return {
  questions:       out.questions,
  new_count:       out.new_count,
  summary:         out.summary,
  held_concerns:   out.held_concerns || [],
  poke_candidates: out.poke_candidates || [],
  round,
  stats: {
    elements:        elements.length,
    probed:          probeElements.length,
    pairs_probed:    pairs.length,
    raw_probes:      validProbes.length,
    unanswered:      unanswered.length,
    new_questions:   out.new_count,
    poke_candidates: (out.poke_candidates || []).length,
  },
}
