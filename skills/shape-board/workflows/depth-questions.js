// depth-questions.js
// shape-board LIVE — generate a two-tier CONDITIONAL (blended) follow-up question set for one
// extended board question, via a 9-agent Haiku fan-out. Fast (parallel Haiku) + deep (2 tiers) so
// the interview never stalls: the caller injects the result into the open board and tier-2 stays
// hidden until its answer-blend holds.
// Invoke: Workflow({ scriptPath:'.../workflows/depth-questions.js', args:{ extendId, question, answer, docText } })
// Returns: { tier1:[{id,parent,q,choices}], tier2:[{id,parent,q,choices,when:{all:[{q,in}]}}] }

export const meta = {
  name: 'depth-questions',
  description: 'Generate a two-tier conditional (blended) follow-up question set for an extended board question via a 9-agent Haiku fan-out',
  phases: [
    { title: 'Tier-1', detail: '3 Haiku propose direct follow-ups from distinct lenses', model: 'haiku' },
    { title: 'Tier-2', detail: '6 Haiku propose blended, answer-gated questions', model: 'haiku' },
  ],
}

// args may arrive as a JSON string or an object depending on how Workflow was invoked — normalize both
const RAW = typeof args === 'string' ? JSON.parse(args || '{}') : (args || {})
const Q = Object.assign({ extendId: 'x', question: '(unknown question)', answer: '', docText: '' }, RAW)

const CHOICES = { type:'array', items:{ type:'object', additionalProperties:false, required:['label'], properties:{ label:{type:'string'} } } }
const T1_SCHEMA = { type:'object', additionalProperties:false, required:['questions'], properties:{ questions:{ type:'array', items:{ type:'object', additionalProperties:false, required:['q','choices'], properties:{ q:{type:'string'}, choices:CHOICES } } } } }
const COND = { type:'object', additionalProperties:false, required:['q','in'], properties:{ q:{type:'string'}, in:{ type:'array', items:{type:'string'} } } }
const T2_SCHEMA = { type:'object', additionalProperties:false, required:['questions'], properties:{ questions:{ type:'array', items:{ type:'object', additionalProperties:false, required:['q','choices','when'], properties:{ q:{type:'string'}, choices:CHOICES, when:{ type:'object', additionalProperties:false, required:['all'], properties:{ all:{ type:'array', items:COND } } } } } } } }

phase('Tier-1')
const lenses = ['scope & boundaries', 'the riskiest unknown', "the end user's workflow"]
const t1raw = await parallel(lenses.map((lens) => () =>
  agent(`We are shaping a project through a live interview. The user was asked: "${Q.question}" and answered: "${Q.answer}". Context: ${Q.docText||'(none)'}.
Propose exactly 2 sharp multiple-choice follow-up questions that drill into that answer through the lens of ${lens}. Each: 3-4 concrete, mutually-distinct choices, no yes/no, no overlap with the others. Return {questions:[{q,choices:[{label}]}]}.`,
    { label:`t1:${lens.slice(0,14)}`, phase:'Tier-1', schema:T1_SCHEMA, model:'haiku' })))

const seen = new Set(); const tier1 = []
t1raw.filter(Boolean).flatMap(r=>r.questions).forEach(q=>{
  const key = String(q.q).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
  if (seen.has(key) || tier1.length>=3) return; seen.add(key)
  tier1.push({ id:`${Q.extendId}_t1_${tier1.length}`, parent:Q.extendId, q:q.q, choices:(q.choices||[]).slice(0,4) })
})

phase('Tier-2')
const t1desc = tier1.map(t=>`  ${t.id}: "${t.q}" choices=[${t.choices.map(c=>`"${c.label}"`).join(', ')}]`).join('\n')
const t2raw = await parallel(Array.from({length:6}, (_,idx) => () =>
  agent(`Original question ${Q.extendId}: "${Q.question}" was answered "${Q.answer}".
Tier-1 follow-ups now on the board (id: question, choices):
${t1desc}

Design ONE tier-2 question that only makes sense when a SPECIFIC BLEND of prior answers holds — a combination of AT LEAST TWO conditions drawn from the tier-1 questions above (and optionally the original ${Q.extendId}="${Q.answer}"). Gate it with when.all: a list where each entry is {q:<one of the ids above or ${Q.extendId}>, in:[<exact choice label(s) from that question>]}. The question must be DEEPER than tier-1 — it presumes those specific answers. 3-4 distinct choices. Be distinct from other designers (variant #${idx+1}); pick a different blend than the obvious one. Return {questions:[{q,choices,when}]}.`,
    { label:`t2:combo${idx+1}`, phase:'Tier-2', schema:T2_SCHEMA, model:'haiku' })))

const validIds = new Set([Q.extendId, ...tier1.map(t=>t.id)])
const seen2 = new Set(); const tier2 = []
t2raw.filter(Boolean).flatMap(r=>r.questions).forEach(q=>{
  if (!q.when || !Array.isArray(q.when.all) || q.when.all.length < 2) return                    // must be a genuine blend
  if (!q.when.all.every(c => validIds.has(c.q) && Array.isArray(c.in) && c.in.length)) return   // refs must resolve
  if (/^\w+_t[12]_\d+$/.test(String(q.q).trim()) || String(q.q).trim().length < 12) return       // drop agents that echoed an id as the question text
  const key = String(q.q).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
  if (seen2.has(key)) return; seen2.add(key)
  tier2.push({ id:`${Q.extendId}_t2_${tier2.length}`, parent:Q.extendId, q:q.q, choices:(q.choices||[]).slice(0,4), when:q.when })
})

log(`tier1=${tier1.length} tier2(blended)=${tier2.length}`)
return { tier1, tier2 }
