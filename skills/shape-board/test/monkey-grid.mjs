// monkey-grid.mjs — drive the REAL grid-board.html keydown handler with synthetic key events.
// Reads only what render() paints, same contract as monkey.mjs: no source shortcuts.
// Asserts the two things the board exists to guarantee:
//   - 1-5 picks that column AND advances the row
//   - an untouched row never rides out as a decision (unanswered[], and Enter arms first)
import { readFileSync } from 'node:fs';
const html = readFileSync('/Users/god/.claude/skills/shape-board/grid-board.html', 'utf8');
const script = html.split('<script>')[1].split('</script>')[0];

const payload = {
  docText: '',
  head: {
    title: 'Herdr closeout — close candidates',
    frontier: 'safest first',
    columns: [{ key:'close', label:'close' }, { key:'hold', label:'hold' }, { key:'never', label:'never' }],
    meta: [{ key:'who', label:'who' }, { key:'class', label:'class' }],
  },
  batch: [
    { label:'wA:p2', meta:{ who:'Kip',      class:'stale'     } },
    { label:'wD:p3', meta:{ who:'dotfiles', class:'completed' } },
    { label:'wC:p1', meta:{ who:'Patches',  class:'unsafe'    } },
    { label:'wG:p1', meta:{ who:'lia',      class:'waiting'   } },
  ],
};

function makeEl(){
  const el = { _children:[], _html:'', _text:'', className:'', hidden:true,
    get innerHTML(){return this._html;}, set innerHTML(v){this._html=v; if(v==='')this._children=[];},
    get textContent(){return this._text;}, set textContent(v){this._text=v;},
    get children(){return this._children;},
    appendChild(c){this._children.push(c);return c;}, scrollIntoView(){},
    classList:{add(){},remove(){}} };
  return el;
}
let keyHandler, lastSubmit=null, promptReturn=null;
const nodes = { title:makeEl(), frontier:makeEl(), doc:makeEl(), main:makeEl(),
                thead:makeEl(), rows:makeEl(), count:makeEl(), arm:makeEl(),
                pickhint:makeEl(), audiohint:makeEl() };
const document = {
  getElementById:id => (id in nodes ? nodes[id] : null),
  createElement:()=>makeEl(),
  addEventListener:(ev,fn)=>{ if(ev==='keydown') keyHandler=fn; },
  querySelector:sel => sel==='tr.focus' ? (nodes.rows._children.find(c=>/(^|\s)focus(\s|$)/.test(c.className)) || null) : null,
  querySelectorAll:()=>[],
  body:makeEl(),
};
const window = { prompt:()=>promptReturn };
const fetch = (url, opts) => { lastSubmit = JSON.parse(opts.body); return Promise.resolve({}); };

new Function('document','window','fetch','PAYLOAD_INJECT',
  script.replace('/*__SHAPE_BOARD_PAYLOAD__*/ null','PAYLOAD_INJECT')
)(document, window, fetch, payload);

// ---- what the human actually sees -------------------------------------------------
const strip = h => h.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
function screen(){
  const hdr = strip(nodes.thead.innerHTML);
  const rows = nodes.rows._children.map(c => {
    const focus = /(^|\s)focus(\s|$)/.test(c.className) ? '>' : ' ';
    // a chosen cell paints class "cell on"; recover which column index carries it
    const on = [...c.innerHTML.matchAll(/<span class="cell( on)?">(\d)<\/span>/g)]
                 .filter(m=>m[1]).map(m=>m[2]);
    return focus + ' ' + strip(c.innerHTML) + (on.length?'   <- picked col '+on.join(','):'');
  });
  return [hdr, ...rows, strip(nodes.count.innerHTML) + (nodes.arm.textContent?'  |  '+nodes.arm.textContent:'')].join('\n');
}
const key = k => keyHandler({ key:k, preventDefault(){} });

let fails = 0;
function check(name, cond, detail){
  console.log((cond?'  ok   ':'  FAIL ') + name + (cond?'':'  <-- '+detail));
  if(!cond) fails++;
}

console.log('=== initial ===');           console.log(screen());
check('4 rows painted', nodes.rows._children.length===4, nodes.rows._children.length);
check('nothing answered', /0<\/b> answered · 4 open/.test(nodes.count.innerHTML), nodes.count.innerHTML);
check('focus starts on row 0', nodes.rows._children[0].className.includes('focus'), nodes.rows._children[0].className);
check('meta columns render', strip(nodes.thead.innerHTML).includes('who') && screen().includes('Kip'), strip(nodes.thead.innerHTML));

console.log('\n=== press 1 (pick "close" on row 0) ===');
key('1'); console.log(screen());
check('row 0 picked col 1', /<span class="cell on">1<\/span>/.test(nodes.rows._children[0].innerHTML), nodes.rows._children[0].innerHTML);
check('ADVANCED to row 1', nodes.rows._children[1].className.includes('focus'), 'focus did not move');
check('1 answered', /1<\/b> answered · 3 open/.test(nodes.count.innerHTML), nodes.count.innerHTML);

console.log('\n=== press 3 (pick "never" on row 1) ===');
key('3'); console.log(screen());
check('row 1 picked col 3', /<span class="cell on">3<\/span>/.test(nodes.rows._children[1].innerHTML), nodes.rows._children[1].innerHTML);
check('advanced to row 2', nodes.rows._children[2].className.includes('focus'), 'focus did not move');

console.log('\n=== press 0 on row 2 (clear, must NOT advance) ===');
key('0');
check('row 2 still unanswered', !/cell on/.test(nodes.rows._children[2].innerHTML), nodes.rows._children[2].innerHTML);
check('0 did not advance', nodes.rows._children[2].className.includes('focus'), 'focus moved on clear');

console.log('\n=== press 4 (no 4th column — must be inert) ===');
key('4');
check('out-of-range key ignored', !/cell on/.test(nodes.rows._children[2].innerHTML), 'a nonexistent column got picked');
check('did not advance', nodes.rows._children[2].className.includes('focus'), 'focus moved on a dead key');

console.log('\n=== Enter with 2 rows still open (must ARM, not submit) ===');
key('Enter');
check('did NOT submit', lastSubmit===null, JSON.stringify(lastSubmit));
check('armed with open count', /still open/.test(nodes.arm.textContent), nodes.arm.textContent);
console.log('  footer: ' + nodes.arm.textContent);

console.log('\n=== any other key cancels the arm ===');
key('ArrowDown');
check('arm cleared', nodes.arm.textContent==='', nodes.arm.textContent);
key('Enter');   // re-arm
key('Enter');   // commit with rows still open
check('second Enter submitted', lastSubmit!==null, 'still null');
check('unanswered rows reported, not defaulted',
  Array.isArray(lastSubmit.unanswered) && lastSubmit.unanswered.length===2
  && lastSubmit.unanswered.includes('wC:p1') && lastSubmit.unanswered.includes('wG:p1'),
  JSON.stringify(lastSubmit.unanswered));
check('unanswered dispositions carry choice:null',
  lastSubmit.dispositions.filter(d=>d.choice===null).length===2,
  JSON.stringify(lastSubmit.dispositions.map(d=>d.choice)));
check('by_choice maps keys to labels',
  lastSubmit.by_choice.close[0]==='wA:p2' && lastSubmit.by_choice.never[0]==='wD:p3'
  && lastSubmit.by_choice.hold.length===0,
  JSON.stringify(lastSubmit.by_choice));
check('choice_label resolved', lastSubmit.dispositions[0].choice_label==='close', JSON.stringify(lastSubmit.dispositions[0]));

console.log('\n=== answer everything, Enter submits with no arm ===');
lastSubmit = null;
key('ArrowUp'); key('ArrowUp'); key('ArrowUp'); key('ArrowUp');   // back to top
key('1'); key('1'); key('2'); key('2');
check('all answered', /4<\/b> answered · 0 open/.test(nodes.count.innerHTML), nodes.count.innerHTML);
key('Enter');
check('submitted on FIRST Enter when nothing open', lastSubmit!==null, 'arm fired with nothing open');
check('no unanswered', lastSubmit && lastSubmit.unanswered.length===0, JSON.stringify(lastSubmit && lastSubmit.unanswered));

console.log('\n=== note + escalate ===');
lastSubmit = null; promptReturn = 'owns nine worktrees';
key('c'); key('e');
key('Enter');
check('note captured', lastSubmit.dispositions[3].note==='owns nine worktrees', JSON.stringify(lastSubmit.dispositions[3]));
check('escalate captured', lastSubmit.escalated.length===1, JSON.stringify(lastSubmit.escalated));

console.log('\n' + (fails? fails+' CHECK(S) FAILED' : 'all checks passed'));
process.exit(fails?1:0);
