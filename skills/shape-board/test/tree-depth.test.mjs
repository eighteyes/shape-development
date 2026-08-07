// tree-depth.test.mjs
// Headless test of board.html's linear-queue decision-tree flow — drives the REAL shipped <script>.
// Responsibilities:
//   - stub the minimal DOM the board touches, inject a 3-tier tree payload, eval the board script
//   - simulate keystrokes (answer, x-mark, Enter) and assert queue growth + the /submit body
//   - verify: roots-only queue at start, answer auto-marks a branch, Enter appends children at the END,
//     collapse-on-answer, leaf x-mark → growth request, smart Enter (expand vs submit), frontier counts
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';

const HERE = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(HERE, '..', 'board.html'), 'utf8');
const script = html.split('<script>')[1].split('</script>')[0];

// 3-tier prebaked tree: 2 roots; r1 has two children; r1a has two leaf children; r2 is a root leaf.
const payload = {
  docText: '',
  head: { title: 'Depth test', frontier: 'prebaked 3-tier' },
  batch: [
    { id:'r1',   tier:0,          q:'Root 1?',     choices:[{label:'A'},{label:'B'}] },
    { id:'r1a',  tier:1, parent:'r1',  q:'R1 child A?', choices:[{label:'x'},{label:'y'}] },
    { id:'r1a1', tier:2, parent:'r1a', q:'R1A leaf 1?', choices:[{label:'p'},{label:'q'}] },
    { id:'r1a2', tier:2, parent:'r1a', q:'R1A leaf 2?', choices:[{label:'p'},{label:'q'}] },
    { id:'r1b',  tier:1, parent:'r1',  q:'R1 child B?', choices:[{label:'x'},{label:'y'}] },
    { id:'r2',   tier:0,          q:'Root 2?',     choices:[{label:'A'},{label:'B'}] },
  ],
};

// --- minimal DOM stub -------------------------------------------------------
function makeEl(){
  const el = {
    _children: [], _html: '', className: '',
    get innerHTML(){ return this._html; },
    set innerHTML(v){ this._html = v; if (v === '') this._children = []; },
    get children(){ return this._children; },
    get offsetWidth(){ return 0; },
    appendChild(c){ this._children.push(c); return c; },
    scrollIntoView(){},
    classList: { add(){}, remove(){} },
  };
  return el;
}
let nodes, keyHandler, lastSubmit;
function freshDom(){
  nodes = { doc: makeEl(), cards: makeEl(), list: makeEl(), head: makeEl(), count: makeEl() };
  keyHandler = null; lastSubmit = null;
}
const document = {
  getElementById: (id) => (nodes && id in nodes ? nodes[id] : null),  // anch-* → null (graceful no-op)
  createElement: () => makeEl(),
  addEventListener: (ev, fn) => { if (ev === 'keydown') keyHandler = fn; },
  body: makeEl(),
};
const window = { prompt: () => null };
const fetch = (url, opts) => { lastSubmit = JSON.parse(opts.body); return { then: (cb) => (cb(), { catch(){} }) }; };

function run(pl){
  freshDom();
  const runnable = script.replace('/*__SHAPE_BOARD_PAYLOAD__*/ null', JSON.stringify(pl));
  new Function('document', 'window', 'fetch', runnable)(document, window, fetch);
}
const press = (key) => keyHandler({ key, preventDefault(){} });
const countText = () => nodes.count.innerHTML.replace(/<[^>]+>/g, '');
const cardHtml = (pos) => nodes.list.children[pos].innerHTML;
const cardClass = (pos) => nodes.list.children[pos].className;

// --- main scenario ----------------------------------------------------------
run(payload);

// 1. start: only the two roots are queued; latent = 4
assert.equal(nodes.list.children.length, 2, 'start: roots-only queue');
assert.match(countText(), /0 answered · 2 open · 4 latent/, 'start: latent depth = 4');

// 2. answer r1 (pick choice 1) → collapses to a receipt AND expands IMMEDIATELY (children append now)
press('1');
assert.equal(nodes.list.children.length, 4, 'answering a branch expands it immediately: r1,r2,r1a,r1b');
assert.doesNotMatch(cardClass(0), /collapsed/, 'focused answered card stays OPEN (multi-select preserved)');
assert.match(cardHtml(2), /Root 1\?/, 'appended child carries a breadcrumb to its parent');   // ↳ Root 1?
assert.match(countText(), /· 2 latent/, 'latent drops to 2 (grandchildren still folded)');

// 3. navigate to r2 (a root leaf, pos 1) and x it → a growth request (no prebaked children to reveal)
press('ArrowDown');                 // focus 0→1 = r2
assert.match(cardClass(0), /collapsed/, 'r1 collapses to a receipt once focus moves off it');
press('x');
press('1');                         // also answer it — the growth request rides alongside
assert.match(cardHtml(1), /growth requested/, 'leaf x shows a growth request');
assert.equal(nodes.list.children.length, 4, 'x on a leaf appends nothing');

// 4. Enter → r1a/r1b are still open → the guard ARMS first, then commits
press('Enter');
assert.equal(lastSubmit, null, 'Enter arms (r1a/r1b still open), does not submit');
assert.match(countText(), /again to submit/, 'submit-guard banner shows open count');
press('Enter');
assert.ok(lastSubmit, 'second Enter commits');

// only the 4 queued cards are reported (r1a1/r1a2 were never queued → omitted, not skip-defaulted)
assert.equal(lastSubmit.dispositions.length, 4, 'dispositions = queued cards only');
const qs = lastSubmit.dispositions.map(d => d.q);
assert.ok(!qs.includes('R1A leaf 1?') && !qs.includes('R1A leaf 2?'), 'never-queued grandchildren omitted');

const r2 = lastSubmit.dispositions.find(d => d.q === 'Root 2?');
assert.deepEqual(r2.pick_indices, [0], 'r2 answer captured');
assert.equal(r2.extend, 1, 'r2 leaf mark → extend request');
assert.equal(r2.branch, 'r2', 'r2 growth branch id');

assert.deepEqual(lastSubmit.extended, [{ branch:'r2', q:'Root 2?', levels:1 }], 'extended[] = unconsumed growth marks');
assert.deepEqual(lastSubmit.expanded, ['r1'], 'expanded[] = branches whose children were appended');
assert.deepEqual(lastSubmit.frontier, { answered:2, open:2, latent:2, total:6 }, 'frontier counts');

// --- backward-compat: a flat payload behaves like the old all-roots board -------------------
run({ docText:'', batch:[ {q:'a?',choices:[{label:'1'}]}, {q:'b?',choices:[{label:'1'}]} ] });
assert.equal(nodes.list.children.length, 2, 'flat payload: all cards queued as roots');
assert.match(countText(), /0 answered · 2 open · 0 latent/, 'flat payload: no latent depth');
press('1');                          // answer card 0 — no children, so no mark
assert.doesNotMatch(cardClass(0), /marked/, 'flat leaf answer is not marked');
press('Enter');                      // card b still open → guard arms
assert.equal(lastSubmit, null, 'flat payload: Enter arms while a card is open');
press('Enter');                      // confirmed → submit
assert.ok(lastSubmit, 'flat payload: second Enter submits');
assert.equal(lastSubmit.extended.length, 0, 'flat payload: no growth requests');

// --- submit-guard + toggle symmetry (user-monkey findings 1-3) -------------------------------
run(payload);
press('Enter');                      // cold board, everything open → must NOT submit
assert.equal(lastSubmit, null, 'cold Enter arms instead of submitting the whole board');
assert.match(countText(), /again to submit/, 'cold Enter shows the guard banner');
press('ArrowDown');                  // any other key cancels the arm
assert.doesNotMatch(countText(), /again to submit/, 'a stray key disarms');

run(payload);
press('s');                          // skip r1 (focused → stays open but marked skipped)
assert.match(cardHtml(0), /skipped/, 's marks the card skipped');
press('s');                          // press again → toggles back to unanswered
assert.doesNotMatch(cardHtml(0), /skipped/, 's again returns the card to open (symmetry)');
assert.match(countText(), /0 answered/, 'un-skip restores the open count');

console.log('ok — all tree-depth assertions passed');
