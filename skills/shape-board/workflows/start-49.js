// start-49.js
// shape-board LIVE — generate a 49-question NESTED interview seed via a Haiku fan-out:
// 7 top-level themes (roots) × 7 (1 theme-opener + 6 nested follow-ups) = 49. Cheap + parallel.
// Invoke: Workflow({ scriptPath:'.../workflows/start-49.js', args:{ topic } })
// Returns: { questions:[{id, parent?, q, choices:[{label}]}] }  (7 roots + 42 children, parent = theme id)

export const meta = {
  name: 'start-49',
  description: 'Generate a 49-question nested interview seed (7 themes × 7) via a Haiku fan-out',
  phases: [
    { title: 'Themes', detail: '1 Haiku picks 7 top-level themes', model: 'haiku' },
    { title: 'Questions', detail: '7 Haiku, one per theme, each nests 6 follow-ups', model: 'haiku' },
  ],
}

const RAW = typeof args === 'string' ? JSON.parse(args || '{}') : (args || {})
const TOPIC = RAW.topic || 'shaping a new software tool/project'

const CHOICES = { type:'array', items:{ type:'object', additionalProperties:false, required:['label'], properties:{ label:{type:'string'} } } }
const THEMES_SCHEMA = { type:'object', additionalProperties:false, required:['themes'], properties:{ themes:{ type:'array', items:{ type:'object', additionalProperties:false, required:['label','q','choices'], properties:{ label:{type:'string'}, q:{type:'string'}, choices:CHOICES } } } } }
const SUBS_SCHEMA = { type:'object', additionalProperties:false, required:['questions'], properties:{ questions:{ type:'array', items:{ type:'object', additionalProperties:false, required:['q','choices'], properties:{ q:{type:'string'}, choices:CHOICES } } } } }

phase('Themes')
const themed = await agent(`We are running a discovery interview about: "${TOPIC}".
Propose EXACTLY 7 distinct, non-overlapping top-level THEMES that together cover the decision space (e.g. purpose, users, scope, risk, interface, constraints, longevity — but fit them to the topic).
For each theme give: a short label, one broad opening multiple-choice question (q) with 3-4 concrete choices.
Return {themes:[{label,q,choices:[{label}]}]} — exactly 7.`,
  { label:'themes', phase:'Themes', schema:THEMES_SCHEMA, model:'haiku' })

const themes = (themed?.themes || []).slice(0, 7)
// theme roots
const roots = themes.map((t, i) => ({ id:`t${i}`, q:t.q, label:t.label, choices:(t.choices||[]).slice(0,4) }))

phase('Questions')
const subsRaw = await parallel(roots.map((r) => () =>
  agent(`Discovery interview about "${TOPIC}". Theme: "${r.label}" — opening question: "${r.q}".
Generate EXACTLY 6 nested follow-up questions that drill into THIS theme, more specific than the opener, mutually distinct.
Each: 3-4 concrete multiple-choice options, no yes/no. Return {questions:[{q,choices:[{label}]}]} — exactly 6.`,
    { label:`sub:${r.label.slice(0,14)}`, phase:'Questions', schema:SUBS_SCHEMA, model:'haiku' })))

const questions = []
roots.forEach((r, i) => {
  questions.push({ id:r.id, q:r.q, choices:r.choices })                       // theme root
  const subs = (subsRaw[i]?.questions || []).slice(0, 6)
  subs.forEach((s, j) => questions.push({ id:`${r.id}_q${j}`, parent:r.id, q:s.q, choices:(s.choices||[]).slice(0,4) }))
})

log(`themes=${roots.length} total=${questions.length}`)
return { questions }
