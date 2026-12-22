/** The editor as the page shows it: its markup, its look and the script that drives it. The decisions it makes live in editor.ts. */
import { CARDS, PROPERTY_NAMES, buildOp, findDeclaration, fixesFor, guideFor, highlightHtml, missingFrom, offersFor, slugify, suggest } from './editor.js';

export function editorHtml(): string {
  return `<div id="ed" class="ed">
<div class="edbar">
<details id="ed-more" class="menu"><summary>+ Add</summary><div class="pop" role="group" aria-label="Add or change something"><p class="sec">In this diagram</p><div id="ed-buttons" role="group" aria-label="Add to this diagram"></div><p class="sec">Anything else</p><div id="ed-more-list" role="group" aria-label="More things to add or change"></div></div></details>
<label class="inline" id="ed-file-label"><span class="sr">File</span><select id="ed-file" aria-label="File to edit"></select></label>
<span class="grow"></span>
<button type="button" id="ed-undo" title="Undo (Ctrl+Z)" aria-label="Undo">Undo</button><button type="button" id="ed-redo" title="Redo (Ctrl+Shift+Z)" aria-label="Redo">Redo</button>
<button type="button" id="ed-save" class="primary" title="Write the text to your files (Ctrl+S)" disabled>Save to files</button><button type="button" id="ed-discard" disabled>Discard</button>
<details id="ed-opts" class="menu"><summary aria-label="Options" title="Options">&#8943;</summary><div class="pop right" role="group" aria-label="Options"><label class="inline"><input type="checkbox" id="ed-auto"> Autosave</label><button type="button" id="ed-full" aria-pressed="false" title="Use the whole window for the text">Full screen</button></div></details></div>
<div id="ed-empty" class="note2" hidden></div>
<p class="stateline"><span id="ed-state" class="state" role="status">Loading the text…</span> <button type="button" id="ed-first" hidden>Show the first problem</button></p>
<div id="ed-note" class="note2" role="status" hidden></div>
<p id="ed-guide" class="guide" role="status" aria-live="off"></p>
<div id="ed-wrap" class="wrap"><pre id="ed-hl" aria-hidden="true"></pre><textarea id="src" aria-label="Workspace text" spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="ed-sugg" aria-describedby="ed-guide"></textarea>
<ul id="ed-sugg" role="listbox" aria-label="Suggestions" hidden></ul></div>
<div class="probs"><h3 id="ed-problems-title">Problems</h3><p id="ed-alert" role="alert" class="sr"></p><ul id="ed-problems" aria-labelledby="ed-problems-title"></ul><details id="ed-notes"><summary id="ed-notes-title">Suggestions</summary><ul id="ed-notes-list"></ul></details></div>
<p class="hint">Type here to change the diagram. The picture follows when the text makes sense. <strong>Tab</strong> accepts a suggestion, <strong>Esc</strong> dismisses it, <strong>Ctrl+S</strong> saves.</p>
<details class="cheat"><summary>Cheat sheet</summary><pre>person user "User"
system shop "Online shop" {
  container web "Web app"
  datastore db "Orders"
}
user -> shop.web "browses"
shop.web ~> shop.db "writes orders"</pre><p class="hint">A name in quotes is what the box says. <code>-&gt;</code> draws a line; <code>~&gt;</code> draws one for messages. Facts such as <code>owner</code> or <code>technology</code> go inside the braces.</p></details>
<dialog id="card" aria-labelledby="card-title"><form method="dialog" id="card-form"><h3 id="card-title"></h3><p id="card-intro" class="hint"></p><div id="card-fields"></div>
<div id="card-write" class="write" aria-live="polite"></div><p id="card-error" class="cerr" role="alert"></p>
<div class="row"><button type="submit" id="card-add" class="primary"></button> <button type="button" id="card-more" hidden>Add and add another</button> <button type="button" id="card-cancel">Cancel</button></div></form></dialog>
<datalist id="dl-elements"></datalist><datalist id="dl-scopes"></datalist><datalist id="dl-flows"></datalist><datalist id="dl-kinds"></datalist><datalist id="dl-props"></datalist><datalist id="dl-types"></datalist>
</div>`;
}

export const EDITOR_CSS = `
:root{--tk:#7a2e9c;--ts:#1a6e35;--ta:#b3261e;--tp:#1d5fa8;--tn:#8b5a00;--tc:#6b7178;--ti:inherit}
:root[data-theme=dark]{--tk:#d6a5f2;--ts:#7fd49a;--ta:#ff9a90;--tp:#8cc2ff;--tn:#e8c06a;--tc:#9aa3aa}
#inspector.wide{width:clamp(380px,46vw,720px)}
.ed{display:flex;flex-direction:column;gap:8px}
.edbar,.edact{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.grow{flex:1}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.menu{position:relative}
.menu summary{cursor:pointer;padding:5px 11px;border:1px solid var(--muted);border-radius:6px;list-style:none;min-height:30px;box-sizing:border-box;display:inline-flex;align-items:center;background:var(--box)}
#ed-more summary{font-weight:700;border-color:var(--ink)}
.menu summary::-webkit-details-marker{display:none}
.menu[open] summary{background:var(--ink);color:var(--paper)}
.pop{position:absolute;z-index:6;top:calc(100% + 4px);left:0;min-width:240px;max-width:min(92vw,360px);max-height:min(70vh,520px);overflow:auto;padding:8px;background:var(--box);color:var(--ink);border:1px solid var(--muted);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.25);display:flex;flex-direction:column;gap:2px}
.pop.right{left:auto;right:0;min-width:180px}
.pop .sec{margin:6px 6px 2px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}.pop .sec:first-child{margin-top:0}
#ed-buttons,#ed-more-list{display:flex;flex-direction:column;gap:1px}
.pop button{text-align:left;border:0;background:transparent;color:var(--ink);border-radius:5px;padding:6px 8px;cursor:pointer;min-height:30px}
.pop button:hover,.pop button:focus-visible{background:var(--external)}
.primary{background:var(--accent);color:var(--paper);border:1px solid var(--accent);border-radius:6px;padding:5px 11px;cursor:pointer}
.primary:disabled,.ed button:disabled{opacity:.45;cursor:default}
#inspector .ed label.inline{display:inline-flex;flex-direction:row;gap:5px;align-items:center;margin:0;width:auto}
#inspector .ed select{max-width:220px}
.state{margin:0;font-weight:700}.state.dirty{color:var(--warn)}.state.bad{color:var(--bad)}
.note2{padding:8px 10px;border:1px solid var(--warn);background:var(--box);border-radius:6px}
.guide{margin:0;color:var(--muted);min-height:1.4em}
.wrap{position:relative;border:1px solid var(--muted);border-radius:6px;background:var(--box);height:clamp(240px,calc(100vh - 360px),720px);overflow:hidden}
#inspector.full{position:fixed;inset:0;width:auto;z-index:50;background:var(--paper)}#inspector.full .wrap{height:calc(100vh - 300px)}
.stateline{margin:0;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.stateline button{border:1px solid var(--accent);background:transparent;color:var(--ink);border-radius:6px;cursor:pointer;padding:2px 8px}
#ed-notes{margin-top:6px}#ed-notes summary{cursor:pointer;color:var(--muted)}#ed-notes-list{list-style:none;margin:4px 0 0;padding:0;display:flex;flex-direction:column;gap:4px}#ed-notes-list li{border-left:4px solid var(--warn);padding:3px 8px;background:var(--box);border-radius:0 6px 6px 0;font-size:12px}
#ed-hl,#src{position:absolute;inset:0;margin:0;padding:8px 10px 8px 26px;font:13px/20px ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre;overflow:auto;border:0;tab-size:2;letter-spacing:0;box-sizing:border-box}
#inspector #ed-hl{white-space:pre;word-break:normal;font:13px/20px ui-monospace,SFMono-Regular,Menlo,monospace;padding:8px 10px 8px 26px;max-height:none;pointer-events:none;overflow:hidden;color:var(--ink);width:100%;height:100%;max-height:none;background:transparent;border:0;border-radius:0}
#src{background:transparent;color:transparent;caret-color:var(--ink);resize:none;outline:none}
#src::selection{background:rgba(120,160,255,.35);color:transparent}
.wrap:focus-within{outline:2px solid var(--accent)}
#ed-hl .ln{display:block;min-height:20px;margin:0 -10px 0 -26px;padding:0 10px 0 26px}
#ed-hl .ln{position:relative}
#ed-hl .ln.err{background:rgba(179,38,30,.12);box-shadow:inset 3px 0 var(--bad)}
#ed-hl .ln.warn{box-shadow:inset 3px 0 var(--warn)}
#ed-hl .ln.err::before,#ed-hl .ln.warn::before{position:absolute;left:9px;top:0;font-size:10px;line-height:20px;font-weight:700}
#ed-hl .ln.err::before{content:'!';color:var(--bad)}#ed-hl .ln.warn::before{content:'i';color:var(--warn)}
#ed-hl .sq{text-decoration:underline wavy var(--bad);text-underline-offset:3px}
#ed-hl .ln.sel{background:rgba(139,105,21,.2)}
#ed-hl .ln.new{background:rgba(46,125,79,.22)}
#ed-hl .tk{color:var(--tk);font-weight:700}#ed-hl .ts{color:var(--ts)}#ed-hl .ta{color:var(--ta);font-weight:700}#ed-hl .tp{color:var(--tp)}#ed-hl .tn{color:var(--tn)}#ed-hl .tc{color:var(--tc);font-style:italic}
#ed-sugg{position:absolute;z-index:5;list-style:none;margin:0;padding:2px;background:var(--paper);color:var(--ink);border:1px solid var(--muted);border-radius:6px;box-shadow:0 6px 18px rgba(0,0,0,.3);max-height:180px;overflow:auto}
#ed-sugg li{padding:3px 8px;cursor:pointer;display:flex;gap:10px;justify-content:space-between}
#ed-sugg li[aria-selected=true]{background:var(--accent);color:var(--paper)}
#ed-sugg small{opacity:.75}
.probs h3{margin:6px 0 4px;font-size:13px}
#ed-problems{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:5px}
#ed-problems li{border-left:4px solid var(--warn);padding:4px 8px;background:var(--box);border-radius:0 6px 6px 0}
#ed-problems li.error{border-left-color:var(--bad)}
#ed-problems .jump{background:none;border:0;color:inherit;text-align:left;cursor:pointer;padding:0;text-decoration:underline}
#ed-problems .fix{margin-left:6px;border:1px solid var(--accent);background:transparent;color:var(--ink);border-radius:6px;cursor:pointer;padding:2px 8px}
#ed-problems .rel{display:block;color:var(--muted);font-size:12px}
.sr{position:absolute;left:-9999px}
.cheat summary{cursor:pointer}.cheat pre{background:var(--box);padding:8px;border-radius:6px;overflow:auto}
#card{max-width:min(520px,94vw);border:1px solid var(--muted);border-radius:10px;background:var(--paper);color:var(--ink);padding:16px}
#card::backdrop{background:rgba(0,0,0,.45)}
#card label{display:flex;flex-direction:column;gap:3px;margin:8px 0;font-size:13px}
#card label.check{flex-direction:row;align-items:center;gap:6px}
#card input[type=text],#card select{padding:6px 8px;border:1px solid var(--muted);border-radius:6px;background:var(--box);color:var(--ink);font:inherit}
#card .write{background:var(--box);border-left:4px solid var(--ok);padding:6px 10px;margin:10px 0;font:12px/18px ui-monospace,Menlo,monospace;white-space:pre-wrap;min-height:20px}
#card .write b{font:inherit;display:block;color:var(--muted);font-family:inherit;margin-bottom:2px}
#card .cerr{color:var(--bad);margin:4px 0;min-height:1.2em}
@media (forced-colors:active){#ed-hl .ln.err{outline:2px solid CanvasText}#ed-hl .ln.sel{outline:1px dashed CanvasText}}
@media (prefers-reduced-motion:no-preference){#ed-hl .ln.new{transition:background .6s}}
header>[role=tablist].fade{-webkit-mask-image:linear-gradient(to right,#000 calc(100% - 36px),transparent);mask-image:linear-gradient(to right,#000 calc(100% - 36px),transparent)}
@media (max-width:900px){#inspector.wide{width:100%}.wrap{height:44vh}}
`;

/** The script of the editor. It runs inside the page script, so $, api, toast, store, persist and choose are there for it. */
export const EDITOR_JS = `
/* The text editor: the real way to change the diagram. */
const DATA=parse(($('topo-data')||{}).textContent||'null',null)||{views:[],elements:[],kinds:[],drafts:[],kept:false};
const CARDS=${JSON.stringify(CARDS)};
const PROPS=${JSON.stringify(PROPERTY_NAMES)};
const highlight=${highlightHtml.toString()};
const offersFor=${offersFor.toString()};
const buildOp=${buildOp.toString()};
const missingFrom=${missingFrom.toString()};
const slugify=${slugify.toString()};
const fixesFor=${fixesFor.toString()};
const guideFor=${guideFor.toString()};
const suggest=${suggest.toString()};
const findDeclaration=${findDeclaration.toString()};
const NL=String.fromCharCode(10);
const keep={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}},del(k){try{localStorage.removeItem(k)}catch{}}};
const ta=$('src'),hl=$('ed-hl');
const E={edits:0,files:[],file:null,saved:'',dirty:false,problems:[],marks:{},sel:0,fresh:[],hist:[],at:-1,typing:0,sending:0,drawn:null,held:false,sugg:null,pick:0,autoTimer:0,histTimer:0};
const names=()=>DATA.elements.map((e)=>e.path);
const owners=()=>DATA.elements.filter((e)=>e.kind==='team'||e.kind==='pod').map((e)=>e.path);
const sayState=(t,cls)=>{const s=$('ed-state');s.textContent=t;s.className='state'+(cls?' '+cls:'')};
function paint(){const m={...E.marks};for(const p of E.problems)if(p.file===E.file&&(!m[p.line]||p.severity==='error'))m[p.line]=p.severity==='error'?'err':'warn';
  if(E.sel)m[E.sel]=m[E.sel]||'sel';for(const l of E.fresh)m[l]='new';
  const sq={},ls=ta.value.split(NL);
  for(const p of E.problems)if(p.file===E.file&&p.severity==='error'){const to=p.endLine&&p.endLine!==p.line?(ls[p.line-1]||'').length:p.endColumn-1;(sq[p.line]=sq[p.line]||[]).push([p.column-1,Math.max(to,p.column)])}
  hl.innerHTML=highlight(ta.value,DATA.kinds,m,sq,isData());hl.scrollTop=ta.scrollTop;hl.scrollLeft=ta.scrollLeft;guide()}
const lineAt=(pos)=>ta.value.slice(0,pos).split(NL).length;
const offsetOf=(line,col)=>{const ls=ta.value.split(NL);let o=0;for(let i=0;i<line-1&&i<ls.length;i++)o+=ls[i].length+1;return o+col};
function goto(line,col,focus){const o=offsetOf(line,col||0);if(focus!==false)ta.focus();ta.setSelectionRange(o,o);ta.scrollTop=Math.max(0,(line-4)*20);hl.scrollTop=ta.scrollTop;guide()}
const isData=()=>!!E.file&&E.file.endsWith('.json');
function guide(){if(isData()){$('ed-guide').textContent='This file keeps where boxes sit (x, y), how big they are (w, h) and how lines bend. Change a number and the picture follows. Delete an entry to put that box back where the layout would put it.';return}const s=ta.selectionStart,line=ta.value.slice(ta.value.lastIndexOf(NL,s-1)+1,s);
  /* A line with a mark in the margin says what the mark is, ahead of the help for what to type next. */
  const row=ta.value.slice(0,s).split(NL).length,note=E.problems.find((p)=>p.file===E.file&&p.line===row&&p.severity!=='info');
  $('ed-guide').textContent=(note?(note.severity==='error'?'Problem: ':'Note: ')+note.message.replace(/\.$/,'')+'. ':'')+guideFor(line,DATA.kinds)}
function status(){const errs=E.problems.filter((p)=>p.severity==='error').length,notes=E.problems.length-errs;
  const save=$('ed-save'),discard=$('ed-discard');save.disabled=!E.dirty||errs>0;discard.disabled=!E.dirty;$('ed-first').hidden=!errs;
  if(E.sending||E.typing)sayState('Checking…',E.dirty?'dirty':'');
  else if(errs)sayState((E.dirty?'Unsaved changes. ':'')+errs+' problem'+(errs===1?'':'s')+' to fix. The picture shows the last text that worked.','bad');
  else if(E.dirty)sayState('Unsaved changes'+(E.edits?' ('+E.edits+' edit'+(E.edits===1?'':'s')+')':'')+'. The picture shows them; Save writes them to your files.','dirty');
  else sayState('All changes saved.'+(notes?' '+notes+' note'+(notes===1?'':'s')+' below.':''));
  document.title=(E.dirty?'• ':'')+document.title.replace(/^• /,'')}
function problemItem(p){const li=document.createElement('li');li.className=p.severity;
  const b=document.createElement('button');b.type='button';b.className='jump';b.textContent=(p.severity==='error'?'Problem':'Note')+' on line '+p.line+', column '+p.column+': '+p.message;
  b.onclick=()=>{if(p.file!==E.file)selectFile(p.file);goto(p.line,p.column-1)};li.append(b);
  const lineText=ta.value.split(NL)[p.line-1]||'';
  for(const f of fixesFor(p,lineText,names().map((n)=>n.split('.').at(-1)))){const x=document.createElement('button');x.type='button';x.className='fix';x.textContent=f.label;x.onclick=()=>applyFix(f);li.append(x)}
  for(const r of p.related||[]){const sp=document.createElement('span');sp.className='rel';sp.textContent='See also line '+r.line+': '+r.message;li.append(sp)}
  return li}
function problemsList(){const ul=$('ed-problems'),nl=$('ed-notes-list');ul.replaceChildren();nl.replaceChildren();
  const all=E.problems.filter((p)=>p.severity!=='info').sort((a,b)=>a.line-b.line);
  const errs=all.filter((p)=>p.severity==='error'),notes=all.filter((p)=>p.severity!=='error');
  if(!errs.length){const li=document.createElement('li');li.textContent='No problems.';ul.append(li)}
  for(const p of errs)ul.append(problemItem(p));
  for(const p of notes)nl.append(problemItem(p));
  $('ed-notes').hidden=!notes.length;$('ed-notes-title').textContent='Suggestions ('+notes.length+')';
  const first=errs[0];const al=$('ed-alert');const msg=first?'Problem on line '+first.line+': '+first.message:'';if(al.textContent!==msg)al.textContent=msg;
  $('ed-first').onclick=()=>{if(first){if(first.file!==E.file)selectFile(first.file);goto(first.line,first.column-1)}}}
function applyFix(f){const ls=ta.value.split(NL);const l=ls[f.line-1];if(l===undefined)return;ls[f.line-1]=l.slice(0,f.from)+f.with+l.slice(f.to);setText(ls.join(NL),{line:f.line,caret:offsetOf(f.line,f.from+f.with.length),label:f.label});toast('Fixed. Undo puts it back.')}
/* One history for typing, cards and one-click fixes. */
function commit(label){clearTimeout(E.histTimer);const top=E.hist[E.at];if(top&&top.file===E.file&&top.text===ta.value)return;
  E.hist=E.hist.slice(0,E.at+1);E.hist.push({file:E.file,text:ta.value,caret:ta.selectionStart,label:typeof label==='string'?label:'typing'});E.edits++;if(E.hist.length>200)E.hist.shift();E.at=E.hist.length-1;undoLabels()}
function undoLabels(){const u=E.hist[E.at],r=E.hist[E.at+1];
  $('ed-undo').setAttribute('aria-label',E.at>0&&u?'Undo '+u.label:'Undo last save');$('ed-undo').title=E.at>0?'Takes back: '+(u?u.label:'')+' (Ctrl+Z)':'Takes back the last save in your files (Ctrl+Z)';
  $('ed-redo').setAttribute('aria-label',r?'Redo '+r.label:'Redo');$('ed-redo').title=r?'Puts back: '+r.label+' (Ctrl+Shift+Z)':'Redo (Ctrl+Shift+Z)'}
function setText(text,opt){commit();ta.value=text;if(opt&&opt.caret!==undefined)ta.setSelectionRange(opt.caret,opt.caret);E.fresh=opt&&opt.fresh||[];commit(opt&&opt.label||'change');paint();changed(0);
  if(E.fresh.length)setTimeout(()=>{E.fresh=[];paint()},3000)}
function restoreFrom(h){if(h.file!==E.file)selectFile(h.file,true);ta.value=h.text;ta.setSelectionRange(h.caret,h.caret);undoLabels();paint();changed(0)}
async function undoText(){commit();if(E.at>0){E.at--;restoreFrom(E.hist[E.at]);return}await undo()}
async function redoText(){if(E.at<E.hist.length-1){E.at++;restoreFrom(E.hist[E.at]);return}await redo()}
$('ed-undo').onclick=undoText;$('ed-redo').onclick=redoText;
/* Sending the text to the server as a draft, and following the answer. */
function changed(wait){E.typing++;const mine=E.typing;clearTimeout(E.sendTimer);E.sendTimer=setTimeout(()=>sendDraft(mine),wait===undefined?350:wait);status()}
async function sendDraft(mine){const text=ta.value,file=E.file;E.sending++;status();
  const r=await api('/api/draft',{file,text});E.sending--;if(mine===E.typing)E.typing=0;
  if(r.error){sayState(r.error,'bad');return}
  E.problems=r.problems||[];E.dirty=r.dirty;E.saved=r.dirty?E.saved:text;start=r.version;
  keepLocal(file,text);problemsList();paint();status();
  if(mine!==E.typing&&E.typing)return;
  const bad=E.problems.some((p)=>p.severity==='error');
  if(!bad&&E.drawn!==text&&!E.held&&!(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('dialog')))softReload(text);
  clearTimeout(E.autoTimer);if(!bad&&E.dirty&&$('ed-auto').checked)E.autoTimer=setTimeout(()=>saveNow(false),1500);
  else if(bad&&E.dirty&&$('ed-auto').checked)sayState('Autosave is paused until the problems are fixed.','bad')}
function fullReload(text){E.drawn=text;leaving=true;persist();location.reload()}
/* Redraws the pictures and the list in place, so the caret, the zoom, the chosen box and the open diagram all stay where they are. A change to which diagrams exist falls back to a full reload. */
async function softReload(text){E.drawn=text;
  try{const r=await fetch('/');if(!r.ok)return fullReload(text);
    const doc=new DOMParser().parseFromString(await r.text(),'text/html');
    const now=[...document.querySelectorAll('.view:not(#around)')],next=[...doc.querySelectorAll('.view:not(#around)')];
    const names=(d,vs)=>vs.map((v)=>(v.querySelector('svg')&&v.querySelector('svg').dataset.view)||'').join('|')+'#'+[...d.querySelectorAll('header [role=tab]:not(#tabaround)')].map((t)=>t.textContent.trim()).join('|');
    if(!window.topologue||!next.length||names(document,now)!==names(doc,next)||!doc.querySelector('#explorer section'))return fullReload(text);
    const data=parse((doc.getElementById('topo-data')||{}).textContent||'null',null);if(!data)return fullReload(text);
    if(line)clearLine();
    const boxes=window.topologue.saveBoxes(),here=window.topologue.current();
    now.forEach((v,i)=>{v.querySelector('svg').replaceWith(document.importNode(next[i].querySelector('svg'),true))});
    document.querySelectorAll('#explorer section').forEach((x)=>x.remove());
    const anchor=document.querySelector('#explorer .row');
    let at=anchor;for(const sec of doc.querySelectorAll('#explorer section')){const c=document.importNode(sec,true);at.after(c);at=c}
    $('p-problems').innerHTML=doc.getElementById('p-problems').innerHTML;$('problem-count').textContent=doc.getElementById('problem-count').textContent;
    DATA.views=data.views;DATA.elements=data.elements;DATA.kinds=data.kinds;lists();emptyDiagrams();lastView=-1;buttons();
    window.topologue.restoreBoxes(boxes);window.topologue.show(here);applyFilter();
    if(window.topologue.aroundKeys)window.topologue.aroundKeys.refresh();
    if(selected){document.querySelectorAll('.item').forEach((n)=>{if(n.dataset.select===selected)n.classList.add('selected')});const n=document.querySelector('.view:not([hidden]) .node[data-path="'+selected+'"]');if(n)n.classList.add('selected')}
  }catch{fullReload(text)}}
ta.addEventListener('input',()=>{clearTimeout(E.histTimer);E.histTimer=setTimeout(commit,700);E.sel=0;paint();changed();guide();offer(false)});
ta.addEventListener('scroll',()=>{hl.scrollTop=ta.scrollTop;hl.scrollLeft=ta.scrollLeft;closeSugg()});
ta.addEventListener('click',()=>{guide();closeSugg()});ta.addEventListener('keyup',(e)=>{if(e.key.startsWith('Arrow')||e.key==='Home'||e.key==='End')guide()});
/* Suggestions: a list under the caret. Tab takes the highlighted one while the list is open; otherwise Tab moves on as it always does. */
function closeSugg(){E.sugg=null;const l=$('ed-sugg');l.hidden=true;l.replaceChildren();ta.setAttribute('aria-expanded','false');ta.removeAttribute('aria-activedescendant')}
function offer(force){const s=ta.selectionStart;if(s!==ta.selectionEnd||isData()){closeSugg();return}
  const before=ta.value.slice(ta.value.lastIndexOf(NL,s-1)+1,s);const r=suggest(before,{kinds:DATA.kinds,paths:names(),owners:owners()});
  if(!r||(!force&&!/[A-Za-z0-9_>.-]$/.test(before))){closeSugg();return}
  E.sugg={from:s-(before.length-r.from),items:r.items};E.pick=0;showSugg()}
function showSugg(){const l=$('ed-sugg');l.replaceChildren();
  E.sugg.items.forEach((it,i)=>{const li=document.createElement('li');li.id='sg'+i;li.setAttribute('role','option');li.setAttribute('aria-selected',String(i===E.pick));
    const a=document.createElement('span');a.textContent=it.text;const b=document.createElement('small');b.textContent=it.detail;li.append(a,b);
    li.onmousedown=(e)=>{e.preventDefault();E.pick=i;accept()};l.append(li)});
  const line=lineAt(ta.selectionStart);l.style.top=Math.min(ta.clientHeight-40,(line)*20+8-ta.scrollTop)+'px';l.style.left='24px';l.hidden=false;
  ta.setAttribute('aria-expanded','true');ta.setAttribute('aria-activedescendant','sg'+E.pick)}
function accept(){if(!E.sugg)return;const it=E.sugg.items[E.pick],s=ta.selectionStart,add=it.text==='->'||it.text==='~>'?' ':'';
  const next=ta.value.slice(0,E.sugg.from)+it.text+add+ta.value.slice(s);const caret=E.sugg.from+it.text.length+add.length;closeSugg();setText(next,{caret,label:'completion'})}
ta.addEventListener('keydown',(e)=>{const mod=e.ctrlKey||e.metaKey;
  if(mod&&e.key.toLowerCase()==='s'){e.preventDefault();saveNow(false);return}
  if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redoText():undoText();return}
  if(mod&&e.key.toLowerCase()==='y'){e.preventDefault();redoText();return}
  if(mod&&e.key===' '){e.preventDefault();offer(true);return}
  if(E.sugg){if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();E.pick=(E.pick+(e.key==='ArrowDown'?1:E.sugg.items.length-1))%E.sugg.items.length;showSugg();return}
    if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();accept();return}
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeSugg();return}}
  if(e.key==='Escape'){ta.blur()}});
/* Files */
function fillFiles(){const sel=$('ed-file');sel.replaceChildren();for(const f of E.files){const o=document.createElement('option');o.value=f.file;o.textContent=(f.file.endsWith('.json')?'Positions and sizes (topo.layout.json)':f.file)+(f.dirty?' (changed)':'');sel.append(o)}
  sel.value=E.file;$('ed-file-label').hidden=E.files.length<2}
function selectFile(name,quiet){if(!quiet)commit();const f=E.files.find((x)=>x.file===name);if(!f)return;E.file=name;ta.value=f.text;E.sel=0;fillFiles();paint();guide()}
$('ed-file').onchange=()=>selectFile($('ed-file').value);
async function loadSource(){let r=null;try{r=await (await fetch('/api/source')).json()}catch{}
  if(!r||!r.files){sayState('Could not read the text. Reload the page.','bad');return false}
  E.files=r.files;const keepFile=(parse(store.get('topologue-ed')||'null',{})||{}).file;E.file=(E.files.find((f)=>f.file===keepFile)||E.files.find((f)=>f.file==='workspace.topo')||E.files[0]||{}).file;
  const f=E.files.find((x)=>x.file===E.file);if(!f)return false;ta.value=f.text;E.saved=f.saved;E.dirty=E.files.some((x)=>x.dirty);E.drawn=DATA.kept?null:f.text;fillFiles();return true}
/* Saving, discarding, and keeping the text safe */
async function saveNow(force){clearTimeout(E.autoTimer);if(!E.dirty)return;clearTimeout(E.sendTimer);await sendDraft(E.typing);
  if(E.problems.some((p)=>p.severity==='error')){toast('Fix the problems first. Nothing was saved.');return}
  const r=await api('/api/draft/save',force?{force:true}:{});
  if(r.ok){keep.del('topologue-local');E.edits=0;if(keep.get('topologue-autosave')===null)store.set('topologue-offer-auto','1');store.set('topologue-banner','Saved '+r.saved.join(', ')+' to your files.');E.dirty=false;leaving=true;persist();location.reload();return}
  if(r.error&&/changed on disk/.test(r.error)){note(r.error,[['Save anyway',()=>saveNow(true)],['Use the file on disk',discard]]);return}
  sayState(r.error||'Not saved.','bad')}
async function discard(){const r=await api('/api/draft/discard',{});if(r.ok){keep.del('topologue-local');store.set('topologue-banner','Your unsaved text was thrown away.');E.dirty=false;leaving=true;persist();location.reload()}else toast(r.error)}
$('ed-save').onclick=()=>saveNow(false);$('ed-discard').onclick=discard;
function note(text,buttons){const n=$('ed-note');n.replaceChildren(document.createTextNode(text+' '));for(const [label,fn] of buttons){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{n.hidden=true;fn()};n.append(b,document.createTextNode(' '))}n.hidden=false}
function keepLocal(file,text){if(E.dirty)keep.set('topologue-local',JSON.stringify({at:location.pathname+location.search,file,saved:E.saved,text}));else keep.del('topologue-local')}
function recover(){const l=parse(keep.get('topologue-local')||'null',null);if(!l||l.at!==location.pathname+location.search||E.dirty)return;
  const f=E.files.find((x)=>x.file===l.file);if(!f||f.text!==l.saved||l.text===f.text)return;
  note('Some text was typed here and not saved when this page last closed.',[['Bring it back',()=>{selectFile(l.file,true);setText(l.text)}],['Forget it',()=>keep.del('topologue-local')]])}
window.addEventListener('beforeunload',(e)=>{if((E.dirty||E.typing)&&!leaving){e.preventDefault();e.returnValue=''}});
const auto=$('ed-auto');auto.checked=keep.get('topologue-autosave')==='1';auto.onchange=()=>{keep.set('topologue-autosave',auto.checked?'1':'0');if(auto.checked&&E.dirty&&!E.problems.some((p)=>p.severity==='error'))E.autoTimer=setTimeout(()=>saveNow(false),800);sayState(auto.checked?'Autosave is on. Changes are written to your files a moment after you stop typing.':'Autosave is off. Press Save to write your changes.');setTimeout(status,3500)};
/* Cards: each asks for what one change needs, shows the exact text it will write, and refuses what cannot work. */
const dlist=(id,items)=>{const d=$(id);d.replaceChildren();for(const t of items){const o=document.createElement('option');o.value=t;d.append(o)}};
function lists(){dlist('dl-elements',names());dlist('dl-scopes',DATA.elements.filter((e)=>['system','container','component','team','pod'].includes(e.kind)).map((e)=>e.path));
  dlist('dl-flows',DATA.elements.filter((e)=>e.kind==='flow').map((e)=>e.path));dlist('dl-kinds',DATA.kinds.filter((k)=>!['workspace','vocabulary','view','rule','decision'].includes(k)));dlist('dl-props',PROPS);dlist('dl-types',['landscape','context','container','component','dynamic','deployment','neighbourhood'])}
const SOURCES={elements:'dl-elements',scopes:'dl-scopes',flows:'dl-flows',kinds:'dl-kinds',properties:'dl-props',viewtypes:'dl-types',owners:'dl-elements'};
let cardNow=null;
function openCard(key,preset){const c=CARDS.find((x)=>x.key===key);if(!c)return;cardNow={c,preset:preset||{},touched:false,opener:document.activeElement};E.held=true;
  $('card-title').textContent=c.title;$('card-intro').textContent=c.intro;$('card-add').textContent=c.button;$('card-more').hidden=false;$('card-error').textContent='';$('card-write').textContent='';
  const box=$('card-fields');box.replaceChildren();
  for(const f of c.fields){const lab=document.createElement('label');if(f.type==='check')lab.className='check';const sp=document.createElement('span');sp.textContent=f.label+(f.required?'':' (optional)').replace(' (optional)',f.required?'':'');
    let inp;
    if(f.type==='select'){inp=document.createElement('select');for(const o of f.options){const op=document.createElement('option');op.value=o;op.textContent=o;inp.append(op)}}
    else{inp=document.createElement('input');inp.type=f.type==='check'?'checkbox':'text';inp.autocomplete='off';if(f.type==='pick')inp.setAttribute('list',SOURCES[f.from]);if(f.placeholder)inp.placeholder=f.placeholder}
    inp.name=f.name;if(f.required)inp.setAttribute('aria-required','true');
    const v=cardNow.preset[f.name];if(v!==undefined&&f.type!=='check')inp.value=v;
    if(f.name==='source'&&selected&&cardNow.preset.source===undefined)inp.value=selected;if(f.name==='element'&&selected&&cardNow.preset.element===undefined)inp.value=selected;if(f.name==='parent'&&selected&&cardNow.preset.parent===undefined&&key==='element'&&false)inp.value=selected;
    if(f.type==='check'){lab.append(inp,sp)}else lab.append(sp,inp);
    if(f.hint){const h=document.createElement('small');h.className='hint';h.textContent=f.hint;lab.append(h)}
    box.append(lab)}
  $('card').showModal();const first=box.querySelector('input:not([value]):not([type=checkbox]),select')||box.querySelector('input,select');if(first)first.focus();checkCard()}
const cardValues=()=>{const v={};for(const el of $('card-fields').querySelectorAll('input,select'))v[el.name]=el.type==='checkbox'?el.checked:el.value;return v};
let cardTimer=0;
function checkCard(){clearTimeout(cardTimer);if(!cardNow)return;const v=cardValues(),c=cardNow.c;
  const idEl=$('card-fields').querySelector('[name=id]'),tEl=$('card-fields').querySelector('[name=title]');
  if(idEl&&tEl&&!cardNow.touched&&document.activeElement===tEl)idEl.value=slugify(tEl.value,names().map((n)=>n.split('.').at(-1)));
  const v2=cardValues(),why=missingFrom(c,v2);$('card-add').disabled=!!why;$('card-more').disabled=!!why;
  if(why){$('card-error').textContent=why;$('card-write').textContent='';return}
  cardTimer=setTimeout(async()=>{const r=await api('/api/draft/ops',{ops:[buildOp(c,cardValues())],dry:true});if(!cardNow)return;
    if(r.errors||r.error){$('card-error').textContent=(r.errors||[r.error]).join(' ');$('card-add').disabled=true;$('card-more').disabled=true;$('card-write').textContent='';return}
    $('card-error').textContent='';const w=$('card-write');w.replaceChildren();const b=document.createElement('b');b.textContent='This will write:';w.append(b);
    const added=(r.diff||'').split(NL).filter((l)=>l.startsWith('+')&&!l.startsWith('+++')).map((l)=>l.slice(1));
    w.append(document.createTextNode(added.join(NL)||'(a change to existing text)'));$('card-add').disabled=false;$('card-more').disabled=false},250)}
$('card-fields').addEventListener('input',(e)=>{if(e.target.name==='id')cardNow.touched=true;checkCard()});
$('card-cancel').onclick=()=>$('card').close();
$('card').addEventListener('keydown',(e)=>{if(e.key==='Escape'){e.preventDefault();$('card').close()}});
$('card').addEventListener('close',()=>{const was=cardNow&&cardNow.opener;cardNow=null;const back=was&&was.isConnected&&was.checkVisibility()&&!was.closest('details:not([open])')?was:$('ed-more').querySelector('summary');back.focus();E.held=false;if(!E.problems.some((p)=>p.severity==='error')&&E.dirty&&E.drawn!==ta.value)softReload(ta.value)});
async function runCard(again){if(!cardNow)return;const c=cardNow.c,op=buildOp(c,cardValues());
  const r=await api('/api/draft/ops',{ops:[op]});
  if(r.errors||r.error){$('card-error').textContent=(r.errors||[r.error]).join(' ');return}
  const f=r.files[0];if(f.file!==E.file)selectFile(f.file,true);
  const added=(r.diff||'').split(NL).filter((l)=>l.startsWith('+')&&!l.startsWith('+++')).length;
  const fresh=[];for(let i=0;i<Math.max(added,1);i++)fresh.push(f.line+i);
  setText(f.text,{fresh,label:c.title});goto(f.line,0,false);if(op.op==='addElement')DATA.elements.push({path:(op.parent?op.parent+'.':'')+op.id,kind:op.kind,title:op.title||op.id,parent:op.parent||null});lists();
  toast('Added to the text. Undo puts it back.');
  if(again){const keepKind=cardNow.preset;openCardAgain(c.key,keepKind)}else $('card').close()}
function openCardAgain(key,preset){$('card').close();E.held=true;openCard(key,preset)}
$('card-form').addEventListener('submit',(e)=>{e.preventDefault();runCard(false)});
$('card-more').onclick=()=>runCard(true);
/* The buttons for the diagram being looked at */
let lastView=-1,lastSel=null;
function buttons(){const i=window.topologue?window.topologue.current():0;if(i===lastView&&lastSel===selected)return;lastView=i;lastSel=selected;
  const box=$('ed-buttons');box.replaceChildren();const v=DATA.views[i];
  const titles=Object.fromEntries(DATA.elements.map((e)=>[e.path,e.title]));const ch=selected?DATA.elements.find((e)=>e.path===selected):null;for(const o of offersFor(v,ch?{path:ch.path,kind:ch.kind}:undefined,titles)){const b=document.createElement('button');b.type='button';b.textContent=o.label;if(o.hint)b.title=o.hint;b.onclick=()=>{$('ed-more').open=false;openCard(o.card,o.preset)};box.append(b)}}
/* A diagram with nothing in it is not drawn, so it cannot be opened. Say so, and offer to put the first thing in it. */
function emptyDiagrams(){const box=$('ed-empty');box.replaceChildren();const gone=DATA.views.filter((v)=>v.empty);box.hidden=!gone.length;
  for(const v of gone){const first=offersFor(v).find((o)=>o.card!=='connection')||offersFor(v)[0];const p=document.createElement('p');p.style.margin='2px 0';
    p.append(document.createTextNode('The diagram '+v.title+' has nothing in it yet, so it is not drawn. '));
    if(first){const b=document.createElement('button');b.type='button';b.textContent='+ '+first.label.replace(/^Container in .*/,'First container');b.onclick=()=>openCard(first.card,first.preset);p.append(b)}
    box.append(p)}}
function more(){const box=$('ed-more-list');box.replaceChildren();
  for(const [label,key,preset] of [['A box of any kind','element',{}],['A fact about a box','property',{}],['A new diagram','view',{}],['A rule','rule',{}],['A decision','decision',{}],['Rename a box','rename',{}],['Remove a box','remove',{}]]){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{$('ed-more').open=false;openCard(key,preset)};box.append(b)}}
/* A box chosen on the diagram is shown in the text */
function showInText(path){let l=findDeclaration(ta.value,path,DATA.kinds);if(!l)for(const f of E.files){if(f.file===E.file)continue;const x=findDeclaration(f.text,path,DATA.kinds);if(x){selectFile(f.file);l=x;break}}E.sel=l||0;paint();if(l){ta.scrollTop=Math.max(0,(l-4)*20);hl.scrollTop=ta.scrollTop;const o=offsetOf(l,0);ta.setSelectionRange(o,o);guide()}}
window.__openCard=openCard;window.__showInText=showInText;window.__editing=()=>E.dirty||E.typing>0||E.sending>0||E.held;
async function startEditor(){lists();more();emptyDiagrams();if(!await loadSource())return;
  const s=parse(store.get('topologue-ed')||'null',null);paint();problemsList();status();guide();
  E.hist=[{file:E.file,text:ta.value,caret:0}];E.at=0;
  if(s&&s.hist&&s.hist.length){const i=s.hist.map((h)=>h.text).lastIndexOf(ta.value);if(i>=0){E.hist=s.hist;E.at=i;E.edits=s.edits||0}}undoLabels();
  if(s&&s.caret){ta.setSelectionRange(s.caret[0],s.caret[1]);ta.scrollTop=s.scroll||0;hl.scrollTop=ta.scrollTop;if(s.focus)ta.focus()}
  buttons();setInterval(buttons,400);
  if(E.dirty||(E.files.length&&ta.value)){const r=await api('/api/draft',{file:E.file,text:ta.value});if(!r.error){E.problems=r.problems||[];E.dirty=r.dirty;problemsList();paint();status()}}
  recover();
  if(store.get('topologue-offer-auto')){store.del('topologue-offer-auto');note('Saved. Want your changes saved automatically from now on?',[['Turn autosave on',()=>{auto.checked=true;auto.onchange()}],['No thanks',()=>keep.set('topologue-autosave','0')]])}}
function editorState(){return{edits:E.edits,file:E.file,caret:[ta.selectionStart,ta.selectionEnd],scroll:ta.scrollTop,focus:document.activeElement===ta,hist:JSON.stringify(E.hist).length<200000?E.hist:E.hist.slice(-20)}}
window.__editorState=editorState;
document.addEventListener('click',(e)=>{for(const d of document.querySelectorAll('#ed details.menu[open]'))if(!d.contains(e.target))d.open=false});
document.addEventListener('keydown',(e)=>{if(e.key!=='Escape'||$('card').open)return;for(const d of document.querySelectorAll('#ed details.menu[open]')){d.open=false;d.querySelector('summary').focus()}});
$('ed-full').onclick=()=>{$('ed-opts').open=false;const on=$('inspector').classList.toggle('full');$('ed-full').setAttribute('aria-pressed',String(on));$('ed-full').textContent=on?'Leave full screen':'Full screen';if(on)ta.focus()};
const viewTabs=document.querySelector('header>[role=tablist]');
if(viewTabs){const cue=()=>viewTabs.classList.toggle('fade',viewTabs.scrollWidth>viewTabs.clientWidth+viewTabs.scrollLeft+4);cue();viewTabs.addEventListener('scroll',cue);window.addEventListener('resize',cue)}
$('t-edit').addEventListener('click',()=>{if(innerWidth<=700&&!$('inspector').classList.contains('full'))$('ed-full').click()});
startEditor();
`;

/** The first thing a person sees in a workspace with nothing drawn: three questions that make the first diagram. */
export function firstRunHtml(token: string): string {
  return `<meta name="topologue-token" content="${token}"><form id="first"><p>Answer these and Topologue writes the first diagram for you. You can change everything afterwards.</p>
<label>What is your system called? <input name="system" required placeholder="Online shop" autocomplete="off"></label>
<label>Who uses it? <input name="person" required placeholder="Customer" autocomplete="off"></label>
<label>What do they do with it, in words? <input name="label" placeholder="buys things from" autocomplete="off"></label>
<p><button type="submit">Create my first diagram</button> <span id="first-error" role="alert"></span></p></form>
<style>#first label{display:block;margin:.6rem 0}#first input{display:block;width:100%;padding:.4rem;font:inherit;box-sizing:border-box}#first-error{color:#b3261e}</style>
<script>(()=>{const slugify=${slugify.toString()};const token=document.querySelector('meta[name="topologue-token"]').content;
const post=async(path,body)=>{try{const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json','x-topologue-token':token},body:JSON.stringify(body)});return await r.json()}catch{return{error:'The server did not answer. Try again.'}}};
document.getElementById('first').addEventListener('submit',async(e)=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target).entries());const err=document.getElementById('first-error');err.textContent='';
const sys=slugify(f.system,[]),per=slugify(f.person,[sys]);
const ops=[{op:'addElement',kind:'person',id:per,title:f.person.trim()},{op:'addElement',kind:'system',id:sys,title:f.system.trim()},{op:'addRelationship',source:per,target:sys,label:(f.label||'uses').trim()}];
let r=await post('/api/draft/ops',{ops});if(r.errors||r.error){err.textContent=(r.errors||[r.error]).join(' ');return}
r=await post('/api/draft/save',{});if(r.ok)location.reload();else err.textContent=r.error||'Could not save.'})})()</script>`;
}
