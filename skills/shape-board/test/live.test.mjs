// live.test.mjs — drive the real board-live.html script: the BOUNDED-FRONTIER model.
//   - FRONTIER = eligible (seed OR parent answered) AND not archived, sliced to CAP (default 10)
//   - RESERVE = generated children of an unanswered parent, held hidden until eligible
//   - run-ahead generation fires on answer + MOVE-OFF; the moved-off card FADES (→ archived) freeing a slot
//   - RECONCILE fires once the answered count crosses a full tree-WIDTH → POST /reconcile
//   - finish guard warns once while cards are open
// No browser.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url'; import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
const HERE=dirname(fileURLToPath(import.meta.url));
const html=readFileSync(join(HERE,'..','board-live.html'),'utf8');
const script=html.split('<script>')[1].split('</script>')[0];
const payload={docText:'',head:{title:'T'},batch:[
  {id:'s1',q:'System?',choices:[{label:'Service'},{label:'Library'}]},
  {id:'s2',q:'User?',choices:[{label:'Internal'},{label:'External'}]}]};
function makeEl(){const e={_c:[],_h:'',className:'',get innerHTML(){return this._h;},set innerHTML(v){this._h=v;if(v==='')this._c=[];},get children(){return this._c;},get offsetWidth(){return 0;},appendChild(c){this._c.push(c);return c;},scrollIntoView(){},classList:{add(){},remove(){}}};return e;}
let nodes, kh, posts, staged, pollFn;
function boot(){
  nodes={doc:makeEl(),cards:makeEl(),list:makeEl(),head:makeEl(),count:makeEl()};
  kh=null; posts=[]; staged={questions:[]}; pollFn=null;
  const document={getElementById:id=>(id in nodes?nodes[id]:null),createElement:()=>makeEl(),addEventListener:(e,f)=>{if(e==='keydown')kh=f;},body:makeEl()};
  const window={prompt:()=>null};
  const fetch=(url,opts)=>{
    if(url==='/poll') return Promise.resolve({json:()=>Promise.resolve(staged)});
    if(url==='/cost') return Promise.resolve({json:()=>Promise.resolve({calls:0,usd:0,tin:0,tout:0})});
    posts.push({url,body:opts&&opts.body?JSON.parse(opts.body):null});
    return Promise.resolve({json:()=>Promise.resolve({ok:true})});
  };
  const setInterval=(fn)=>{ pollFn=fn; return 0; };   // capture the poll fn instead of timing it
  new Function('document','window','fetch','setInterval',script.replace('/*__SHAPE_BOARD_PAYLOAD__*/ null',JSON.stringify(payload)))(document,window,fetch,setInterval);
}
const press=k=>kh({key:k,preventDefault(){}});
const flush=()=>new Promise(r=>setImmediate(r));   // drain the poll's fetch→json→ingest microtask chain
const foot=()=>nodes.count.innerHTML.replace(/<[^>]+>/g,'');
const cls=pos=>nodes.list.children[pos].className;
const htmlAt=pos=>nodes.list.children[pos].innerHTML;
const n=()=>nodes.list.children.length;
const flushes=()=>posts.filter(p=>p.url==='/flush');

// === generation is GATED until MIN_CTX(3) answered, then fires on move-off carrying the actual answer ===
function boot4(prompt){
  const p4={docText:'',head:{title:'T'},batch:[
    {id:'s1',q:'System?',choices:[{label:'Service'},{label:'Library'}]},
    {id:'s2',q:'User?',choices:[{label:'Internal'},{label:'External'}]},
    {id:'s3',q:'Scale?',choices:[{label:'Small'},{label:'Large'}]},
    {id:'s4',q:'Budget?',choices:[{label:'Low'},{label:'High'}]}]};
  nodes={doc:makeEl(),cards:makeEl(),list:makeEl(),head:makeEl(),count:makeEl()};
  kh=null; posts=[]; staged={questions:[]}; pollFn=null;
  const document={getElementById:id=>(id in nodes?nodes[id]:null),createElement:()=>makeEl(),addEventListener:(e,f)=>{if(e==='keydown')kh=f;},body:makeEl()};
  const window={prompt:prompt||(()=>null)};
  const fetch=(url,opts)=>{ if(url==='/poll') return Promise.resolve({json:()=>Promise.resolve(staged)});
    if(url==='/cost') return Promise.resolve({json:()=>Promise.resolve({calls:0,usd:0,tin:0,tout:0})});
    posts.push({url,body:opts&&opts.body?JSON.parse(opts.body):null}); return Promise.resolve({json:()=>Promise.resolve({ok:true})}); };
  const setInterval=(fn)=>{ pollFn=fn; return 0; };
  new Function('document','window','fetch','setInterval',script.replace('/*__SHAPE_BOARD_PAYLOAD__*/ null',JSON.stringify(p4)))(document,window,fetch,setInterval);
}
boot4();
assert.equal(n(),4,'4 seeds render');
press('1'); press('ArrowDown'); assert.equal(flushes().length,0,'answered=1 < MIN_CTX → generation held (no depth-2 until the frame is set)');
press('1'); press('ArrowDown'); assert.equal(flushes().length,0,'answered=2 < MIN_CTX → still held');
press('1'); press('ArrowDown');                 // answered=3 → gate opens; every moved-off resolved card fires
assert.ok(flushes().length>=1,'reaching MIN_CTX opens the gate and generation fires');
const s1flush=flushes().find(f=>f.body.extended[0].id==='s1');
assert.ok(s1flush,'s1 generates once the gate opens');
assert.equal(s1flush.body.extended[0].answer,'Service','generation carries the ACTUAL answer, so the next layer is parent-influenced');

// === veto: v prunes the question AND sends its reason to future generation as negative steering ===
boot4(()=>'too generic');                        // window.prompt returns the veto reason
press('v');                                      // veto s1 (focused)
assert.equal(n(),3,'a vetoed question leaves the list (pruned)');
press('1'); press('ArrowDown'); press('1'); press('ArrowDown'); press('1'); press('ArrowDown');   // answer 3 → open the gate
const vf=flushes()[0];
assert.ok(vf && Array.isArray(vf.body.vetoes) && vf.body.vetoes.some(v=>/too generic/.test(v)),'the veto reason is sent to generation as negative steering');

// === promotion: hidden child appears once its parent is answered =============================
boot();
press('1');                                     // answer s1 = Service (s1 now resolved)
staged={questions:[{id:'s1_c0',parent:'s1',q:'Deeper on the service?',choices:[{label:'A'},{label:'B'}]}]};
pollFn(); await flush();                         // child of s1 arrives
assert.equal(n(),3,'child of an ANSWERED parent promotes into view');
assert.match(htmlAt(n()-1),/Deeper on the service/,'promoted child appends at the END of the queue');
assert.match(htmlAt(n()-1),/↳/,'child carries a lineage breadcrumb back to its parent');
assert.match(htmlAt(n()-1),/→ Service/,'breadcrumb shows the parent ANSWER for context');

// === reserve: child of an UNANSWERED parent stays hidden =====================================
boot();
staged={questions:[{id:'s2_c0',parent:'s2',q:'Deeper on the user?',choices:[{label:'A'},{label:'B'}]}]};
pollFn(); await flush();                         // s2 not answered yet
assert.equal(n(),2,'child of an unanswered parent stays HIDDEN in the reserve');
assert.match(foot(),/reserve/,'footer shows the hidden reserve count');
press('ArrowDown'); press('1');                 // answer s2
assert.equal(n(),3,'the reserved child promotes the instant its parent is answered');

// === dedup: rephrased duplicate threads collapse ============================================
boot();
press('1');                                     // answer s1 so children promote on arrival
staged={questions:[
  {id:'d1',parent:'s1',q:'Deployment target?',choices:[{label:'x'},{label:'y'}]},
  {id:'d2',parent:'s1',q:'The deployment target?',choices:[{label:'x'},{label:'y'}]}]};  // rephrase → same normalized text
pollFn(); await flush();
const deploys=[...Array(n()).keys()].filter(p=>/deployment target/i.test(htmlAt(p))).length;
assert.equal(deploys,1,'a rephrased duplicate question is collapsed to one');
assert.equal(n(),3,'only the non-duplicate child was added (s1,s2,d1)');

// === the whole eligible list renders (the .cards pane windows it via SCROLL, not slicing) ======
{
  const big={docText:'',head:{title:'T'},batch:Array.from({length:14},(_,i)=>(
    {id:'b'+i,q:'Q'+i+'?',choices:[{label:'A'},{label:'B'}]}))};
  nodes={doc:makeEl(),cards:makeEl(),list:makeEl(),head:makeEl(),count:makeEl()};
  kh=null; posts=[]; staged={questions:[]}; pollFn=null;
  const document={getElementById:id=>(id in nodes?nodes[id]:null),createElement:()=>makeEl(),addEventListener:(e,f)=>{if(e==='keydown')kh=f;},body:makeEl()};
  const window={prompt:()=>null};
  const fetch=(url,opts)=>{ if(url==='/poll') return Promise.resolve({json:()=>Promise.resolve(staged)});
    if(url==='/cost') return Promise.resolve({json:()=>Promise.resolve({calls:0,usd:0,tin:0,tout:0})});
    posts.push({url,body:opts&&opts.body?JSON.parse(opts.body):null}); return Promise.resolve({json:()=>Promise.resolve({ok:true})}); };
  const setInterval=(fn)=>{ pollFn=fn; return 0; };
  new Function('document','window','fetch','setInterval',script.replace('/*__SHAPE_BOARD_PAYLOAD__*/ null',JSON.stringify(big)))(document,window,fetch,setInterval);
  assert.equal(n(),14,'all 14 eligible seeds render into the scrollable list (no slice)');
  assert.doesNotMatch(foot(),/reserve/,'all seeds are in the list — nothing held back in reserve');
}

// === scroll out + retrieve: answering keeps the card in the list; ↑ scrolls back to it ==========
{
  const big={docText:'',head:{title:'T'},batch:Array.from({length:15},(_,i)=>(
    {id:'p'+i,q:'Q'+i+'?',choices:[{label:'A'},{label:'B'}]}))};
  nodes={doc:makeEl(),cards:makeEl(),list:makeEl(),head:makeEl(),count:makeEl()};
  kh=null; posts=[]; staged={questions:[]}; pollFn=null;
  const document={getElementById:id=>(id in nodes?nodes[id]:null),createElement:()=>makeEl(),addEventListener:(e,f)=>{if(e==='keydown')kh=f;},body:makeEl()};
  const window={prompt:()=>null};
  const fetch=(url,opts)=>{ if(url==='/poll') return Promise.resolve({json:()=>Promise.resolve(staged)});
    if(url==='/cost') return Promise.resolve({json:()=>Promise.resolve({calls:0,usd:0,tin:0,tout:0})});
    posts.push({url,body:opts&&opts.body?JSON.parse(opts.body):null}); return Promise.resolve({json:()=>Promise.resolve({ok:true})}); };
  const setInterval=(fn)=>{ pollFn=fn; return 0; };
  new Function('document','window','fetch','setInterval',script.replace('/*__SHAPE_BOARD_PAYLOAD__*/ null',JSON.stringify(big)))(document,window,fetch,setInterval);
  assert.equal(n(),15,'all 15 seeds render into the scrollable list');
  press('1'); press('ArrowDown');                 // answer the top card, move focus down
  assert.equal(n(),15,'answering does NOT remove the card — it stays in the list (nothing pops or fades)');
  assert.match(cls(0),/answered/,'the answered card is still present, collapsed, ready to scroll back to');
  assert.doesNotMatch(cls(0),/faded/,'no fade/pop — it scrolls out via the pane');
  press('ArrowUp');                               // retrieve: scroll back up to the earlier card
  assert.match(cls(0),/focus/,'↑ re-focuses the earlier answered card — retrievable, re-expands its choices');
}

// === reconcile: crossing a full WIDTH of answers fires POST /reconcile ========================
boot();                                           // 2 seeds → WIDTH defaults to 2
press('1'); press('ArrowDown');                   // answer + leave s1  (answered=1)
press('1');                                       // answer s2          (answered=2 == WIDTH)
assert.ok(posts.find(p=>p.url==='/reconcile'),'answered count crossing WIDTH fires a reconcile pass');

// === finish guard: warns once while cards are open ===========================================
boot();
press('Enter');                                 // cards still open → arm, do not finish
assert.ok(!posts.find(p=>p.url==='/finish'),'Enter holds while questions are open');
assert.match(foot(),/again to finish/,'footer warns that cards are still open');
press('Enter');                                 // second Enter finishes anyway
assert.ok(posts.find(p=>p.url==='/finish'),'second Enter finishes');

console.log('ok — live board: run-ahead gen, move-off collapse, hidden reserve, promote-on-answer, finish guard');
