// monkey-duel.mjs — drive the REAL duel-board.html keydown handler with synthetic key events.
// Reads only what render() paints plus what /submit carries, same contract as monkey-grid.mjs.
// Asserts the guarantees the board exists to provide:
//   - crown scores ASYMMETRICALLY (a loss costs more rating than a win pays)
//   - X eliminates: marked cards leave the pool, never drawn again, excluded from `ranking`
//   - A requests more audio WITHOUT scoring or advancing the round
//   - cohort pairing draws one tag per round, and skips a tag carried by almost everything
//   - undo rolls back an elimination
import { readFileSync } from 'node:fs';
const html = readFileSync('/Users/god/.claude/skills/shape-board/duel-board.html', 'utf8');
const script = html.split('<script>')[1].split('</script>')[0];

// 12 voices: 4 "warm", 4 "bright", 4 "gritty" — plus "F" on every one (the useless tag that
// must never be chosen as a cohort) — matching the real gwa tag skew (F on 597 of 691).
const mk = (label, tag) => ({ label, tags: ['F', tag], audio: [] });
const payload = {
  head: { title: 'voice duel', frontier: 'test', perRound: 3 },
  batch: [
    mk('w1','warm'), mk('w2','warm'), mk('w3','warm'), mk('w4','warm'),
    mk('b1','bright'), mk('b2','bright'), mk('b3','bright'), mk('b4','bright'),
    mk('g1','gritty'), mk('g2','gritty'), mk('g3','gritty'), mk('g4','gritty'),
  ],
};

function makeEl(){
  const el = { _children:[], _html:'', _text:'', className:'', dataset:{}, style:{},
    get innerHTML(){return this._html;}, set innerHTML(v){this._html=v; if(v==='')this._children=[];},
    get textContent(){return this._text;}, set textContent(v){this._text=v;},
    get children(){return this._children;},
    appendChild(c){this._children.push(c);return c;}, scrollIntoView(){},
    classList:{add(){},remove(){}}, onclick:null };
  return el;
}
let keyHandler, lastPost = null, promptReturn = null;
const nodes = { title:makeEl(), frontier:makeEl(), legend:makeEl(), arena:makeEl(),
                rankings:makeEl(), mode:makeEl(), prog:makeEl(), count:makeEl(), hud:makeEl() };
const document = {
  getElementById: id => (id in nodes ? nodes[id] : null),
  addEventListener: (ev, fn) => { if (ev === 'keydown') keyHandler = fn; },
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: () => makeEl(),
  body: makeEl(),
};
const window = { prompt: () => promptReturn };
const fetch = (url, opts) => { lastPost = { url, body: JSON.parse(opts.body) };
  return Promise.resolve({ json: () => Promise.resolve({ ok:true }) }); };

new Function('document','window','fetch','PAYLOAD_INJECT',
  script.replace('/*__SHAPE_BOARD_PAYLOAD__*/ null','PAYLOAD_INJECT')
)(document, window, fetch, payload);

const key = k => keyHandler({ key:k, target:{ tagName:'BODY' }, preventDefault(){} });
const strip = h => h.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const arena = () => nodes.arena._children.map(c => strip(c.innerHTML));
const cards = () => arena().map(t => t.split(' ').find(w => /^[wbg]\d$/.test(w)));
const standings = () => nodes.rankings._children.map(c => strip(c.innerHTML));
// the rail prints "<rank>. <label> ... <rating> <w>-<l>" for every LIVE item
const ratingOf = lbl => {
  const row = standings().find(r => new RegExp('(^|\\s)'+lbl+'(\\s|$)').test(r));
  if (!row) return null;
  const m = row.match(/(-?\d+) · \d+-\d+/);
  return m ? Number(m[1]) : null;
};

let fails = 0;
const check = (name, cond, detail) => {
  console.log((cond?'  ok   ':'  FAIL ')+name+(cond?'':'   <-- '+detail));
  if (!cond) fails++;
};

console.log('=== initial round ===');
console.log('cards:', cards().join(' '), '| mode:', nodes.mode.textContent);
check('3 cards drawn (perRound)', nodes.arena._children.length === 3, nodes.arena._children.length);
check('12 live in standings', nodes.rankings._children.length === 12, nodes.rankings._children.length);

// ---- cohort pairing: one tag per round, never the everything-tag ----------------------
let cohorts = new Set(), sawF = false, mixed = 0;
for (let r = 0; r < 12; r++) {
  const tag = (nodes.mode.textContent.match(/cohort: (\w+)/) || [])[1];
  if (tag) { cohorts.add(tag); if (tag === 'F') sawF = true; }
  const fams = new Set(cards().map(c => c[0]));
  if (fams.size > 1) mixed++;
  key('6');                                    // crown card A (PICK_KEYS = 6,7,8 when PER=3)
}
console.log('cohort tags seen:', [...cohorts].join(', '), '| mixed-family rounds:', mixed);
check('cohort tag announced each round', cohorts.size > 0, 'no cohort ever set');
check('never cohorts on the everything-tag F', !sawF, 'F was chosen as a cohort');
check('rounds stay within one tag family', mixed === 0, mixed+' rounds mixed warm/bright/gritty');

// ---- asymmetric ELO: the loser drops further than the winner climbs ------------------
const before = Object.fromEntries(standings().map(r => {
  const m = r.match(/([wbg]\d) (-?\d+) · /); return m ? [m[1], Number(m[2])] : ['x',0]; }));
const g = cards();
key('6');                                      // crown card A over B and C
const winner = g[0], loser = g[1];
const gain = ratingOf(winner) - before[winner];
const drop = before[loser] - ratingOf(loser);
console.log(`winner ${winner} +${gain} · loser ${loser} -${drop}`);
check('winner gains', gain > 0, gain);
check('loser drops MORE than winner gains', drop > gain * 1.5, `gain ${gain} vs drop ${drop}`);

// ---- A: request more audio, no score, no advance -------------------------------------
const groupBefore = cards().join(' ');
const ratingBefore = ratingOf(cards()[0]);
key('a'); key('6'); key('a');
console.log('after A-mode:', cards().join(' '), '| mode:', nodes.mode.textContent);
check('A does not advance the round', cards().join(' ') === groupBefore, cards().join(' '));
check('A does not change rating', ratingOf(cards()[0]) === ratingBefore, ratingOf(cards()[0]));
check('more-audio marked on the card', /more requested/.test(nodes.arena._children[0].innerHTML), strip(nodes.arena._children[0].innerHTML));

// ---- X: eliminate, and stay eliminated ----------------------------------------------
const doomed = cards()[0];
key('x'); key('6'); key('x');
console.log('eliminated:', doomed, '| live now:', nodes.count.dataset.base);
check('pool shrank to 11', /11\/12 still in/.test(nodes.count.dataset.base), nodes.count.dataset.base);
check('eliminated leaves the live standings', ratingOf(doomed) === null, 'still ranked');
check('eliminated shown struck in the rail', standings().some(r => r.includes(doomed)), 'vanished entirely');
let reappeared = 0;
for (let r = 0; r < 25; r++) { if (cards().includes(doomed)) reappeared++; key('ArrowDown'); }
check('never drawn again over 25 rounds', reappeared === 0, reappeared+' reappearances');

// ---- undo restores an elimination ----------------------------------------------------
key('x'); key('6'); key('x');
const doomed2 = (lastPost && lastPost.body.eliminated || []).slice(-1)[0];
const liveAfterElim = nodes.count.dataset.base;
key('u');
console.log('after undo:', nodes.count.dataset.base, '(was', liveAfterElim + ')');
check('undo restores the pool', /11\/12 still in/.test(nodes.count.dataset.base), nodes.count.dataset.base);

// ---- submit contract ------------------------------------------------------------------
key('Enter');
const b = lastPost.body;
console.log('submit keys:', Object.keys(b).join(', '));
check('posts to /submit', lastPost.url === '/submit', lastPost.url);
check('eliminated[] carries the nuked voice', b.eliminated.includes(doomed), JSON.stringify(b.eliminated));
check('ranking EXCLUDES eliminated', !b.ranking.includes(doomed), 'eliminated voice still ranked');
check('more_audio[] populated', b.more_audio.length > 0, JSON.stringify(b.more_audio));
check('dispositions carry tags', Array.isArray(b.dispositions[0].tags), JSON.stringify(b.dispositions[0]));
check('every item still accounted for', b.dispositions.length === 12, b.dispositions.length);

console.log(fails ? `\n${fails} FAILURE(S)` : '\nall checks passed');
process.exit(fails ? 1 : 0);
