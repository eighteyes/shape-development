// monkey.mjs — drive the REAL board.html keydown handler with synthetic key events,
// print the user-visible "screen" (card text + footer) after each keystroke. No source shortcuts:
// I only read what render() paints.
import { readFileSync } from 'node:fs';
const html = readFileSync('/Users/god/.claude/skills/shape-board/board.html', 'utf8');
const script = html.split('<script>')[1].split('</script>')[0];

const payload = {
  docText: 'A demo shape doc.',
  head: { title: 'Decision-tree depth', frontier: 'prebaked 3-tier' },
  batch: [
    { id:'r1', q:'What kind of system is this?', choices:[{label:'Service'},{label:'Library'}] },
    { id:'r1a', parent:'r1', q:'How is it deployed?', choices:[{label:'Container'},{label:'Serverless'}] },
    { id:'r1a1', parent:'r1a', q:'Scaling trigger?', choices:[{label:'CPU'},{label:'Queue'}] },
    { id:'r1b', parent:'r1', q:'Data store?', choices:[{label:'Postgres'},{label:'None'}] },
    { id:'r2', q:'Who is the primary user?', choices:[{label:'Internal'},{label:'External'}] },
  ],
};

function makeEl(){
  const el = { _children:[], _html:'', className:'',
    get innerHTML(){return this._html;}, set innerHTML(v){this._html=v; if(v==='')this._children=[];},
    get children(){return this._children;}, get offsetWidth(){return 0;},
    appendChild(c){this._children.push(c);return c;}, scrollIntoView(){},
    classList:{add(){},remove(){}} };
  return el;
}
let nodes, keyHandler, lastSubmit, promptReturn=null;
nodes = { doc:makeEl(), cards:makeEl(), list:makeEl(), head:makeEl(), count:makeEl() };
const document = {
  getElementById:id=> (id in nodes?nodes[id]:null),
  createElement:()=>makeEl(),
  addEventListener:(ev,fn)=>{ if(ev==='keydown')keyHandler=fn; },
  body:makeEl(),
};
const window = { prompt:()=>promptReturn };
const fetch = (u,o)=>{ lastSubmit=JSON.parse(o.body); return {then:cb=>(cb(),{catch(){}})}; };
new Function('document','window','fetch', script.replace('/*__SHAPE_BOARD_PAYLOAD__*/ null', JSON.stringify(payload)))(document,window,fetch);

const strip = s => s.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
function screen(tag){
  if (lastSubmit){ console.log(`\n=== after ${tag} ===\n  [SUBMITTED] ${JSON.stringify(lastSubmit).slice(0,120)}...`); return; }
  const foot = strip(nodes.count.innerHTML);
  console.log(`\n=== after ${tag} ===`);
  nodes.list.children.forEach((c,i)=>{
    const cls = c.className.replace('card','').trim();
    console.log(`  ${strip(c.innerHTML)}    <${cls||'·'}>`);
  });
  console.log(`  FOOTER: ${foot}`);
}
function press(k, tag){ keyHandler({key:k, preventDefault(){}}); screen(tag||`'${k}'`); }

console.log('HEAD:', strip(nodes.head.innerHTML));
screen('open (cold)');

// STEP 2: follow the obvious path — answer Q1
press('1','answer Q1 = Service');
// STEP 3: toggle test — try to UNDO the answer / the mark
press('x','x (try to un-mark)');
press('x','x (re-mark)');
press('s','s skip Q1 (overwrite answer)');
press('s','s again (try to un-skip?)');
// try to get back to a blank/unanswered state — is there any key?
press('1','1 (re-answer after skip)');
// STEP 4: jumping — expand then navigate
press('Enter','Enter (run expand)');
press('Enter','Enter again immediately (footgun?)');
