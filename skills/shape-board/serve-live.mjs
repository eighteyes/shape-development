// serve-live.mjs
// shape-board LIVE channel server — a persistent interview board that stays OPEN across rounds.
// Responsibilities:
//   - serve board-live.html with a seed payload { docText, head?, batch }
//   - POST /flush     { dispositions, extended }  → persist a flush-N.json and log a FLUSH line; spawn claude -p to deepen; keep serving
//   - POST /reconcile { answered, open }          → spawn sonnet to prune redundant/weak + rewrite weak OPEN questions; return {drop, rewrite}
//   - POST /inject    { questions }               → queue agent-generated follow-up questions for the page to pull
//   - GET  /poll                                  → hand the page any queued questions (drains the buffer)
//   - POST /finish    { dispositions, ... }       → emit the final result to stdout and exit 0
//   - diagnostics + FLUSH/INJECT lines to stderr so stdout stays a clean final JSON round-trip
// The agent watches the channel dir for flush-*.json, generates questions, and POSTs them to /inject.

import http from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { spawn } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.WK_BOARD_PORT ?? 0);   // 0 = OS-assigned free port (see board.html port note)
const CHAN = process.env.WK_BOARD_CHAN || join(HERE, '.live');   // where flush files land / agent watches
mkdirSync(CHAN, { recursive: true });

function readPayload() {
  const path = process.argv[2];
  const raw = path ? readFileSync(path, 'utf8') : readFileSync(0, 'utf8');
  const p = JSON.parse(raw);
  if (!Array.isArray(p.batch)) throw new Error('payload.batch must be an array');
  if (typeof p.docText !== 'string') throw new Error('payload.docText must be a string');
  return p;
}
function buildHtml(payload) {
  const tpl = readFileSync(join(HERE, 'board-live.html'), 'utf8');
  return tpl.replace('/*__SHAPE_BOARD_PAYLOAD__*/ null', JSON.stringify(payload));
}
function body(req) { return new Promise(r => { let b = ''; req.on('data', c => b += c); req.on('end', () => r(b)); }); }

let payload, html;
try { payload = readPayload(); html = buildHtml(payload); }
catch (e) { console.error(`shape-board LIVE: ${e.message}`); process.exit(1); }

let flushN = 0;
let pending = [];   // questions waiting for the page's next /poll (from /inject OR server-side gen)

// --- server-side generation via `claude -p` (no external Monitor loop) -----------------------
// WK_BOARD_GEN=claude → on each /flush the server spawns `claude -p` to generate the depth set
// and queues it for the page itself. The website IS the channel to Claude.
const GEN = process.env.WK_BOARD_GEN || '';
const GEN_MODEL = process.env.WK_BOARD_GEN_MODEL || 'sonnet';       // sonnet authors sharper, goal-steered question sets; set haiku for a cheaper/faster frontier
const RECON_MODEL = process.env.WK_BOARD_RECON_MODEL || 'sonnet';   // the periodic prune/rewrite pass runs on the stronger model

// running token/cost tally across every claude -p spawn (generation + reconcile); exposed at GET /cost, logged per call.
const cost = { calls: 0, usd: 0, tin: 0, tout: 0 };
function accrue(tag, r) {
  cost.calls++;
  if (typeof r.total_cost_usd === 'number') cost.usd += r.total_cost_usd;
  const u = r.usage || {};
  cost.tin += (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
  cost.tout += (u.output_tokens || 0);
  console.error(`COST ${tag} +$${(r.total_cost_usd || 0).toFixed(4)} → $${cost.usd.toFixed(4)} total · ${cost.calls} calls · ${cost.tin}/${cost.tout} tok`);
}
// threads end at this depth. The SEED declares it (payload.head.maxDepth) to match the project's stage; env overrides; default 3.
const MAX_DEPTH = Number(process.env.WK_BOARD_MAX_DEPTH || (payload.head && payload.head.maxDepth) || 3);

// Steering context shared by generation AND reconcile — this is what makes the board a context-control tool:
// a north-star GOAL every question must serve, plus the live shape doc, injected into every prompt.
const NORTH = (payload.head && payload.head.northStar) ? String(payload.head.northStar).trim() : '';
function steer() {
  const parts = [];
  if (NORTH) parts.push(`GOAL — the whole interview is shaping toward this. Every question must drive toward it; skip anything that does not serve it: "${NORTH}"`);
  const doc = String(payload.docText || '').trim();
  if (doc) parts.push(`Shape doc so far (background — keep questions consistent with it):\n${doc.slice(0, 700)}`);
  return parts;
}

// Generate the NEXT depth layer for one question: flat children, one level deeper and more specific.
// Depth ramps detail up and count DOWN — shallow layers ask a few broad questions; deep layers ask
// fewer, sharper ones. No `when` gating: children promote purely by their parent being answered.
function genPrompt(item, shapeDoc, avoid, vetoes) {
  const e = item.id;
  const d = Math.max(1, Number(item.depth) || 1);
  const n = d <= 1 ? 4 : d <= 2 ? 3 : 2;   // fewer, larger questions as we go deeper
  // context is the SHAPE DOC, not the raw transcript — a bounded ~5-section summary instead of every answer/question (keeps token cost flat as the interview grows)
  const filled = (shapeDoc || []).filter((s) => s.text && s.text.trim());
  const ctx = filled.length
    ? 'SHAPE SO FAR (the running shape doc — your compressed context for what is already decided; stay consistent with it and do NOT re-ask what it settles):\n'
      + filled.map((s) => `- ${s.title || s.key}: ${s.text}`).join('\n') + '\n'
    : '';
  const avoidList = (avoid && avoid.length)
    ? 'Questions ALREADY asked — do NOT repeat, duplicate, or merely rephrase any of these (e.g. "who is it for" and "who is the primary user" are the SAME question). If a follow-up would overlap one, pick a genuinely different angle:\n'
      + avoid.map(q => `- ${q}`).join('\n') + '\n'
    : '';
  const vetoList = (vetoes && vetoes.length)
    ? 'VETOED directions — the user rejected these with a reason; do NOT generate anything along these lines:\n'
      + vetoes.map(v => `- ${v}`).join('\n') + '\n'
    : '';
  return [
    'You generate the NEXT layer of a decision-shaping interview — questions one level deeper than the parent. Output ONLY minified JSON — no prose, no code fences.',
    ...steer(),
    `PARENT question (primary lens — deepen THIS): "${item.q}"`,
    `The user's answer to it: "${item.answer || '(not answered yet)'}"`,
    ctx,
    avoidList,
    vetoList,
    `Current depth is ${d}. Produce ${n} follow-up question(s) that go ONE level deeper and MORE specific, informed by the parent answer AND consistent with everything else the user has said. Higher depth ⇒ sharper, more consequential.`,
    `The ${n} questions must form a COHERENT SET that together cover the parent from distinct, non-overlapping angles — not ${n} restatements of the same concern.`,
    `Return {"questions":[{"id":"${e}_c0","parent":"${e}","q":"...","choices":[{"label":"..."}]}, ...]} with exactly ${n} item(s), ids ${e}_c0..${e}_c${n - 1}, each with 3-4 concrete distinct choices (never yes/no). Return nothing but the JSON.`,
  ].filter(Boolean).join('\n');
}

// Incremental shape-doc update: one answer in, rewrite ONLY the section(s) it touches. Cheap (sections + 1 Q/A, not the transcript).
function shapePrompt(sections, q, answer) {
  const secState = (sections && sections.length)
    ? sections.map((s) => `- [${s.key}] ${s.title || s.key}: ${s.text ? s.text : '(empty)'}`).join('\n')
    : '(no sections)';
  return [
    'You maintain a SECTIONED shape doc for a decision-shaping interview. A question was just answered. Update ONLY the section(s) this answer materially informs; leave every other section exactly as-is. Output ONLY minified JSON — no prose, no code fences.',
    ...steer(),
    'CURRENT sections:',
    secState,
    `NEW answer — "${q}" → "${answer}"`,
    'Rewrite a section (≤60 words) ONLY if this answer adds or changes something material to it. If the answer is irrelevant to every section, return them all unchanged. If a section has no keys yet and the answer suits a GOAL clause, you may fill it. Keep every key and title. Return the FULL section list.',
    'Return {"sections":[{"key":"...","title":"...","text":"..."}]} — nothing but the JSON.',
  ].filter(Boolean).join('\n');
}
async function shapeUpdate(sections, q, answer) {
  const txt = await spawnClaude(shapePrompt(sections, q, answer), RECON_MODEL, 'SHAPE');
  try { const obj = extractJson(txt); return Array.isArray(obj.sections) ? obj.sections : sections; }
  catch (e) { console.error(`SHAPE parse fail: ${e.message}`); return sections; }
}

// Reconcile the OPEN question set against the shape doc — no transcript, the SHAPE DOC is the settled-truth context.
function reconcilePrompt(open, sections) {
  const list = open.map((o) => `- [${o.id}] (depth ${o.depth}) ${o.q}`).join('\n');
  const secState = (sections && sections.length)
    ? sections.map((s) => `- [${s.key}] ${s.title || s.key}: ${s.text ? s.text : '(empty)'}`).join('\n')
    : '(no sections yet)';
  return [
    'You are reconciling the OPEN questions of a decision-shaping interview against its shape doc. Prune redundancy, cut what is already settled or off-goal, raise quality, and flag contradictions. Output ONLY minified JSON — no prose, no code fences.',
    ...steer(),
    'SHAPE DOC so far (the settled state — treat as the source of truth for what is already decided):',
    secState,
    'OPEN questions (candidates to prune or rewrite):',
    list,
    'Rules:',
    '- DROP any open question that is redundant with another, already SETTLED by the shape doc, does NOT serve the GOAL, vague, or off-thread. Prefer fewer, sharper questions.',
    '- REWRITE any kept question whose wording is weak or generic into a sharper version that drives toward the GOAL. Keep its id and provide 3-4 concrete distinct choices (never yes/no).',
    '- Do NOT invent new questions. Every drop/rewrite id must come from the OPEN list above.',
    '- sections: optionally POLISH existing section text for clarity (≤60 words); keep every key and title; return the full list. Do NOT fill empty sections by speculation.',
    '- conflicts: flag any tension or contradiction visible in the shape doc. Empty array if none. Do not manufacture conflicts.',
    'Return {"drop":["id",...],"rewrite":[{"id":"...","q":"...","choices":[{"label":"..."}]}],"sections":[{"key":"...","title":"...","text":"..."}],"conflicts":[{"a":"...","b":"...","note":"..."}]} — nothing but the JSON.',
  ].filter(Boolean).join('\n');
}

// Lean flags — the dominant `claude -p` token cost is FIXED per-spawn overhead (CLAUDE.md + skills + tool schemas),
// not our prompt. --safe-mode drops CLAUDE.md/skills/plugins/hooks/MCP; disallowing every tool drops the tool schemas.
// This keeps the DEFAULT (cached) system prompt — a custom --system-prompt breaks the cache and costs MORE.
// Measured: ~33k → ~13k input tokens, ~73% cheaper per call. (--bare is NOT used: it skips auth and breaks login.)
const LEAN_FLAGS = ['--safe-mode', '--exclude-dynamic-system-prompt-sections',
  '--disallowedTools', 'Bash Read Edit Write Glob Grep WebFetch WebSearch Task TodoWrite NotebookEdit MultiEdit KillBash BashOutput'];

// Run `claude -p` with a prompt, resolve the model's text output (unwraps the --output-format json event array). '' on failure.
function spawnClaude(prompt, model, tag) {
  return new Promise((resolve) => {
    let out = '';
    // pure text generation — no tools invoked, so no permission bypass needed
    const cp = spawn('claude', ['-p', prompt, '--model', model, '--output-format', 'json', ...LEAN_FLAGS], { stdio: ['ignore', 'pipe', 'pipe'] });
    cp.stdout.on('data', (d) => (out += d));
    cp.stderr.on('data', () => {});
    cp.on('error', (e) => { console.error(`${tag} spawn error: ${e.message}`); resolve(''); });
    cp.on('close', () => {
      try {
        // `claude -p --output-format json` emits an ARRAY of event objects; the text + usage/cost are on the last `result` event.
        const parsed = JSON.parse(out);
        if (Array.isArray(parsed)) { const r = [...parsed].reverse().find((m) => m && m.type === 'result'); if (r) accrue(tag, r); resolve(r && typeof r.result === 'string' ? r.result : ''); }
        else if (parsed && typeof parsed.result === 'string') { accrue(tag, parsed); resolve(parsed.result); }
        else resolve(out);
      } catch { resolve(out); }
    });
  });
}
// pull the first JSON object out of a model reply (strips fences + leading prose)
function extractJson(txt) {
  let t = String(txt).replace(/```json\s*|```/g, '').trim();
  const at = t.indexOf('{'); if (at > 0) t = t.slice(at);
  return JSON.parse(t);
}

async function generate(item, shapeDoc, avoid, vetoes) {
  const txt = await spawnClaude(genPrompt(item, shapeDoc, avoid, vetoes), GEN_MODEL, `GEN(${item.id})`);
  try {
    const obj = extractJson(txt);
    // new shape: {questions:[...]}. Tolerate legacy {tier1,tier2} just in case.
    return Array.isArray(obj.questions) ? obj.questions : [...(obj.tier1 || []), ...(obj.tier2 || [])];
  } catch (e) { console.error(`GEN parse fail (${item.id}): ${e.message}`); return []; }
}

async function reconcile(open, sections) {
  const txt = await spawnClaude(reconcilePrompt(open, sections), RECON_MODEL, 'RECON');
  try {
    const obj = extractJson(txt);
    return {
      drop: Array.isArray(obj.drop) ? obj.drop : [],
      rewrite: Array.isArray(obj.rewrite) ? obj.rewrite : [],
      sections: Array.isArray(obj.sections) ? obj.sections : [],
      conflicts: Array.isArray(obj.conflicts) ? obj.conflicts : [],
    };
  } catch (e) { console.error(`RECON parse fail: ${e.message}`); return { drop: [], rewrite: [], sections: [], conflicts: [] }; }
}

const server = http.createServer(async (req, res) => {
  const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); return;
  }
  if (req.method === 'GET' && req.url.startsWith('/poll')) {
    const q = pending; pending = []; send(200, { questions: q }); return;
  }
  if (req.method === 'GET' && req.url === '/cost') { send(200, cost); return; }
  if (req.method === 'POST' && req.url === '/flush') {
    const data = JSON.parse((await body(req)) || '{}');
    flushN++;
    const f = join(CHAN, `flush-${flushN}.json`);
    writeFileSync(f, JSON.stringify(data, null, 2));
    console.error(`FLUSH ${flushN} ${f} :: extend ${JSON.stringify((data.extended || []).map(e => e.q))}`);
    send(200, { ok: true, flushId: flushN });
    if (GEN === 'claude') {   // generate depth server-side and queue it — the page pulls it on /poll
      // context is the SHAPE DOC (bounded ~5 sections), NOT the full transcript — keeps per-call tokens flat as the interview grows
      const shapeDoc = Array.isArray(data.shapeDoc) ? data.shapeDoc : [];
      const avoid = Array.isArray(data.existing) ? data.existing : [];   // trimmed by the client to OPEN questions only (dedup backstop; client normQ handles the rest)
      const vetoes = Array.isArray(data.vetoes) ? data.vetoes : [];       // directions the user rejected with a reason → steer away
      for (const item of (data.extended || [])) {
        if (!item.force && (Number(item.depth) || 1) >= MAX_DEPTH) { console.error(`GEN skip ${item.id} — depth cap`); continue; }   // force = human pressed x, override the cap
        console.error(`GEN start ${item.id} (${GEN_MODEL}, depth ${item.depth}, sections ${shapeDoc.filter((s) => s.text && s.text.trim()).length}, avoid ${avoid.length}, veto ${vetoes.length})…`);
        generate(item, shapeDoc, avoid.filter((q) => q !== item.q), vetoes).then((qs) => { pending.push(...qs); console.error(`GEN ${item.id} -> ${qs.length} question(s)`); });
      }
    }
    return;
  }
  if (req.method === 'POST' && req.url === '/reconcile') {
    const data = JSON.parse((await body(req)) || '{}');
    if (GEN !== 'claude') { send(200, { drop: [], rewrite: [] }); return; }   // no generator wired → nothing to reconcile
    const open = Array.isArray(data.open) ? data.open : [];
    const sections = Array.isArray(data.sections) ? data.sections : [];
    if (!open.length) { send(200, { drop: [], rewrite: [], sections, conflicts: [] }); return; }
    console.error(`RECON start (${RECON_MODEL}, open ${open.length}, sections ${sections.length})…`);
    const res = await reconcile(open, sections);
    console.error(`RECON -> drop ${res.drop.length}, rewrite ${res.rewrite.length}, sections ${res.sections.length}, conflicts ${res.conflicts.length}`);
    send(200, res); return;
  }
  if (req.method === 'POST' && req.url === '/shape') {
    const data = JSON.parse((await body(req)) || '{}');
    const sections = Array.isArray(data.sections) ? data.sections : [];
    if (GEN !== 'claude' || !sections.length || !data.answer) { send(200, { sections }); return; }
    const res = await shapeUpdate(sections, data.q || '', data.answer);
    console.error(`SHAPE "${String(data.q || '').slice(0, 40)}" -> ${res.length} sections`);
    send(200, { sections: res }); return;
  }
  if (req.method === 'POST' && req.url === '/inject') {
    const data = JSON.parse((await body(req)) || '{}');
    const qs = Array.isArray(data.questions) ? data.questions : [];
    pending.push(...qs);
    console.error(`INJECT ${qs.length} question(s)`);
    send(200, { ok: true, queued: qs.length }); return;
  }
  if (req.method === 'POST' && req.url === '/finish') {
    const data = await body(req);
    send(200, { ok: true });
    process.stdout.write(data.endsWith('\n') ? data : data + '\n');   // clean final round-trip
    server.close(() => process.exit(0)); return;
  }
  res.writeHead(404); res.end();
});

server.listen(PORT, () => {
  const port = server.address().port;
  const url = `http://localhost:${port}`;
  console.error(`shape-board LIVE: serving ${payload.batch.length} seed question(s) at ${url}`);
  console.error(`shape-board LIVE: channel ${CHAN} — flush-*.json = generate signal; POST /inject to add; POST /finish ends`);
  if (process.env.WK_BOARD_NO_OPEN) console.error(`shape-board LIVE: headless — open ${url}`);
  else { try { spawn('open', [url], { stdio: 'ignore', detached: true }).unref(); } catch { console.error(`open ${url}`); } }
});
server.on('error', e => { console.error(`shape-board LIVE: server error — ${e.message}`); process.exit(1); });
