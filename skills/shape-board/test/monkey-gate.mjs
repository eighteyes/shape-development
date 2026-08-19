// monkey-gate.mjs — drive the REAL gate-board.html keydown handler with synthetic key events.
// Reads only what render() paints. Asserts what the board exists to guarantee:
//   - a number PLAYS and TOGGLES that candidate; shift+number CROWNS it
//   - crowning implies passing, and un-passing a crowned candidate drops the crown
//   - only one crown per row
//   - a candidate index beyond the row's own clips is inert
//   - an untouched row never rides out as a verdict
import { readFileSync } from 'node:fs';
const html = readFileSync('/Users/god/.claude/skills/shape-board/gate-board.html', 'utf8');
const script = html.split('<script>')[1].split('</script>')[0];

const payload = {
  head: { title:'Gate', frontier:'toggle the human ones', meta:[{key:'n',label:'clips'}] },
  batch: [
    { label:'artistA', audio:['/a0.wav','/a1.wav','/a2.wav','/a3.wav','/a4.wav'], meta:{n:'5'} },
    { label:'artistB', audio:['/b0.wav','/b1.wav'], meta:{n:'2'} },
    { label:'artistC', audio:['/c0.wav','/c1.wav','/c2.wav'], meta:{n:'3'} },
  ],
};

function makeEl(){
  return { _children:[], _html:'', _text:'', className:'', hidden:true,
    get innerHTML(){return this._html;}, set innerHTML(v){this._html=v; if(v==='')this._children=[];},
    get textContent(){return this._text;}, set textContent(v){this._text=v;},
    appendChild(c){this._children.push(c);return c;}, scrollIntoView(){},
    classList:{add(){},remove(){}} };
}
let keyHandler, lastSubmit=null, prompts=[];
const nodes = { title:makeEl(), frontier:makeEl(), thead:makeEl(), rows:makeEl(),
                count:makeEl(), arm:makeEl() };
const document = {
  getElementById:id => (id in nodes ? nodes[id] : null),
  createElement:()=>makeEl(),
  addEventListener:(ev,fn)=>{ if(ev==='keydown') keyHandler=fn; },
  querySelector:sel => sel==='tr.focus'
    ? (nodes.rows._children.find(c=>/(^|\s)focus(\s|$)/.test(c.className)) || null) : null,
  querySelectorAll:()=>[],
  body:makeEl(),
};
const window = { prompt:()=>prompts.shift() };
const fetch = (url, opts) => { lastSubmit = JSON.parse(opts.body); return Promise.resolve({}); };

new Function('document','window','fetch','PAYLOAD_INJECT',
  script.replace('/*__SHAPE_BOARD_PAYLOAD__*/ null','PAYLOAD_INJECT')
)(document, window, fetch, payload);

const strip = h => h.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const rowHTML = i => nodes.rows._children[i].innerHTML;
const focused = i => nodes.rows._children[i].className.includes('focus');
function screen(){
  return nodes.rows._children.map(c =>
    (/(^|\s)focus(\s|$)/.test(c.className)?'> ':'  ') + strip(c.innerHTML)).join('\n');
}
const key = k => keyHandler({ key:k, shiftKey:false, preventDefault(){} });
const shiftKeyPress = n => keyHandler({ key:String(n), shiftKey:true, preventDefault(){} });
const goTo = i => { for(let n=0;n<20;n++) key('ArrowUp'); for(let n=0;n<i;n++) key('ArrowDown'); };
// counts how many cells in a row carry a class
const cells = (i, cls) => (rowHTML(i).match(new RegExp('class="cell [^"]*'+cls, 'g'))||[]).length;

let fails = 0;
function check(name, cond, detail){
  console.log((cond?'  ok   ':'  FAIL ') + name + (cond?'':'  <-- '+detail));
  if(!cond) fails++;
}

console.log('=== initial ==='); console.log(screen());
check('3 rows painted', nodes.rows._children.length===3, nodes.rows._children.length);
check('nothing answered', /0<\/b> answered · 3 open/.test(nodes.count.innerHTML), nodes.count.innerHTML);
check('header carries 5 candidate columns', (strip(nodes.thead.innerHTML).match(/\b[1-5]\b/g)||[]).length>=5, strip(nodes.thead.innerHTML));

console.log('\n=== 1 and 3 toggle two candidates on row 0 ===');
key('1'); key('3'); console.log(screen());
check('two passed on row 0', cells(0,'pass')===2, rowHTML(0));
check('no crown yet', cells(0,'crown')===0, rowHTML(0));
check('did not advance', focused(0), 'focus moved on a toggle');

console.log('\n=== Enter arms while rows are still open ===');
key('Enter');
check('armed, did not submit', lastSubmit===null && /still open/.test(nodes.arm.textContent), nodes.arm.textContent);
key('ArrowDown');
check('arm cleared on a move', nodes.arm.textContent==='', nodes.arm.textContent);
goTo(0);

console.log('\n=== shift+3 crowns candidate 3 ===');
shiftKeyPress(3); console.log(screen());
check('one crown', cells(0,'crown')===1, rowHTML(0));
check('crown shows a star', /★/.test(rowHTML(0)), strip(rowHTML(0)));
check('the other pass survives', cells(0,'pass')===1, rowHTML(0));

console.log('\n=== crowning a NOT-passed candidate also passes it ===');
shiftKeyPress(5);
check('crown moved to 5', cells(0,'crown')===1 && /★/.test(rowHTML(0)), rowHTML(0));
check('only one crown per row', cells(0,'crown')===1, rowHTML(0));
check('candidate 5 shows as crowned, not plain pass', /class="cell crown" data-row="0" data-j="4"/.test(rowHTML(0)), rowHTML(0));

console.log('\n=== un-toggling the crowned candidate drops the crown ===');
key('5');
check('crown gone', cells(0,'crown')===0, rowHTML(0));

console.log('\n=== a index beyond the row is inert (row 1 has 2 clips) ===');
goTo(1);
key('5');
check('row 1 untouched by 5', !answeredRow(1), strip(rowHTML(1)));
function answeredRow(i){ return cells(i,'pass')>0 || cells(i,'crown')>0; }
key('2');
check('row 1 candidate 2 passes', cells(1,'pass')===1, rowHTML(1));

console.log('\n=== a passes every candidate in the row ===');
goTo(2); key('a');
check('row 2 all three passed', cells(2,'pass')===3, rowHTML(2));
key('0');
check('0 clears the row', cells(2,'pass')===0 && cells(2,'crown')===0, rowHTML(2));

console.log('\n=== x marks unusable and advances ===');
goTo(2); key('x');
check('row 2 unusable', /unusable/.test(rowHTML(2)), strip(rowHTML(2)));

console.log('\n=== every row answered, so Enter submits at once ===');
goTo(0);
check('no rows open', /· 0 open/.test(nodes.count.innerHTML), nodes.count.innerHTML);
key('Enter');
check('submitted', lastSubmit!==null, 'no submit');
const d = lastSubmit.dispositions;
check('row 0 reports its passed indices', Array.isArray(d[0].passed_index), JSON.stringify(d[0]));
check('row 1 passed candidate 2 only', JSON.stringify(d[1].passed_index)==='[1]', JSON.stringify(d[1]));
check('row 2 unusable with nothing passed', d[2].unusable && d[2].passed===0, JSON.stringify(d[2]));
check('by_index groups by candidate slot', Array.isArray(lastSubmit.by_index['1']), JSON.stringify(lastSubmit.by_index));

console.log(fails ? '\n'+fails+' FAILED' : '\nall passed');
process.exit(fails ? 1 : 0);
