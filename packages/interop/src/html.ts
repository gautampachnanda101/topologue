/** One self-contained, offline page for exploring every view. */
import type { Scene } from './scene.js';
import { svg, xml } from './svg.js';

const CSS = `
:root{color-scheme:light;--paper:#f4f1ea;--box:#fbf9f4;--external:#eceae3;--ink:#101c24;--muted:#5f676e;--accent:#8b6915}
:root[data-theme=dark]{color-scheme:dark;--paper:#10171c;--box:#19232a;--external:#22343d;--ink:#edf2f5;--muted:#8f989e;--accent:#d7ba68}
*{box-sizing:border-box}
body{margin:0;display:flex;flex-direction:column;height:100vh;background:var(--paper);color:var(--ink);font-family:"Space Grotesk",system-ui,sans-serif}
header{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 16px;background:#101c24;color:#f4f1ea}
h1{font-size:16px;margin:0 16px 0 0}
button,input{font:inherit;font-size:13px;padding:5px 10px;border:1px solid #8f989e;background:transparent;color:inherit}
button{cursor:pointer}
button[aria-selected=true]{background:#c8a64b;border-color:#c8a64b;color:#101c24}
:focus-visible{outline:2px solid #c8a64b;outline-offset:2px}
.spacer{flex:1}
[role=tablist]{display:flex;gap:4px;max-width:100%;overflow-x:auto}
[role=tablist] button{white-space:nowrap}
button,input{min-height:28px}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
main{flex:1;display:flex;min-height:0}
.view{flex:1;min-width:0;overflow:hidden;cursor:grab;touch-action:none}
.view svg{width:100%;height:100%;display:block}
.view[hidden]{display:none}
aside{width:300px;overflow:auto;padding:16px;border-left:1px solid var(--muted);font-size:13px}
aside h2{font-size:15px;margin:0 0 4px}
aside li{margin-bottom:6px}
.node{cursor:pointer}
.node:focus>rect:first-of-type,.node.selected>rect:first-of-type{stroke:var(--accent);stroke-width:3}
.dim{opacity:.18}
@media (max-width:700px){main{flex-direction:column}aside{width:auto;max-height:35vh;border-left:0;border-top:1px solid var(--muted)}}
`;

const JS = `
const views=[...document.querySelectorAll('.view')],tabs=[...document.querySelectorAll('[role=tab]')];
const search=document.getElementById('search'),details=document.getElementById('details'),status=document.getElementById('status');
let current=0;
const boxes=new Map();
const svgOf=()=>views[current].querySelector('svg');
const full=(s)=>[0,0,+s.getAttribute('width'),+s.getAttribute('height')];
const setBox=(b)=>{boxes.set(current,b);svgOf().setAttribute('viewBox',b.join(' '))};
const box=()=>boxes.get(current)||full(svgOf());
const zoom=(f,cx,cy)=>{const[x,y,w,h]=box();const px=cx===undefined?x+w/2:cx,py=cy===undefined?y+h/2:cy;
  const max=full(svgOf())[2]*4;if((f>1&&w>max)||(f<1&&w<150))return;setBox([px-(px-x)*f,py-(py-y)*f,w*f,h*f])};
const pan=(dx,dy)=>{const[x,y,w,h]=box();setBox([x+dx*w,y+dy*h,w,h])};
const point=(e)=>{const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svgOf().getScreenCTM().inverse());return[p.x,p.y]};
const list=(title,items)=>{const h=document.createElement('h2');h.textContent=title;const ul=document.createElement('ul');
  for(const t of items){const li=document.createElement('li');li.textContent=t;ul.append(li)}details.replaceChildren(h,ul)};
const titleOf=(g)=>g.querySelector('title').textContent;
function overview(){const v=views[current];v.querySelectorAll('.dim,.selected').forEach(n=>n.classList.remove('dim','selected'));
  list('All connections',[...v.querySelectorAll('.edge')].map(titleOf))}
function select(node){overview();const v=views[current],id=node.dataset.id,near=new Set([id]);const found=[];
  v.querySelectorAll('.edge').forEach(e=>{const on=e.dataset.from===id||e.dataset.to===id;e.classList.toggle('dim',!on);
    if(on){near.add(e.dataset.from);near.add(e.dataset.to);found.push(titleOf(e))}});
  v.querySelectorAll('.node').forEach(n=>n.classList.toggle('dim',!near.has(n.dataset.id)));node.classList.add('selected');
  list(titleOf(node),found.length?found:['No connections in this view'])}
function filter(){const q=search.value.trim().toLowerCase();if(!q){status.textContent='';return overview()}
  overview();let n=0;views[current].querySelectorAll('.node').forEach(g=>{const hit=titleOf(g).toLowerCase().includes(q);g.classList.toggle('dim',!hit);if(hit)n++});
  status.textContent=n+' found'+(n?'':', try another view')}
function show(i){current=i;views.forEach((v,j)=>v.hidden=j!==i);tabs.forEach((t,j)=>{t.setAttribute('aria-selected',j===i);t.tabIndex=j===i?0:-1});setBox(box());filter()}
tabs.forEach((t,i)=>{t.onclick=()=>show(i);t.onkeydown=(e)=>{const d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
  if(d){const j=(i+d+tabs.length)%tabs.length;show(j);tabs[j].focus()}}});
views.forEach(v=>{let from=null,moved=false;
  v.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY>0?1.1:1/1.1,...point(e))},{passive:false});
  v.onpointerdown=(e)=>{from=point(e);moved=false;v.setPointerCapture(e.pointerId)};
  v.onpointermove=(e)=>{if(!from)return;const p=point(e),[x,y,w,h]=box();const dx=from[0]-p[0],dy=from[1]-p[1];
    if(Math.abs(dx)+Math.abs(dy)>w/300)moved=true;if(moved)setBox([x+dx,y+dy,w,h])};
  v.onpointerup=(e)=>{from=null;if(moved)return;const n=document.elementFromPoint(e.clientX,e.clientY)?.closest('.node');n?select(n):overview()};
  v.onkeydown=(e)=>{const n=e.target.closest('.node');if(n&&(e.key==='Enter'||e.key===' ')){e.preventDefault();select(n)}}});
document.onkeydown=(e)=>{if(e.target===search||(e.target.closest&&e.target.closest('input,select,textarea,[contenteditable],[role=tab]'))||e.ctrlKey||e.metaKey||e.altKey||e.target.getAttribute('role')==='tab')return;
  const moves={ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,-.1],ArrowDown:[0,.1]};
  if(e.key==='+'||e.key==='=')zoom(1/1.2);else if(e.key==='-')zoom(1.2);else if(e.key==='0')setBox(full(svgOf()));
  else if(e.key==='Escape')overview();else if(e.key==='/'){search.focus()}else if(moves[e.key])pan(...moves[e.key]);else return;e.preventDefault()};
document.getElementById('in').onclick=()=>zoom(1/1.2);
document.getElementById('out').onclick=()=>zoom(1.2);
document.getElementById('fit').onclick=()=>setBox(full(svgOf()));
const root=document.documentElement;
const stored=(()=>{try{return localStorage.getItem('topologue-theme')}catch{return null}})();
root.dataset.theme=stored||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
const themeButton=document.getElementById('theme');themeButton.setAttribute('aria-pressed',String(root.dataset.theme==='dark'));
themeButton.onclick=()=>{root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';themeButton.setAttribute('aria-pressed',String(root.dataset.theme==='dark'));
  try{localStorage.setItem('topologue-theme',root.dataset.theme)}catch{}};
search.oninput=filter;
search.onkeydown=(e)=>{if(e.key!=='Enter')return;const hit=[...views[current].querySelectorAll('.node')].find((n)=>!n.classList.contains('dim'));if(hit&&search.value.trim()){select(hit);reveal(hit.dataset.path)}};
function reveal(path){const at=(i)=>[...views[i].querySelectorAll('.node')].find((n)=>n.dataset.path===path);
  const i=at(current)?current:views.findIndex((_,j)=>at(j));if(i<0)return false;if(i!==current)show(i);const n=at(i);select(n);
  const b=n.getBBox(),f=full(svgOf()),w=Math.max(b.width*5,f[2]/3),h=w*f[3]/f[2];setBox([b.x+b.width/2-w/2,b.y+b.height/2-h/2,w,h]);return true}
window.topologue={show,reveal,views:()=>views.length,current:()=>current};
show(0);
`;

export function html(title: string, scenes: Scene[]): string {
  return [
    '<!doctype html>', '<html lang="en">', '<head>', '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">', `<title>${xml(title)}</title>`, `<style>${CSS}</style>`, '</head>', '<body>',
    `<header><h1>${xml(title)}</h1><span role="tablist" aria-label="Views">`,
    ...scenes.map((s, i) => `<button role="tab" id="tab${i}" aria-controls="view${i}">${xml(s.title)}</button>`),
    '</span><span class="spacer"></span>',
    '<input id="search" type="search" placeholder="Filter this view ( / )" aria-label="Filter this view; Enter shows the first match"><span id="status" role="status"></span>',
    '<button id="out" aria-label="Zoom out">−</button><button id="in" aria-label="Zoom in">+</button><button id="fit">Fit</button><button id="theme">Light / dark</button></header>',
    '<main>',
    ...scenes.map((s, i) => `<div class="view" id="view${i}" role="tabpanel" aria-labelledby="tab${i}">\n${svg(s, `v${i}-`)}</div>`),
    '<aside id="details" aria-live="polite"></aside>', '</main>', `<script>${JS}</script>`, '</body>', '</html>',
  ].join('\n') + '\n';
}
