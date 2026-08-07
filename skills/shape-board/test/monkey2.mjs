// monkey2.mjs — walk steps 5 (wrong thing), cold-Enter footgun, ? explain, out-of-range number.
import { readFileSync } from 'node:fs';
const html = readFileSync('/Users/god/.claude/skills/shape-board/board.html','utf8');
const script = html.split('<script>')[1].split('</script>')[0];
const payload = { docText:'x', head:{title:'T'}, batch:[
  { id:'r1', q:'Root with children?', choices:[{label:'A'},{label:'B'}] },
  { id:'r1a', parent:'r1', q:'child?', choices:[{label:'A'},{label:'B'}] },
  { id:'r2', q:'Leaf root?', choices:[{label:'A'},{label:'B'}] },
]};
function makeEl(){const el={_children:[],_html:'',className:'',get innerHTML(){return this._html;},set innerHTML(v){this._html=v;if(v==='')this._children=[];},get children(){return this._children;},get offsetWidth(){return 0;},appendChild(c){this._children.push(c);return c;},scrollIntoView(){},classList:{add(){},remove(){}}};return el;}
function boot(){
  const nodes={doc:makeEl(),cards:makeEl(),list:makeEl(),head:makeEl(),count:makeEl()};
  let keyHandler,lastSubmit;
  const document={getElementById:id=>(id in nodes?nodes[id]:null),createElement:()=>makeEl(),addEventListener:(e,f)=>{if(e==='keydown')keyHandler=f;},body:makeEl()};
  const window={prompt:()=>'my typed answer'};
  const fetch=(u,o)=>{lastSubmit=JSON.parse(o.body);return{then:cb=>(cb(),{catch(){}})};};
  new Function('document','window','fetch',script.replace('/*__SHAPE_BOARD_PAYLOAD__*/ null',JSON.stringify(payload)))(document,window,fetch);
  return {nodes,press:(k)=>keyHandler({key:k,preventDefault(){}}),get submit(){return lastSubmit;}};
}
const strip=s=>s.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
function show(app,tag){ if(app.submit){console.log(`\n=== ${tag} ===\n  [SUBMITTED ${app.submit.dispositions.length} cards] skips=${app.submit.dispositions.filter(d=>d.skip).length}`);return;} console.log(`\n=== ${tag} ===`); app.nodes.list.children.forEach(c=>console.log('  '+strip(c.innerHTML)+'   <'+(c.className.replace('card','').trim()||'·')+'>')); console.log('  FOOTER: '+strip(app.nodes.count.innerHTML)); }

// A) Cold board: user presses Enter first thing (habit)
let a=boot(); a.press('Enter'); show(a,'A) Enter on a COLD board (nothing answered)');

// B) Out-of-range number: only 2 choices, press 3, 4, 5
let b=boot(); b.press('3'); show(b,'B) press 3 (only 2 choices exist)');

// C) Unbound key
let c=boot(); c.press('z'); show(c,'C) press z (unbound)');

// D) ? explain, then try to undo it
let d=boot(); d.press('?'); show(d,"D) press ? (explain)"); d.press('?'); show(d,'D2) press ? again (undo?)');

// E) custom via c (prompt returns text)
let e=boot(); e.press('c'); show(e,'E) press c (custom prompt)');

// F) escalate then try to clear back to open
let f=boot(); f.press('e'); show(f,'F) press e (escalate)'); f.press('e'); show(f,'F2) press e again (undo?)');
