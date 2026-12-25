// Shows the slides. The function is also written into saved web pages.
const PLAY=`
.deck.play{width:100%;height:100%;user-select:none;-webkit-user-select:none;touch-action:pan-y;outline:0;cursor:default}
.play .s{visibility:hidden;opacity:0;transition:opacity .22s,visibility 0s .22s}.play .s.on{visibility:visible;opacity:1;transition:opacity .22s;z-index:1}
.play .s .pic.z img{cursor:zoom-in}
.play.tr-none .s,.play.tr-none .s.on{transition:none}.play.tr-push .s{opacity:1;translate:100% 0;transition:translate .4s cubic-bezier(.3,.7,.2,1),visibility 0s .4s}.play.tr-push .s.past{translate:-100% 0}.play.tr-push .s.on{translate:0 0;transition:translate .4s cubic-bezier(.3,.7,.2,1)}
.play.tr-zoom .s{scale:.94}.play.tr-zoom .s.on{scale:1;transition:opacity .28s,scale .28s}.play.all .s{translate:none!important;scale:none!important}
.s [data-f]{transition:opacity .25s}.s.hide [data-f].off{opacity:0;pointer-events:none}
.play .ui{position:absolute;z-index:5;right:calc(10px + env(safe-area-inset-right,0px));bottom:calc(10px + env(safe-area-inset-bottom,0px));display:flex;gap:2px;padding:3px;border-radius:10px;background:#101418d9;color:#fff;transition:opacity .25s;font:600 14px/1 system-ui,sans-serif}
.play.idle .ui{opacity:0;pointer-events:none}.play.idle{cursor:none}.play .ui button{min-width:44px;height:44px;border:0;border-radius:7px;background:none;color:inherit;font:inherit;display:grid;place-items:center;cursor:pointer;padding:0 6px}.play .ui button:focus-visible{outline:2px solid #fff;outline-offset:-3px}@media(hover:hover){.play .ui button:hover{background:#ffffff26}}
.play .ui svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.play .zoomed{position:absolute;inset:0;z-index:6;background:#000;display:grid;place-items:center;cursor:zoom-out}.play .zoomed img{max-width:100%;max-height:100%;width:100%;height:100%;object-fit:contain}
.play .blank{position:absolute;inset:0;z-index:7;background:#000}
.play.all{background:#8a8f94;overflow:auto;touch-action:auto}.play.all .s{visibility:visible;opacity:1;transition:none;cursor:pointer}.play.all .s.on{outline:10px solid var(--acc)}.play.all .s *{pointer-events:none}
@media(prefers-reduced-motion:reduce){.play .s,.play .s.on,.play .ui,.s [data-f]{transition:none!important}}`;
/* Shows the slides: keys, touch, overview, zoom, speaker view. It is also written into exported files, so it only uses its arguments. */
function player(stage,o){
  o=o||{};const doc=stage.ownerDocument,win=doc.defaultView,S=[...stage.querySelectorAll('.s')],de=o.lang=='de',ac=new win.AbortController(),on=(e,t,f,x)=>e.addEventListener(t,f,{signal:ac.signal,...x});
  let i=0,st=0,all=false,idleT,spk=null,t0=Date.now(),z=1,own=false,lock=null,gone=false;
  stage.classList.add('play');stage.tabIndex=-1;
  const lay=()=>{const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;if(all){const n=w>1500?5:w>1000?4:w>620?3:2,g=14,cw=(w-g*(n+1))/n;S.forEach((s,k)=>{s.style.transform=`translate(${g+(k%n)*(cw+g)}px,${g+Math.floor(k/n)*(cw*.5625+g)}px) scale(${cw/1280})`})}
    else{z=Math.min(w/1280,h/720);const f=`translate(${(w-1280*z)/2}px,${(h-720*z)/2}px) scale(${z})`;S.forEach(s=>s.style.transform=f)}};
  const steps=k=>+S[k].dataset.steps||0,done=()=>all||zoomed()||blank();
  const show=(n,s)=>{i=Math.max(0,Math.min(n,S.length-1));st=Math.max(0,Math.min(s,steps(i)));S.forEach((x,k)=>{x.classList.toggle('on',k==i);x.classList.toggle('past',k<i);x.classList.add('hide');x.setAttribute('aria-hidden',k!=i);x.inert=!all&&k!=i});for(const f of S[i].querySelectorAll('[data-f]'))f.classList.toggle('off',+f.dataset.f>st);if(num)num.textContent=`${i+1} / ${S.length}`;if(o.hash)try{win.history.replaceState(null,'','#'+(i+1))}catch(e){}speak();o.onmove&&o.onmove(i)};
  const next=()=>st<steps(i)?show(i,st+1):i<S.length-1&&show(i+1,0),prev=()=>st>0?show(i,st-1):i>0&&show(i-1,99);
  const overview=v=>{all=v;stage.classList.toggle('all',v);stage.scrollTop=0;lay();show(i,st);if(v){const r=S[i].getBoundingClientRect(),q=stage.getBoundingClientRect();stage.scrollTop=r.top-q.top-(q.height-r.height)/2}};
  const zoomed=()=>stage.querySelector('.zoomed'),blank=()=>stage.querySelector('.blank');
  const zoom=img=>{const d=doc.createElement('div'),c=doc.createElement('img');d.className='zoomed';c.src=img.src;c.alt=img.alt;d.append(c);stage.append(d)};
  const full=()=>{const f=doc.fullscreenElement||doc.webkitFullscreenElement;own=!!f;try{const r=f?(doc.exitFullscreen||doc.webkitExitFullscreen).call(doc):(o.fsroot||stage).requestFullscreen?(o.fsroot||stage).requestFullscreen():(o.fsroot||stage).webkitRequestFullscreen();r&&r.catch&&r.catch(()=>{})}catch(e){}};
  const exit=()=>{if(!o.onexit||gone)return;gone=true;lock&&lock.release().catch(()=>{});if(spk&&!spk.closed)spk.close();if(doc.fullscreenElement)doc.exitFullscreen().catch(()=>{});ac.abort();clearTimeout(idleT);clearInterval(tick);ro.disconnect();o.onexit(i)};
  // speaker view in a second window: this slide, the next one, notes and time
  const speaker=()=>{if(spk&&!spk.closed){spk.focus();return}t0=Date.now();try{spk=win.open('','speaker','width=1100,height=700')}catch(e){}if(!spk)return;const d=spk.document;d.title=de?'Notizen':'Speaker view';d.body.replaceChildren();d.head.replaceChildren();
    for(const c of [...doc.querySelectorAll('style')].filter(c=>/font-face/.test(c.textContent)).concat([...stage.getRootNode().querySelectorAll('style')]))d.head.append(d.importNode(c,true));
    const c=d.createElement('style');c.textContent='html,body{height:100%}body{margin:0!important;display:grid!important;grid-template:auto minmax(0,1fr)/1.5fr 1fr;gap:14px;padding:14px;box-sizing:border-box;background:#15191d;color:#f1f3f5;font:22px/1.45 system-ui,sans-serif;overflow:hidden}.v{position:relative;aspect-ratio:16/9;overflow:hidden}.v.deck .s{visibility:visible;opacity:1}#n{grid-row:1/3;grid-column:2;overflow:auto;display:flex;flex-direction:column;gap:14px}#x{line-height:1.5}#x p{margin:0 0 .6em}#t{font-size:44px;font-weight:700;font-variant-numeric:tabular-nums;align-self:start}#t small{font-size:20px;font-weight:400;margin-left:1em}';d.head.append(c);
    for(const[id,t]of[['a','div'],['n','div'],['t','div']]){const e=d.createElement(t);e.id=id;d.body.append(e)}const v=d.createElement('div');v.id='b';const x=d.createElement('div');x.id='x';d.getElementById('n').append(v,x);
    d.addEventListener('keydown',key);d.getElementById('a').onclick=next;spk.addEventListener('resize',speak);speak()};
  const speak=()=>{if(!spk||spk.closed)return;const d=spk.document,put=(id,k)=>{const b=d.getElementById(id);if(!b)return;b.className=stage.className.replace(/\b(play|idle|all)\b/g,'')+' v';b.replaceChildren();if(!S[k])return;const s=d.importNode(S[k],true);s.className=s.className.replace(/\b(on|hide)\b/g,'')+(id=='a'?' hide':'');s.inert=false;s.style.transform=`scale(${b.clientWidth/1280})`;b.append(s)};put('a',i);put('b',i+1);const x=d.getElementById('x');x.innerHTML=(o.notes||[])[i]||'';clock()};
  const clock=()=>{if(!spk||spk.closed)return;const s=Math.floor((Date.now()-t0)/1000),e=spk.document.getElementById('t');if(e)e.innerHTML=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}<small>${i+1} / ${S.length}</small>`};
  const tick=setInterval(clock,1000);
  const key=e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;const k=e.key;let u=true;
    if(k=='Escape'){if(zoomed())zoomed().remove();else if(blank())blank().remove();else if(all)overview(false);else if(o.onexit)exit();else overview(true)}
    else if(zoomed()){zoomed().remove()}
    else if(all&&(k=='Enter'||k==' '))overview(false);
    else if(all&&k=='ArrowRight')show(i+1,0);else if(all&&k=='ArrowLeft')show(i-1,0);
    else if(k=='ArrowRight'||k=='ArrowDown'||k=='PageDown'||k==' '&&!e.shiftKey||k=='Enter'){const q=e.composedPath()[0];if(k=='Enter'&&q&&q.closest&&q.closest('button,a'))return;blank()?blank().remove():next()}
    else if(k=='ArrowLeft'||k=='ArrowUp'||k=='PageUp'||k==' '||k=='Backspace')prev();
    else if(k=='Home')show(0,0);else if(k=='End')show(S.length-1,0);
    else if(k=='f'||k=='F')full();else if(k=='o'||k=='O')overview(!all);else if(k=='s'||k=='S'||k=='n')speaker();
    else if(k=='b'||k=='B'||k=='.'){if(blank())blank().remove();else{const d=doc.createElement('div');d.className='blank';stage.append(d)}}
    else u=false;if(u){e.preventDefault();e.stopPropagation()}};
  const wake=()=>{stage.classList.remove('idle');clearTimeout(idleT);idleT=setTimeout(()=>stage.classList.add('idle'),2600)};
  const ui=doc.createElement('div');ui.className='ui';const ic={prev:'<path d="M15 5l-7 7 7 7"/>',next:'<path d="M9 5l7 7-7 7"/>',grid:'<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',note:'<path d="M4 5h16v11H4zM9 20h6M12 16v4"/>',full:'<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>'};
  let num;const bt=(n,l,f)=>{const b=doc.createElement('button');b.type='button';b.title=l;b.setAttribute('aria-label',l);b.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true">${ic[n]}</svg>`;b.onclick=e=>{e.stopPropagation();f()};ui.append(b)};
  bt('prev',de?'Zurück':'Back',prev);num=doc.createElement('button');num.type='button';num.title=de?'Übersicht (O)':'Overview (O)';num.onclick=e=>{e.stopPropagation();overview(!all)};ui.append(num);bt('next',de?'Weiter':'Next',next);
  bt('note',de?'Notizen (S)':'Speaker view (S)',speaker);bt('full',de?'Vollbild (F)':'Full screen (F)',full);if(o.onexit)bt('x',de?'Beenden (Esc)':'Close (Esc)',exit);
  stage.append(ui);let down=null,moved=false;
  on(stage,'pointerdown',e=>{down={x:e.clientX,y:e.clientY};moved=false;wake()});on(stage,'pointermove',wake);
  on(stage,'pointerup',e=>{if(!down||all)return;const dx=e.clientX-down.x,dy=e.clientY-down.y;down=null;if(Math.abs(dx)>50&&Math.abs(dx)>1.5*Math.abs(dy)){moved=true;if(!zoomed())dx<0?next():prev()}});
  on(stage,'click',e=>{if(moved){moved=false;return}const x=e.target;if(x.closest('.ui'))return;if(zoomed()){zoomed().remove();return}if(blank()){blank().remove();return}
    if(all){const s=x.closest('.s');if(s){i=S.indexOf(s);st=0;overview(false)}return}
    const a=x.closest('a');if(a){const h=a.getAttribute('href')||'';if(h[0]=='#'){e.preventDefault();const id=h.slice(1),k=S.findIndex(s=>[...s.querySelectorAll('[id]')].some(n=>n.id==id));if(k>=0)show(k,99)}return}
    if(x.matches('.pic.z img')){zoom(x);return}
    const r=stage.getBoundingClientRect();e.clientX-r.left<r.width*.22?prev():next()});
  on(o.keys||win,'keydown',key);
  const ro=new win.ResizeObserver(()=>{lay()});ro.observe(stage);lay();
    if(o.hash)on(win,'hashchange',()=>{const n=parseInt(win.location.hash.slice(1));if(n&&n-1!=i)show(n-1,0)});
  // the screen stays on, and leaving full screen with Esc also ends the show in the app
  const awake=()=>{try{win.navigator.wakeLock&&doc.visibilityState=='visible'&&win.navigator.wakeLock.request('screen').then(l=>{lock=l;if(gone)l.release()}).catch(()=>{})}catch(e){}};awake();on(doc,'visibilitychange',awake);
  if(o.auto){on(doc,'fullscreenchange',()=>{if(!doc.fullscreenElement&&!own)exit();own=false});full();own=false}
  show(o.start||(o.hash&&parseInt(win.location.hash.slice(1))-1)||0,0);wake();stage.focus({preventScroll:true});
  return{next,prev,show,exit,full,overview,get at(){return i}}}

