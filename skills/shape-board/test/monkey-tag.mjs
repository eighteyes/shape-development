// monkey-tag.mjs — drive the REAL tag-board.html keydown handler with synthetic key events.
// Reads only what render() paints, same contract as monkey-grid.mjs: no source shortcuts.
// Asserts what the board exists to guarantee:
//   - the leader opens a quasimode and a UNIQUE prefix resolves to exactly one tag
//   - an ambiguous prefix stays open instead of guessing
//   - a letter typed inside the quasimode never fires its board key
//   - tagging toggles and does NOT advance, so a second tag lands on the same row
//   - an untouched row never rides out as a decision
//   - a tag minted mid-pass is usable immediately and leaves in new_tags
import { readFileSync } from 'node:fs';
const html = readFileSync('/Users/god/.claude/skills/shape-board/tag-board.html', 'utf8');
const script = html.split('<script>')[1].split('</script>')[0];

const payload = {
  head: {
    title: 'Triage', frontier: 'tag to keep', leader: 't',
    tags: [
      { seq:'pacnw',  label:'pacnw'  },
      { seq:'panic',  label:'panic'  },   // shares "pa" with pacnw — ambiguity on purpose
      { seq:'kawaii', label:'kawaii' },
      { seq:'juno',   label:'juno'   },
      { seq:'latin',  label:'latin'  },
      { seq:'xenon',  label:'xenon'  },   // starts with the unusable key on purpose
    ],
    flags: [{ key:'k', label:'keep' }, { key:'h', label:'hotlist' }],
    meta: [{ key:'who', label:'who' }],
  },
  batch: [
    { label:'artistA', meta:{ who:'A' } },
    { label:'artistB', meta:{ who:'B' } },
    { label:'artistC', meta:{ who:'C' } },
    { label:'artistD', meta:{ who:'D' } },
  ],
};

function makeEl(){
  return { _children:[], _html:'', _text:'', className:'', hidden:true,
    get innerHTML(){return this._html;}, set innerHTML(v){this._html=v; if(v==='')this._children=[];},
    get textContent(){return this._text;}, set textContent(v){this._text=v;},
    get children(){return this._children;},
    appendChild(c){this._children.push(c);return c;}, scrollIntoView(){},
    classList:{add(){},remove(){}} };
}
let keyHandler, lastSubmit=null, lastCheckpoint=null, prompts=[];
const nodes = { title:makeEl(), frontier:makeEl(), main:makeEl(), legend:makeEl(),
                thead:makeEl(), rows:makeEl(), count:makeEl(), arm:makeEl(),
                pending:makeEl(), leaderhint:makeEl(), flaghint:makeEl() };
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
const fetch = (url, opts) => {
  const body = JSON.parse(opts.body);
  if (url === '/checkpoint') lastCheckpoint = body; else lastSubmit = body;
  return Promise.resolve({});
};

new Function('document','window','fetch','PAYLOAD_INJECT',
  script.replace('/*__SHAPE_BOARD_PAYLOAD__*/ null','PAYLOAD_INJECT')
)(document, window, fetch, payload);

const strip = h => h.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
function screen(){
  const rows = nodes.rows._children.map(c =>
    (/(^|\s)focus(\s|$)/.test(c.className) ? '> ' : '  ') + strip(c.innerHTML));
  return [strip(nodes.thead.innerHTML), ...rows,
          strip(nodes.count.innerHTML) + (nodes.pending.textContent?'  |  '+nodes.pending.textContent:'')
         ].join('\n');
}
const key = k => keyHandler({ key:k, preventDefault(){} });
// The shifted leader: tag without moving the cursor.
const stayTag = (...letters) => { key('T'); letters.forEach(key); };
// Navigate absolutely. Counting arrow presses from wherever the last block left
// the cursor makes every later assertion depend on the one before it.
const goTo = i => { for (let n=0;n<20;n++) key('ArrowUp'); for (let n=0;n<i;n++) key('ArrowDown'); };
const rowHTML = i => nodes.rows._children[i].innerHTML;
const focused = i => nodes.rows._children[i].className.includes('focus');

let fails = 0;
function check(name, cond, detail){
  console.log((cond?'  ok   ':'  FAIL ') + name + (cond?'':'  <-- '+detail));
  if(!cond) fails++;
}

console.log('=== initial ===');  console.log(screen());
check('4 rows painted', nodes.rows._children.length===4, nodes.rows._children.length);
check('nothing answered', /0<\/b> answered · 4 open/.test(nodes.count.innerHTML), nodes.count.innerHTML);
check('legend lists every tag', payload.head.tags.every(t=>nodes.legend.innerHTML.includes(t.label)), nodes.legend.innerHTML);
check('legend lists every flag', payload.head.flags.every(f=>nodes.legend.innerHTML.includes(f.label)), nodes.legend.innerHTML);

console.log('\n=== t then k (unique at one letter -> kawaii), and it ADVANCES ===');
key('t'); check('quasimode open', nodes.pending.textContent==='t…', nodes.pending.textContent);
key('k'); console.log(screen());
check('row 0 tagged kawaii', /chip">kawaii/.test(rowHTML(0)), strip(rowHTML(0)));
check('quasimode closed', nodes.pending.textContent==='', nodes.pending.textContent);
check('ADVANCED to row 1', focused(1), 'focus did not move on a tag');
check('1 answered', /1<\/b> answered · 3 open/.test(nodes.count.innerHTML), nodes.count.innerHTML);

console.log('\n=== shift-leader tags WITHOUT advancing ===');
goTo(1); stayTag('j');
check('row 1 tagged juno', /chip">juno/.test(rowHTML(1)), strip(rowHTML(1)));
check('cursor held on row 1', focused(1), 'focus moved under the shifted leader');
stayTag('l');
check('row 1 carries both tags', /chip">juno/.test(rowHTML(1)) && /chip">latin/.test(rowHTML(1)), strip(rowHTML(1)));
stayTag('j'); stayTag('l');
check('both removed again', !/chip">juno/.test(rowHTML(1)) && !/chip">latin/.test(rowHTML(1)), strip(rowHTML(1)));

console.log('\n=== shift-leader then p (ambiguous: pacnw vs panic) ===');
goTo(0); key('T'); key('p');
check('stays open on ambiguity', nodes.pending.textContent==='Tp…', nodes.pending.textContent);
check('nothing tagged yet', !/chip">pacnw/.test(rowHTML(0)) && !/chip">panic/.test(rowHTML(0)), strip(rowHTML(0)));
key('a');
check('still ambiguous at "pa"', nodes.pending.textContent==='Tpa…', nodes.pending.textContent);
key('c'); console.log(screen());
check('Tpac resolves to pacnw', /chip">pacnw/.test(rowHTML(0)), strip(rowHTML(0)));
check('c inside quasimode did not open a note', !/✎/.test(rowHTML(0)), strip(rowHTML(0)));
check('row 0 now carries two tags', /chip">kawaii/.test(rowHTML(0)) && /chip">pacnw/.test(rowHTML(0)), strip(rowHTML(0)));

console.log('\n=== Enter arms while a row is still open ===');
key('Enter');
check('armed, did not submit', lastSubmit===null && /still open/.test(nodes.arm.textContent), nodes.arm.textContent);
key('Escape');
check('arm cleared', nodes.arm.textContent==='', nodes.arm.textContent);

console.log('\n=== shift-leader then x (xenon; x must not mark unusable) ===');
goTo(0); key('T'); key('x'); console.log(screen());
check('tx tagged xenon', /chip">xenon/.test(rowHTML(0)), strip(rowHTML(0)));
check('row 0 not unusable', !/unusable/.test(rowHTML(0)), strip(rowHTML(0)));

console.log('\n=== t then z (no match — must clear, not hang) ===');
goTo(0); key('t'); key('z');
check('quasimode closed on miss', nodes.pending.textContent==='', nodes.pending.textContent);

console.log('\n=== toggle off: removing never advances ===');
goTo(0); key('t'); key('k');
check('kawaii removed', !/chip">kawaii/.test(rowHTML(0)), strip(rowHTML(0)));
check('removal held the cursor', focused(0), 'focus moved on a removal');

console.log('\n=== bare x on row 1 (unusable, advances) ===');
goTo(1);
key('x'); console.log(screen());
check('row 1 unusable', /unusable/.test(rowHTML(1)), strip(rowHTML(1)));
check('x advanced', focused(2), 'focus did not move');

console.log('\n=== flag keys are verdicts: h hotlists row 2 and advances ===');
goTo(2);
check('focus is row 2', focused(2), 'focus elsewhere');
key('h'); console.log(screen());
check('row 2 hotlisted', /flagchip">hotlist/.test(rowHTML(2)), strip(rowHTML(2)));
check('h advanced', focused(3), 'focus did not move');

console.log('\n=== a flag answers the row on its own ===');
check('a flag answers the row on its own', /flagchip">hotlist/.test(rowHTML(2)), strip(rowHTML(2)));

console.log('\n=== the same key clears it ===');
goTo(2); key('h');
check('row 2 cleared', !/flagchip/.test(rowHTML(2)), strip(rowHTML(2)));
check('clearing did not advance', focused(2), 'focus moved on a clear');
key('k');
check('k keeps row 2', /flagchip">keep/.test(rowHTML(2)), strip(rowHTML(2)));

console.log('\n=== a flag key inside the quasimode is a tag letter, not a verdict ===');
goTo(0);
stayTag('k');
check('T k tagged kawaii on row 0', /chip">kawaii/.test(rowHTML(0)), strip(rowHTML(0)));
check('row 0 has no keep flag', !/flagchip/.test(rowHTML(0)), strip(rowHTML(0)));
stayTag('k');

console.log('\n=== x clears a flag; a skipped row holds no verdict ===');
goTo(2);
check('back on row 2', focused(2), 'focus elsewhere');
key('x');
check('row 2 unusable', /unusable/.test(rowHTML(2)), strip(rowHTML(2)));
check('keep flag gone', !/flagchip/.test(rowHTML(2)), strip(rowHTML(2)));
goTo(2); key('x');
check('x toggled row 2 back off', !/unusable/.test(rowHTML(2)), strip(rowHTML(2)));
goTo(2); key('h');

console.log('\n=== N mints a tag and applies it to row 2 ===');
prompts = ['glaswegian', 'gl'];
goTo(3);
check('focus is row 3', focused(3), 'focus elsewhere');
key('N'); console.log(screen());
check('row 3 carries the minted tag', /chip">glaswegian/.test(rowHTML(3)), strip(rowHTML(3)));
check('legend shows it', nodes.legend.innerHTML.includes('glaswegian'), nodes.legend.innerHTML);
check('the mint CHECKPOINTED, so a closed tab keeps it',
      lastCheckpoint && lastCheckpoint.new_tags.some(t=>t.label==='glaswegian'),
      JSON.stringify(lastCheckpoint && lastCheckpoint.new_tags));
check('checkpoint is not a submit', lastSubmit===null, 'submitted early');

console.log('\n=== a colliding mint is refused, not silently written ===');
const tagsBefore = nodes.legend.innerHTML;
prompts = ['glamour', 'gl'];          // "gl" is the existing glaswegian key
key('N');
check('collision refused', !nodes.legend.innerHTML.includes('glamour'), nodes.legend.innerHTML);
prompts = ['glamour', 'gm'];          // disjoint from gl
key('N');
check('a disjoint key is accepted', nodes.legend.innerHTML.includes('glamour'), nodes.legend.innerHTML);

console.log('\n=== minted tag is reachable by key on row 0 ===');
goTo(0);
stayTag('g','l');
check('T g l tagged row 0', /chip">glaswegian/.test(rowHTML(0)), strip(rowHTML(0)));

console.log('\n=== nothing open, so Enter submits at once ===');
check('no rows open', /0 open/.test(nodes.count.innerHTML), nodes.count.innerHTML);
key('Enter');
check('submitted', lastSubmit!==null, 'no submit');
const d = lastSubmit.dispositions;
check('row 0 tags ride out', d[0].tags.includes('pacnw') && d[0].tags.includes('glaswegian'), JSON.stringify(d[0]));
check('row 1 is unusable with no tags', d[1].unusable && d[1].tags.length===0, JSON.stringify(d[1]));
check('row 2 rides out hotlisted', d[2].flag_label==='hotlist', JSON.stringify(d[2]));
check('by_flag groups the hotlist', (lastSubmit.by_flag.hotlist||[]).includes('artistC'), JSON.stringify(lastSubmit.by_flag));
check('unusable list holds row 1', lastSubmit.unusable.includes('artistB'), JSON.stringify(lastSubmit.unusable));
check('new_tags carries the mint', lastSubmit.new_tags.some(t=>t.label==='glaswegian' && t.seq==='gl'), JSON.stringify(lastSubmit.new_tags));
check('by_tag groups by label', (lastSubmit.by_tag.pacnw||[]).includes('artistA'), JSON.stringify(lastSubmit.by_tag));

console.log(fails ? '\n'+fails+' FAILED' : '\nall passed');
process.exit(fails ? 1 : 0);
