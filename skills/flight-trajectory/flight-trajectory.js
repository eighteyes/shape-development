// flight-trajectory.js — wave-parallel leg engine for the flight-trajectory navigator
// One line: walk one committed path of an explore-latent DAG, flying all independent legs in
//           parallel waves, parking expensive gates for human batch-resolution, and returning
//           only when nothing can proceed without human input.
// Responsibilities:
//   - apply batch-resolved gates from a prior segment before walking (Init phase)
//   - each wave: decide cheap gates serially, park expensive gates, fly all remaining active
//     legs in parallel (with worktree isolation for mutating legs), integrate commit_refs serially
//   - surface open_questions from legs to the cold lane — never block on them
//   - write durable state.json + flight-log.md via scribe agent (haiku) after every wave
//   - fire artifact agent (haiku) and notifier agent (haiku) as side effects when parking gates
//   - return NEEDS_INPUT (all parked gate frames, batch-ready) when nothing can fly unaided
//   - return COMPLETE / BLOCKED / PAUSED (budget reserve) / ABANDONED / ERROR

export const meta = {
  name: 'flight-trajectory',
  description: 'Wave-parallel DAG walker: fly independent legs, park expensive gates, return only when human input is required',
  phases: [
    { title: 'Init', detail: 'apply batch-resolved gates from prior segment; bootstrap state' },
    { title: 'Wave', detail: 'iterate: cheap gates serial → expensive gates park → legs parallel → integrate → scribe' },
  ],
}

const RESERVE = 0.15  // fraction of budget below which flight pauses

// ---- Schemas ----

const LEG = {
  type: 'object',
  required: ['done', 'what_proved', 'mvt_overrun', 'message', 'open_question', 'commit_ref'],
  properties: {
    done:          { type: 'boolean', description: 'true iff the milestone done_condition is satisfied' },
    what_proved:   { type: 'string',  description: 'one line: what this leg actually established' },
    mvt_overrun:   { type: 'boolean', description: 'true iff you elaborated past the minimum viable test' },
    message:       { type: 'string',  description: 'one-line status for the human' },
    open_question: { type: 'string',  description: 'reversible guess made to unblock; blank if none' },
    commit_ref:    { type: 'string',  description: 'git commit hash from worktree, or unified diff string if commit cannot be preserved; blank for non-mutating legs' },
  },
}

const GATE_DECISION = {
  type: 'object',
  required: ['pick', 'predicted', 'observed', 'gap', 'message'],
  properties: {
    pick:      { type: 'string', description: 'the chosen option label, exactly as given' },
    predicted: { type: 'string', description: 'what you expected before this fork' },
    observed:  { type: 'string', description: 'what the prior legs actually showed' },
    gap:       { type: 'string', description: 'the delta between predicted and observed (or "none")' },
    message:   { type: 'string', description: 'one-line status for the human' },
  },
}

const INTEGRATE = {
  type: 'object',
  required: ['success', 'conflict', 'message'],
  properties: {
    success:  { type: 'boolean', description: 'true iff the commit_ref was applied cleanly' },
    conflict: { type: 'boolean', description: 'true iff cherry-pick or patch failed due to conflict' },
    message:  { type: 'string',  description: 'one-line status' },
  },
}

const ARTIFACT = {
  type: 'object',
  required: ['written', 'path', 'message'],
  properties: {
    written: { type: 'boolean', description: 'true iff the .html file was written' },
    path:    { type: 'string',  description: 'absolute path to the artifact file' },
    message: { type: 'string',  description: 'one-line status' },
  },
}

const NOTIFY = {
  type: 'object',
  required: ['sent', 'message'],
  properties: {
    sent:    { type: 'boolean', description: 'true iff notification was dispatched' },
    message: { type: 'string',  description: 'one-line status' },
  },
}

const SCRIBE = {
  type: 'object',
  required: ['written', 'message'],
  properties: {
    written: { type: 'boolean', description: 'true iff state.json was written and flight-log.md was appended' },
    message: { type: 'string',  description: 'one-line status' },
  },
}

// ---- Prompt builders ----

const legPrompt = (n, id, graph) =>
  `You are executing one leg of a build, milestone ${id}: "${n.description}".
Hypothesis under test: ${n.hypothesis}
Context: ${n.context || '(none provided)'}
The MINIMUM VIABLE TEST is: ${n.mvt}
HARD CEILING: do NOT elaborate past that test. The smallest artifact that yields signal is the whole job.
Done condition (required): ${n.done_condition}
Inviolates you must respect: ${(graph.inviolates || []).join('; ') || '(none)'}
If you must make a reversible guess to unblock progress, make it and record it in open_question; do not block.
If this leg mutates files, commit your changes and return the git commit hash in commit_ref.
If the worktree commit cannot be preserved, return a unified diff string in commit_ref instead.
Return: done, what_proved, mvt_overrun, message, open_question (blank if none), commit_ref (blank if non-mutating).
Structured output only.`

const cheapGatePrompt = (n, id, checkpoints) =>
  `You are at a REVERSIBLE decision fork, node ${id}: "${n.description}".
Options: ${n.gate.options.map((o) => o.label).join(' | ')}
Summaries: ${n.gate.options.map((o) => `${o.label}: ${o.summary}`).join('; ')}
What you will know here: ${n.gate.what_youll_know}
Decision criteria: ${n.gate.decision_criteria}
This fork is cheap to reverse, so you may decide it yourself — but you must falsify, not rubber-stamp.
Evidence so far (prior legs): ${JSON.stringify(checkpoints)}
State your prediction going in, what the prior legs actually showed, and the gap. Then pick one option label exactly.
Structured output only.`

const integratePrompt = (id, commitRef) =>
  `You are integrating the output of leg "${id}" into the main branch.
commit_ref: ${commitRef}
If commit_ref is a git commit hash: run "git cherry-pick <commit_ref>" via Bash.
If commit_ref looks like a unified diff (starts with "---" or "diff --git"): write it to a temp file and run "patch -p1" via Bash.
Never do a silent merge. If a conflict occurs, abort ("git cherry-pick --abort" or discard patch) and report it.
Return: success (bool), conflict (bool — true if cherry-pick or patch failed due to conflict), message (one-line status).
Structured output only.`

const artifactPrompt = (id, desc, brief, flightDir) =>
  `You are a proto-buddy artifact writer for gate "${id}".
Gate description: ${desc}
Artifact brief: ${brief}
Output file: ${flightDir}/artifacts/${id}.html

Write a complete, self-contained HTML page (no external CDN links, no external JS) that:
- Demonstrates the gate hypothesis so a human can make a triad call (predicted / observed / gap)
- Loads cleanly in a browser with no console errors

Create the artifacts/ directory inside ${flightDir} if it does not exist.
Do NOT start a server — the conductor starts it at harvest time.
Return: written (bool), path (absolute path to the .html file), message (one-line status).
Structured output only.`

const notifyPrompt = (id, desc, policy, pathId) => {
  const vsayLine = `vsay -v bm_fable "Flight parked at ${id}: ${desc.slice(0, 60).replace(/"/g, '')}"`
  const pushLine = `Flight ${pathId} needs input at gate ${id}`
  const instructions = []
  if (policy === 'vsay' || policy === 'both') instructions.push(`Run via Bash: ${vsayLine}`)
  if (policy === 'push' || policy === 'both') instructions.push(`Send PushNotification with message: "${pushLine}"`)
  return `You are a flight notifier. Gate "${id}" has been parked and the human must be informed.
Path: ${pathId}
Gate: ${desc}

${instructions.join('\n')}

Return: sent (bool), message (one-line status).
Structured output only.`
}

const scribePrompt = (flightDir, stateJson, wave, doneCount, parkedCount, coldCount, blockedCount) =>
  `You are a flight scribe. Write durable state after wave ${wave}.
Flight directory: ${flightDir}
State JSON to write: ${stateJson}

Tasks:
1. Write the JSON above to: ${flightDir}/state.json (overwrite; create directory if needed)
2. Append this exact line to: ${flightDir}/flight-log.md
   ## Wave ${wave} — done:${doneCount} parked:${parkedCount} cold:${coldCount} blocked:${blockedCount}

Return: written (bool), message (one-line status).
Structured output only.`

// ---- Entry: args hardening ----

let a = args
if (typeof a === 'string') a = JSON.parse(a)

const {
  graph,
  pathId,
  dryRun,
  state: savedState,
  resolvedGates,
  flightDir,
  notifyPolicy,
  legModel,
  legEffort,
  startedAt,
} = a

const safeFlightDir     = typeof flightDir === 'string' ? flightDir : ''
const safeNotifyPolicy  = ['vsay', 'push', 'both', 'none'].includes(notifyPolicy) ? notifyPolicy : 'vsay'
const safeResolvedGates = Array.isArray(resolvedGates) ? resolvedGates : []

// required-arg guards: return clean ERROR rather than letting TypeError propagate
const _errStats = { total: 0, done: 0, pruned: 0, waves: 0, overruns: 0, maxWaveWidth: 0, coldQuestions: 0 }
if (!graph || typeof graph !== 'object') {
  return { status: 'ERROR', message: 'missing required arg: graph', gates: [], resumeState: null, checkpoints: [], log: [], stats: _errStats }
}
if (!pathId || typeof pathId !== 'string') {
  return { status: 'ERROR', message: 'missing required arg: pathId', gates: [], resumeState: null, checkpoints: [], log: [], stats: _errStats }
}

// ---- Resolve path (handle both array and keyed-object formats) ----

const rawPath = Array.isArray(graph.paths)
  ? graph.paths.find((p) => p.id === pathId)
  : graph.paths[pathId]

if (!rawPath) {
  return {
    status:      'ERROR',
    message:     `no path "${pathId}" in graph`,
    gates:       [],
    resumeState: null,
    checkpoints: [],
    log:         [],
    stats: { total: 0, done: 0, pruned: 0, waves: 0, overruns: 0, maxWaveWidth: 0, coldQuestions: 0 },
  }
}

// normalize nodes to keyed map; nodeOrder preserves declaration order
const nodes = Array.isArray(rawPath.nodes)
  ? Object.fromEntries(rawPath.nodes.map((n) => [n.id, n]))
  : rawPath.nodes
const nodeOrder = Object.keys(nodes)

// ---- State bootstrap ----

let state = savedState
if (!state) {
  const initNodes = {}
  for (const id of nodeOrder) {
    initNodes[id] = (nodes[id].depends_on || []).length === 0 ? 'ACTIVE' : 'PENDING'
  }
  state = { pathId, nodes: initNodes, checkpoints: [], parked: [], cold: [], log: [], wave: 0 }
}

// ---- Core mechanics ----

// gate-downstream nodes are never auto-activated by activateEligible while the gate is still
// PENDING/ACTIVE/PARKED; once applyResolution marks the gate DONE and prunes unchosen branches
// (PRUNED nodes skip at the PENDING check), activateEligible can safely promote fan-in targets
// whose remaining non-gate deps are also DONE.
function activateEligible() {
  for (const [id, n] of Object.entries(nodes)) {
    if (state.nodes[id] !== 'PENDING') continue
    const deps = n.depends_on || []
    if (deps.length && deps.every((d) => state.nodes[d] === 'DONE')) state.nodes[id] = 'ACTIVE'
  }
}

function applyResolution(node, opt, triad) {
  state.nodes[node] = 'DONE'
  state.checkpoints.push({
    node,
    decision:  opt.label,
    predicted: triad.predicted,
    observed:  triad.observed,
    gap:       triad.gap,
  })
  state.log.push({ gate: node, pick: opt.label, leads_to: opt.leads_to, ...triad })
  // prune unchosen branches
  const g = nodes[node].gate
  for (const o of g.options) {
    if (o.leads_to !== 'ABANDON' && o.leads_to !== opt.leads_to && state.nodes[o.leads_to] === 'PENDING') {
      state.nodes[o.leads_to] = 'PRUNED'
    }
  }
  if (opt.leads_to === 'ABANDON') return false
  // Guard: non-node terminal sentinels (e.g. 'COMPLETE','END') are not ABANDON but also
  // don't exist in nodes — accessing them would set a phantom ACTIVE key and crash next wave.
  if (!nodes[opt.leads_to]) {
    state.log.push({ gate: node, error: `leads_to "${opt.leads_to}" is not a valid node id` })
    return null  // signals ERROR to callers; distinct from false (ABANDON)
  }
  // Fan-in correctness: only activate the chosen branch immediately if all its other
  // depends_on are already DONE. If a parallel build leg is still running, leave it
  // PENDING — activateEligible will promote it once that leg's DONE state lands.
  const targetDeps = nodes[opt.leads_to].depends_on || []
  if (targetDeps.every((d) => state.nodes[d] === 'DONE')) {
    state.nodes[opt.leads_to] = 'ACTIVE'
  }
  // else: node stays PENDING; activateEligible below will fire when remaining deps finish
  activateEligible()
  return true
}

const buildStats = (waves, maxWaveWidth) => ({
  total:         nodeOrder.length,
  done:          Object.values(state.nodes).filter((s) => s === 'DONE').length,
  pruned:        Object.values(state.nodes).filter((s) => s === 'PRUNED').length,
  waves,
  overruns:      state.checkpoints.filter((c) => c.mvt_overrun).length,
  maxWaveWidth,
  coldQuestions: state.cold.length,
})

// ---- Init phase: apply batch-resolved gates from prior segment ----

phase('Init')

for (const rg of safeResolvedGates) {
  if (!rg || !rg.node) continue
  const gateNode = nodes[rg.node]
  if (!gateNode) {
    log(`ERROR: no node "${rg.node}" in graph — skipping`)
    continue
  }
  const opt = gateNode.gate.options.find((o) => o.label === rg.pick)
  if (!opt) {
    return {
      status:      'ERROR',
      message:     `no option "${rg.pick}" at gate ${rg.node}`,
      gates:       state.parked,
      resumeState: state,
      checkpoints: state.checkpoints,
      log:         state.log,
      stats:       buildStats(0, 0),
    }
  }
  // remove from parked list; applyResolution transitions node to DONE
  state.parked  = state.parked.filter((p) => p.node !== rg.node)
  state.nodes[rg.node] = 'ACTIVE'  // applyResolution expects a non-terminal starting state
  const alive = applyResolution(rg.node, opt, {
    predicted: rg.predicted || '',
    observed:  rg.observed  || '',
    gap:       rg.gap       || '',
  })
  log(`resolved ${rg.node} → ${rg.pick}`)
  if (alive === null) {
    return {
      status:      'ERROR',
      message:     `invalid leads_to at gate ${rg.node}`,
      gates:       state.parked,
      resumeState: state,
      checkpoints: state.checkpoints,
      log:         state.log,
      stats:       buildStats(0, 0),
    }
  }
  if (!alive) {
    return {
      status:      'ABANDONED',
      gates:       state.parked,
      resumeState: state,
      checkpoints: state.checkpoints,
      log:         state.log,
      stats:       buildStats(0, 0),
    }
  }
}

// ---- Wave phase: fly until nothing can proceed without human ----

phase('Wave')

let paused   = false
let safety   = 0
let maxWaveWidth = 0

while (safety++ < 500) {
  // budget guard
  if (budget.total && budget.remaining() < RESERVE) {
    log('budget reserve hit — pausing flight')
    paused = true
    break
  }

  const activeAtStart = Object.keys(state.nodes).filter((id) => state.nodes[id] === 'ACTIVE')
  if (!activeAtStart.length) break  // nothing active; determine exit status below

  state.wave++

  // (a) cheap gates — serial; each call to applyResolution may activate new nodes
  const cheapGateIds = activeAtStart.filter(
    (id) => nodes[id].is_gate && nodes[id].gate && nodes[id].gate.reversibility === 'cheap',
  )
  for (const id of cheapGateIds) {
    const n = nodes[id]
    if (dryRun) {
      const opt = n.gate.options[0]
      log(`[dry] cheap gate ${id} → ${opt.label}`)
      const dryAlive = applyResolution(id, opt, { predicted: '[dry]', observed: '[dry]', gap: 'none' })
      if (dryAlive === null) {
        return {
          status:      'ERROR',
          message:     `invalid leads_to at cheap gate ${id}`,
          gates:       state.parked,
          resumeState: state,
          checkpoints: state.checkpoints,
          log:         state.log,
          stats:       buildStats(state.wave, maxWaveWidth),
        }
      }
      if (!dryAlive) {
        return {
          status:      'ABANDONED',
          gates:       state.parked,
          resumeState: state,
          checkpoints: state.checkpoints,
          log:         state.log,
          stats:       buildStats(state.wave, maxWaveWidth),
        }
      }
      continue
    }
    const d = await agent(cheapGatePrompt(n, id, state.checkpoints), {
      label:  `gate:${id}`,
      phase:  'Wave',
      schema: GATE_DECISION,
    })
    if (!d) {
      state.nodes[id] = 'BLOCKED'
      state.log.push({ gate: id, blocked: 'decision agent returned null' })
      continue
    }
    const opt = n.gate.options.find((o) => o.label === d.pick) || n.gate.options[0]
    log(`cheap gate ${id} → ${opt.label}`)
    const liveAlive = applyResolution(id, opt, { predicted: d.predicted, observed: d.observed, gap: d.gap })
    if (liveAlive === null) {
      return {
        status:      'ERROR',
        message:     `invalid leads_to at cheap gate ${id}`,
        gates:       state.parked,
        resumeState: state,
        checkpoints: state.checkpoints,
        log:         state.log,
        stats:       buildStats(state.wave, maxWaveWidth),
      }
    }
    if (!liveAlive) {
      return {
        status:      'ABANDONED',
        gates:       state.parked,
        resumeState: state,
        checkpoints: state.checkpoints,
        log:         state.log,
        stats:       buildStats(state.wave, maxWaveWidth),
      }
    }
  }

  // (b) expensive gates → PARK; queue artifact + notify side effects
  // Any non-'cheap' reversibility (including unknown/un-normalized values) is treated as
  // expensive — safer default prevents silent spin; explore-latent DAG emit may not yet
  // normalize reversibility for all gate shapes.
  const expensiveGateIds = Object.keys(state.nodes).filter(
    (id) =>
      state.nodes[id] === 'ACTIVE' &&
      nodes[id].is_gate &&
      nodes[id].gate &&
      nodes[id].gate.reversibility !== 'cheap',
  )
  const sideEffectFns = []
  for (const id of expensiveGateIds) {
    const n = nodes[id]
    if (n.gate.reversibility !== 'expensive') {
      log(`WARN gate ${id} has unrecognized reversibility "${n.gate.reversibility}" — parking as expensive`)
    }
    state.nodes[id] = 'PARKED'
    state.parked.push({
      node:              id,
      description:       n.description,
      hypothesis:        n.hypothesis,
      options:           n.gate.options,
      what_youll_know:   n.gate.what_youll_know,
      decision_criteria: n.gate.decision_criteria,
      inviolate_touched: n.gate.inviolate_touched,
      reversibility:     n.gate.reversibility,
      artifact:          n.gate.artifact,
    })
    log(`PARKED gate ${id}`)
    if (dryRun) log(`[dry] gate ${id} parked — artifact + notify side effects suppressed`)

    // artifact side effect: write proto-buddy .html tab; engine never starts the server.
    // Suppressed under dryRun — writing real .html is real work a rehearsal must not do.
    if (!dryRun && n.gate.artifact && n.gate.artifact.kind === 'proto-buddy' && safeFlightDir) {
      const capturedId   = id
      const capturedDesc = n.description
      const capturedBrief = n.gate.artifact.brief
      sideEffectFns.push(async () =>
        agent(
          artifactPrompt(capturedId, capturedDesc, capturedBrief, safeFlightDir),
          { label: `artifact:${capturedId}`, phase: 'Wave', model: 'haiku', schema: ARTIFACT },
        )
      )
    }

    // notify side effect: haiku agent fires vsay/push mid-flight per notifyPolicy.
    // Suppressed under dryRun — a rehearsal must never spam the human with real vsay/push.
    if (!dryRun && safeNotifyPolicy !== 'none') {
      const capturedId   = id
      const capturedDesc = n.description
      sideEffectFns.push(async () =>
        agent(
          notifyPrompt(capturedId, capturedDesc, safeNotifyPolicy, pathId),
          { label: `notify:${capturedId}`, phase: 'Wave', model: 'haiku', schema: NOTIFY },
        )
      )
    }
  }

  // (c) all ACTIVE non-gate legs fly in parallel alongside queued side effects
  const legIds = Object.keys(state.nodes).filter(
    (id) => state.nodes[id] === 'ACTIVE' && !nodes[id].is_gate,
  )
  if (!legIds.length && !sideEffectFns.length) break  // wave is empty after gate processing

  const legFns = legIds.map((id) => {
    const n = nodes[id]
    return async () => {
      if (dryRun) {
        return {
          id,
          result: {
            done:          true,
            what_proved:   `[dry] ${n.done_condition}`,
            mvt_overrun:   false,
            message:       `dry-built ${id}`,
            open_question: '',
            commit_ref:    '',
          },
        }
      }
      const opts = { label: `leg:${id}`, phase: 'Wave', schema: LEG }
      if (legModel)  opts.model     = legModel
      if (legEffort) opts.effort    = legEffort
      if (n.mutates) opts.isolation = 'worktree'
      const r = await agent(legPrompt(n, id, graph), opts)
      return r ? { id, result: r } : null
    }
  })

  // parallel barrier: integration needs all wave-leg results before serial cherry-pick
  const allWaveResults = (await parallel([...legFns, ...sideEffectFns])).filter(Boolean)
  maxWaveWidth = Math.max(maxWaveWidth, legIds.length)

  // discriminate leg results by shape { id, result }; side-effect results have neither
  const legResults = allWaveResults.filter((r) => r && r.id && r.result)

  // (d) integrate mutating legs serially by declaration order; conflict → BLOCKED, never silent merge
  const mutatingByOrder = legResults
    .filter((r) => nodes[r.id] && nodes[r.id].mutates && r.result.commit_ref)
    .sort((a, b) => nodeOrder.indexOf(a.id) - nodeOrder.indexOf(b.id))

  for (const { id, result } of mutatingByOrder) {
    if (dryRun) {
      log(`[dry] integrate ${id}`)
      continue
    }
    const ir = await agent(integratePrompt(id, result.commit_ref), {
      label:  `integrate:${id}`,
      phase:  'Wave',
      schema: INTEGRATE,
    })
    if (!ir || ir.conflict) {
      state.nodes[id] = 'BLOCKED'
      state.log.push({ leg: id, blocked: `integration conflict: ${ir ? ir.message : 'integrate agent null'}` })
    } else {
      log(`integrated ${id}: ${ir.message}`)
    }
  }

  // (e) bookkeeping: apply leg outcomes; drain open_questions to cold lane
  for (const { id, result } of legResults) {
    if (state.nodes[id] === 'BLOCKED') continue  // already marked by integration step
    if (!result.done) {
      state.nodes[id] = 'BLOCKED'
      state.log.push({ leg: id, blocked: `done_condition not met: ${result.message}` })
      continue
    }
    // a mutating leg that reports done but produced no commit_ref never entered the integrate
    // stage; marking it DONE would strand its worktree changes and mislead downstream legs
    if (!dryRun && nodes[id].mutates && !(result.commit_ref && result.commit_ref.trim())) {
      state.nodes[id] = 'BLOCKED'
      state.log.push({ leg: id, blocked: 'mutating leg returned no commit_ref — worktree output not integrable' })
      continue
    }
    state.nodes[id] = 'DONE'
    state.checkpoints.push({
      node:        id,
      hypothesis:  nodes[id].hypothesis,
      what_proved: result.what_proved,
      mvt_overrun: result.mvt_overrun,
    })
    state.log.push({
      leg:         id,
      what_proved: result.what_proved,
      mvt_overrun: result.mvt_overrun,
      message:     result.message,
    })
    if (result.open_question && result.open_question.trim()) {
      state.cold.push({ node: id, question: result.open_question })
    }
  }
  activateEligible()

  // (f) scribe: durable write after every wave; model haiku for cost efficiency
  // No dryRun exception — plan §2(f) specifies unconditional durability, and the
  // synthetic rehearsal verification requires state.json present after every wave.
  if (safeFlightDir) {
    const vals = Object.values(state.nodes)
    await agent(
      scribePrompt(
        safeFlightDir,
        JSON.stringify(state),
        state.wave,
        vals.filter((s) => s === 'DONE').length,
        state.parked.length,
        state.cold.length,
        vals.filter((s) => s === 'BLOCKED').length,
      ),
      { label: 'scribe', phase: 'Wave', model: 'haiku', schema: SCRIBE },
    )
  }
}

// ---- Final determination ----

const nodeVals      = Object.values(state.nodes)
const hasParked     = state.parked.length > 0
const hasBlocked    = nodeVals.some((s) => s === 'BLOCKED')
// stranded: a PENDING node at natural (non-paused) exit can never activate — its depends_on
// includes a PRUNED branch (diamond fan-in) or a BLOCKED leg. Returning COMPLETE here would
// claim a milestone that was never built. Treat as BLOCKED so the conductor surfaces it.
// (When paused, PENDING is expected — the next segment resumes them, so don't flag.)
const strandedPending = paused
  ? []
  : Object.keys(state.nodes).filter((id) => state.nodes[id] === 'PENDING')
// Only truly stranded when nothing is parked: a parked gate's downstream subtree is
// legitimately PENDING and will activate once the human resolves the gate. Don't cry
// "cannot complete" over it — NEEDS_INPUT wins the status ternary regardless.
if (strandedPending.length && !hasParked) {
  state.log.push({ stranded: strandedPending, note: 'PENDING at exit — deps pruned or blocked; cannot complete' })
}
const safetyTripped = safety > 500

const finalStatus = safetyTripped
  ? 'ERROR'
  : paused
  ? 'PAUSED'
  : hasParked
  ? 'NEEDS_INPUT'
  : hasBlocked || strandedPending.length
  ? 'BLOCKED'
  : 'COMPLETE'

return {
  status:      finalStatus,
  gates:       state.parked,
  resumeState: state,
  checkpoints: state.checkpoints,
  log:         state.log,
  stats:       buildStats(state.wave, maxWaveWidth),
}
