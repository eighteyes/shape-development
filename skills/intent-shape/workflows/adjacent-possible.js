// adjacent-possible.js — fan probe workflow for intent-shape adjacent-possible expansion
// One line: run N haiku probes through 12 rotating lenses, sift into hot decisions (≤4) and cold lane.
// Responsibilities:
//   - harden and clamp args {doc, focus, count} (count clamped 10-20, default 12)
//   - Probe phase: fan count parallel haiku agents, one lens per slot, each probing one section of the doc
//   - Sift phase: one sonnet agent cross-dedupes all probes; hot = decision-forcing now (≤4 hard cap);
//     cold = unified cold-lane bullets; dropped = probes that merely restate existing doc text (counted only)
//   - return { hot, cold, stats: { fanned, returned, dropped } }

export const meta = {
  name: 'adjacent-possible',
  description: 'Fan intent-shape probes through 12 lenses; sift into hot decisions (≤4) and cold lane',
  phases: [
    { title: 'Probe', detail: 'parallel haiku agents, one per lens slot, each probing a section of the intent-shape doc' },
    { title: 'Sift', detail: 'one sonnet agent cross-dedupes all probes into hot (≤4) + cold bullets + dropped count' },
  ],
}

const PROBE = {
  type: 'object',
  required: ['section', 'kind', 'text', 'why_adjacent', 'stakes'],
  properties: {
    section: {
      type: 'string',
      enum: ['parti', 'inviolate', 'anti-shape', 'seed'],
      description: 'which intent-shape section this probe most directly challenges',
    },
    kind: {
      type: 'string',
      enum: ['challenge', 'variant', 'question'],
      description: 'the type of probe',
    },
    text: {
      type: 'string',
      description: 'the probe itself — a sharp question, reframe, or alternative; never a restatement of what is already written',
    },
    why_adjacent: {
      type: 'string',
      description: 'why this is adjacent-possible: within reach of the current shape, not already in the doc, not wildly out of scope',
    },
    stakes: {
      type: 'string',
      description: 'one line: what changes in the build if this probe is accepted',
    },
  },
}

const SIFT = {
  type: 'object',
  required: ['hot', 'cold', 'dropped'],
  properties: {
    hot: {
      type: 'array',
      maxItems: 4,
      description:
        'probes that would change a decision the architect faces NOW — live forks, missing inviolates, unchallenged parti; ≤4 hard cap; empty array if nothing is decision-forcing',
      items: {
        type: 'object',
        required: ['question', 'options', 'section'],
        properties: {
          question: { type: 'string', description: 'sharpest one-sentence form of the probe' },
          options: {
            type: 'array',
            maxItems: 4,
            items: { type: 'string' },
            description: 'concrete choices the architect could make',
          },
          section: {
            type: 'string',
            enum: ['parti', 'inviolate', 'anti-shape', 'seed'],
          },
        },
      },
    },
    cold: {
      type: 'array',
      description: 'probes worth keeping but not decision-forcing now; each in unified cold-lane format',
      items: {
        type: 'object',
        required: ['section', 'line'],
        properties: {
          section: { type: 'string' },
          line: {
            type: 'string',
            description: 'unified format: - [ ] [question] *(from: fan)* → folds into: [section]',
          },
        },
      },
    },
    dropped: {
      type: 'integer',
      description: 'count of probes dropped because they restate or paraphrase text already in the document',
    },
  },
}

const LENSES = [
  'adversary-ruin-it',
  'subtraction',
  'neighbor-domain-transplant',
  'worst-day-user',
  'seed-rival',
  'inviolate-stress',
  'anti-shape-hunt',
  'parti-tighter',
  'scale-up',
  'scale-down',
  'medium-shift',
  'second-audience',
]

const docBlock = (doc) =>
  doc.startsWith('/')
    ? `Intent-shape document path: ${doc}\nRead this file before generating your probe.`
    : `INTENT-SHAPE DOCUMENT:\n${doc}`

const probePrompt = (doc, focus, lens) =>
  `You are a design adversary applying the "${lens}" lens to an intent-shape document.
${focus ? `Focus on section: ${focus}` : 'Apply the lens across the whole document.'}

${docBlock(doc)}

LENS: ${lens}

Generate ONE sharp probe that this lens surfaces. A probe is a challenge, variant, or question that is adjacent to what is already written but not yet in the document. Probes must be generative — they open a new decision, not restate an existing one.

Rules:
- Adjacent-possible only: within reach of the current shape, not a wildly different project
- Never restate, paraphrase, or echo text already in the document — that gets dropped in sift
- stakes: what changes in the build if this probe is accepted (one line)
- why_adjacent: why this is reachable from the current shape, not already captured

Structured output only.`

const siftPrompt = (probes, doc) =>
  `You are sifting ${probes.length} intent-shape probes into hot and cold lanes.

${docBlock(doc)}

PROBES (${probes.length} total):
${JSON.stringify(probes, null, 2)}

RANKING RULES — apply strictly:

HOT (hard cap ≤4): probe would change a decision the architect faces NOW.
  A probe qualifies only if accepting it alters what gets built next — a live fork, a missing inviolate, an unchallenged parti.
  If nothing qualifies, hot = []. Never inflate to fill the cap.

COLD: probe is worth keeping but not decision-forcing right now.
  Format each as: - [ ] [question] *(from: fan)* → folds into: [section]

DROPPED (count only, do not list): probe merely restates, paraphrases, or echoes text already in the document.
  Restating existing doc text = dropped, not cold. Be strict.

For each HOT item produce:
  question: sharpest one-sentence form of the probe
  options: up to 4 concrete choices the architect could make (strings)
  section: which intent-shape section it targets (parti | inviolate | anti-shape | seed)

Structured output only.`

// ---- arg hardening ----
let a = args
if (typeof a === 'string') a = JSON.parse(a)

const doc = typeof a.doc === 'string' ? a.doc.trim() : ''
if (!doc) {
  return { hot: [], cold: [], stats: { fanned: 0, returned: 0, dropped: 0 }, error: 'doc is required (text content or absolute path)' }
}

const focus = typeof a.focus === 'string' ? a.focus.trim() : ''
const rawCount = typeof a.count === 'number' ? a.count : typeof a.count === 'string' ? parseInt(a.count, 10) : 12
const count = Math.min(20, Math.max(10, isNaN(rawCount) ? 12 : rawCount))

// Cycle lenses to count (12 lenses, count clamped 10-20)
const lenses = Array.from({ length: count }, (_, i) => LENSES[i % LENSES.length])

phase('Probe')

// parallel barrier earned: sift is cross-item dedupe — all probes must be fanned before sifting can begin
const rawProbes = await parallel(lenses.map((l) => () => agent(probePrompt(doc, focus, l), { model: 'haiku', schema: PROBE, phase: 'Probe' })))
const probes = rawProbes.filter(Boolean)

log(`fanned ${lenses.length}, returned ${probes.length}`)

if (!probes.length) {
  return { hot: [], cold: [], stats: { fanned: lenses.length, returned: 0, dropped: 0 } }
}

phase('Sift')

const sift = await agent(siftPrompt(probes, doc), { model: 'sonnet', schema: SIFT, phase: 'Sift' })

if (!sift) {
  // dead-end: return all probes as cold in unified format, nothing hot
  const cold = probes.map((p) => ({
    section: p.section,
    line: `- [ ] ${p.text} *(from: fan)* → folds into: ${p.section}`,
  }))
  return { hot: [], cold, stats: { fanned: lenses.length, returned: probes.length, dropped: 0 } }
}

return {
  hot: sift.hot,
  cold: sift.cold,
  stats: { fanned: lenses.length, returned: probes.length, dropped: sift.dropped },
}
