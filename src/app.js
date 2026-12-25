{
const $=i=>document.getElementById(i),esc=Slides.esc,clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const el=(t,p={},...k)=>{const e=document.createElement(t);for(const[a,v]of Object.entries(p))a in e&&!/^aria|^data/.test(a)?e[a]=v:e.setAttribute(a,v);e.append(...k);return e};
const pref={get(k,d){try{return JSON.parse(localStorage.getItem('slides.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('slides.'+k,JSON.stringify(v))}catch{}}};
const DE=(pref.get('lang','')||(/^de/i.test(navigator.language)?'de':'en'))=='de',T=(e,d)=>DE?d:e;document.documentElement.lang=DE?'de':'en';
const theme=v=>{if(v=='system')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=v};theme(pref.get('theme','system'));
const I={undo:'<path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10H9"/>',redo:'<path d="m16 5 4 4-4 4M20 9H10a5 5 0 0 0 0 10h5"/>',play:'<path d="M7 4.500v15l12-7.500z" fill="currentColor"/>',more:'<circle cx="12" cy="5" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="19" r="1.4" fill="currentColor"/>',plus:'<path d="M12 5v14M5 12h14"/>',pic:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 17 5-5 4 4 3-3 4 4"/><circle cx="15.500" cy="9.500" r="1.300"/>',sum:'<path d="M17 6V4H7l6 8-6 8h10v-2"/>',cite:'<path d="M5 4h11l3 3v13H5zM9 10h6M9 14h6"/>',pause:'<path d="M9 6v12M15 6v12"/>',notes:'<path d="M4 5h16v11H9l-5 4z"/>',left:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 5 7 7-7 7"/>',up:'<path d="M12 19V5M6 11l6-6 6 6"/>',down:'<path d="M12 5v14M6 13l6 6 6-6"/>',copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',bin:'<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',list:'<path d="M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01"/>',open:'<path d="M3 18V6h6l2 2h10v10z"/>',save:'<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',print:'<path d="M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .8-1 1.700M12 16.500h.01"/>',find:'<circle cx="11" cy="11" r="6"/><path d="m20 20-4.500-4.500"/>',edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/>'};
const ic=n=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const icon=(id,n,l,html='')=>{const b=$(id);b.innerHTML=ic(n)+html;b.title=l;b.setAttribute('aria-label',l)};
let toastT;const toast=(t,ms=3200)=>{$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>$('toast').hidden=true,ms)};

/* ---------- dialogs ---------- */
function dialog(title,body,{wide}={}){const d=el('dialog',{className:wide?'w':''});d.setAttribute('aria-label',title);d.append(el('h2',{textContent:title}));typeof body=='string'?d.insertAdjacentHTML('beforeend',body):d.append(body);document.body.append(d);d.addEventListener('close',()=>{d.remove();d.onend?.()});d.addEventListener('click',e=>{if(e.target==d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}});d.showModal();return d}
const btn=(t,f,go)=>el('button',{type:'button',className:go?'go':'',textContent:t,onclick:f});
const ask=(title,text,yes)=>new Promise(r=>{let v=false;const d=dialog(title,el('p',{textContent:text}));d.onend=()=>r(v);const b=btn(yes,()=>{v=true;d.close()},true);d.append(el('div',{className:'end'},btn(T('Cancel','Abbrechen'),()=>d.close()),b));b.focus()});

/* ---------- storage ---------- */
let dbp;const db=()=>dbp||=new Promise((ok,no)=>{const r=indexedDB.open('slide-editor',1);r.onupgradeneeded=()=>{for(const s of['decks','files','kv'])r.result.createObjectStore(s)};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const tx=async(s,m,f)=>{const d=await db();return new Promise((ok,no)=>{const t=d.transaction(s,m),q=f(t.objectStore(s));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>no(t.error)})};
const range=id=>IDBKeyRange.bound(id+'/',id+'/\uffff');
let cur={id:'',src:'',credits:{},files:new Map()},lib=[],canStore=true,deck=null;
const fail=e=>{console.warn(e);if(canStore){canStore=false;toast(T('Nothing can be stored in this browser. Save your work as a project file.','In diesem Browser lässt sich nichts speichern. Sichere deine Arbeit als Projektdatei.'),7000)}};
let saveT,dirty=false;
const saveNow=async()=>{clearTimeout(saveT);if(!cur.id||!dirty)return;dirty=false;$('saved').textContent=T('Saving…','Speichert…');
  try{await tx('decks','readwrite',s=>s.put({id:cur.id,title:deck?.title||'',src:cur.src,credits:cur.credits,t:Date.now(),n:deck?.slides.length||0},cur.id));$('saved').textContent=T('Saved on this device','Auf diesem Gerät gespeichert')}catch(e){dirty=true;$('saved').textContent=T('Not saved','Nicht gespeichert');fail(e)}};
const later=()=>{dirty=true;clearTimeout(saveT);saveT=setTimeout(saveNow,600)};
const saveLib=()=>tx('kv','readwrite',s=>s.put(lib,'lib')).catch(fail);
addEventListener('pagehide',saveNow);document.addEventListener('visibilitychange',()=>document.hidden&&saveNow());window.beforeSwitch=saveNow;
const NEW=()=>`---
title: "${T('New presentation','Neue Präsentation')}"
author: ""
date: today
lang: ${DE?'de':'en'}
bibliography: refs.bib
format:
  revealjs:
    theme: default
    slide-number: true
    slide-sources: true
    width: 1280
    height: 720
---

## `;

/* ---------- LaTeX suggestions: name, what it shows, template ---------- */
const SYM='alpha α beta β gamma γ delta δ epsilon ϵ varepsilon ε zeta ζ eta η theta θ vartheta ϑ iota ι kappa κ lambda λ mu μ nu ν xi ξ pi π rho ρ sigma σ tau τ upsilon υ phi ϕ varphi φ chi χ psi ψ omega ω Gamma Γ Delta Δ Theta Θ Lambda Λ Xi Ξ Pi Π Sigma Σ Phi Φ Psi Ψ Omega Ω infty ∞ partial ∂ nabla ∇ cdot ⋅ times × pm ± mp ∓ leq ≤ geq ≥ neq ≠ approx ≈ sim ∼ simeq ≃ equiv ≡ propto ∝ ll ≪ gg ≫ in ∈ notin ∉ subset ⊂ subseteq ⊆ cup ∪ cap ∩ emptyset ∅ forall ∀ exists ∃ to → rightarrow → leftarrow ← Rightarrow ⇒ Leftrightarrow ⇔ mapsto ↦ ldots … cdots ⋯ vdots ⋮ ddots ⋱ top ⊤ perp ⊥ mid ∣ otimes ⊗ oplus ⊕ circ ∘ star ⋆ hbar ℏ ell ℓ Re ℜ Im ℑ angle ∠ degree °'.split(' ');
const cmds=[];for(let i=0;i<SYM.length;i+=2)cmds.push(['\\'+SYM[i],SYM[i+1]]);
for(const f of'sin cos tan exp log ln min max arg det dim lim sup inf Pr quad qquad left right displaystyle nonumber'.split(' '))cmds.push(['\\'+f,'']);
const tpl=(n,d,t,b=2)=>cmds.push(['\\'+n,d,t.replace(/\\/g,'\\\\').replace(/#\\\\\{/g,'#{'),b]);
tpl('frac','a/b','\\frac{#{1}}{#{2}}',9);tpl('dfrac','a/b','\\dfrac{#{1}}{#{2}}');tpl('sqrt','√','\\sqrt{#{x}}',5);tpl('sum','∑','\\sum_{#{i=1}}^{#{n}} ',5);tpl('prod','∏','\\prod_{#{i=1}}^{#{n}} ');tpl('int','∫','\\int_{#{a}}^{#{b}} #{f(x)}\\,dx',4);
for(const[n,d]of[['hat','x̂'],['bar','x̄'],['tilde','x̃'],['vec','x⃗'],['dot','ẋ'],['widehat',''],['overline',''],['underline',''],['boxed',''],['text','Text'],['mathrm',''],['mathbf','𝐱'],['boldsymbol','𝜷'],['mathbb','ℝ'],['mathcal','𝓛'],['mathscr',''],['mathfrak',''],['operatorname','']])tpl(n,d,`\\${n}{#{x}}`,3);
tpl('underbrace','','\\underbrace{#{x}}_{\\text{#{Text}}}');tpl('overset','','\\overset{#{a}}{#{b}}');tpl('underset','','\\underset{#{a}}{#{b}}');tpl('binom','(n k)','\\binom{#{n}}{#{k}}');tpl('textcolor',T('Colour','Farbe'),'\\textcolor{#{red}}{#{Text}}');
tpl('begin{align}',T('aligned equations','ausgerichtete Gleichungen'),'\\begin{align}\n  #{a} &= #{b} \\\\\n  #{c} &= #{d}\n\\end{align}',8);tpl('begin{equation}',T('equation','Gleichung'),'\\begin{equation}\n  #{x}\n\\end{equation}',7);
for(const[e,d]of[['pmatrix','( )'],['bmatrix','[ ]'],['cases','{']])tpl(`begin{${e}}`,d,e=='cases'?'\\begin{cases} #{a} & #{x > 0} \\\\ #{b} & \\text{sonst} \\end{cases}'.replace('sonst',T('otherwise','sonst')):`\\begin{${e}} #{a} & #{b} \\\\ #{c} & #{d} \\end{${e}}`,6);
tpl('begin{itemize}',T('list','Liste'),'\\begin{itemize}\n  \\item #{Text}\n\\end{itemize}',4);tpl('begin{columns}',T('columns','Spalten'),'\\begin{columns}\n\\begin{column}{0.5\\textwidth}\n#{Text}\n\\end{column}\n\\begin{column}{0.5\\textwidth}\n#{Text}\n\\end{column}\n\\end{columns}');tpl('begin{block}',T('box','Kasten'),'\\begin{block}{#{Titel}}\n#{Text}\n\\end{block}'.replace('Titel',T('Title','Titel')));tpl('begin{frame}',T('slide','Folie'),'\\begin{frame}{#{Titel}}\n#{Text}\n\\end{frame}'.replace('Titel',T('Title','Titel')));
for(const[n,d]of[['textbf',T('bold','fett')],['textit',T('italic','kursiv')],['emph',T('emphasis','betont')],['alert',T('highlight','hervorgehoben')],['footnote',T('footnote','Fussnote')],['cite',T('source','Quelle')],['citet',T('source in the sentence','Quelle im Satz')],['includegraphics',T('picture','Bild')],['section',T('section','Abschnitt')]])tpl(n,d,`\\${n}{#{}}`,1);
tpl('newcommand',T('own command','eigener Befehl'),'\\newcommand{\\#{name}}{#{x}}');cmds.push(['\\pause',T('show step by step','schrittweise zeigen')]);

/* ---------- text ---------- */
const ed=Ed.create($('ed'),{commands:cmds,label:T('Text of the presentation','Text der Präsentation'),
  placeholder:T('## A slide starts with two hashes','## Eine Folie beginnt mit zwei Rauten'),
  sources:()=>lib.map(e=>({label:e.key,detail:`${Slides.short(e,DE?'de':'en')} ${Slides.plain(e.f.year)}: ${Slides.plain(e.f.title)}`})),
  pictures:()=>[...cur.files.keys()].map(n=>({label:n,detail:`${cur.files.get(n).w} × ${cur.files.get(n).h}`})),
  keys:[{key:'Mod-s',run:()=>{saveProject();return true}},{key:'Mod-Enter',run:()=>{present();return true}},{key:'Mod-b',run:()=>{wrap('**');return true}},{key:'Mod-i',run:()=>{wrap('*');return true}}],
  paste:e=>{const f=[...(e.clipboardData?.files||[])].filter(x=>/^image\//.test(x.type));if(f.length&&!e.clipboardData.getData('text/plain')){e.preventDefault();addPics(f,true);return true}
    return false},
  drop:(e,p)=>false,
  change:()=>{cur.src=ed.text;later();queue();hist()},move:()=>{follow()}});
const hist=()=>{const[u,r]=ed.can;$('undo').disabled=!u;$('redo').disabled=!r};
const tex=()=>/\\begin\{frame\}/.test(cur.src);
const wrap=m=>{const{from,to}=ed.pos,t=ed.text.slice(from,to);ed.replace(from,to,m+t+m,{anchor:from+m.length,head:to+m.length});ed.focus()};
// Puts a block on lines of its own below the cursor
function block(t,at,select){const s=ed.text;let p=at??ed.pos.head;const h=Slides.head(s).end;
  if(p<h){p=s.length;t=`## ${T('Title','Titel')}\n\n`+t}
  const e=s.indexOf('\n',p);p=e<0?s.length:e;const line=s.slice(s.lastIndexOf('\n',p-1)+1,p),before=line.trim()?'\n\n':p>0&&s[p-1]!='\n'?'\n':'',a=s.slice(p).replace(/^\n/,''),after=/^\s*\n/.test(a)||!a?'\n':'\n\n';
  const ins=before+t+after;ed.replace(p,p,ins,select?{anchor:p+ins.indexOf(select),head:p+ins.indexOf(select)+select.length}:p+before.length+t.length)}
const range2=i=>{const L=cur.src.split('\n'),S=deck.slides.filter(s=>!s.auto),s=deck.slides[i],k=S.indexOf(s),n=S[k+1],off=l=>{let o=0;for(let j=0;j<l&&j<L.length;j++)o+=L[j].length+1;return Math.min(o,cur.src.length)};
  return{from:off(s.line),to:n?off(n.line):cur.src.length,first:off(s.line+1)}};
const endOf=i=>{const r=range2(i),t=cur.src.slice(r.from,r.to);return r.from+t.trimEnd().length};

/* ---------- building ---------- */
const urlOf=n=>{const f=cur.files.get(n)||cur.files.get(n.split('/').pop());return f?.url||''};
const creditOf=n=>cur.credits[n]??cur.credits[n.split('/').pop()]??'';
const env=()=>({pic:urlOf,credit:creditOf,bib:lib,lang:DE?'de':'en',name:T('Presentation','Präsentation')});
let at=0,running=false,again=false,qT;
const queue=(ms=110)=>{clearTimeout(qT);qT=setTimeout(run,ms)};
async function run(){clearTimeout(qT);if(running){again=true;return}running=true;
  try{do{again=false;const src=cur.src,id=cur.id,d=await Slides.build(src,env());if(id!=cur.id)continue;d.src=src;deck=d;paint()}while(again)}catch(e){console.error(e);$('msg').textContent=T('This text could not be shown: ','Dieser Text liess sich nicht darstellen: ')+e.message}finally{running=false}}
const fresh=async()=>{while(running||deck?.src!==cur.src){if(running)await new Promise(r=>setTimeout(r,20));else await run()}};
const mathRules=$('mathcss').textContent.replace(/@font-face\{[^}]*\}/g,'');
const shadow=(host,css)=>{const r=host.shadowRoot||host.attachShadow({mode:'open'});const s=el('style',{textContent:mathRules+Slides.CSS+css}),v=el('style');r.replaceChildren(s,v);return{root:r,v}};
const accent=d=>Slides.vars(d).replace(/<\/?style>/g,'');
const PV=shadow($('pvs'),':host{display:block}.deck{width:100%;height:100%}'),pvd=el('div');PV.root.append(pvd);
const TH=shadow($('thumbs'),`:host{--w:140px}.l{display:flex;flex-direction:column;gap:10px;padding:12px 14px 40px}.l button{all:unset;box-sizing:border-box;display:block;position:relative;width:var(--w);cursor:pointer;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;touch-action:manipulation;flex:none;border-radius:3px}.l .deck{width:var(--w);height:calc(var(--w)*.5625);border-radius:3px;pointer-events:none}.l button[aria-current]{outline:3px solid var(--sel);outline-offset:2px}.l button:focus-visible{outline:3px dashed var(--sel);outline-offset:2px}.l b{position:absolute;left:4px;bottom:4px;font:700 11px/1 system-ui;background:#000a;color:#fff;border-radius:4px;padding:3px 5px}.l i{position:absolute;right:5px;top:5px;width:11px;height:11px;border-radius:50%;background:#d32f2f;border:2px solid #fff}
@media(max-width:999px){.l{flex-direction:row;padding:9px 12px}:host{--w:104px}}`),thl=el('div',{className:'l'});TH.root.append(thl);$('thumbs').style.setProperty('--sel','var(--acc)');
// CSS cannot divide two lengths everywhere, so the scale is set here
const wide=matchMedia('(min-width:1000px)'),thW=()=>wide.matches?140:104;
function sizeTh(){const z=thW()/1280;thl.style.setProperty('--z',z);for(const s of thl.querySelectorAll('.s'))s.style.transform=`scale(${z})`}wide.addEventListener('change',sizeTh);
const fits=[];
function paint(){
  PV.v.textContent=TH.v.textContent=accent(deck);const W=deck.warn,bad=new Set(W.map(w=>w.slide));
  // only slides that changed are drawn again
  while(thl.children.length>deck.slides.length)thl.lastChild.remove();
  deck.slides.forEach((s,i)=>{let b=thl.children[i];if(!b){b=el('button',{type:'button'},el('div'),el('b'));b.onclick=()=>go([...thl.children].indexOf(b),true);thl.append(b)}
    const h=deck.theme+deck.accent+s.html;if(b.h!=h){b.h=h;const d=b.firstChild;d.className=deck.cls;d.innerHTML=s.html;const x=d.firstChild;x.style.transform=`scale(${thW()/1280})`;x.inert=true;fits[i]=Slides.fit(x);for(const m of x.querySelectorAll('img'))if(!m.complete)m.onload=()=>{fits[i]=Slides.fit(x);if(i==at)say()}}
    b.children[1].textContent=i+1;b.setAttribute('aria-label',`${T('Slide','Folie')} ${i+1}: ${s.title}`);b.querySelector('i')?.remove();if(bad.has(i))b.append(el('i'))});
  $('deck').firstChild.textContent=deck.title||T('Untitled','Ohne Titel');document.title=(deck.title||T('Untitled','Ohne Titel'))+' – Slide Editor';
  follow(true);tabs();if(!$('pSrc').hidden&&!$('pSrc').contains(document.activeElement))drawSrc();if(!$('pPics').hidden)drawPics()}
const slideAt=l=>{let k=0;deck.slides.forEach((s,i)=>{if(!s.auto&&s.line<=l)k=i});return k};
function follow(force){if(!deck)return;const n=pinned>=0?Math.min(pinned,deck.slides.length-1):slideAt(ed.line);if(n!=at||force){if(n!=at)pick=null;at=n;drawPv()}}
let pinned=-1; // slides without text of their own, such as the list of sources, can be looked at too
function go(i,focus){i=clamp(i,0,deck.slides.length-1);const s=deck.slides[i];if(s.auto){pinned=i;follow()}else{pinned=-1;ed.go(s.line,false);follow()}if(focus&&!$('pText').hidden&&matchMedia('(hover:hover)').matches)ed.focus()}
$('ed').addEventListener('pointerdown',()=>{pinned=-1},true);$('ed').addEventListener('keydown',()=>{pinned=-1},true);
function drawPv(){const s=deck.slides[at];pvd.className=deck.cls;const h=deck.cls+s.html;if(pvd.h!=h){pvd.h=h;pvd.innerHTML=s.html;const x=pvd.firstChild;scalePv();Slides.fit(x);for(const m of x.querySelectorAll('img'))if(!m.complete)m.onload=()=>{Slides.fit(x);drawSel()}}
  [...thl.children].forEach((b,i)=>i==at?b.setAttribute('aria-current','true'):b.removeAttribute('aria-current'));const b=thl.children[at];if(b){const H=$('thumbs'),r=b.getBoundingClientRect(),q=H.getBoundingClientRect();if(r.top<q.top||r.bottom>q.bottom)H.scrollTop+=r.top-q.top-q.height/2+r.height/2;if(r.left<q.left||r.right>q.right)H.scrollLeft+=r.left-q.left-q.width/2+r.width/2}
  $('nPos').textContent=`${at+1} / ${deck.slides.length}`;$('nPrev').disabled=!at;$('nNext').disabled=at>=deck.slides.length-1;
  const fix=s.auto||s.kind=='title'||tex();$('nUp').disabled=fix||at<1||deck.slides[at-1].kind=='title';$('nDown').disabled=fix||!deck.slides[at+1]||deck.slides[at+1].auto;$('nCopy').disabled=$('nBin').disabled=fix;say();drawSel()}
function say(){const w=deck.warn.find(w=>w.slide==at)||deck.warn.find(w=>w.slide==null),k=fits[at];$('msg').textContent=w?(w.key?T(`Source @${w.key} is not in your library`,`Quelle @${w.key} fehlt in deiner Bibliothek`):w.text):k===0?T('Too much on this slide, part of it is cut off','Zu viel auf dieser Folie, ein Teil ist abgeschnitten'):k<.78?T('The text was made smaller to fit','Der Text wurde verkleinert, damit er passt'):''}
let Z=1;function scalePv(){const s=pvd.firstChild;if(s)s.style.transform=`scale(${Z})`}
new ResizeObserver(()=>{const w=$('pvw'),c=getComputedStyle(w),px=parseFloat(c.paddingLeft)*2,py=parseFloat(c.paddingTop)*2,col=wide.matches||matchMedia('(max-height:520px) and (min-width:600px)').matches;let W=w.clientWidth-px;W=Math.min(W,col?(w.clientHeight-py)*16/9:innerHeight*(document.body.classList.contains('kb')?.26:.4)*16/9);W=Math.max(120,W);$('pv').style.width=W+'px';$('pv').style.height=W*.5625+'px';Z=W/1280;scalePv();drawSel()}).observe($('pvw'));

/* ---------- slides: add, move, copy, delete ---------- */
function newSlide(kind){hidePop();const t=T('Title','Titel'),x='Text',p=[...cur.files.keys()].at(-1)||T('picture.jpg','bild.jpg');
  const K={text:`## ${t}\n\n- ${x}`,cols:`## ${t}\n\n:::: {.columns}\n::: {.column width="50%"}\n${x}\n:::\n::: {.column width="50%"}\n${x}\n:::\n::::`,sec:`# ${T('Section','Abschnitt')}`,pic:`## ${t}\n\n![${T('Caption','Bildlegende')}](${p})`,half:`## ${t} {background-image="${p}" background-position="right" background-size="50%"}\n\n- ${x}`,full:`## ${t} {background-image="${p}"}`,refs:`## ${T('References','Literatur')}\n\n::: {#refs}\n:::`,creds:`## ${T('Image credits','Bildnachweis')}\n\n::: {#credits}\n:::`}[kind];
  const e=deck.slides[at].auto?cur.src.trimEnd().length:endOf(at),pre=cur.src.slice(0,e),txt='\n\n'+K,rest=cur.src.slice(e).replace(/^\s*/,'');ed.replace(e,cur.src.length,txt+(rest?'\n\n'+rest:'\n'));
  const a=e+txt.indexOf(kind=='sec'?T('Section','Abschnitt'):kind=='refs'||kind=='creds'?'#refs':t);pinned=-1;tab('Text');if(kind!='refs'&&kind!='creds')ed.replace(a,a,'',{anchor:a,head:a+(kind=='sec'?T('Section','Abschnitt'):t).length});else ed.replace(e+3,e+3,'',e+3);ed.focus()}
function move(d){const a=range2(d<0?at-1:at),b=range2(d<0?at:at+1),n=s=>s.trimEnd()+'\n\n',A=cur.src.slice(a.from,a.to),B=cur.src.slice(b.from,b.to);ed.replace(a.from,b.to,n(B)+(b.to==cur.src.length?A.trimEnd()+'\n':n(A)),d<0?a.from:a.from+n(B).length)}
const dupl=()=>{const r=range2(at),t=cur.src.slice(r.from,r.to).trimEnd();ed.replace(r.from,r.from,t+'\n\n',r.from+t.length+2)};
const kill=()=>{const r=range2(at);ed.replace(r.from,r.to,'',Math.max(0,r.from-1));toast(T('Slide deleted. Undo brings it back.','Folie gelöscht. Rückgängig holt sie zurück.'))};
$('nav').innerHTML=`<button class="sq" id="nPrev"></button><span id="nPos"></span><button class="sq" id="nNext"></button><div id="msg" role="status"></div><button class="sq" id="nUp"></button><button class="sq" id="nDown"></button><button class="sq" id="nCopy"></button><button class="sq" id="nBin"></button>`;
icon('nPrev','left',T('Previous slide','Vorherige Folie'));icon('nNext','right',T('Next slide','Nächste Folie'));icon('nUp','up',T('Move slide forward','Folie nach vorn'));icon('nDown','down',T('Move slide back','Folie nach hinten'));icon('nCopy','copy',T('Duplicate slide','Folie duplizieren'));icon('nBin','bin',T('Delete slide','Folie löschen'));
$('nPrev').onclick=()=>go(at-1);$('nNext').onclick=()=>go(at+1);
for(const[b,f]of[['nUp',()=>move(-1)],['nDown',()=>move(1)],['nCopy',dupl],['nBin',kill]])$(b).onclick=async()=>{await fresh();f()};

/* ---------- pictures on the slide ---------- */
let pick=null; // number of the picture in the text, or 'bg'
const figOf=k=>k==='bg'?pvd.querySelector('.bg'):pvd.querySelector(`.fig[data-pos="${k}"]`);
function boxOf(f){const o=$('pv').getBoundingClientRect(),i=f.querySelector('img,.gone');let r=i.getBoundingClientRect();
  if(i.naturalWidth&&getComputedStyle(i).objectFit=='contain'){const z=Math.min(r.width/i.naturalWidth,r.height/i.naturalHeight),w=i.naturalWidth*z,h=i.naturalHeight*z;r={left:r.left+(r.width-w)/2,top:r.top+(r.height-h)/2,width:w,height:h}}
  return{x:(r.left-o.left)/Z,y:(r.top-o.top)/Z,w:r.width/Z,h:r.height/Z,src:i.src||''}}
const put=(b,S=$('sel'))=>{S.style.left=b.x*Z+'px';S.style.top=b.y*Z+'px';S.style.width=b.w*Z+'px';S.style.height=b.h*Z+'px'};
function drawSel(){const f=pick!=null&&figOf(pick);if(!f){pick=null;$('sel').hidden=true;$('img').hidden=true;return}const b=boxOf(f),o=pick==='bg'?null:deck.imgs[pick],S=$('sel');S.className=pick==='bg'?'bg':'';put(b);const abs=o?.cls.includes('absolute');
  S.innerHTML='<img alt="">'+(pick==='bg'?'':['nw','ne','sw','se',...(abs?['e','s']:[])].map(h=>`<i data-h="${h}" style="left:${/w/.test(h)?0:/e/.test(h)?100:50}%;top:${/n/.test(h)?0:/s/.test(h)?100:50}%;cursor:${{nw:'nwse',se:'nwse',ne:'nesw',sw:'nesw',e:'ew',s:'ns'}[h]}-resize"></i>`).join(''));S.firstChild.src=b.src;S.hidden=false;if(!$('img').contains(document.activeElement)||$('img').k!==pick)drawBar(abs)}
const headAt=i=>{const s=deck.slides[i],r=range2(i),e=cur.src.indexOf('\n',r.from),line=cur.src.slice(r.from,e<0?undefined:e),m=/^(#{1,2})(?:\s+(.*?))?\s*(?:\{([^{}]*)\})?\s*$/.exec(line);return{from:r.from,to:r.from+line.length,m,dash:/^\s*(-{3,}|\*{3,})\s*$/.test(line),a:Slides.attrs(m?.[3])}};
const setHeadAt=(h,a)=>{const x=Slides.fmtAttrs(a);if(h.m)ed.replace(h.from,h.to,[h.m[1],h.m[2],x].filter(Boolean).join(' '),h.from+[h.m[1],h.m[2],x].filter(Boolean).join(' ').length,1);else if(h.dash)ed.replace(h.from,h.to,x?'## '+x:'---',h.from,1);else ed.replace(h.from,h.from,`## ${x}\n\n`,h.from,1)};
async function edit(f){await fresh();const o=deck.imgs[pick];if(!o)return;const n={alt:o.alt,src:o.src,cls:[...o.cls],id:o.id,kv:{...o.kv}};f(n);const t=Slides.fmtImg(n);ed.replace(o.start,o.end,t,o.start+t.length,1);await fresh()}
const noAbs=n=>{n.cls=n.cls.filter(c=>c!='absolute');for(const k of['top','left','right','bottom','width','height'])delete n.kv[k]};
async function layout(k){await fresh();
  const h=headAt(at),bg=pick==='bg';if(tex()&&k!='free'&&k!='text')return toast(T('Full and half pictures need Markdown slides','Ganze und halbe Bilder brauchen Markdown-Folien'));
  if(k=='text'||k=='free'){const place=n=>{if(k=='text')noAbs(n);else if(!n.cls.includes('absolute')){n.cls.push('absolute');Object.assign(n.kv,{top:180,left:400,width:480});delete n.kv.height}};
    if(!bg){if(k=='free'&&!deck.imgs[pick].cls.includes('absolute')){const b=boxOf(figOf(pick)),q=inBox();return edit(n=>{noAbs(n);n.cls.push('absolute');Object.assign(n.kv,{top:Math.round(b.y),left:Math.round(b.x-q),width:Math.round(b.w)})})}return edit(place)}
    const v=h.a.kv,n={src:v['background-image'],alt:v['background-alt']||'',cls:[],id:'',kv:{credit:v.credit}};if(!n.src)return;place(n);for(const x of Object.keys(v))if(/^(background-(image|position|size|alt|opacity)|credit)$/.test(x))delete v[x];
    const e=endOf(at);ed.replace(e,e,'\n\n'+Slides.fmtImg(n));setHeadAt(h,h.a);await fresh();pick=deck.imgs.findIndex(o=>o.src==n.src&&o.start>=h.from);drawSel();return}
  let src,alt,cr;if(bg){src=h.a.kv['background-image'];if(!src)return toast(T('This picture belongs to the title slide. Change it under Design.','Dieses Bild gehört zur Titelfolie. Ändere es unter Design.'))}else{const o=deck.imgs[pick];src=o.src;alt=o.alt;cr=o.kv.credit;let a=o.start,b=o.end;while(cur.src[a-1]=='\n'&&cur.src[a-2]=='\n'&&cur.src[b]=='\n')b++;ed.replace(a,b,'')}
  const kv=h.a.kv;kv['background-image']=src;if(alt)kv['background-alt']=alt;if(cr)kv.credit=cr;delete kv['background-position'];delete kv['background-size'];if(k!='full'){kv['background-position']=k;kv['background-size']='50%'}setHeadAt(h,h.a);await fresh();pick='bg';drawSel()}
const inBox=()=>{const i=pvd.querySelector('.in');return i?(i.getBoundingClientRect().left-$('pv').getBoundingClientRect().left)/Z:0};
function drawBar(abs){const B=$('img'),bg=pick==='bg',h=bg?headAt(at):null,o=bg?null:deck.imgs[pick],kv=bg?h.a.kv:o.kv,src=bg?kv['background-image']||deck.meta['data-background-image']:o.src,mode=bg?/^(left|right)$/.test(kv['background-position']||'')?kv['background-position']:'full':abs?'free':'text';B.k=pick;B.hidden=false;
  const opt=[['text',T('In the text','Im Text')],['free',T('Free','Frei')],['full',T('Whole slide','Ganze Folie')],['left',T('Left half','Links')],['right',T('Right half','Rechts')]];
  const own=bg?kv.credit:o.kv.credit,sizes=['','25%','40%','50%','60%','75%','100%'];
  B.innerHTML=`<div class="seg" role="radiogroup" aria-label="${T('Placement','Platzierung')}">${opt.map(([k,t])=>`<button role="radio" aria-checked="${k==mode}" data-l="${k}">${t}</button>`).join('')}<button class="sq" id="iBin" title="${T('Remove from slide','Von der Folie entfernen')}" aria-label="${T('Remove from slide','Von der Folie entfernen')}">${ic('bin')}</button></div>
  <div class="two"><label class="f">${bg?T('Description','Beschreibung'):T('Caption','Bildlegende')}<input id="iCap" value="${esc(bg?kv['background-alt']||'':o.alt)}"></label><label class="f">${T('Picture credit, shown small','Bildquelle, klein gezeigt')}<input id="iCred" list="crl" placeholder="${T('Photo: name, CC BY 4.0 or @key','Foto: Name, CC BY 4.0 oder @key')}" value="${esc(own??creditOf(src||''))}"></label></div>
  ${mode=='text'?`<label class="f">${T('Size','Grösse')}<select id="iSize">${sizes.concat(sizes.includes(o.kv.width||'')?[]:[o.kv.width]).map(s=>`<option value="${esc(s)}"${s==(o.kv.width||'')?' selected':''}>${s?esc(s):T('Fills the room','Füllt den Platz')}</option>`).join('')}</select></label>`:mode=='full'?`<label class="ck"><input type="checkbox" id="iFit"${kv['background-size']=='contain'?' checked':''}>${T('Show the whole picture, without cropping','Ganzes Bild ohne Beschnitt zeigen')}</label>`:''}<datalist id="crl">${lib.map(e=>`<option value="@${esc(e.key)}">`).join('')}</datalist>`;
  for(const b of B.querySelectorAll('[data-l]'))b.onclick=()=>b.dataset.l!=mode&&layout(b.dataset.l);
  $('iBin').onclick=async()=>{if(bg){const h=headAt(at);for(const x of Object.keys(h.a.kv))if(/^(background-(image|position|size|alt|opacity)|credit)$/.test(x))delete h.a.kv[x];setHeadAt(h,h.a)}else{await fresh();const o=deck.imgs[pick];ed.replace(o.start,o.end,'')}pick=null;drawSel()};
  $('iCap').onchange=e=>{const v=e.target.value.replace(/\n/g,' ');if(bg){const h=headAt(at);h.a.kv['background-alt']=v;setHeadAt(h,h.a)}else edit(n=>n.alt=v)};
  // the credit belongs to the picture, so it shows wherever the picture is used
  $('iCred').onchange=e=>{const v=e.target.value.trim(),n=(src||'').split('/').pop();if(own!=null){if(bg){const h=headAt(at);h.a.kv.credit=v;setHeadAt(h,h.a)}else edit(x=>x.kv.credit=v)}else{if(v)cur.credits[n]=v;else delete cur.credits[n];later();run()}};
  if($('iSize'))$('iSize').onchange=e=>edit(n=>{delete n.kv.height;if(e.target.value)n.kv.width=e.target.value;else delete n.kv.width});
  if($('iFit'))$('iFit').onchange=e=>{const h=headAt(at);if(e.target.checked)h.a.kv['background-size']='contain';else delete h.a.kv['background-size'];setHeadAt(h,h.a)}}
const hitAt=e=>{const o=$('pv').getBoundingClientRect(),x=(e.clientX-o.left)/Z,y=(e.clientY-o.top)/Z;const l=[...pvd.querySelectorAll('.fig[data-pos]')].reverse().sort((a,b)=>b.classList.contains('absolute')-a.classList.contains('absolute')).find(f=>{const b=boxOf(f);return x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h});if(l)return+l.dataset.pos;const g=pvd.querySelector('.bg');if(g){const b=boxOf(g);if(x>=b.x&&x<=b.x+b.w)return'bg'}return null};
let tap=null;$('hit').onpointerdown=e=>{tap={x:e.clientX,y:e.clientY,k:hitAt(e)};if(tap.k!=null&&tap.k!=='bg'&&e.pointerType=='mouse'){pick=tap.k;drawSel();startDrag(e,'')}};
$('hit').onpointerup=e=>{if(!tap)return;const dx=e.clientX-tap.x;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(e.clientY-tap.y)*1.5)go(at+(dx<0?1:-1));else if(Math.abs(dx)<8){pick=tap.k;drawSel()}tap=null};
$('sel').onpointerdown=e=>{if(pick!=null&&pick!=='bg')startDrag(e,e.target.dataset.h||'')};
function startDrag(e,h){const S=$('sel'),b0=boxOf(figOf(pick)),o=deck.imgs[pick],abs=o.cls.includes('absolute'),x0=e.clientX,y0=e.clientY,k=b0.w/b0.h;let b={...b0},moved=false;tap=null;e.preventDefault();S.setPointerCapture(e.pointerId);
  const snap=(v,l)=>{for(const t of l)if(Math.abs(v-t)<9)return t;return null};
  S.onpointermove=m=>{const dx=(m.clientX-x0)/Z,dy=(m.clientY-y0)/Z;if(!moved&&Math.hypot(dx*Z,dy*Z)<5)return;moved=true;S.classList.add('move');b={...b0};let gx=null,gy=null;
    if(!h){b.x+=dx;b.y+=dy;if(!m.altKey){for(const[p,l]of[[b.w/2,[640]],[0,[0,64]],[b.w,[1216,1280]]]){const t=snap(b.x+p,l);if(t!=null){b.x=t-p;gx=t;break}}for(const[p,l]of[[b.h/2,[360]],[0,[0,52]],[b.h,[664,720]]]){const t=snap(b.y+p,l);if(t!=null){b.y=t-p;gy=t;break}}}}
    else if(h=='e')b.w=Math.max(40,b0.w+dx);else if(h=='s')b.h=Math.max(30,b0.h+dy);
    else{const sx=/w/.test(h)?-1:1,sy=/n/.test(h)?-1:1;b.w=Math.max(40,b0.w+(Math.abs(dx)>Math.abs(dy*k)?dx*sx:dy*sy*k));b.h=b.w/k;if(sx<0)b.x=b0.x+b0.w-b.w;if(sy<0)b.y=b0.y+b0.h-b.h}
    put(b);for(const[i,v,p]of[['gx',gx,'left'],['gy',gy,'top']]){$(i).hidden=v==null;if(v!=null)$(i).style[p]=v*Z+'px'}};
  S.onpointerup=S.onpointercancel=async u=>{S.onpointermove=S.onpointerup=S.onpointercancel=null;S.classList.remove('move');$('gx').hidden=$('gy').hidden=true;if(!moved||u.type=='pointercancel')return drawSel();const q=inBox(),r=Math.round;
    if(h&&!abs){const p=figOf(pick).parentElement.getBoundingClientRect().width/Z;await edit(n=>{delete n.kv.height;n.kv.width=clamp(r(b.w/p*100),5,100)+'%'})}
    else await edit(n=>{const crop=n.kv.height||h=='e'||h=='s';noAbs(n);n.cls.push('absolute');Object.assign(n.kv,{top:r(b.y),left:r(b.x-q),width:r(b.w)});if(crop)n.kv.height=r(b.h)});drawSel()}}
addEventListener('keydown',e=>{if(pick==null||pick==='bg'||e.target.closest?.('input,textarea,select,.cm-editor,dialog')||!$('show').hidden)return;const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(e.key=='Escape'){pick=null;drawSel()}else if(e.key=='Delete'||e.key=='Backspace'){e.preventDefault();$('iBin').click()}else if(d&&deck.imgs[pick]?.cls.includes('absolute')){e.preventDefault();const s=e.shiftKey?1:8;edit(n=>{n.kv.left=(+n.kv.left||0)+d[0]*s;n.kv.top=(+n.kv.top||0)+d[1]*s})}});

/* ---------- picture files ---------- */
const MAX=2560,load=u=>new Promise((ok,no)=>{const i=new Image;i.onload=()=>ok(i);i.onerror=()=>no(Error('picture'));i.src=u});
// Large photos are scaled down. Photo details such as the GPS position are removed by writing the picture anew.
async function prep(f){let type=f.type||{svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif'}[f.name?.split('.').pop().toLowerCase()]||'',b=new Blob([f],{type});const u=URL.createObjectURL(b);
  try{const i=await load(u);let w=i.naturalWidth||1200,h=i.naturalHeight||800;if(/svg|gif/.test(type))return{blob:b,w,h};
    const exif=type=='image/jpeg'&&new TextDecoder('latin1').decode(await b.slice(0,65536).arrayBuffer()).includes('Exif\0\0'),web=/png|jpeg|webp/.test(type);if(web&&!exif&&Math.max(w,h)<=MAX)return{blob:b,w,h};
    const z=Math.min(1,MAX/Math.max(w,h)),c=el('canvas');c.width=w=Math.round(w*z);c.height=h=Math.round(h*z);c.getContext('2d').drawImage(i,0,0,w,h);const out=/png|webp/.test(type)?type:'image/jpeg';b=await new Promise(r=>c.toBlob(r,out,.9));return{blob:b,w,h}}finally{URL.revokeObjectURL(u)}}
const EXT={'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp','image/gif':'.gif','image/svg+xml':'.svg'};
const keepFile=(n,p)=>{const old=cur.files.get(n);if(old)URL.revokeObjectURL(old.url);cur.files.set(n,{...p,url:URL.createObjectURL(p.blob)});return tx('files','readwrite',s=>s.put({blob:p.blob,w:p.w,h:p.h},cur.id+'/'+n)).catch(fail)};
async function addPics(list,insert){const names=[];let bad=0;for(const f of list)try{const p=await prep(f);let base=(f.name||T('picture','bild')).replace(/\.\w+$/,'').normalize('NFC').replace(/[^\p{L}\d._-]+/gu,'-').replace(/^-+|-+$/g,'')||'bild',x=EXT[p.blob.type]||'.jpg',n=base+x,k=2;while(cur.files.has(n))n=`${base}-${k++}${x}`;await keepFile(n,p);names.push(n)}catch(e){console.warn(e);bad++}
  if(bad)toast(T(`${bad} file(s) could not be read as a picture`,`${bad} Datei(en) liessen sich nicht als Bild lesen`),5000);if(!names.length)return;later();if(insert)insertPics(names);else{await run();if(!$('pPics').hidden)drawPics()}}
async function insertPics(n){await fresh();const t=n.map(x=>`![](${x})`),b=n.length>1?`::: {layout-ncol=${n.length==4?2:Math.min(n.length,3)}}\n${t.join('\n\n')}\n:::`:t[0];const s=deck.slides[at];
  if(!s.auto&&s.kind!='title'&&(pinned<0)){const h=headAt(at),r=range2(at),p=ed.pos.head;block(b,p>h.to&&p<=r.to&&slideAt(ed.line)==at?p:endOf(at))}else block(b,0);
  toast(n.length>1?T(`${n.length} pictures inserted`,`${n.length} Bilder eingefügt`):T('Picture inserted. Tap it on the slide to place it.','Bild eingefügt. Tippe es auf der Folie an, um es zu platzieren.'))}
$('fPic').onchange=e=>{const l=[...e.target.files];e.target.value='';addPics(l,$('fPic').ins)};const choose=ins=>{$('fPic').ins=ins;$('fPic').click()};
const uses=n=>{const s=cur.src;let c=0,i=-1;while((i=s.indexOf(n,i+1))>=0)if(!/[\w-]/.test(s[i-1]||''))c++;return c};
function drawPics(){const P=$('pPics'),F=[...cur.files],free=F.filter(([n])=>!uses(n));P.innerHTML=`<div class="row"><button class="go ib2" id="pAdd">${ic('plus')}${T('Add pictures','Bilder hinzufügen')}</button>${free.length?`<button id="pAll">${T(`One slide per unused picture (${free.length})`,`Je eine Folie für ungenutzte Bilder (${free.length})`)}</button>`:''}</div><p>${F.length?T('Tap a picture to put it on the current slide.','Tippe ein Bild an, um es auf die aktuelle Folie zu setzen.'):T('You can also drop or paste pictures. Large photos are scaled down to 2560 px, and their GPS position is removed.','Du kannst Bilder auch hineinziehen oder einfügen. Grosse Fotos werden auf 2560 px verkleinert, und ihr GPS-Standort wird entfernt.')}</p><div id="pics"></div>`;
  $('pAdd').onclick=()=>choose(false);if($('pAll'))$('pAll').onclick=()=>{const e=cur.src.trimEnd().length;ed.replace(e,cur.src.length,free.map(([n])=>`\n\n## {background-image="${n}" background-size="contain" background-color="black"}`).join('')+'\n');toast(T(`${free.length} slides added at the end`,`${free.length} Folien am Ende angefügt`))};
  for(const[n,f]of F){const u=uses(n),c=creditOf(n),p=el('button',{className:'p',title:T('Insert','Einfügen')+' '+n,onclick:()=>insertPics([n])},el('img',{src:f.url,alt:n,loading:'lazy'}));if(u)p.append(el('em',{textContent:u+'×'}));const sp=el('span',{textContent:n,title:n});sp.append(el('small',{textContent:c||T('No credit','Ohne Quelle')}));const m=el('button',{className:'sq',title:T('Edit','Bearbeiten'),'aria-label':T('Edit','Bearbeiten')+' '+n,onclick:()=>picDialog(n)});m.innerHTML=ic('edit');$('pics').append(el('div',{},p,el('div',{className:'m'},sp,m)))}}
function picDialog(n){const f=cur.files.get(n),d=dialog(n,`<p class="note">${f.w} × ${f.h} px, ${Math.round(f.blob.size/1024)} KB</p><label class="f">${T('Picture credit','Bildquelle')}<input id="dCr" list="dl" placeholder="${T('Photo: name, CC BY 4.0 or @key','Foto: Name, CC BY 4.0 oder @key')}" value="${esc(creditOf(n))}"><datalist id="dl">${lib.map(e=>`<option value="@${esc(e.key)}">`).join('')}</datalist></label><p class="note">${T('It appears small at the picture, and on the slide "Image credits" if you add one. @key cites a source from your library.','Sie erscheint klein beim Bild und auf der Folie «Bildnachweis», falls du eine hinzufügst. @key zitiert eine Quelle aus deiner Bibliothek.')}</p>`);
  const rep=el('input',{type:'file',accept:'image/*',hidden:true,onchange:async e=>{try{await keepFile(n,await prep(e.target.files[0]));d.close();run()}catch{toast(T('This file could not be read as a picture','Diese Datei liess sich nicht als Bild lesen'))}}});
  d.append(rep,el('div',{className:'end'},btn(T('Delete','Löschen'),async()=>{const u=uses(n);if(u&&!await ask(T('Delete this picture?','Dieses Bild löschen?'),T(`It is used ${u} times in this presentation.`,`Es wird in dieser Präsentation ${u}-mal verwendet.`),T('Delete','Löschen')))return;URL.revokeObjectURL(f.url);cur.files.delete(n);delete cur.credits[n];tx('files','readwrite',s=>s.delete(cur.id+'/'+n)).catch(fail);later();d.close();run()}),btn(T('Replace file','Datei ersetzen'),()=>rep.click()),btn(T('Done','Fertig'),()=>{const v=$('dCr').value.trim();if(v)cur.credits[n]=v;else delete cur.credits[n];later();d.close();run()},true)))}

/* ---------- sources ---------- */
let q='',found=null,busy=false,only=false;
const L=()=>DE?'de':'en',add=(list)=>{let n=0,same=0;const keys=new Set(lib.map(e=>e.key)),out=[];for(const e of list){if(!e.f.title&&!e.f.author)continue;const doi=(e.f.doi||'').toLowerCase(),old=lib.find(x=>doi&&(x.f.doi||'').toLowerCase()==doi||Slides.plain(x.f.title).toLowerCase()==Slides.plain(e.f.title).toLowerCase()&&x.f.year==e.f.year);if(old){same++;out.push(old);
      if(e.key&&e.key!=old.key&&!keys.has(e.key)&&cur.src.includes('@'+e.key)){const x={...e};lib.push(x);keys.add(e.key);n++}continue}
    const key=e.key&&!keys.has(e.key)?e.key:Slides.newKey(e,keys);keys.add(key);const x={key,type:e.type,f:e.f};lib.push(x);out.push(x);n++}
  if(n)saveLib();run();toast(n?T(`${n} source(s) added`,`${n} Quelle(n) hinzugefügt`)+(same?T(`, ${same} already there`,`, ${same} schon vorhanden`):''):same?T('Already in your library','Schon in deiner Bibliothek'):T('No source found in this text','In diesem Text wurde keine Quelle gefunden'));return out};
const parseAny=Slides.parseAny;
async function lookup(){const v=q.trim();if(!v)return;const l=parseAny(v);if(l){add(l);q='';found=null;return drawSrc()}
  busy=true;found=null;drawSrc();try{const r=await Slides.find(v);if(r.exact){add(r.list);q=''}else found=r.list}
  catch(e){console.warn(e);toast(window.claude?T('Online search does not work in this preview. Paste BibTeX, or use the saved app.','Die Online-Suche geht in dieser Vorschau nicht. Füge BibTeX ein oder nutze die gespeicherte App.'):T('The online search did not answer. Check the connection.','Die Online-Suche antwortet nicht. Prüfe die Verbindung.'),6000)}busy=false;drawSrc()}
function citeKey(k,inText){const s=ed.text;let p=ed.pos.head;if(p<Slides.head(s).end)return toast(T('Put the cursor on a slide first','Setze den Cursor zuerst auf eine Folie'));const m=/\[([^\[\]]*@[^\[\]]*)\]$/.exec(s.slice(Math.max(0,p-300),p));
  // on a heading or beside a block, the source goes to the end of the slide
  const l=ed.view.state.doc.lineAt(p).text;if(/^\s*(#|:::|\$\$|```|---|!\[)/.test(l)){p=endOf(slideAt(ed.line));const e=s.slice(s.lastIndexOf('\n',p-1)+1,p);if(/^\s*(#|:::|\$\$|```|---|!\[)/.test(e)||/\$\$\s*$/.test(e)){const x='\n\n'+(inText?'@'+k:`[@${k}]`);ed.replace(p,p,x,p+x.length);return toast(T('Cited on this slide','Auf dieser Folie zitiert'))}}
  if(m&&!inText&&p==ed.pos.head)ed.replace(p-1,p-1,'; @'+k,p+3+k.length);else{const x=(p&&/\S/.test(s[p-1])?' ':'')+(inText?'@'+k:`[@${k}]`);ed.replace(p,p,x,p+x.length)}toast(T('Cited on this slide','Auf dieser Folie zitiert'))}
function drawSrc(){const P=$('pSrc'),foc=document.activeElement?.id=='sQ',sel=foc&&$('sQ').selectionStart,cited=new Set(deck?.cited||[]),missing=[...new Set((deck?.warn||[]).filter(w=>w.key).map(w=>w.key))];
  const show=lib.filter(e=>(!only||cited.has(e.key))&&(!q.trim()||parseAny(q)||[e.key,...Object.values(e.f)].map(Slides.plain).join(' ').toLowerCase().includes(q.trim().toLowerCase()))).sort((a,b)=>Slides.short(a,L()).localeCompare(Slides.short(b,L()))||(a.f.year||'').localeCompare(b.f.year||''));
  const item=(e,i,on)=>`<div class="src"><span class="n">${on?'':`<code>@${esc(e.key)}</code>${cited.has(e.key)?' · '+T('cited here','hier zitiert'):''}`}</span><p>${Slides.entry(e,'apa',L())}</p><div class="row">${on?`<button data-a="${i}" class="go">${T('Add','Hinzufügen')}</button>`:`<button data-c="${esc(e.key)}">${T('Cite','Zitieren')}</button><button data-t="${esc(e.key)}">${T('In the sentence','Im Satz')}</button><button data-e="${esc(e.key)}">${T('Edit','Bearbeiten')}</button>`}</div></div>`;
  P.innerHTML=`<form class="row" id="sF"><input class="x" style="width:auto" id="sQ" type="search" autocomplete="off" enterkeyhint="search" aria-label="${T('Search sources','Quellen suchen')}" placeholder="${T('DOI, title, author or BibTeX','DOI, Titel, Autor oder BibTeX')}"><button class="go"${busy?' disabled':''}>${busy?T('Searching…','Sucht…'):T('Find online','Online suchen')}</button></form>
  ${missing.length?`<div class="miss">${T('Cited, but not in the library: ','Zitiert, aber nicht in der Bibliothek: ')}${missing.map(k=>'@'+esc(k)).join(', ')}</div>`:''}
  ${found?`<h2>${T('Found online','Online gefunden')}</h2>${found.length?found.map((e,i)=>item(e,i,1)).join(''):`<p>${T('Nothing found. You can enter the source yourself.','Nichts gefunden. Du kannst die Quelle selbst erfassen.')}</p>`}<div class="row" style="margin-top:12px"><button id="sX">${T('Close results','Treffer schliessen')}</button></div>`:''}
  <h2>${T('My library','Meine Bibliothek')} (${lib.length})</h2><div class="row"><button id="sNew">${T('Enter by hand','Selbst erfassen')}</button><button id="sImp">${T('Import file','Datei importieren')}</button>${lib.length?`<button id="sExp">${T('Save .bib','.bib sichern')}</button>`:''}</div>
  <p>${lib.length?'':T('The library is shared by all your presentations. Import .bib, .ris or CSL JSON, for example from Zotero.','Die Bibliothek gilt für alle deine Präsentationen. Importiere .bib, .ris oder CSL-JSON, zum Beispiel aus Zotero.')}</p>
  ${lib.length?`<label class="ck"><input type="checkbox" id="sOnly"${only?' checked':''}>${T('Only sources cited here','Nur hier zitierte Quellen')}</label>`:''}
  ${show.slice(0,150).map(e=>item(e)).join('')}
  <h2>${T('On the slides','Auf den Folien')}</h2><label class="f">${T('Citation style','Zitierstil')}<select id="sSty"><option value="apa">APA: (Müller, 2024)</option><option value="ieee">IEEE: [1]</option></select></label><label class="ck"><input type="checkbox" id="sFoot"${/^(true|yes)$/i.test(deck?.meta['slide-sources']||'')?' checked':''}>${T('Short source at the foot of the slide','Kurze Quelle unten auf der Folie')}</label>
  <p>${T('The list of sources is added at the end by itself. ::: {#refs} ::: places it elsewhere.','Das Literaturverzeichnis kommt automatisch ans Ende. ::: {#refs} ::: setzt es an eine andere Stelle.')}</p><div class="row"><button id="sCred">${T('Add image credits slide','Folie «Bildnachweis» hinzufügen')}</button></div>`;
  const Q=$('sQ');Q.value=q;if(foc){Q.focus();try{Q.setSelectionRange(sel,sel)}catch{}}Q.oninput=()=>{q=Q.value;clearTimeout(drawSrc.t);drawSrc.t=setTimeout(drawSrc,180)};
  // an input field drops line breaks, which BibTeX does not mind but RIS needs
  Q.onpaste=e=>{const t=e.clipboardData.getData('text/plain'),l=t.length>30&&parseAny(t);if(l?.length){e.preventDefault();add(l);q='';drawSrc()}};
  $('sF').onsubmit=e=>{e.preventDefault();lookup()};$('sNew').onclick=()=>srcDialog();$('sImp').onclick=()=>$('fBib').click();if($('sExp'))$('sExp').onclick=()=>save(new Blob([Slides.toBib(lib)],{type:'text/plain'}),'refs.bib');if($('sX'))$('sX').onclick=()=>{found=null;drawSrc()};if($('sOnly'))$('sOnly').onchange=e=>{only=e.target.checked;drawSrc()};
  $('sSty').value=/ieee/i.test(deck?.meta['citation-style']||'')?'ieee':'apa';$('sSty').onchange=e=>meta('citation-style',e.target.value);$('sFoot').onchange=e=>meta('slide-sources',String(e.target.checked));$('sCred').onclick=async()=>{await fresh();newSlide('creds')};
  for(const b of P.querySelectorAll('[data-a]'))b.onclick=()=>{add([found[+b.dataset.a]]);found.splice(+b.dataset.a,1);drawSrc()};for(const b of P.querySelectorAll('[data-c]'))b.onclick=()=>citeKey(b.dataset.c);for(const b of P.querySelectorAll('[data-t]'))b.onclick=()=>citeKey(b.dataset.t,true);for(const b of P.querySelectorAll('[data-e]'))b.onclick=()=>srcDialog(lib.find(e=>e.key==b.dataset.e))}
$('fBib').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const l=parseAny(await text(f));if(l)add(l);else toast(T('This file holds no sources I can read','Diese Datei enthält keine lesbaren Quellen'));drawSrc()};
const text=async f=>{const b=await f.arrayBuffer();try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{return new TextDecoder('windows-1252').decode(b)}};
const FT={article:T('Journal article','Zeitschriftenartikel'),book:T('Book','Buch'),incollection:T('Book chapter','Buchkapitel'),inproceedings:T('Conference paper','Tagungsbeitrag'),techreport:T('Report','Bericht'),phdthesis:T('Dissertation','Dissertation'),mastersthesis:T("Master's thesis",'Masterarbeit'),online:T('Website','Webseite'),misc:T('Other','Anderes')};
const FN={author:T('Authors: Last, First and Last, First. Offices in braces: {BAFU}','Autoren: Nachname, Vorname and Nachname, Vorname. Ämter in Klammern: {BAFU}'),title:T('Title','Titel'),year:T('Year','Jahr'),journal:T('Journal','Zeitschrift'),booktitle:T('Book or proceedings title','Titel des Buchs oder Tagungsbands'),editor:T('Editors','Herausgeber'),volume:T('Volume','Band'),number:T('Issue','Heft'),pages:T('Pages','Seiten'),edition:T('Edition','Auflage'),publisher:T('Publisher or office','Verlag oder Herausgeber'),school:T('University','Hochschule'),doi:'DOI',url:'URL'};
const FF={article:'journal volume number pages',book:'editor edition publisher',incollection:'booktitle editor pages publisher',inproceedings:'booktitle editor pages publisher',techreport:'publisher number',phdthesis:'school',mastersthesis:'school',online:'publisher',misc:'publisher'};
function srcDialog(e){const isNew=!e;e||={key:'',type:'article',f:{}};const f={...e.f},form=el('form',{className:'grid'}),d=dialog(isNew?T('Enter a source','Quelle erfassen'):T('Edit source','Quelle bearbeiten'),form);
  const draw=()=>{const ty=form.type?.value||(FT[e.type]?e.type:'misc'),k=form.key?.value??e.key;for(const i of form.querySelectorAll('[data-f]'))f[i.dataset.f]=i.value;form.innerHTML=`<label class="f">${T('Type','Art')}<select name="type">${Object.entries(FT).map(([k,v])=>`<option value="${k}"${k==ty?' selected':''}>${v}</option>`).join('')}</select></label>${['author','title','year',...FF[ty].split(' '),'doi','url'].map(n=>`<label class="f">${FN[n]}<input data-f="${n}" name="f_${n}" value="${esc(f[n]||'')}"></label>`).join('')}<label class="f">${T('Key for citing (leave empty for a suggestion)','Kürzel zum Zitieren (leer für einen Vorschlag)')}<input name="key" value="${esc(k)}" autocapitalize="off" spellcheck="false"></label>`;form.type.onchange=draw};draw();
  const sub=async()=>{for(const i of form.querySelectorAll('[data-f]'))f[i.dataset.f]=i.value.trim();if(!f.title){toast(T('The title is missing','Der Titel fehlt'));form.f_title.focus();return}for(const k in f)if(!f[k])delete f[k];if(f.doi)f.doi=f.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i,'');
    const taken=new Set(lib.filter(x=>x!==e).map(x=>x.key));let key=form.key.value.trim().replace(/^@/,'').replace(/[^\p{L}\d_:.-]/gu,'');if(!key)key=Slides.newKey({f},taken);if(taken.has(key)){toast(T('This key is already used','Dieses Kürzel gibt es schon'));form.key.focus();return}
    const old=e.key;Object.assign(e,{key,type:form.type.value,f});if(isNew)lib.push(e);else if(old!=key){const s=cur.src.replace(new RegExp('@'+old.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\w:-])','g'),'@'+key);if(s!=cur.src)ed.replace(0,cur.src.length,s)}saveLib();d.close();run();drawSrc()};
  form.onsubmit=x=>{x.preventDefault();sub()};d.append(el('div',{className:'end'},...(isNew?[]:[btn(T('Delete','Löschen'),async()=>{if(!await ask(T('Delete this source?','Diese Quelle löschen?'),T('It is removed from the library of all presentations.','Sie wird aus der Bibliothek aller Präsentationen entfernt.'),T('Delete','Löschen')))return;lib.splice(lib.indexOf(e),1);saveLib();d.close();run();drawSrc()})]),btn(T('Cancel','Abbrechen'),()=>d.close()),btn(T('Save','Speichern'),sub,true)))}

/* ---------- design ---------- */
const meta=(k,v)=>{const s=Slides.setHead(cur.src,k,v);if(s!=cur.src){const a=Slides.head(cur.src).end,b=Slides.head(s).end;ed.replace(0,a,s.slice(0,b))}};
function drawLook(){const M=deck?.meta||{},P=$('pLook'),t=[['default',T('Light','Hell'),'#fff','#17212b'],['dark',T('Dark','Dunkel'),'#17202a','#f2f5f8'],['serif',T('Serif','Serif'),'#fff','#1d1d1f'],['black',T('Pictures','Bilder'),'#000','#f5f5f5']],AC=['#1c5fb0','#0b7a5a','#a8325e','#b8552f','#6a3fa0','#17212b'],pics=[...cur.files.keys()];
  const fld=(k,l,x='')=>`<label class="f">${l}<input data-m="${k}" value="${esc(M[k]||'')}" ${x}></label>`,sel=(k,l)=>`<label class="f">${l}<select data-m="${k}"><option value="">${T('None','Keines')}</option>${pics.map(n=>`<option${M[k]==n?' selected':''}>${esc(n)}</option>`).join('')}</select></label>`;
  P.innerHTML=`<h2>${T('Look','Aussehen')}</h2><div id="themes" role="radiogroup" aria-label="${T('Look','Aussehen')}">${t.map(([k,n,b,c])=>`<button role="radio" data-t="${k}" aria-checked="${(deck?.theme||'default')==k}"><span style="background:${b};color:${c}${k=='serif'?';font-family:Source Serif 4,serif':''}">Aa</span>${n}</button>`).join('')}</div>
  <h2>${T('Accent colour','Akzentfarbe')}</h2><div class="sw" role="radiogroup" aria-label="${T('Accent colour','Akzentfarbe')}">${AC.map(c=>`<button role="radio" data-a="${c}" style="background:${c}" aria-label="${c}" aria-checked="${deck?.accent==c}"></button>`).join('')}<input type="color" id="lAcc" value="${deck?.accent||'#1c5fb0'}" aria-label="${T('Own colour','Eigene Farbe')}"><button data-a="" style="width:auto;border-radius:7px;padding:0 12px">${T('Default','Standard')}</button></div>
  <h2>${T('Title slide','Titelfolie')}</h2><div class="grid">${fld('title',T('Title','Titel'))}${fld('subtitle',T('Subtitle','Untertitel'))}${fld('author',T('Author','Autor'))}${fld('institute',T('Organisation','Organisation'))}${fld('date',T('Date (today, or 2027-03-14)','Datum (today oder 2027-03-14)'))}${sel('data-background-image',T('Picture','Bild'))}</div>
  <h2>${T('On every slide','Auf jeder Folie')}</h2><div class="grid"><label class="ck"><input type="checkbox" id="lNum"${/^(true|yes)$/i.test(M['slide-number']||'')?' checked':''}>${T('Slide number','Foliennummer')}</label>${fld('footer',T('Footer','Fusszeile'))}${sel('logo','Logo')}<label class="f">${T('Language of the presentation','Sprache der Präsentation')}<select data-m="lang"><option value="de"${deck?.lang=='de'?' selected':''}>Deutsch</option><option value="en"${deck?.lang=='en'?' selected':''}>English</option></select></label></div>`;
  for(const b of P.querySelectorAll('[data-t]'))b.onclick=()=>{meta('theme',b.dataset.t);redo()};for(const b of P.querySelectorAll('[data-a]'))b.onclick=()=>{meta('accent',b.dataset.a);redo()};$('lAcc').onchange=e=>{meta('accent',e.target.value);redo()};$('lNum').onchange=e=>meta('slide-number',String(e.target.checked));
  for(const i of P.querySelectorAll('[data-m]'))i.onchange=()=>meta(i.dataset.m,i.value.trim());const redo=async()=>{await fresh();drawLook()}}

/* ---------- tabs and tools ---------- */
const TABS=[['Text','Text'],['Pics',T('Pictures','Bilder')],['Src',T('Sources','Quellen')],['Look','Design']];
function tabs(){const n=new Set((deck?.warn||[]).filter(w=>w.key).map(w=>w.key)).size;$('tabs').replaceChildren(...TABS.map(([k,t])=>{const b=el('button',{type:'button',role:'tab',textContent:t,onclick:()=>tab(k)});b.setAttribute('role','tab');b.setAttribute('aria-selected',!$('p'+k).hidden);if(k=='Src'&&n)b.append(el('i',{textContent:n}));return b}))}
function tab(k){for(const[x]of TABS)$('p'+x).hidden=x!=k;tabs();({Pics:drawPics,Src:drawSrc,Look:drawLook})[k]?.()}
const hidePop=()=>{$('pop').hidden=$('menu').hidden=true;$('more').setAttribute('aria-expanded',false)};
const near=(p,b)=>{p.hidden=false;const r=b.getBoundingClientRect();p.style.top=Math.max(8,Math.min(r.bottom+4,innerHeight-p.offsetHeight-8))+'px';p.style.left=clamp(r.left,8,innerWidth-p.offsetWidth-8)+'px';p.querySelector('button')?.focus({preventScroll:true})};
const kinds=[['text','list',T('Title and text','Titel und Text')],['pic','pic',T('Title and picture','Titel und Bild')],['half','pic',T('Text beside a half-page picture','Text neben halbseitigem Bild')],['full','pic',T('Whole-slide picture','Bild über die ganze Folie')],['cols','copy',T('Two columns','Zwei Spalten')],['sec','right',T('Section','Abschnitt')],['refs','cite',T('References','Literatur')]];
for(const[n,l,f,t]of[['plus',T('New slide','Neue Folie'),e=>{const P=$('pop');P.replaceChildren(...kinds.map(([k,i,t])=>{const b=el('button',{type:'button',onclick:async()=>{await fresh();newSlide(k)}});b.innerHTML=ic(i)+t;return b}));near(P,e.currentTarget)},T('Slide','Folie')],['pic',T('Insert pictures','Bilder einfügen'),()=>choose(true),T('Picture','Bild')],['sum',T('Insert a formula','Formel einfügen'),()=>formulas(),T('Formula','Formel')],['cite',T('Cite a source','Quelle zitieren'),()=>{if(!lib.length)return tab('Src');const p=ed.pos.head;ed.replace(p,p,'@',p+1);ed.suggest()},T('Source','Quelle')],
  ['list',T('List','Liste'),()=>{const s=ed.text,p=ed.pos.head,a=s.lastIndexOf('\n',p-1)+1;ed.replace(a,a,'- ',p+2);ed.focus()}],['pause',T('Show the rest on the next click','Rest erst beim nächsten Klick zeigen'),()=>block('. . .'),T('Step','Schritt')],['notes',T('Speaker notes','Notizen für dich'),()=>{block('::: {.notes}\nText\n:::',undefined,'Text');ed.focus()},T('Notes','Notizen')],['find',T('Search and replace','Suchen und ersetzen'),()=>ed.find()]]){const b=el('button',{type:'button',title:l,'aria-label':l,onclick:f});b.innerHTML=ic(n)+(t?esc(t):'');$('tools').append(b)}
const inMath=()=>{const s=ed.text,p=ed.pos.head,a=s.lastIndexOf('\n\n',p)+1,t=s.slice(a,p).replace(/\\\$|`[^`]*`/g,'');return(t.match(/\$\$/g)||[]).length%2||(t.replace(/\$\$/g,'').split('\n').pop().match(/\$/g)||[]).length%2||/\\begin\{(equation|align|gather)\*?\}(?![\s\S]*\\end\{\1)/.test(t)};
const FX=[[T('Building blocks','Bausteine'),['\\frac{a}{b}','x^{2}','x_{i}','\\sqrt{x}','\\sum_{i=1}^{n} x_i','\\prod_{i=1}^{n} x_i','\\int_{a}^{b} f(x)\\,dx','\\lim_{x \\to 0}','\\frac{\\partial f}{\\partial x}','\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}','\\begin{cases} a & x > 0 \\\\ b & x \\le 0 \\end{cases}','\\underbrace{x}_{\\text{Text}}']],[T('Statistics','Statistik'),['\\hat{\\beta}','\\bar{x}','\\operatorname{E}[Y]','\\operatorname{Var}(Y)','Y \\sim \\mathcal{N}(\\mu, \\sigma^2)','P(A \\mid B)','\\chi^2_{k}','X^\\top X','y_{ij} = \\beta_0 + \\beta_1 x_{ij} + b_i + \\varepsilon_{ij}','\\log\\frac{p}{1-p}']],[T('Symbols','Zeichen'),'\\alpha \\beta \\gamma \\delta \\varepsilon \\theta \\lambda \\mu \\pi \\rho \\sigma \\tau \\varphi \\chi \\psi \\omega \\Delta \\Sigma \\Omega \\infty \\partial \\nabla \\cdot \\times \\pm \\leq \\geq \\neq \\approx \\in \\to \\Rightarrow'.split(' ')]];
function formulas(){const d=dialog(T('Formula','Formel'),`<label class="f">LaTeX<textarea id="fT" autocapitalize="off" autocorrect="off" spellcheck="false" style="font-family:ui-monospace,Menlo,monospace"></textarea></label><div id="fP" style="min-height:84px;display:grid;place-items:center;overflow-x:auto;margin:8px 0;font-size:20px"></div>${FX.map(([t,l])=>`<h3>${t}</h3><div class="fx">${l.map(x=>`<button type="button" data-x="${esc(x)}" aria-label="${esc(x)}">${katex.renderToString(x,{throwOnError:false})}</button>`).join('')}</div>`).join('')}<p class="note">${T('Typing a backslash in the text also suggests commands. Own commands: \\newcommand{\\E}{\\mathbb{E}} on a line of its own.','Ein Backslash im Text schlägt Befehle ebenfalls vor. Eigene Befehle: \\newcommand{\\E}{\\mathbb{E}} auf einer eigenen Zeile.')}</p>`,{wide:true}),X=$('fT'),{from,to}=ed.pos;
  X.value=ed.text.slice(from,to).replace(/^\$+|\$+$/g,'').trim();const show=()=>{const s=X.value.trim();$('fP').innerHTML=s?katex.renderToString(s,{displayMode:true,throwOnError:false}):''};X.oninput=show;show();
  for(const b of d.querySelectorAll('[data-x]'))b.onclick=()=>{const a=X.selectionStart,t=(a&&/[\w}]/.test(X.value[a-1])?' ':'')+b.dataset.x;X.setRangeText(t,a,X.selectionEnd,'end');show()};
  const ins=big=>{const s=X.value.trim();d.close();if(!s)return;if(big&&!inMath()){if(to>from)ed.replace(from,to,'',from);block(`$$\n${s}\n$$`)}else{const t=inMath()?s:`$${s.replace(/\s*\n\s*/g,' ')}$`;ed.replace(from,to,t,from+t.length)}ed.focus()};
  d.append(el('div',{className:'end'},btn(T('Cancel','Abbrechen'),()=>d.close()),btn(T('In the line','In der Zeile'),()=>ins(false)),btn(T('On its own line','Eigene Zeile'),()=>ins(true),true)))}

/* ---------- files ---------- */
const dl=window.claude?.use?window.claude.use('downloads').catch(()=>null):null;
async function save(blob,name){name=name.replace(/[\\/:*?"<>|]/g,' ').replace(/\s+/g,' ').trim();
  if(window.claude){const d=await dl;if(!d)return toast(T('Saving is not possible in this preview','In dieser Vorschau lässt sich nichts sichern'));try{await d.save({filename:name,data:blob})}catch(e){console.warn(e)}return}
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare){const f=new File([blob],name,{type:blob.type});if(navigator.canShare({files:[f]}))try{await navigator.share({files:[f]});return}catch(e){if(e.name=='AbortError')return}}
  const a=el('a',{href:URL.createObjectURL(blob),download:name});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000)}
const CRC=new Uint32Array(256).map((_,n)=>{for(let k=0;k<8;k++)n=n&1?0xEDB88320^n>>>1:n>>>1;return n}),crc=b=>{let c=~0;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^c>>>8;return~c>>>0};
async function zip(files){const parts=[],dir=[];let off=0;for(const[n,c]of files){const name=new TextEncoder().encode(n),b=new Uint8Array(await new Blob([c]).arrayBuffer()),h=new DataView(new ArrayBuffer(30)),k=crc(b);h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x800,true);h.setUint16(12,0x21,true);h.setUint32(14,k,true);h.setUint32(18,b.length,true);h.setUint32(22,b.length,true);h.setUint16(26,name.length,true);parts.push(h,name,b);
    const d=new DataView(new ArrayBuffer(46));d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint16(14,0x21,true);d.setUint32(16,k,true);d.setUint32(20,b.length,true);d.setUint32(24,b.length,true);d.setUint16(28,name.length,true);d.setUint32(42,off,true);dir.push(d,name);off+=30+name.length+b.length}
  const n=dir.reduce((a,x)=>a+x.byteLength,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,n,true);e.setUint32(16,off,true);return new Blob([...parts,...dir,e],{type:'application/zip'})}
async function unzip(file){const b=await file.arrayBuffer(),v=new DataView(b);let e=b.byteLength-22;while(e>=0&&v.getUint32(e,true)!=0x06054b50)e--;if(e<0)throw Error('zip');const out=new Map();let p=v.getUint32(e+16,true),sum=0;for(let i=v.getUint16(e+10,true);i--;){const m=v.getUint16(p+10,true),c=v.getUint32(p+20,true),u=v.getUint32(p+24,true),nl=v.getUint16(p+28,true),o=v.getUint32(p+42,true),n=new TextDecoder().decode(new Uint8Array(b,p+46,nl));p+=46+nl+v.getUint16(p+30,true)+v.getUint16(p+32,true);if(/\/$|__MACOSX|\/\./.test(n))continue;if((sum+=u)>6e8)throw Error('size');
    const s=o+30+v.getUint16(o+26,true)+v.getUint16(o+28,true),d=new Blob([new Uint8Array(b,s,c)]);out.set(n,m==8?await new Response(d.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob():d)}return out}
const nameOf=()=>(deck?.title||T('Presentation','Präsentation')).slice(0,80);
async function saveProject(){await fresh();const c=new Set(deck.cited),qmd=tex()?'slides.tex':'slides.qmd',f=[[qmd,cur.src]];const b=lib.filter(e=>c.has(e.key));if(b.length)f.push(['refs.bib',Slides.toBib(b)]);if(Object.keys(cur.credits).length)f.push(['credits.json',JSON.stringify(cur.credits,null,1)]);for(const[n,x]of cur.files)f.push([n,x.blob]);await save(await zip(f),nameOf()+'.zip')}
const dataUrl=b=>new Promise(r=>{const x=new FileReader;x.onload=()=>r(x.result);x.readAsDataURL(b)});
async function whole(){await fresh();const d=await Slides.build(cur.src,{...env(),pic:async n=>{const f=cur.files.get(n)||cur.files.get(n.split('/').pop());return f?dataUrl(f.blob):''}}),h=Slides.inner(d)+d.slides.map(s=>s.notes).join('');return Slides.page(d,{math:Slides.mathCss($('mathcss').textContent,h),fonts:d.theme=='serif'?$('serif').textContent:$('fonts').textContent})}
async function exportHtml(){toast(T('Creating the file…','Datei wird erstellt…'));await save(new Blob([await whole()],{type:'text/html'}),nameOf()+'.html')}
async function pdf(){await fresh();const{root,v}=shadow($('print'),Slides.PRINT);v.textContent=accent(deck);const d=el('div',{className:deck.cls+' print'});d.innerHTML=Slides.inner(deck);root.append(d);let s=$('pg');if(!s){s=el('style',{id:'pg'});document.head.append(s)}s.textContent='@page{size:1280px 720px;margin:0}';
  // measured while visible, off to the side
  $('print').style.cssText='display:block;position:fixed;left:-5000px;top:0;width:1280px';await Promise.all([...root.querySelectorAll('img')].map(i=>i.decode().catch(()=>{})));await document.fonts.ready;for(const x of root.querySelectorAll('.s'))Slides.fit(x);$('print').style.cssText='';const t=document.title;document.title=nameOf();window.print();setTimeout(()=>document.title=t,1500)}
async function openFile(f){try{let src='',bib='',cr={},pics=[];
    if(/\.zip$/i.test(f.name)||f.type=='application/zip'){const z=await unzip(f),n=[...z.keys()],m=n.filter(x=>/\.(qmd|rmd|md|tex)$/i.test(x)&&!/readme/i.test(x)).sort((a,b)=>a.split('/').length-b.split('/').length)[0];if(!m)return toast(T('No presentation found in this file','In dieser Datei ist keine Präsentation'));src=await text(z.get(m));for(const x of n){if(/\.bib$/i.test(x))bib+='\n'+await text(z.get(x));else if(/credits\.json$/.test(x))try{cr=JSON.parse(await text(z.get(x)))}catch{}else if(/\.(png|jpe?g|webp|gif|svg)$/i.test(x))pics.push(new File([z.get(x)],x.split('/').pop(),{type:{png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',svg:'image/svg+xml'}[x.split('.').pop().toLowerCase()]}))}}
    else src=await text(f);
    await saveNow();await fill({id:uid(),src:src.replace(/\r\n?/g,'\n'),credits:Object.fromEntries(Object.entries(cr).filter(([,v])=>typeof v=='string'))},[]);dirty=true;for(const p of pics)try{await keepFile(p.name,await prep(p))}catch{}if(bib)add(Slides.parseBib(bib));later();await run();tab('Text')}
  catch(e){console.error(e);toast(T('This file could not be opened','Diese Datei liess sich nicht öffnen'),5000)}}
$('fOpen').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)openFile(f)};
async function fill(d,files){for(const f of cur.files.values())URL.revokeObjectURL(f.url);pick=null;pinned=-1;cur={id:d.id,src:d.src,credits:d.credits||{},files:new Map(files.map(([n,f])=>[n,{...f,url:URL.createObjectURL(f.blob)}]))};pref.set('last',d.id);deck=null;at=0;ed.load(cur.src);hist();while(running)await new Promise(r=>setTimeout(r,20));await run();
  const n=deck.slides.findIndex(s=>s.kind!='title');if(n>=0)go(n)}
async function openDeck(id){await saveNow();const d=await tx('decks','readonly',s=>s.get(id));if(!d)return false;const k=await tx('files','readonly',s=>s.getAllKeys(range(id))),v=await tx('files','readonly',s=>s.getAll(range(id)));await fill(d,k.map((x,i)=>[x.slice(id.length+1),v[i]]));$('saved').textContent=T('Saved on this device','Auf diesem Gerät gespeichert');return true}
async function newDeck(src=NEW(),files=[]){await saveNow();await fill({id:uid(),src},[]);for(const[n,b]of files)await keepFile(n,await prep(b));tab('Text');if(files.length)await run();dirty=true;later()}
async function decks(){await saveNow();const l=(await tx('decks','readonly',s=>s.getAll()).catch(()=>[])).sort((a,b)=>b.t-a.t),d=dialog(T('Presentations','Präsentationen'),'<div id="dks"></div>');
  for(const x of l){const o=el('button',{type:'button',onclick:()=>{d.close();openDeck(x.id)}});o.append(x.title||T('Untitled','Ohne Titel'),el('small',{textContent:`${x.n} ${T('slides','Folien')}, ${new Date(x.t).toLocaleString(DE?'de-CH':'en-GB',{dateStyle:'medium',timeStyle:'short'})}${x.id==cur.id?T(', open now',', gerade offen'):''}`}));const b=el('button',{type:'button',className:'sq',title:T('Delete','Löschen'),'aria-label':T('Delete','Löschen')+' '+x.title,onclick:async()=>{if(!await ask(T('Delete this presentation?','Diese Präsentation löschen?'),T(`"${x.title}" and its pictures are removed from this device.`,`«${x.title}» und ihre Bilder werden von diesem Gerät entfernt.`),T('Delete','Löschen')))return;await tx('decks','readwrite',s=>s.delete(x.id));await tx('files','readwrite',s=>s.delete(range(x.id)));if(x.id==cur.id){dirty=false;cur.id='';d.close();const n=l.find(y=>y.id!=x.id);n?openDeck(n.id):newDeck()}else b.parentNode.remove()}});b.innerHTML=ic('bin');$('dks').append(el('div',{className:'li'},o,b))}
  d.append(el('div',{className:'end'},btn(T('Open file','Datei öffnen'),()=>{d.close();$('fOpen').click()}),btn(T('New presentation','Neue Präsentation'),()=>{d.close();newDeck()},true)))}

/* ---------- presenting ---------- */
async function present(){hidePop();await fresh();const h=$('show');h.hidden=false;const{root,v}=shadow(h,Slides.PLAY+':host{display:block}');v.textContent=accent(deck);const s=el('div',{className:deck.cls});s.innerHTML=Slides.inner(deck);root.append(s);
  Slides.player(s,{fit:Slides.fit,lang:DE?'de':'en',notes:deck.slides.map(x=>x.notes),start:at,fsroot:h,auto:true,onexit:i=>{h.hidden=true;root.replaceChildren();go(i);$('present').focus()}})}

/* ---------- menu, help, example ---------- */
const EX=()=>`---
title: "${T('Reading a mixed model','Ein gemischtes Modell lesen')}"
subtitle: "${T('Example presentation','Beispielpräsentation')}"
date: today
lang: ${DE?'de':'en'}
bibliography: refs.bib
title-slide-attributes:
  data-background-image: ${T('hills.png','huegel.png')}
format:
  revealjs:
    theme: default
    slide-number: true
    slide-sources: true
    width: 1280
    height: 720
---

\\newcommand{\\N}{\\mathcal{N}}

## ${T('The model','Das Modell')}

$$
y_{ij} = \\underbrace{\\beta_0 + \\beta_1 x_{ij}}_{\\text{${T('fixed','fest')}}} + \\underbrace{b_i}_{\\text{${T('random','zufällig')}}} + \\varepsilon_{ij}
$$

- ${T('Each group gets its own intercept','Jede Gruppe erhält einen eigenen Achsenabschnitt')} $b_i \\sim \\N(0, \\sigma_b^2)$
- ${T('Fitted by REML in lme4','Geschätzt mit REML in lme4')} [@bates2015]

. . .

- ${T('Theory in','Theorie in')} @pinheiro2000

::: {.notes}
${T('Only you see these notes, in the speaker view (key S).','Diese Notizen siehst nur du, in der Notizenansicht (Taste S).')}
:::

## ${T('Text beside a picture','Text neben einem Bild')} {background-image="${T('hills.png','huegel.png')}" background-position="right" background-size="50%"}

- ${T('Tap the picture to place it differently','Tippe das Bild an, um es anders zu platzieren')}
- ${T('The credit is kept with the picture','Die Bildquelle bleibt beim Bild')}

## ${T('Two columns','Zwei Spalten')}

:::: {.columns}
::: {.column width="45%"}
${T('A free picture can be dragged on the slide.','Ein freies Bild lässt sich auf der Folie ziehen.')}

$$\\operatorname{ICC} = \\frac{\\sigma_b^2}{\\sigma_b^2 + \\sigma^2}$$
:::
::: {.column width="55%"}
![${T('Drawn for this example','Für dieses Beispiel gezeichnet')}](${T('hills.png','huegel.png')})
:::
::::
`;
const EXB='@article{bates2015,author={Bates, Douglas and Mächler, Martin and Bolker, Ben and Walker, Steve},title={Fitting Linear Mixed-Effects Models Using {lme4}},journal={Journal of Statistical Software},volume={67},number={1},pages={1--48},year={2015},doi={10.18637/jss.v067.i01}}\n@book{pinheiro2000,author={Pinheiro, José C. and Bates, Douglas M.},title={Mixed-Effects Models in {S} and {S-PLUS}},publisher={Springer},year={2000},doi={10.1007/b98882}}';
async function example(){const c=el('canvas');c.width=1600;c.height=1000;const x=c.getContext('2d'),g=x.createLinearGradient(0,0,0,700);g.addColorStop(0,'#f6c26b');g.addColorStop(1,'#fbe9c8');x.fillStyle=g;x.fillRect(0,0,1600,1000);x.fillStyle='#fff6df';x.beginPath();x.arc(1080,300,92,0,7);x.fill();
  ['#d9a35f','#b67a48','#7d5a44','#46423f'].forEach((k,i)=>{x.fillStyle=k;x.beginPath();x.moveTo(0,1000);for(let p=0;p<=1600;p+=8)x.lineTo(p,470+i*125+Math.sin(p/(210-i*22)+i*1.9)*(62-i*7)+Math.sin(p/(83+i*9)+i)*24);x.lineTo(1600,1000);x.fill()});const b=await new Promise(r=>c.toBlob(r,'image/png'));add(Slides.parseBib(EXB));$('toast').hidden=true;await newDeck(EX(),[[T('hills.png','huegel.png'),b]]);cur.credits[T('hills.png','huegel.png')]=T('Own drawing','Eigene Zeichnung');later();run()}
function help(){const r=[['## '+T('Title','Titel'),T('New slide. # starts a section, --- a slide without title.','Neue Folie. # beginnt einen Abschnitt, --- eine Folie ohne Titel.')],['$\\beta_1$   $$ … $$',T('Formula in the line, on its own line','Formel in der Zeile, auf eigener Zeile')],['\\newcommand{\\E}{\\mathbb{E}}',T('Own LaTeX command, on a line of its own','Eigener LaTeX-Befehl, auf eigener Zeile')],['[@bates2015, '+T('p.','S.')+' 3]   @bates2015',T('Source in brackets, in the sentence','Quelle in Klammern, im Satz')],['![Text](bild.jpg){width="60%"}',T('Picture with caption','Bild mit Legende')],['. . .',T('Show the rest on the next click','Rest erst beim nächsten Klick zeigen')],['::: {.incremental}\n- a\n- b\n:::',T('List point by point','Liste Punkt für Punkt')],['::: {.notes}\nText\n:::',T('Speaker notes','Notizen')],['::: {.callout-note title="Satz"}\nText\n:::',T('Box. Also tip, important, warning.','Kasten. Auch tip, important, warning.')],['^[Text]   [Text]{.alert}',T('Footnote, highlight','Fussnote, Hervorhebung')],['\\begin{frame}{Titel} … \\end{frame}',T('Beamer slides work too: itemize, block, columns, align, \\cite, \\includegraphics. TikZ and packages do not.','Beamer-Folien gehen auch: itemize, block, columns, align, \\cite, \\includegraphics. TikZ und Pakete nicht.')]],k=[['Ctrl Enter',T('Present','Präsentieren')],['Ctrl S',T('Save project','Projekt sichern')],['→ ←',T('Next, back','Weiter, zurück')],['O',T('Overview','Übersicht')],['S',T('Speaker view with notes and time','Notizenansicht mit Zeit')],['F',T('Full screen','Vollbild')],['B',T('Black screen','Schwarzer Bildschirm')]];
  const t=l=>`<table class="h">${l.map(([a,b])=>`<tr><td><code>${esc(a)}</code></td><td>${esc(b)}</td></tr>`).join('')}</table>`,d=dialog(T('Help','Hilfe'),t(r)+`<h3>${T('Keys','Tasten')}</h3>`+t(k)+`<p class="note">${T('While presenting, tap a picture to enlarge it. Everything is stored in this browser only, so save important presentations as a project.','Beim Präsentieren vergrössert ein Tipp auf ein Bild dieses. Alles liegt nur in diesem Browser, sichere wichtige Präsentationen deshalb als Projekt.')}</p>`,{wide:true});d.append(el('div',{className:'end'},btn(T('Close','Schliessen'),()=>d.close(),true)))}
function menu(){const M=$('menu');M.replaceChildren();const it=(i,t,f)=>{const b=el('button',{type:'button',onclick:()=>{hidePop();f()}});b.innerHTML=ic(i)+esc(t);M.append(b)};
  it('plus',T('New presentation','Neue Präsentation'),()=>newDeck());it('list',T('All presentations','Alle Präsentationen'),decks);it('open',T('Open file','Datei öffnen'),()=>$('fOpen').click());M.append(el('hr'));it('save',T('Save project (.zip)','Projekt sichern (.zip)'),saveProject);it('play',T('Save as web page (.html)','Als Webseite sichern (.html)'),exportHtml);if(!window.claude)it('print',T('PDF or print','PDF oder drucken'),pdf);M.append(el('hr'));it('pic',T('Open the example','Beispiel öffnen'),example);it('help',T('Help','Hilfe'),help);M.append(el('hr'));
  const s=(l,v,o,f)=>{const x=el('select',{onchange:()=>f(x.value)});for(const[k,t]of o)x.append(new Option(t,k,false,k==v));M.append(el('label',{},l,x))};s(T('Appearance','Darstellung'),pref.get('theme','system'),[['system','System'],['light',T('Light','Hell')],['dark',T('Dark','Dunkel')]],v=>{pref.set('theme',v);theme(v)});s(T('Language','Sprache'),DE?'de':'en',[['de','Deutsch'],['en','English']],async v=>{pref.set('lang',v);await saveNow();location.reload()});near(M,$('more'));$('more').setAttribute('aria-expanded',true)}
icon('undo','undo',T('Undo','Rückgängig'));icon('redo','redo',T('Redo','Wiederholen'));icon('present','play',T('Present','Präsentieren'),`<b>${T('Present','Präsentieren')}</b>`);icon('more','more',T('More','Mehr'));
$('undo').onclick=()=>ed.undo();$('redo').onclick=()=>ed.redo();$('present').onclick=present;$('more').onclick=()=>$('menu').hidden?menu():hidePop();$('deck').onclick=decks;$('deck').title=T('All presentations','Alle Präsentationen');
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#menu,#pop,#more'))hidePop()},true);addEventListener('keydown',e=>{if(e.key=='Escape')hidePop();if((e.ctrlKey||e.metaKey)&&e.key=='s'&&!e.defaultPrevented){e.preventDefault();saveProject()}});
$('drop').textContent=T('Drop pictures, sources or a project','Bilder, Quellen oder ein Projekt ablegen');let dg=0;const hasF=e=>[...(e.dataTransfer?.types||[])].includes('Files');
addEventListener('dragenter',e=>{if(hasF(e)){dg++;$('drop').hidden=false}});addEventListener('dragleave',e=>{if(hasF(e)&&--dg<=0){dg=0;$('drop').hidden=true}});addEventListener('dragover',e=>{if(hasF(e))e.preventDefault()},true);
addEventListener('drop',async e=>{if(!hasF(e))return;e.preventDefault();e.stopPropagation();dg=0;$('drop').hidden=true;const l=[...e.dataTransfer.files],p=l.filter(f=>/^image\//.test(f.type)),b=l.filter(f=>/\.(bib|ris|json)$/i.test(f.name)),z=l.find(f=>/\.(zip|qmd|r?md|tex)$/i.test(f.name));if(z)return openFile(z);for(const f of b){const x=parseAny(await text(f));if(x)add(x)}if(p.length)addPics(p,$('pPics').hidden)},true);
if(window.visualViewport){const v=visualViewport,f=()=>{const kb=innerHeight-v.height>120&&v.scale<1.05;document.body.style.setProperty('--vh',kb?v.height+'px':'');document.body.classList.toggle('kb',kb);if(kb)scrollTo(0,0)};v.addEventListener('resize',f)}
if('serviceWorker' in navigator&&!window.claude&&/^https?:/.test(location.protocol))addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(console.error));

(async()=>{tabs();try{lib=await tx('kv','readonly',s=>s.get('lib'))||[]}catch(e){fail(e)}
  let ok=false;try{const id=pref.get('last','');ok=id&&await openDeck(id);if(!ok){const l=await tx('decks','readonly',s=>s.getAll());l.sort((a,b)=>b.t-a.t);ok=l.length&&await openDeck(l[0].id)}}catch(e){fail(e)}
  if(!ok)await newDeck();navigator.storage?.persist?.().catch(()=>{})})();
window.slides={ed,run,fresh,whole,saveProject,zip,unzip,openFile,addPics,get deck(){return deck},get cur(){return cur},get lib(){return lib}};
}
