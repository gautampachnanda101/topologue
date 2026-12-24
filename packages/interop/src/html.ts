/** One self-contained, offline page for exploring every view. */
import type { Scene } from './scene.js';
import { svg, xml } from './svg.js';

const CSS = `
:root{color-scheme:light;--paper:#f4f1ea;--box:#fbf9f4;--external:#eceae3;--ink:#101c24;--muted:#5f676e;--accent:#8b6915}
:root[data-theme=dark]{color-scheme:dark;--paper:#10171c;--box:#19232a;--external:#22343d;--ink:#edf2f5;--muted:#8f989e;--accent:#d7ba68}
*{box-sizing:border-box}
body{margin:0;display:flex;flex-direction:column;height:100vh;background:var(--paper);color:var(--ink);font-family:"Space Grotesk",system-ui,sans-serif}
#theme.themeswitch{position:relative;display:inline-block;flex:none;width:58px;height:30px;padding:0;border-radius:15px;border:1px solid #8f989e;background:rgba(255,255,255,.1);color:#f4f1ea;cursor:pointer;transition:background .2s}
#theme.themeswitch>svg{position:absolute;top:6px;width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;opacity:.7}
#theme.themeswitch .sun{left:7px}#theme.themeswitch .moon{right:7px}
#theme.themeswitch .knob{position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#f4f1ea;box-shadow:0 1px 3px rgba(0,0,0,.4);transition:transform .2s}
#theme.themeswitch .knob svg{position:absolute;top:3px;left:3px;width:16px;height:16px;color:#101c24;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}
#theme.themeswitch .in-moon,#theme.themeswitch[aria-pressed=true] .in-sun{display:none}#theme.themeswitch[aria-pressed=true] .in-moon{display:block}
#theme.themeswitch[aria-pressed=true]{background:#2c4658}#theme.themeswitch[aria-pressed=true] .knob{transform:translateX(28px)}
#theme.themeswitch:focus-visible{outline:2px solid #d7ba68;outline-offset:2px}
@media (prefers-reduced-motion:reduce){#theme.themeswitch,#theme.themeswitch .knob{transition:none}}
@media (forced-colors:active){#theme.themeswitch{border-color:ButtonText}#theme.themeswitch .knob{background:ButtonText}}
#status{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:30;max-width:min(80vw,720px);padding:7px 14px;border-radius:8px;background:var(--ink);color:var(--paper);font-size:13px;line-height:1.4;box-shadow:0 2px 10px rgba(0,0,0,.3);pointer-events:none}
#status:empty{display:none}
header{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 16px;background:#101c24;color:#f4f1ea}
h1{font-size:16px;margin:0 16px 0 0;flex:1 1 0;min-width:64px;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#search{flex:1 1 0;min-width:90px;max-width:220px}
.tools{display:flex;align-items:center;gap:8px;flex:none}
@media (max-width:1400px){.brand small{display:none}}
.brand{display:inline-flex;align-items:center;gap:10px;margin-right:14px;padding-right:18px;border-right:1px solid #2f4350;color:#f4f1ea}.brand svg{width:34px;height:34px;display:block;border-radius:9px;box-shadow:0 1px 3px rgba(0,0,0,.45)}.brand .name{display:flex;flex-direction:column;line-height:1.15}.brand b{font-size:17px;font-weight:700;letter-spacing:.01em}.brand b i{font-style:normal;color:#c8a64b}.brand small{font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;color:#8fa1ad}@media(max-width:900px){.brand small{display:none}}
button,input{font:inherit;font-size:13px;padding:5px 10px;border:1px solid #8f989e;background:transparent;color:inherit}
button{cursor:pointer}
button[aria-selected=true]{background:#c8a64b;border-color:#c8a64b;color:#101c24}
:focus-visible{outline:2px solid #8a6a1f;outline-offset:2px}
:root[data-theme=dark] :focus-visible,header :focus-visible,#crumbs :focus-visible{outline-color:#d7ba68}
.spacer{flex:1}
header>[role=tablist]{display:flex;gap:4px;flex:1 0 100%;order:5;overflow-x:auto;padding-bottom:4px;scrollbar-width:thin}
[role=tablist] .catalogue{border-style:dashed}
[role=tablist] .first-catalogue{margin-left:14px}
[role=tablist]{display:flex;gap:4px;max-width:100%;overflow-x:auto}
[role=tablist] button{white-space:nowrap}
button,input{min-height:28px}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
main{flex:1;display:flex;min-height:0;position:relative}
.view{flex:1;min-width:0;overflow:hidden;cursor:grab;touch-action:none}
.view svg{width:100%;height:100%;display:block}
.view[hidden]{display:none}
aside{width:300px;overflow:auto;padding:16px;border-left:1px solid var(--muted);font-size:13px}
aside h2{font-size:15px;margin:0 0 4px}
aside li{margin-bottom:6px}
.views{position:relative}
#viewmenu{position:absolute;top:calc(100% + 6px);left:0;z-index:30;width:340px;max-width:90vw;max-height:60vh;overflow:auto;background:var(--box);color:var(--ink);border:1px solid var(--muted);padding:8px;box-shadow:0 6px 18px rgba(0,0,0,.3)}
#viewmenu[hidden]{display:none}
#viewfilter{width:100%;color:var(--ink);border-color:var(--muted)}
#viewlist{list-style:none;margin:6px 0 0;padding:0}
#viewlist [role=option]{padding:6px 8px;cursor:pointer;border-radius:3px}
#viewlist [role=option][aria-selected=true]{font-weight:700}
#viewlist [role=option].active{background:var(--accent);color:var(--paper)}
#viewlist .group{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);padding:8px 8px 2px}
#viewlist [hidden]{display:none}
.levelmenu{border:1px solid var(--accent);background:var(--box);padding:6px 10px;margin:0 0 10px;border-radius:6px}.levelmenu p{margin:0 0 4px;font-weight:700}.levelmenu ul{margin:0;padding-left:16px}
.levelbar{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 12px}.levelbar button{flex:1;font-weight:700;border-color:var(--ink);color:var(--ink)}.levelbar button[aria-disabled=true]{opacity:.45;cursor:not-allowed;border-color:var(--muted)}.levelbar .why{flex:1 0 100%;margin:0;font-size:12.5px;color:var(--ink)}.levelbar .why:empty{display:none}[role=tab][hidden]{display:none}p.hint{margin:0 0 12px;font-size:11.5px;color:var(--muted)}
#crumbs{display:flex;align-items:center;gap:8px;padding:6px 16px;border-bottom:1px solid var(--muted);font-size:13px}#crumbs[hidden]{display:none}#crumbs .leave{margin-left:auto;white-space:nowrap}#crumbs ol{display:flex;flex-wrap:wrap;gap:4px;list-style:none;margin:0;padding:0}#crumbs li+li::before{content:"\\203A";margin-right:4px;color:var(--muted)}#crumbs [aria-current=page]{font-weight:700;color:var(--accent)}#crumbs button{padding:2px 8px;border-radius:10px;min-height:24px}
.badge{cursor:pointer}.badge circle{fill:var(--box);stroke:var(--accent);stroke-width:1.5}.badge text{fill:var(--accent);font:700 10px system-ui,sans-serif;text-anchor:middle}
.node.came{filter:drop-shadow(0 0 5px var(--accent))}.camelabel{fill:var(--accent);font:700 11px system-ui,sans-serif;text-anchor:middle}
.drill{background:none;border:0;padding:0;color:var(--accent);cursor:pointer;font:inherit;text-align:left;text-decoration:underline}
.view svg{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.node{cursor:pointer}
.node:focus>rect:first-of-type,.node.selected>rect:first-of-type{stroke:var(--accent);stroke-width:3}.node:focus>polygon.outline,.node.selected>polygon.outline{stroke:var(--accent);stroke-width:3}
.dim{opacity:.18}
.boundary .hit{cursor:pointer}
.boundary:focus>rect:first-of-type,.boundary.selected>rect:first-of-type{stroke:var(--accent);stroke-width:3;stroke-dasharray:none;fill:var(--accent);fill-opacity:.07}
#focus button{white-space:nowrap}
#focus{position:absolute;left:10px;top:10px;display:flex;gap:8px;align-items:center;background:var(--accent);color:var(--paper);padding:4px 6px 4px 12px;border-radius:14px;font-size:13px;max-width:60%}
#focus[hidden]{display:none}
#focus button{background:transparent;border:1px solid currentColor;color:inherit;border-radius:10px;cursor:pointer;font-size:12px}
@media (prefers-reduced-motion:no-preference){.pulse>rect:first-of-type{animation:pulse .7s ease-out 2}@keyframes pulse{0%{stroke-width:3}50%{stroke-width:11;stroke-opacity:.35}100%{stroke-width:3}}}
#zoomlevel{font-size:13px;min-width:4ch;text-align:right}
#stage{flex:1;min-width:0;display:flex;position:relative}
#minimap{position:absolute;right:10px;bottom:10px;width:150px;height:96px;background:var(--box);border:1px solid var(--muted);opacity:.9}
#mini{width:100%;height:100%;display:block;cursor:pointer;touch-action:none}
.m-node{fill:var(--muted);opacity:.55}
.m-view{fill:var(--accent);fill-opacity:.2;stroke:var(--accent);stroke-width:1.5;vector-effect:non-scaling-stroke}
@media (max-width:700px){#minimap{display:none}main{flex-direction:column}aside{width:auto;max-height:35vh;border-left:0;border-top:1px solid var(--muted)}}
`;

const JS = `
const views=[...document.querySelectorAll('.view')],tabs=[...document.querySelectorAll('[role=tab]')];
const search=document.getElementById('search'),details=document.getElementById('details'),status=document.getElementById('status');
let current=0;
/* The last view and the last tab are a slot for a picture drawn on request (what is around one box). It has no place in the Views menu. */
const around=views.length-1,aroundTab=tabs[around],aroundTrail=[];
const boxes=new Map();
const svgOf=()=>views[current].querySelector('svg');
const full=(s)=>[0,0,+s.getAttribute('width'),+s.getAttribute('height')];
/* The whole diagram, never larger than it is drawn: one box on a big screen stays box-sized, centred, instead of filling the canvas. */
const fitted=(s)=>{const f=full(s),vw=s.clientWidth,vh=s.clientHeight;if(!vw||!vh||f[2]>=vw||f[3]>=vh)return f;return[f[2]/2-vw/2,f[3]/2-vh/2,vw,vh]};
const mini=document.getElementById('mini'),zoomLevel=document.getElementById('zoomlevel');
let viewport=null;
const setBox=(b)=>{boxes.set(current,b);svgOf().setAttribute('viewBox',b.join(' '));
  zoomLevel.textContent=Math.round(fitted(svgOf())[2]/b[2]*100)+'%';
  if(viewport){viewport.setAttribute('x',b[0]);viewport.setAttribute('y',b[1]);viewport.setAttribute('width',b[2]);viewport.setAttribute('height',b[3])}};
const NS='http://www.w3.org/2000/svg';
const rect=(attrs)=>{const r=document.createElementNS(NS,'rect');for(const k in attrs)r.setAttribute(k,attrs[k]);return r};
function drawMini(){const f=full(svgOf());mini.setAttribute('viewBox',f.join(' '));
  const kids=[...views[current].querySelectorAll('.node')].map((n)=>{const b=n.getBBox();return rect({class:'m-node',x:b.x,y:b.y,width:b.width,height:b.height})});
  viewport=rect({class:'m-view'});mini.replaceChildren(...kids,viewport)}
const miniPoint=(e)=>new DOMPoint(e.clientX,e.clientY).matrixTransform(mini.getScreenCTM().inverse());
const centreOn=(p)=>{const[,,w,h]=box();setBox([p.x-w/2,p.y-h/2,w,h])};
const minimap=document.getElementById('minimap'),overviewButton=document.getElementById('overview');
const showOverview=(on)=>{minimap.hidden=!on;overviewButton.setAttribute('aria-pressed',String(on));try{localStorage.setItem('topologue-overview',on?'on':'off')}catch{}};
overviewButton.onclick=()=>showOverview(minimap.hidden);
showOverview((()=>{try{return localStorage.getItem('topologue-overview')!=='off'}catch{return true}})());
let dragging=false;
mini.onpointerdown=(e)=>{dragging=true;mini.setPointerCapture(e.pointerId);centreOn(miniPoint(e))};
mini.onpointermove=(e)=>{if(dragging)centreOn(miniPoint(e))};
mini.onpointerup=()=>{dragging=false};
const box=()=>boxes.get(current)||fitted(svgOf());
const zoom=(f,cx,cy)=>{const[x,y,w,h]=box();const px=cx===undefined?x+w/2:cx,py=cy===undefined?y+h/2:cy;
  const max=full(svgOf())[2]*4;if((f>1&&w>max)||(f<1&&w<150))return;setBox([px-(px-x)*f,py-(py-y)*f,w*f,h*f])};
const pan=(dx,dy)=>{const[x,y,w,h]=box();setBox([x+dx*w,y+dy*h,w,h])};
const point=(e)=>{const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svgOf().getScreenCTM().inverse());return[p.x,p.y]};
const list=(title,items)=>{const h=document.createElement('h2');h.textContent=title;const ul=document.createElement('ul');
  for(const t of items){const li=document.createElement('li');li.textContent=t;ul.append(li)}details.replaceChildren(h,ul)};
const titleOf=(g)=>g.querySelector('title').textContent;
const focusBar=document.getElementById('focus'),focusText=document.getElementById('focustext');
const focused=(text)=>{focusBar.hidden=!text;focusText.textContent=text||''};
document.getElementById('focusclear').onclick=()=>overview();
/* Frames the chosen box or boundary so it fills the view, with some room around it. */
function zoomToSelection(){const g=views[current].querySelector('.node.selected,.boundary.selected');if(!g)return;
  const b=g.getBBox(),f=full(svgOf()),ratio=f[2]/f[3],pad=40;let w=b.width+2*pad,h=b.height+2*pad;
  if(w/h<ratio)w=h*ratio;else h=w/ratio;setBox([b.x+b.width/2-w/2,b.y+b.height/2-h/2,w,h])}
document.getElementById('focuszoom').onclick=zoomToSelection;
function overview(){crumbsNav.hidden=!(current===around&&aroundTrail.length);const v=views[current];v.querySelectorAll('.dim,.selected,.pulse').forEach(n=>n.classList.remove('dim','selected','pulse'));focused('');
  list('All connections',[...v.querySelectorAll('.edge')].map(titleOf))}
function chainOf(v,id){const edges=[...v.querySelectorAll('.edge')],on=new Set(),near=new Set([id]),back=[],ahead=[];
  const walk=(key,other,sink)=>{const seen=new Set([id]),todo=[id];while(todo.length){const at=todo.shift();edges.forEach(e=>{if(e.dataset[key]===at){on.add(e);sink.push(e);const o=e.dataset[other];near.add(o);if(!seen.has(o)){seen.add(o);todo.push(o)}}})}};
  walk('to','from',back);walk('from','to',ahead);return{on,near,found:[...back.reverse().map(e=>'Comes from: '+titleOf(e)),...ahead.map(e=>'Goes to: '+titleOf(e))]}}
function selectBoundary(g){overview();const v=views[current],r=g.querySelector('rect'),x=+r.getAttribute('x'),y=+r.getAttribute('y'),w=+r.getAttribute('width'),h=+r.getAttribute('height');
  const inside=(n)=>{const b=n.getBBox();return b.x>=x&&b.y>=y&&b.x+b.width<=x+w&&b.y+b.height<=y+h};const held=[...v.querySelectorAll('.node')].filter(inside),ids=new Set(held.map(n=>n.dataset.id));
  v.querySelectorAll('.node').forEach(n=>n.classList.toggle('dim',!ids.has(n.dataset.id)));
  v.querySelectorAll('.edge').forEach(e=>e.classList.toggle('dim',!(ids.has(e.dataset.from)&&ids.has(e.dataset.to))));
  g.classList.add('selected','pulse');focused('Showing '+titleOf(g));list(titleOf(g),held.length?held.map(n=>'Holds: '+titleOf(n)):['Nothing is drawn inside it'])}
/* Going down and up the levels: buttons, keys, a trail of links, a back list, a marker for where you came from, and the address bar. */
const trail=[],crumbsNav=document.getElementById('crumbs'),crumbList=crumbsNav.querySelector('ol'),backButton=document.getElementById('back');document.getElementById('leave').onclick=()=>{if(current===around)closeAround();else overview()};
let restoring=false;
const sectionsOf=(n)=>{try{return JSON.parse(n.dataset.sections||'[]')}catch{return[]}};
const levelOf=(n)=>{const s=sectionsOf(n),pick=(re)=>s.find((x)=>x.targets&&re.test(x.title));const u=pick(/^Contained in/),d=pick(/^Opens into/);return{up:(u?u.targets:[]).filter(findBox),down:(d?d.targets:[]).filter(findBox)}};
const nameOf=(n)=>titleOf(n).split('. ')[0].replace(/\\.$/,'');
const selectedNode=()=>views[current].querySelector('.node.selected');
let said=0;const announce=(t)=>{status.textContent=t;clearTimeout(said);said=setTimeout(()=>{if(status.textContent===t)status.textContent=''},9000)};
function leave(){document.querySelectorAll('.came').forEach(n=>n.classList.remove('came'));document.querySelectorAll('.camelabel').forEach(n=>n.remove())}
function markCame(n,b){n.classList.add('came');const t=document.createElementNS(NS,'text');t.setAttribute('class','camelabel');t.setAttribute('aria-hidden','true');t.setAttribute('x',b.x+b.width/2);t.setAttribute('y',b.y+b.height+14);t.textContent='you came from here';n.append(t)}
const here=()=>{const n=selectedNode();return '#v='+current+(n?'&p='+encodeURIComponent(n.dataset.path):'')};
function stamp(replace){if(restoring)return;try{if(window.location.hash!==here())window.history[replace?'replaceState':'pushState'](null,'',here())}catch{}}
function restore(){const m=/^#v=(\\d+)(?:&p=(.*))?$/.exec(window.location.hash);if(!m)return false;restoring=true;
  try{const i=+m[1];if(i<around)show(i);if(m[2])reveal(decodeURIComponent(m[2]))}finally{restoring=false}return true}
window.addEventListener('hashchange',restore);
/* In the picture drawn around a box, the trail is the boxes it has been centred on, so you can see where you have been and go back. */
function renderTrail(){const last=aroundTrail.length-1,items=aroundTrail.map((c,i)=>{const li=document.createElement('li');
  if(i===last){li.setAttribute('aria-current','page');li.textContent=c.label}else{const b=document.createElement('button');b.type='button';b.textContent=c.label;b.title='Centre the picture on '+c.label+' again';b.onclick=()=>{if(window.topologue.aroundKeys)window.topologue.aroundKeys.centre(c.path)};li.append(b)}return li});
  crumbList.replaceChildren(...items);backButton.disabled=aroundTrail.length<2;crumbsNav.hidden=!aroundTrail.length}
function crumbs(n){if(current===around){renderTrail();return}const chain=[];let at=n;for(let k=0;k<12;k++){const up=levelOf(at).up[0],f=up&&findBox(up);if(!f)break;chain.unshift({target:up,label:up.split('|')[1]});at=f[1]}
  const items=chain.map((c)=>{const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.textContent=c.label;b.onclick=()=>go(c.target,selectedNode(),'up');li.append(b);return li});
  const now=document.createElement('li');now.setAttribute('aria-current','page');now.textContent=nameOf(n);crumbList.replaceChildren(...items,now);
  backButton.disabled=!trail.length;crumbsNav.hidden=!chain.length&&!trail.length}
function go(target,from,how){const f=findBox(target);if(!f)return false;const where=from&&from.getBBox();leave();if(from){trail.push({view:current,path:from.dataset.path});stamp(true)}
  openBox(target);const n=selectedNode();if(from)markCame(from,where);backButton.disabled=!trail.length;crumbsNav.hidden=false;n.focus();
  const kids=levelOf(n).down.length;announce((how==='up'?'Up: ':'Inside ')+nameOf(n)+(kids?', '+kids+(kids===1?' box':' boxes')+' inside':'')+'. Went '+how+' from '+(from?nameOf(from):'the view')+'.');stamp();return true}
function goDown(){const n=selectedNode();if(!n)return false;const d=levelOf(n).down;
  if(!d.length){announce(nameOf(n)+' has nothing inside.');return false}
  if(d.length===1)return go(d[0],n,'down');
  details.querySelectorAll('.levelmenu').forEach((m)=>m.remove());
  const menu=document.createElement('div'),ask=document.createElement('p'),ul=document.createElement('ul');menu.className='levelmenu';menu.setAttribute('role','group');menu.setAttribute('aria-label','Choose what to open');ask.textContent='Open which one?';ul.dataset.level='down';
  for(const t of d){const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.className='drill';b.textContent=t.split('|')[1];b.onclick=()=>go(t,n,'down');li.append(b);ul.append(li)}
  menu.append(ask,ul);const bar=details.querySelector('.levelbar');if(bar)bar.after(menu);else details.prepend(menu);
  ul.querySelector('button').focus();announce(nameOf(n)+' has '+d.length+' boxes inside. Choose one.');return true}
function goUp(){const n=selectedNode();if(!n)return false;const u=levelOf(n).up;
  if(!u.length){announce(nameOf(n)+' is the top: nothing is above it.');return false}
  return go(u[0],n,'up')}
function back(){if(current===around){if(aroundTrail.length<2){announce('Nothing to go back to.');return false}const prev=aroundTrail[aroundTrail.length-2];if(window.topologue.aroundKeys)window.topologue.aroundKeys.centre(prev.path);return true}const p=trail.pop();if(!p){announce('Nothing to go back to.');return false}
  const n=[...views[p.view].querySelectorAll('.node')].find((m)=>m.dataset.path===p.path);if(!n){backButton.disabled=!trail.length;return false}
  const from=selectedNode(),where=from&&from.getBBox();leave();if(p.view!==current)show(p.view);select(n);if(from&&from!==n)markCame(from,where);n.focus();announce('Back at '+nameOf(n)+'.');stamp();return true}
backButton.onclick=back;
function levelBar(n){const l=levelOf(n);if(!l.up.length&&!l.down.length)return null;const bar=document.createElement('div');bar.className='levelbar';
  const reasonUp=l.up.length?'':'This is the top: nothing is above it.',reasonDown=l.down.length?'':'Nothing is drawn inside this box.';
  const why=document.createElement('p');why.className='why';why.id='why-bar';why.setAttribute('aria-live','polite');why.textContent=[reasonUp,reasonDown].filter(Boolean).join(' ');
  const mk=(id,text,on,title,reason,fn)=>{const b=document.createElement('button');b.type='button';b.id=id;b.textContent=text;b.title=title;
    if(on)b.onclick=fn;else{b.setAttribute('aria-disabled','true');b.setAttribute('aria-describedby','why-bar');b.onclick=()=>{why.textContent=reason;announce(reason)}}return b};
  const hint=document.createElement('p');hint.className='hint';hint.textContent='Alt+\u2191 up, Alt+\u2193 down, Alt+\u2190 back, arrow keys move between boxes, Esc clears.';
  bar.append(mk('go-up','\u2191 Go up',l.up.length>0,l.up.length?'Open the box this is part of (Alt+Up or Backspace)':reasonUp,reasonUp,goUp),
    mk('go-down','\u2193 Go down'+(l.down.length?' ('+l.down.length+')':''),l.down.length>0,l.down.length?'Open what is inside (Alt+Down, Enter again, or double-click)':reasonDown,reasonDown,goDown),why);bar.hintEl=hint;return bar}
/* A small badge on every box that has something inside it, so you can see where you can go down. */
function badges(v){if(v.dataset.badged)return;v.dataset.badged='1';
  for(const n of v.querySelectorAll('.node')){const d=levelOf(n).down;if(!d.length)continue;const b=n.getBBox(),g=document.createElementNS(NS,'g'),c=document.createElementNS(NS,'circle'),t=document.createElementNS(NS,'text');
    g.setAttribute('class','badge');g.setAttribute('aria-hidden','true');c.setAttribute('cx',b.x+b.width);c.setAttribute('cy',b.y);c.setAttribute('r',11);t.setAttribute('x',b.x+b.width);t.setAttribute('y',b.y+4);t.textContent='\u25BE'+d.length;g.append(c,t);n.append(g);n.setAttribute('aria-keyshortcuts','Alt+ArrowDown')}}
function select(node){if(node.classList.contains('boundary'))return selectBoundary(node);overview();leave();const v=views[current],id=node.dataset.id;let near=new Set([id]),found=[];
  if(v.querySelector('svg[data-lineage]')){const c=chainOf(v,id);near=c.near;found=c.found;v.querySelectorAll('.edge').forEach(e=>e.classList.toggle('dim',!c.on.has(e)))}
  else v.querySelectorAll('.edge').forEach(e=>{const on=e.dataset.from===id||e.dataset.to===id;e.classList.toggle('dim',!on);
    if(on){near.add(e.dataset.from);near.add(e.dataset.to);found.push(titleOf(e))}});
  v.querySelectorAll('.node').forEach(n=>n.classList.toggle('dim',!near.has(n.dataset.id)));node.classList.add('selected','pulse');focused('Showing '+titleOf(node));
  describe(node,found.length?found:['No connections in this view']);crumbs(node)}
function drill(title,lines,targets,parts){const h=document.createElement('h3');h.textContent=title;const ul=document.createElement('ul');
  for(const t of lines){const li=document.createElement('li'),at=targets[lines.indexOf(t)];if(findBox(at)){const b=document.createElement('button');b.type='button';b.className='drill';b.textContent=t;b.onclick=()=>go(at,selectedNode(),/^Go up/.test(title)?'up':'down');li.append(b)}else li.textContent=t+' (not drawn in any view)';ul.append(li)}parts.push(h,ul)}
function findBox(target){const[path,label]=target.split('|');const order=[...views.keys()].filter((i)=>i!==current&&i!==around).concat(current);
  for(const i of order){const n=[...views[i].querySelectorAll('.node')].find((m)=>m.dataset.path===path&&titleOf(m).startsWith(label+'.'));if(n)return[i,n]}
  return null}
function openBox(target){const found=findBox(target);if(!found)return false;const[i,n]=found;
  if(i!==current)show(i);select(n);const b=n.getBBox(),f=full(svgOf()),w=Math.max(b.width*3,f[2]/3),h=w*f[3]/f[2];setBox([b.x+b.width/2-w/2,b.y+b.height/2-h/2,w,h]);return true}
function describe(node,found){let secs=[];try{secs=JSON.parse(node.dataset.sections||'[]')}catch{}
  if(!secs.length)return list(titleOf(node),found);const parts=[];const add=(title,lines)=>{const h=document.createElement('h3');h.textContent=title;const ul=document.createElement('ul');for(const t of lines){const li=document.createElement('li');li.textContent=t;ul.append(li)}parts.push(h,ul)};
  const h=document.createElement('h2');h.textContent=nameOf(node);parts.push(h);const sub=titleOf(node).slice(nameOf(node).length).replace(/^\\.\\s*/,'');if(sub){const p=document.createElement('p');p.className='path';p.textContent=sub;parts.push(p)}const lb=levelBar(node);if(lb)parts.push(lb,lb.hintEl);for(const s of secs){if(s.targets)drill(s.title,s.lines,s.targets,parts);else add(s.title,s.lines)}add('Connections',found);details.replaceChildren(...parts);if(window.topologue&&window.topologue.described)window.topologue.described(node.dataset.path)}
function filter(){const q=search.value.trim().toLowerCase();if(!q){status.textContent='';return overview()}
  overview();let n=0;views[current].querySelectorAll('.node').forEach(g=>{const hit=titleOf(g).toLowerCase().includes(q);g.classList.toggle('dim',!hit);if(hit)n++});
  status.textContent=n+' found'+(n?'':', try another view')}
function show(i){current=i;views.forEach((v,j)=>v.hidden=j!==i);tabs.forEach((t,j)=>{t.setAttribute('aria-selected',j===i);t.tabIndex=j===i?0:-1});if(tabs[i]&&tabs[i].scrollIntoView)tabs[i].scrollIntoView({inline:'nearest',block:'nearest'});badges(views[i]);drawMini();setBox(box());filter()}
tabs.forEach((t,i)=>{t.onclick=()=>{if(i===around&&current===around)return;if(current===around&&i!==around)dropAround();show(i);stamp()};t.onkeydown=(e)=>{const d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
  if(d){let j=i;do{j=(j+d+tabs.length)%tabs.length}while(tabs[j].hidden);show(j);tabs[j].focus()}}});
/* The Views menu: every view in one searchable list, for when the row of tabs is too long to scan. */
const viewBtn=document.getElementById('viewsbtn'),viewMenu=document.getElementById('viewmenu'),viewFilter=document.getElementById('viewfilter'),viewEmpty=document.getElementById('viewempty'),opts=[...document.querySelectorAll('#viewlist [role=option]')],groups=[...document.querySelectorAll('#viewlist .group')];
const visibleOpts=()=>opts.filter(o=>!o.hidden);
const mark=(o)=>{opts.forEach(x=>x.classList.toggle('active',x===o));if(o){viewFilter.setAttribute('aria-activedescendant',o.id);if(o.scrollIntoView)o.scrollIntoView({block:'nearest'})}else viewFilter.removeAttribute('aria-activedescendant')};
function fillMenu(){const q=viewFilter.value.trim().toLowerCase();opts.forEach(o=>{o.hidden=!!q&&!o.textContent.toLowerCase().includes(q);o.setAttribute('aria-selected',String(+o.dataset.i===current))});
  groups.forEach(g=>{g.hidden=!opts.some(o=>o.dataset.group===g.dataset.group&&!o.hidden)});
  const v=visibleOpts();mark(v.find(o=>+o.dataset.i===current)||v[0]);viewEmpty.hidden=v.length>0}
function menuOpen(on){viewMenu.hidden=!on;viewBtn.setAttribute('aria-expanded',String(on));if(on){viewFilter.value='';fillMenu();viewFilter.focus()}else viewBtn.focus()}
const chooseView=(i)=>{if(current===around)dropAround();show(i);menuOpen(false);stamp()};
viewBtn.onclick=()=>menuOpen(viewMenu.hidden);
viewFilter.oninput=fillMenu;
viewFilter.onkeydown=(e)=>{const v=visibleOpts(),at=v.findIndex(o=>o.classList.contains('active'));
  if(e.key==='ArrowDown'){e.preventDefault();mark(v[Math.min(at+1,v.length-1)])}
  else if(e.key==='ArrowUp'){e.preventDefault();mark(v[Math.max(at-1,0)])}
  else if(e.key==='Enter'){e.preventDefault();if(v[at])chooseView(+v[at].dataset.i)}
  else if(e.key==='Escape'){e.preventDefault();menuOpen(false)}};
opts.forEach(o=>{o.onclick=()=>chooseView(+o.dataset.i)});
document.onpointerdown=(e)=>{if(!viewMenu.hidden&&!e.target.closest('.views'))menuOpen(false)};
views.forEach(v=>{let from=null,moved=false,pinch=null;const touches=new Map();
  const spread=()=>{const[a,b]=[...touches.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])};
  v.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY>0?1.1:1/1.1,...point(e))},{passive:false});
  v.onpointerdown=(e)=>{touches.set(e.pointerId,[e.clientX,e.clientY]);v.setPointerCapture(e.pointerId);
    if(touches.size===2){from=null;moved=true;pinch=spread()}else{from=point(e);moved=false}};
  v.onpointermove=(e)=>{if(touches.has(e.pointerId))touches.set(e.pointerId,[e.clientX,e.clientY]);
    if(touches.size===2){const d=spread(),[a,b]=[...touches.values()];if(pinch&&d>0)zoom(pinch/d,...point({clientX:(a[0]+b[0])/2,clientY:(a[1]+b[1])/2}));pinch=d;return}
    if(!from)return;const p=point(e),[x,y,w,h]=box();const dx=from[0]-p[0],dy=from[1]-p[1];
    if(Math.abs(dx)+Math.abs(dy)>w/300)moved=true;if(moved)setBox([x+dx,y+dy,w,h])};
  v.onpointercancel=(e)=>{touches.delete(e.pointerId);pinch=null;from=null};
  v.onpointerup=(e)=>{touches.delete(e.pointerId);pinch=null;from=null;if(moved)return;const hit=document.elementFromPoint(e.clientX,e.clientY),bd=hit&&hit.closest('.badge');if(bd){select(bd.closest('.node'));goDown();return}const n=hit?.closest('.node,.boundary');n?select(n):overview()};
  v.ondblclick=(e)=>{const hit=document.elementFromPoint(e.clientX,e.clientY),n=hit&&hit.closest('.node');if(n&&levelOf(n).down.length){if(!n.classList.contains('selected'))select(n);goDown()}};
  v.onkeydown=(e)=>{const n=e.target.closest('.node,.boundary');if(n&&(e.key==='Enter'||e.key===' ')){e.preventDefault();if(e.key==='Enter'&&n.classList.contains('selected')&&levelOf(n).down.length){goDown();return}select(n)}}});
const centre=(g)=>{const b=g.getBBox();return[b.x+b.width/2,b.y+b.height/2]};
const DIRECTIONS={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
function neighbour(n,key){const[cx,cy]=centre(n),d=DIRECTIONS[key];let best=null,least=Infinity;
  for(const m of views[current].querySelectorAll('.node')){if(m===n)continue;const[x,y]=centre(m),dx=x-cx,dy=y-cy;
    const along=dx*d[0]+dy*d[1],across=Math.abs(dx*d[1])+Math.abs(dy*d[0]);
    if(along<=0||across>along*2)continue;if(along+across*2<least){least=along+across*2;best=m}}
  return best}
function keepInView(n){const[x,y]=centre(n),[bx,by,w,h]=box();if(x<bx||x>bx+w||y<by||y>by+h)setBox([x-w/2,y-h/2,w,h])}
document.onkeydown=(e)=>{if(e.target===search||(e.target.closest&&e.target.closest('input,select,textarea,[contenteditable],[role=tab]'))||e.target.getAttribute('role')==='tab')return;
  if(e.altKey&&!e.ctrlKey&&!e.metaKey){const act={ArrowDown:goDown,ArrowUp:goUp,ArrowLeft:back}[e.key];if(act){e.preventDefault();act()}return}
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(current===around&&(e.key==='['||e.key===']')){e.preventDefault();if(window.topologue.aroundKeys)window.topologue.aroundKeys.step(e.key===']'?1:-1);return}
  if(current===around&&e.key==='c'){const n=selectedNode();e.preventDefault();if(n&&window.topologue.aroundKeys)window.topologue.aroundKeys.centre(n.dataset.path);else announce('Choose a box first, then press c to centre the picture on it.');return}
  if(e.key==='Backspace'){e.preventDefault();goUp();return}
  const here=e.target.closest&&e.target.closest('.node');
  if(here&&DIRECTIONS[e.key]){const next=neighbour(here,e.key);if(next){next.focus();keepInView(next)}e.preventDefault();return}
  const moves={ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,-.1],ArrowDown:[0,.1]};
  if(e.key==='+'||e.key==='=')zoom(1/1.2);else if(e.key==='-')zoom(1.2);else if(e.key==='0')setBox(fitted(svgOf()));
  else if(e.key==='Escape'){if(current===around&&!selectedNode()&&!views[current].querySelector('.dim'))closeAround();else overview()}else if(e.key==='/'){search.focus()}else if(moves[e.key])pan(...moves[e.key]);else return;e.preventDefault()};
document.getElementById('in').onclick=()=>zoom(1/1.2);
document.getElementById('out').onclick=()=>zoom(1.2);
document.getElementById('fit').onclick=()=>setBox(fitted(svgOf()));
const root=document.documentElement;
const stored=(()=>{try{return localStorage.getItem('topologue-theme')}catch{return null}})();
root.dataset.theme=stored||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
const themeButton=document.getElementById('theme');
const paintTheme=()=>{const dark=root.dataset.theme==='dark';themeButton.setAttribute('aria-pressed',String(dark));themeButton.setAttribute('title','Dark theme: '+(dark?'on':'off')+'. Press to switch to the '+(dark?'light':'dark')+' theme.')};
paintTheme();
themeButton.onclick=()=>{root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';paintTheme();announce((root.dataset.theme==='dark'?'Dark':'Light')+' theme.');
  try{localStorage.setItem('topologue-theme',root.dataset.theme)}catch{}};
search.oninput=filter;
search.onkeydown=(e)=>{if(e.key!=='Enter')return;const hit=[...views[current].querySelectorAll('.node')].find((n)=>!n.classList.contains('dim'));if(hit&&search.value.trim()){select(hit);reveal(hit.dataset.path)}};
function reveal(path){const at=(i)=>['.node','.boundary'].map((k)=>[...views[i].querySelectorAll(k)].find((n)=>n.dataset.path===path)).find(Boolean);
  const i=at(current)?current:views.findIndex((_,j)=>j!==around&&at(j));if(i<0)return false;if(i!==current)show(i);const n=at(i);select(n);
  const b=n.getBBox(),f=full(svgOf()),w=Math.max(b.width*5,f[2]/3),h=w*f[3]/f[2];setBox([b.x+b.width/2-w/2,b.y+b.height/2-h/2,w,h]);return true}
const saveBoxes=()=>Object.fromEntries(boxes);
const restoreBoxes=(saved)=>{for(const k in saved){const b=saved[k];if(+k<around&&Array.isArray(b)&&b.length===4&&b.every(Number.isFinite))boxes.set(+k,b)}setBox(box())};
/* Drawing what is around one box, in the slot: the page asks the server for the picture and hands it over here. */
let cameFrom=0;
function showAround(title,markup,scope,keep){const v=views[around],was=keep&&current===around&&selectedNode()?selectedNode().dataset.path:null;if(current!==around)cameFrom=current;v.innerHTML=markup;delete v.dataset.badged;boxes.delete(around);
  aroundTab.textContent=title;aroundTab.hidden=false;show(around);const at=(p)=>[...v.querySelectorAll('.node')].find((m)=>m.dataset.path===p),n=(was&&at(was))||at(scope),k=aroundTrail.findIndex((c)=>c.path===scope);
  if(k>=0)aroundTrail.length=k+1;else aroundTrail.push({path:scope,label:at(scope)?nameOf(at(scope)):scope});renderTrail();if(n){select(n);n.focus()}announce(title+'.')}
function dropAround(){aroundTrail.length=0;aroundTab.hidden=true;views[around].replaceChildren();const k=window.topologue.aroundKeys;if(k)k.closed()}
function closeAround(){if(current!==around)return false;dropAround();show(cameFrom);announce('Back to '+tabs[cameFrom].textContent+'.');return true}
window.topologue={show,reveal,saveBoxes,restoreBoxes,showAround,closeAround,aroundKeys:null,views:()=>around,current:()=>current};
show(0);
restore();
`;

/** Views that list a kind of thing across the whole workspace, shown after the diagrams. */
const CATALOGUES = new Set(['layers', 'data-model', 'api-catalogue', 'api-reference', 'event-catalogue', 'rule-catalogue', 'team-topology', 'decision-log', 'bill-of-materials', 'compliance']);

/** A button that opens one searchable list of every view. It works the same with the mouse and the keyboard. */
function viewsMenu(scenes: readonly Scene[]): string {
  const option = (s: Scene, i: number) => `<li role="option" id="opt${i}" data-i="${i}" data-group="${CATALOGUES.has(s.name) ? 'catalogues' : 'diagrams'}" aria-selected="false">${xml(s.title)}</li>`;
  const part = (name: string, label: string, catalogue: boolean) =>
    `<li role="presentation" class="group" data-group="${name}">${label}</li>` + scenes.map((s, i) => (CATALOGUES.has(s.name) === catalogue ? option(s, i) : '')).join('');
  return `<span class="views"><button type="button" id="viewsbtn" aria-haspopup="listbox" aria-expanded="false" aria-controls="viewmenu">Views (${scenes.length}) ▾</button>` +
    `<div id="viewmenu" hidden><input id="viewfilter" type="search" role="combobox" aria-expanded="true" aria-controls="viewlist" aria-autocomplete="list" aria-label="Find a view" placeholder="Find a view" autocomplete="off">` +
    `<ul id="viewlist" role="listbox" aria-label="Views">${part('diagrams', 'Diagrams', false)}${part('catalogues', 'Catalogues', true)}<li role="presentation" id="viewempty" hidden>No view matches.</li></ul></div></span>`;
}

/** The Topologue mark: a T made of three nodes joined by lines. It is ours, so it is drawn here rather than loaded. */
const LOGO = '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><defs><linearGradient id="topo-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c3442"/><stop offset="1" stop-color="#0a141a"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#topo-g)"/><rect x=".75" y=".75" width="62.5" height="62.5" rx="14.25" fill="none" stroke="#c8a64b" stroke-opacity=".55" stroke-width="1.5"/><path d="M17 24h30M32 24v19" fill="none" stroke="#c8a64b" stroke-width="5" stroke-linecap="round"/><rect x="9" y="17" width="14" height="14" rx="3.5" fill="#c8a64b"/><rect x="41" y="17" width="14" height="14" rx="3.5" fill="#c8a64b"/><rect x="25" y="39" width="14" height="14" rx="3.5" fill="#f4f1ea" stroke="#c8a64b" stroke-width="2"/><path d="M14 58h36" fill="none" stroke="#5aa3a0" stroke-width="2" stroke-linecap="round"/></svg>';
const FAVICON = `data:image/svg+xml,${encodeURIComponent(LOGO.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))}`;

export function html(title: string, scenes: readonly Scene[]): string {
  return [
    '<!doctype html>', '<html lang="en">', '<head>', '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">', `<title>${xml(title)}</title>`, `<link rel="icon" href="${FAVICON}">`, `<style>${CSS}</style>`, '</head>', '<body>',
    `<header><span class="brand" role="img" aria-label="Topologue">${LOGO}<span class="name" aria-hidden="true"><b>Topo<i>logue</i></b><small>Architecture as text</small></span></span><h1>${xml(title)}</h1>`, viewsMenu(scenes), '<span role="tablist" aria-label="Views">',
    ...scenes.map((s, i) => `<button role="tab" id="tab${i}" aria-controls="view${i}"${CATALOGUES.has(s.name) ? ` class="catalogue${scenes.findIndex((o) => CATALOGUES.has(o.name)) === i ? ' first-catalogue' : ''}"` : ''}>${xml(s.title)}</button>`),
    `<button role="tab" id="tabaround" aria-controls="around" class="aroundtab" hidden></button>`,
    '</span><span class="spacer"></span>',
    '<input id="search" type="search" placeholder="Filter this view ( / )" aria-label="Filter this view; Enter shows the first match"><span id="status" role="status"></span>',
    '<span class="tools"><button id="out" aria-label="Zoom out">−</button><span id="zoomlevel" title="Zoom level">100%</span><button id="in" aria-label="Zoom in">+</button><button id="fit">Fit</button><button id="overview" aria-pressed="true" title="Show or hide the small overview">Overview</button><button id="theme" class="themeswitch" aria-pressed="false" aria-label="Dark theme" title="Dark theme: off. Press to switch to the dark theme."><svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg><svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg><span class="knob" aria-hidden="true"><svg class="in-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg><svg class="in-moon" viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg></span></button></span></header>',
    '<nav id="crumbs" aria-label="Where you are" hidden><button type="button" id="back" title="Go back to the box you came from (Alt+Left)" disabled>\u2190 Back</button><ol></ol><button type="button" id="leave" class="leave" title="Stop following boxes and show the whole diagram again (Esc)">\u2715 Show the whole diagram</button></nav>',
    '<main>',
    '<div id="stage">',
    ...scenes.map((s, i) => `<div class="view" id="view${i}" role="tabpanel" aria-labelledby="tab${i}">\n${svg(s, `v${i}-`)}</div>`),
    '<div class="view" id="around" role="tabpanel" aria-labelledby="tabaround" hidden></div>',
    '<div id="focus" hidden><span id="focustext"></span><button type="button" id="focuszoom">Zoom to it</button><button type="button" id="focusclear">Clear</button></div>', '<div id="minimap" aria-hidden="true" title="Overview: click or drag to move"><svg id="mini" xmlns="http://www.w3.org/2000/svg"></svg></div>', '</div>',
    '<aside id="details"></aside>', '</main>', `<script>${JS}</script>`, '</body>', '</html>',
  ].join('\n') + '\n';
}
