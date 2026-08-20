// serve.mjs
// shape-board server — serves one round of the shape-interrogation board and blocks until the human submits.
// Responsibilities:
//   - read a payload file { docText, batch } (path as argv[2], or stdin)
//   - inject it into board.html and serve on a local port
//   - open the browser (macOS `open`; caller can visit the URL otherwise)
//   - accept POST /submit { dispositions, invalidated, escalated }, print it to stdout as JSON, exit 0
//   - accept POST /checkpoint {…same shape…}, write it to WK_BOARD_OUT atomically, keep serving
//   - write the final /submit to WK_BOARD_OUT too, so setting that variable is
//     enough on its own; stdout still carries the same JSON for callers piping it
//   - all diagnostics go to stderr so stdout is a clean JSON round-trip for the calling agent

import http from 'node:http';
import { readFileSync, createReadStream, statSync, writeFileSync,
         renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, sep, extname } from 'node:path';
import { spawn, execSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));

// Optional static media root. Audio/image boards (e.g. duel-board) need to serve
// their media files; text boards never set this and are unaffected. When set, any
// GET that is not "/" or "/submit" resolves as a file inside this dir (traversal-
// guarded), with byte-range support so <audio> seeking works.
// Persistent mode: keep serving after a submit instead of exiting, so a board
// the human works in for a long stretch checkpoints rather than tearing down.
const PERSIST = !!process.env.WK_BOARD_PERSIST;
const OUT_FILE = process.env.WK_BOARD_OUT || '';
const ON_SUBMIT = process.env.WK_BOARD_ON_SUBMIT || '';
const STATIC_DIR = process.env.WK_BOARD_STATIC ? resolve(process.env.WK_BOARD_STATIC) : null;
const MIME = { '.m4a':'audio/mp4', '.mp3':'audio/mpeg', '.wav':'audio/wav', '.ogg':'audio/ogg',
  '.opus':'audio/ogg', '.flac':'audio/flac', '.webm':'audio/webm', '.aac':'audio/aac',
  '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.gif':'image/gif',
  '.svg':'image/svg+xml', '.webp':'image/webp' };

function serveStatic(req, res) {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
  const filePath = resolve(STATIC_DIR, rel);
  // traversal guard: resolved path must stay inside STATIC_DIR
  if (filePath !== STATIC_DIR && !filePath.startsWith(STATIC_DIR + sep)) { res.writeHead(403); res.end(); return; }
  let st;
  try { st = statSync(filePath); } catch { res.writeHead(404); res.end(); return; }
  if (!st.isFile()) { res.writeHead(404); res.end(); return; }
  const type = MIME[extname(filePath).toLowerCase()] || 'application/octet-stream';
  const range = req.headers.range;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    let start = m && m[1] ? parseInt(m[1], 10) : 0;
    let end = m && m[2] ? parseInt(m[2], 10) : st.size - 1;
    if (isNaN(start) || isNaN(end) || start > end || end >= st.size) { start = 0; end = st.size - 1; }
    res.writeHead(206, { 'Content-Type': type, 'Accept-Ranges': 'bytes',
      'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
    createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': st.size });
    createReadStream(filePath).pipe(res);
  }
}
// Port selection, in priority order:
//   1. WK_BOARD_PORT — an explicit pin. Discouraged as a GLOBAL default: a fixed port is a
//      singleton across projects, so a stale board from another project squats it and the
//      human's browser opens THAT board — submits land in the wrong project's result file.
//   2. WK_BOARD_SESSION — a per-session stable port. The port is derived deterministically from
//      a hash of the session key into the private range (49152–65535): SAME across every relaunch
//      within a session (so the URL stops moving on you), but DIFFERENT per session/project (so the
//      singleton hazard of a global fixed port does not apply). If that port is busy at bind time,
//      falls back to an OS-assigned ephemeral port.
//   3. neither set — port 0, OS assigns a guaranteed-free ephemeral port (URL changes each launch).
function sessionPort(key) {
  let h = 2166136261 >>> 0;                       // FNV-1a
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return 49152 + (h % 16384);
}
const USED_SESSION_PORT = !process.env.WK_BOARD_PORT && !!process.env.WK_BOARD_SESSION;
const PORT = process.env.WK_BOARD_PORT ? Number(process.env.WK_BOARD_PORT)
  : (process.env.WK_BOARD_SESSION ? sessionPort(process.env.WK_BOARD_SESSION) : 0);

const PAYLOAD_PATH = process.argv[2] || '';

function readPayload() {
  const path = process.argv[2];
  const raw = path ? readFileSync(path, 'utf8') : readFileSync(0, 'utf8');
  const p = JSON.parse(raw);
  if (!Array.isArray(p.batch)) throw new Error('payload.batch must be an array');
  if (typeof p.docText !== 'string') throw new Error('payload.docText must be a string');
  return p;
}

function buildHtml(payload) {
  // board template is caller-selectable (the engine is payload+render-agnostic); defaults to the Q&A board
  const tplName = process.env.WK_BOARD_TEMPLATE || 'board.html';
  const tplPath = tplName.startsWith('/') ? tplName : join(HERE, tplName);
  const tpl = readFileSync(tplPath, 'utf8');
  // sentinel (appears exactly once) replaced with the payload as a JSON literal
  return tpl.replace('/*__SHAPE_BOARD_PAYLOAD__*/ null', JSON.stringify(payload));
}

function main() {
  let payload, html;
  try {
    payload = readPayload();
    html = buildHtml(payload);
  } catch (e) {
    console.error(`shape-board: ${e.message}`);
    process.exit(1);
  }

  const server = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }
    // Mid-session checkpoint. A board the human works for an hour keeps all of
    // it in page memory until the final submit; a closed tab or a reload then
    // costs every vote. Boards that autosave POST here after each disposition:
    // the current state is written to WK_BOARD_OUT atomically and the server
    // keeps serving. No stdout write — stdout stays a clean single round-trip.
    if (req.method === 'POST' && req.url === '/checkpoint') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        if (!OUT_FILE) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end('{"ok":false,"reason":"no WK_BOARD_OUT"}');
          return;
        }
        try {
          JSON.parse(body);                       // never overwrite a good file with garbage
          // Suffix must not collide with a caller's own temp name. Callers
          // conventionally redirect the final submit to "<out>.partial" and mv
          // it on success; renaming that same path out from under an open shell
          // fd leaves their mv with no source and fails the run.
          writeFileSync(OUT_FILE + '.ckpt.tmp', body);
          renameSync(OUT_FILE + '.ckpt.tmp', OUT_FILE);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end('{"ok":true}');
        } catch (e) {
          console.error(`shape-board: checkpoint failed — ${e.message}`);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: String(e) }));
        }
      });
      return;
    }
    if (req.method === 'POST' && req.url === '/submit') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        // stdout carries the clean result the calling agent reads back
        process.stdout.write(body.endsWith('\n') ? body : body + '\n');

        if (!PERSIST) {
          // ALSO write WK_BOARD_OUT when the caller set it. Stdout alone made
          // the file the caller named hold checkpoints but never the finished
          // sitting, so a caller who set WK_BOARD_OUT and did not additionally
          // redirect stdout lost the whole board — twice, before this landed.
          // Own suffix, never `.partial`: callers conventionally redirect
          // stdout to `<out>.partial` and mv it, and renaming that path out
          // from under their open fd leaves their mv with no source.
          if (OUT_FILE) {
            try {
              JSON.parse(body);
              writeFileSync(OUT_FILE + '.submit.tmp', body);
              renameSync(OUT_FILE + '.submit.tmp', OUT_FILE);
            } catch (e) {
              console.error(`shape-board: could not write ${OUT_FILE} — ${e.message}`);
            }
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end('{"ok":true}');
          server.close(() => process.exit(0));
          return;
        }

        // PERSISTENT MODE. The one-shot contract — submit, exit, let a
        // supervisor relaunch — costs a page teardown on every save, which is
        // the wrong shape for a board the human works in for an hour. Here the
        // submit is a checkpoint instead: the result is written where the
        // caller asked, an optional hook folds it into whatever store owns it,
        // and the freshly regenerated payload is handed straight back so the
        // page updates in place without a reload.
        try {
          if (OUT_FILE) {
            writeFileSync(OUT_FILE + '.partial', body);
            renameSync(OUT_FILE + '.partial', OUT_FILE);
          }
          let hookOut = '';
          if (ON_SUBMIT) {
            try {
              hookOut = String(execSync(ON_SUBMIT, {
                stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000,
              }) || '');
            } catch (e) {
              hookOut = 'hook failed: ' + (e.stderr || e.message || e);
              console.error('shape-board: on-submit hook failed:', hookOut);
            }
          }
          // Re-read the payload the hook just rewrote, and return only the
          // fields a submit can change. Shipping the whole payload back would
          // send megabytes of unchanged audio paths and measurements on every
          // save; the page only needs to know what moved.
          const UPDATABLE = ['rating', 'ratingSource', 'comparisons', 'wins',
                             'losses', 'predicted_rating'];
          let changes = null;
          try {
            const fresh = JSON.parse(readFileSync(PAYLOAD_PATH, 'utf8'));
            changes = {};
            for (const card of fresh.batch || []) {
              const d = {};
              for (const k of UPDATABLE) {
                if (card[k] !== undefined) d[k] = card[k];
              }
              if (Object.keys(d).length) changes[card.label] = d;
            }
          } catch (e) { changes = null; }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, persisted: true,
                                   message: hookOut.trim().slice(-2000),
                                   changes }));
          console.error(`shape-board: checkpoint saved (${new Date().toISOString()})`);
        } catch (e) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: String(e) }));
        }
      });
      return;
    }
    if (req.method === 'GET' && STATIC_DIR) { serveStatic(req, res); return; }
    res.writeHead(404);
    res.end();
  });

  server.listen(PORT, () => {
    const actualPort = server.address().port;
    const url = `http://localhost:${actualPort}`;
    console.error(`shape-board: serving ${payload.batch.length} question(s) at ${url}`);
    console.error('shape-board: waiting for human submit (Enter on the board)…');
    if (process.env.WK_BOARD_NO_OPEN) {
      console.error(`shape-board: headless — open a browser to ${url}`);
    } else {
      try {
        spawn('open', [url], { stdio: 'ignore', detached: true }).unref();
      } catch {
        console.error(`shape-board: open a browser to ${url}`);
      }
    }
  });

  let retriedEphemeral = false;
  server.on('error', (e) => {
    // a busy per-session port (stale board still up) shouldn't be fatal — fall back to ephemeral
    if (e.code === 'EADDRINUSE' && USED_SESSION_PORT && !retriedEphemeral) {
      retriedEphemeral = true;
      console.error(`shape-board: session port ${PORT} busy — falling back to an ephemeral port`);
      server.listen(0);
      return;
    }
    console.error(`shape-board: server error — ${e.message}`);
    process.exit(1);
  });
}

main();
