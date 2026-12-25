/* What a presentation looks like: themes, layouts, and the way from the stored slides to HTML.
   A slide is {id, layout, bg, notes, els}. An element is {id, t:'text'|'pic'|'shape'|'table', ph, box, s, ...}.
   ph names the place in the layout. Without a box of its own the element takes the box of that place, so a new layout moves it along. */
const W=1280,H=720;
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');

/* ---------- fonts ---------- */
// css: stack on the slide, ppt: font for PowerPoint, which has none of the built-in ones
const FONTS={hanken:{n:'Hanken Grotesk',css:"'Hanken Grotesk',Arial,sans-serif",ppt:'Arial'},serif:{n:'Source Serif',css:"'Source Serif 4',Georgia,serif",ppt:'Georgia'},outfit:{n:'Outfit',css:"Outfit,'Century Gothic',sans-serif",ppt:'Century Gothic'},barlow:{n:'Barlow Condensed',css:"'Barlow Condensed','Arial Narrow',sans-serif",ppt:'Arial Narrow'},nunito:{n:'Nunito',css:"Nunito,'Trebuchet MS',sans-serif",ppt:'Trebuchet MS'}};

/* ---------- themes ---------- */
/* c: colours of normal slides, t: colours of title and section slides (missing ones come from c). 'acc' stands for the accent, so an own accent colour carries over.
   d(kind): shapes behind the content, [r|e, x, y, w, h, colour], kind is title, section or page. */
const THEMES=[
{id:'klar',n:['Clear','Klar'],hd:'hanken',bd:'hanken',hw:700,c:{bg:'#ffffff',ink:'#17212b',mute:'#5a6875',acc:'#1c5fb0',acc2:'#f2a33a',soft:'#eef2f6'},t:{bg:'acc',ink:'#ffffff',mute:'#dbe7f5',acc:'#ffffff'},d:()=>[]},
{id:'nacht',n:['Night','Nacht'],hd:'outfit',bd:'outfit',hw:600,c:{bg:'#141b26',ink:'#f3f6fa',mute:'#a9b7c8',acc:'#6fb1ff',acc2:'#b58cff',soft:'#212c3b'},t:{},d:k=>k=='page'?[]:[['e',1010,-220,520,520,'acc'],['e',1120,330,270,270,'acc2']]},
{id:'zeitung',n:['Editorial','Zeitung'],hd:'serif',bd:'serif',hw:600,c:{bg:'#ffffff',ink:'#1a1a1c',mute:'#5d5d62',acc:'#b3182f',acc2:'#2e5f7c',soft:'#f3f3f3'},t:{},d:k=>k=='page'?[['r',72,0,72,16,'acc']]:[['r',96,0,120,170,'acc']]},
{id:'wasser',n:['Water','Wasser'],hd:'hanken',bd:'hanken',hw:700,c:{bg:'#ffffff',ink:'#0d2f3e',mute:'#4d6d7b',acc:'#0a7490',acc2:'#62c3d0',soft:'#e6f3f6'},t:{bg:'#0b3d53',ink:'#ffffff',mute:'#c4e3ec',acc:'#62c3d0'},d:k=>k=='page'?[['e',1150,626,230,230,'soft']]:[['e',-240,560,1000,560,'#0a7490'],['e',480,590,1150,600,'#62c3d0']]},
{id:'plakat',n:['Poster','Plakat'],hd:'barlow',bd:'barlow',hw:700,z:1.16,c:{bg:'#ffd23f',ink:'#141414',mute:'#4a3f12',acc:'#c8102e',acc2:'#141414',soft:'#ffe58c'},t:{},d:k=>k=='page'?[]:[['r',0,624,1280,96,'acc']]},
{id:'galerie',n:['Gallery','Galerie'],hd:'hanken',bd:'hanken',hw:500,c:{bg:'#000000',ink:'#f5f5f5',mute:'#a8a8a8',acc:'#ffffff',acc2:'#7d7d7d',soft:'#1c1c1c'},t:{},d:()=>[]},
{id:'wald',n:['Forest','Wald'],hd:'serif',bd:'hanken',hw:600,c:{bg:'#ffffff',ink:'#17281f',mute:'#53665b',acc:'#1f5a3f',acc2:'#e0a526',soft:'#edf3ee'},t:{bg:'acc',ink:'#ffffff',mute:'#d3e4da',acc:'#f3cd6d'},d:k=>k=='page'?[['r',0,0,28,720,'acc']]:[['r',1110,0,170,720,'acc2']]},
{id:'koralle',n:['Coral','Koralle'],hd:'nunito',bd:'nunito',hw:800,c:{bg:'#ffffff',ink:'#33201d',mute:'#765c57',acc:'#d1402b',acc2:'#ffb59c',soft:'#fff0eb'},t:{bg:'#ff7a62',ink:'#2b1411',mute:'#4f2720',acc:'#2b1411',acc2:'#ffc0ab'},d:k=>k=='page'?[['e',-60,-60,120,120,'acc2']]:[['e',860,300,680,680,'acc2']]},
{id:'raster',n:['Swiss','Raster'],hd:'hanken',bd:'hanken',hw:800,num:'#ffffff',c:{bg:'#ffffff',ink:'#0a0a0a',mute:'#5c5c5c',acc:'#d8140a',acc2:'#0a0a0a',soft:'#f1f1f1'},t:{},d:k=>k=='page'?[['r',1190,660,90,60,'acc']]:[['r',0,0,1280,150,'acc']]},
{id:'stein',n:['Stone','Stein'],hd:'outfit',bd:'outfit',hw:500,c:{bg:'#e6e6e3',ink:'#24272d',mute:'#5b6068',acc:'#2f5d8a',acc2:'#c0673a',soft:'#f4f4f2'},t:{bg:'#24272d',ink:'#f4f4f2',mute:'#b9bdc4',acc:'#e08a5c'},d:k=>k=='page'?[]:[['r',0,690,1280,30,'acc']]}];
const themeOf=d=>THEMES.find(t=>t.id==d.theme)||THEMES[0];
const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
const contrast=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};

/* ---------- layouts ---------- */
const L=(id,n,...slots)=>({id,n,kind:id=='title'?'title':id=='section'?'section':'page',slots:slots.map(([role,x,y,w,h,s={}],i)=>({k:role+slots.slice(0,i).filter(q=>q[0]==role).length,role,box:[x,y,w,h],s}))});
const T0=['title',72,46,1136,96];
const LAYOUTS=[
L('title',['Title slide','Titelfolie'],['title',96,196,960,216,{size:76,va:'b'}],['sub',96,430,900,100]),
L('text',['Title and text','Titel und Text'],T0,['body',72,164,1136,484]),
L('picR',['Picture on the right','Bild rechts'],['title',72,46,560,130],['body',72,196,560,452],['pic',690,0,590,720]),
L('picL',['Picture on the left','Bild links'],['pic',0,0,590,720],['title',650,46,558,130],['body',650,196,558,452]),
L('pic',['Title and picture','Titel und Bild'],T0,['pic',72,160,1136,440],['cap',72,608,1136,42]),
L('full',['Whole-slide picture','Ganzes Bild'],['pic',0,0,1280,720,{scrim:1}],['title',72,520,1136,140,{va:'b',size:54,on:1}]),
L('two',['Two columns','Zwei Spalten'],T0,['body',72,164,546,484],['body',662,164,546,484]),
L('three',['Three columns','Drei Spalten'],T0,['label',72,164,350,50],['label',465,164,350,50],['label',858,164,350,50],['body',72,222,350,426,{size:24}],['body',465,222,350,426,{size:24}],['body',858,222,350,426,{size:24}]),
L('compare',['Comparison','Vergleich'],T0,['label',72,164,546,54],['label',662,164,546,54],['body',72,226,546,422],['body',662,226,546,422]),
L('pics2',['Two pictures','Zwei Bilder'],T0,['pic',72,160,558,440],['pic',650,160,558,440],['cap',72,608,558,42],['cap',650,608,558,42]),
L('pics3',['Three pictures','Drei Bilder'],T0,['pic',72,160,366,400],['pic',457,160,366,400],['pic',842,160,366,400],['cap',72,568,366,80],['cap',457,568,366,80],['cap',842,568,366,80]),
L('mosaic',['Picture wall','Bilderwand'],['pic',0,0,780,720],['pic',788,0,492,356],['pic',788,364,492,356]),
L('section',['Section','Abschnitt'],['title',96,226,960,186,{size:64,va:'b'}],['sub',96,430,900,100,{size:28}]),
L('quote',['Quote','Zitat'],['quote',140,150,1000,330],['sub',140,500,1000,70,{size:26}]),
L('number',['Big number','Grosse Zahl'],['number',96,140,1088,260],['sub',96,416,1000,150,{size:34}]),
L('only',['Title only','Nur Titel'],T0),
L('blank',['Blank','Leer'])];
const layoutOf=s=>LAYOUTS.find(l=>l.id==s.layout)||LAYOUTS[1];
const slotOf=(s,e)=>e.ph&&layoutOf(s).slots.find(q=>q.k==e.ph);
const boxOf=(s,e)=>e.box||slotOf(s,e)?.box||[400,260,480,200];
// Text styles by role: size in px on the 1280 x 720 slide
const ROLE={title:{size:46,font:'hd',b:1,lh:1.1,va:'t'},sub:{size:32,color:'mute',lh:1.3},body:{size:28,lh:1.34,list:1},label:{size:28,font:'hd',b:1,color:'acc',va:'b'},cap:{size:20,color:'mute'},quote:{size:46,font:'hd',va:'m',lh:1.25},number:{size:210,font:'hd',b:1,color:'acc',va:'b',lh:1},text:{size:28,lh:1.34},shape:{size:26,align:'c',va:'m',lh:1.25,color:'on'},table:{size:22,lh:1.3}};
const styleOf=(deck,s,e)=>{const q=slotOf(s,e),th=themeOf(deck),r=ROLE[e.role||(e.t=='shape'?'shape':e.t=='table'?'table':'text')]||ROLE.text;const o={align:'l',va:'t',color:'ink',font:'bd',...r,...(q?.s||{}),...(e.s||{})};if(!e.s?.size)o.size=Math.round(o.size*(th.z||1));return o};
const kindOf=s=>layoutOf(s).kind;

/* ---------- colours ---------- */
function palette(deck,s){const th=themeOf(deck),k=kindOf(s),c={...th.c};if(deck.accent)c.acc=deck.accent;const p=k=='page'?c:{...c,...th.t};
  if(k!='page'){if(p.bg=='acc')p.bg=c.acc;if(deck.accent&&th.t.bg=='acc'){const w=contrast('#ffffff',p.bg)>=contrast('#14181d',p.bg);p.ink=w?'#ffffff':'#14181d';p.mute=w?'#ffffffd9':'#14181dd0';p.acc=p.ink}}
  if(s.bg?.c&&s.bg.c!='bg'){const b=p[s.bg.c]||s.bg.c;p.bg=b;if(/^#[\da-f]{6}$/i.test(b)&&contrast(p.ink,b)<4.5){const w=contrast('#ffffff',b)>=contrast('#14181d',b);p.ink=w?'#ffffff':'#14181d';p.mute=w?'#ffffffd0':'#14181dc8';if(contrast(p.acc.slice(0,7),b)<3)p.acc=p.ink}p.plain=1}
  if(s.bg?.f){p.ink='#ffffff';p.mute='#ffffffd9';p.plain=1}
  p.on=contrast('#ffffff',p.acc.slice(0,7))>=contrast('#14181d',p.acc.slice(0,7))?'#ffffff':'#14181d';p.num=k=='page'&&th.num&&!p.plain?th.num:p.mute;return p}
const col=(p,c)=>p[c]||(/^#[\da-f]{3,8}$/i.test(c||'')?c:/^rgba?\([\d., %]+\)$/.test(c||'')?c:p.ink);

/* ---------- clean text: only these tags can be in an element ---------- */
function clean(html){
  const D=new DOMParser().parseFromString('<body>'+html,'text/html');const ok={P:'p',DIV:'p',H1:'p',H2:'p',H3:'p',H4:'p',UL:'ul',OL:'ol',LI:'li',B:'b',STRONG:'b',I:'i',EM:'i',U:'u',S:'s',STRIKE:'s',DEL:'s',SUB:'sub',SUP:'sup',BR:'br',A:'a',SPAN:'span',FONT:'span'};
  const go=n=>{if(n.nodeType==3)return esc(n.data.replace(/[\t\r\n]+/g,' ')).replace(/\u00a0/g,'&nbsp;');if(n.nodeType!=1||/^(SCRIPT|STYLE|TEMPLATE|HEAD|TITLE|META|LINK|IFRAME|OBJECT|SVG|MATH)$/i.test(n.tagName))return'';
    let k=[...n.childNodes].map(go).join(''),t=ok[n.tagName];if(!t)return/^(TR|SECTION|ARTICLE|BLOCKQUOTE|PRE|H5|H6)$/.test(n.tagName)?`<p>${k}</p>`:/^(TD|TH)$/.test(n.tagName)?k+' ':k;if(t=='br')return'<br>';
    if(t=='a'){const h=n.getAttribute('href')||'';return/^(https?:|mailto:|tel:)/i.test(h)?`<a href="${esc(h)}" target="_blank" rel="noopener">${k}</a>`:k}
    if(t=='span'){const st=n.style||{},c=n.getAttribute('color')||st.color||'';if(/^(bold|[6-9]00)$/.test(st.fontWeight))k=`<b>${k}</b>`;if(st.fontStyle=='italic')k=`<i>${k}</i>`;if(/underline/.test(st.textDecorationLine||st.textDecoration||''))k=`<u>${k}</u>`;return/^(#[\da-f]{3,8}|rgba?\([\d., %]+\))$/i.test(c)?`<span style="color:${c}">${k}</span>`:k}
    return`<${t}>${k}</${t}>`};
  // paragraphs inside paragraphs or list points are taken apart
  let h=[...D.body.childNodes].map(go).join('');const X=new DOMParser().parseFromString('<body>'+h,'text/html').body;for(const p of X.querySelectorAll('li>p'))p.replaceWith(...p.childNodes,...(p.nextSibling&&p.nextSibling.nodeName=='P'?[document.createElement('br')]:[]));
  let run=null;for(const n of[...X.childNodes]){if(n.nodeType==3&&!n.data.trim()&&!run){n.remove();continue}if(n.nodeType==3||!/^(P|UL|OL)$/.test(n.tagName)){if(!run){run=X.ownerDocument.createElement('p');n.before(run)}run.append(n)}else run=null}
  // browsers put an indented list beside its point, it belongs into it
  for(const u of X.querySelectorAll('ul>ul,ul>ol,ol>ul,ol>ol')){const v=u.previousElementSibling;if(v&&v.tagName=='LI')v.append(u);else u.replaceWith(...u.children)}
  return X.innerHTML}
const isEmpty=h=>!String(h||'').replace(/<[^>]*>|&nbsp;|\s/g,'');

/* ---------- shapes ---------- */
const SHAPES=[['rect',['Rectangle','Rechteck']],['round',['Rounded rectangle','Abgerundet']],['oval',['Ellipse','Ellipse']],['tri',['Triangle','Dreieck']],['rhomb',['Diamond','Raute']],['arrow',['Arrow','Pfeil']],['chev',['Step','Schritt']],['star',['Star','Stern']],['line',['Line','Linie']],['aline',['Line with arrow','Linie mit Pfeil']]];
const isLine=e=>e.t=='shape'&&/line$/.test(e.shape);
function shapePath(k,w,h,q=0){const a=q,b=q,X=w-q,Y=h-q;
  if(k=='tri')return`M${w/2} ${b}L${X} ${Y}H${a}Z`;if(k=='rhomb')return`M${w/2} ${b}L${X} ${h/2}L${w/2} ${Y}L${a} ${h/2}Z`;
  if(k=='arrow'){const n=Math.min(h*.6,w*.5),t=h*.24;return`M${a} ${t}H${w-n}V${b}L${X} ${h/2}L${w-n} ${Y}V${h-t}H${a}Z`}
  if(k=='chev'){const n=Math.min(h*.4,w*.35);return`M${a} ${b}H${X-n}L${X} ${h/2}L${X-n} ${Y}H${a}L${a+n} ${h/2}Z`}
  if(k=='star')return'M'+Array.from({length:10},(_,i)=>{const r=i%2?.4:1,t=-Math.PI/2+i*Math.PI/5;return(w/2+Math.cos(t)*r*(w/2-q)).toFixed(1)+' '+(h/2+Math.sin(t)*r*(h/2-q)).toFixed(1)}).join('L')+'Z';return''}
function shapeSvg(e,b,p){const w=Math.max(1,b[2]),h=Math.max(1,b[3]),sw=e.sw??(isLine(e)?5:0),f=e.fill=='none'?'none':col(p,e.fill||'acc'),st=sw?` stroke="${col(p,e.stroke||(isLine(e)?'acc':'ink'))}" stroke-width="${sw}"`:'';
  if(isLine(e)){const[y1,y2]=e.flip?[b[3],0]:[0,b[3]],c=col(p,e.stroke||'acc');let x2=b[2],Y=y2,hd='';if(e.shape=='aline'){const l=Math.hypot(b[2],y2-y1)||1,ux=b[2]*(e.back?-1:1)/l,uy=(y2-y1)*(e.back?-1:1)/l,s=sw*3.4+4,tx=e.back?0:b[2],ty=e.back?y1:y2;hd=`<path fill="${c}" d="M${tx} ${ty}L${(tx-ux*s-uy*s*.55).toFixed(1)} ${(ty-uy*s+ux*s*.55).toFixed(1)}L${(tx-ux*s+uy*s*.55).toFixed(1)} ${(ty-uy*s-ux*s*.55).toFixed(1)}Z"/>`;const cut=s*.8;if(e.back)return`<svg width="${w}" height="${h}" overflow="visible"><path fill="none"${st} d="M${(-ux*cut).toFixed(1)} ${(y1-uy*cut).toFixed(1)}L${b[2]} ${y2}"/>${hd}</svg>`;x2-=ux*cut;Y-=uy*cut}
    return`<svg width="${w}" height="${h}" overflow="visible"><path fill="none"${st} d="M0 ${y1}L${x2.toFixed(1)} ${Y.toFixed(1)}"/>${hd}</svg>`}
  const q=sw/2;return`<svg width="${w}" height="${h}" overflow="visible">${e.shape=='oval'?`<ellipse cx="${w/2}" cy="${h/2}" rx="${w/2-q}" ry="${h/2-q}" fill="${f}"${st}/>`:/^(rect|round)$/.test(e.shape)?`<rect x="${q}" y="${q}" width="${w-sw}" height="${h-sw}" rx="${e.shape=='round'?Math.min(w,h)*.16:0}" fill="${f}"${st}/>`:`<path d="${shapePath(e.shape,w,h,q)}" fill="${f}"${st} stroke-linejoin="round"/>`}</svg>`}

/* ---------- a slide as HTML ---------- */
/* o: url(file) -> address of a picture, k: Map of text scales, prompt(role) -> hint for empty places (only while editing), n: slide number */
function slideHtml(deck,s,o){
  const p=palette(deck,s),th=themeOf(deck),kind=kindOf(s),hd=FONTS[deck.hd]||FONTS[th.hd],bd=FONTS[deck.bd]||FONTS[th.bd],lay=layoutOf(s);
  let step=0;const covered=s.els.some(e=>e.t=='pic'&&e.f&&(b=>b[0]<=0&&b[1]<=0&&b[2]>=W&&b[3]>=H)(boxOf(s,e)));
  const dl=p.plain||covered?[]:th.d(kind),deco=dl.length?`<svg class="dc" width="1280" height="720" viewBox="0 0 1280 720" style="inset:0" aria-hidden="true">${dl.map(([t,x,y,w,h,c])=>t=='e'?`<ellipse cx="${x+w/2}" cy="${y+h/2}" rx="${w/2}" ry="${h/2}" fill="${col(p,c)}"/>`:`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${col(p,c)}"/>`).join('')}</svg>`:'';
  const bg=s.bg?.f&&o.url(s.bg.f)?`<img class="bgi" src="${esc(o.url(s.bg.f))}" alt="" draggable="false"><i class="dc" style="inset:0;background:#000;opacity:${s.bg.dim??.35}"></i>`:'';
  const els=s.els.map(e=>{
    const b=boxOf(s,e),q=slotOf(s,e),st=styleOf(deck,s,e),empty=e.t=='text'?isEmpty(e.html):e.t=='pic'?!e.f:false;if(empty&&!o.prompt)return'';
    let f='';let html=e.html||'';
    if(e.anim==1){step++;f=` data-f="${step}"`}
    else if(e.anim==2){if(/<li>/.test(html)){let d=0;html=html.replace(/<(\/?)(ul|ol)>|<li>/g,(m,c,l)=>{if(l){d+=c?-1:1;return m}return d==1?`<li data-f="${++step}">`:m})}else html=html.replace(/<p>/g,()=>`<p data-f="${++step}">`)}
    const pos=`left:${b[0]}px;top:${b[1]}px;width:${b[2]}px;height:${Math.max(b[3],1)}px`;
    // text over a picture that fills the slide is white, as long as the picture is there
    const over=covered&&e.t=='text'&&!e.fill,c=e.s?.color?col(p,e.s.color):over?'#ffffff':col(p,st.color);
    const tx=(h,hint)=>`<div class="t"${hint?` data-hint="${esc(hint)}"`:''}>${h}</div>`,css=`${pos};font:${st.b?(st.font=='hd'?th.hw:700):400} calc(${st.size}px*var(--k,1))/${st.lh||1.3} ${(st.fam?FONTS[st.fam]:st.font=='hd'?hd:bd).css};color:${c};text-align:${{l:'left',c:'center',r:'right'}[st.align]};justify-content:${{t:'flex-start',m:'center',b:'flex-end'}[st.va]}${st.i?';font-style:italic':''}${st.u?';text-decoration:underline':''};--acc:${p.acc}${o.k?.get(e.id)<1?';--k:'+o.k.get(e.id):''}`;
    const at=` data-id="${e.id}"${f}`;
    if(e.t=='text')return`<div class="el tx r-${esc(e.role||'text')}${e.fill?' fl':''}"${at} style="${css}${e.fill?';background:'+col(p,e.fill):''}">${tx(html,o.prompt&&empty?o.prompt(e.role):'')}</div>`;
    if(e.t=='shape')return`<div class="el sh${isLine(e)?' ln':''}"${at} style="${css}">${shapeSvg(e,b,p)}${isLine(e)?'':tx(html)}</div>`;
    if(e.t=='table')return`<div class="el tb"${at} style="${css}"><table style="--ln:${p.mute}55;--hd:${p.acc}"><tbody>${e.rows.map((r,i)=>`<tr>${r.map(x=>e.head&&!i?`<th>${x}</th>`:`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    const u=e.f&&o.url(e.f),z=e.z||1,px=e.px??50,py=e.py??50;
    return`<div class="el pic${e.f?' z':' mt'}${e.whole?' wh':''}"${at} style="${pos};${e.round?`border-radius:${e.round}px;`:''}--sf:${p.soft};--mt:${p.mute}">${u?`<img src="${esc(u)}" alt="${esc(e.alt||'')}" draggable="false" style="object-position:${px}% ${py}%${z!=1&&!e.whole?`;transform:scale(${z});transform-origin:${px}% ${py}%`:''}">${q?.s.scrim&&!e.box?'<i class="scr"></i>':''}`:o.prompt?`<span>${o.pic||''}${esc(o.prompt('pic'))}</span>`:''}</div>`}).join('');
  const ft=deck.footer&&kind=='page'&&!covered?`<div class="ft" style="color:${p.mute};font-family:${esc(bd.css)}">${esc(deck.footer)}</div>`:'',no=deck.nums&&kind=='page'&&!covered?`<div class="no" style="color:${p.num};font-family:${esc(bd.css)}">${o.n}</div>`:'';
  return`<section class="s" data-steps="${step}" style="background:${p.bg}">${deco}${bg}${els}${ft}${no}</section>`}

const CSS=`
.deck{position:relative;overflow:hidden;-webkit-text-size-adjust:100%}
.s,.s *{box-sizing:border-box}
.s{position:absolute;left:0;top:0;width:1280px;height:720px;transform-origin:0 0;overflow:hidden;letter-spacing:0;-webkit-font-smoothing:antialiased}
.s .el,.s .dc,.s .bgi{position:absolute}.s .bgi{inset:0;width:100%;height:100%;object-fit:cover}
.s .tx,.s .sh{display:flex;flex-direction:column}.s .t{position:relative;flex:none;width:100%;overflow-wrap:break-word;outline:0;min-height:1em}.s .fl{padding:14px 18px}
.s .sh .t{padding:8px 14px}.s .sh>svg{position:absolute;left:0;top:0;display:block}
.s .t p{margin:0}.s .r-body .t>*+*,.s .r-text .t>*+*{margin-top:.42em}
.s .t ul,.s .t ol{margin:0;padding:0 0 0 1.05em;text-align:left}.s .t li{margin:0 0 .36em;padding-left:.12em}.s .t li:last-child{margin-bottom:0}.s .t li>ul,.s .t li>ol{margin-top:.36em;font-size:.9em}.s .t li::marker{color:var(--acc)}.s .t ul{list-style:disc}.s .t ol{list-style:decimal}.s .t ul ul{list-style:"–  "}
.s .t a{color:inherit;text-underline-offset:.14em}.s .t sup,.s .t sub{font-size:.65em;line-height:0}
.s .r-title .t,.s .r-quote .t{text-wrap:balance}
.s .pic{overflow:hidden}.s .pic img{display:block;width:100%;height:100%;object-fit:cover}.s .pic.wh img{object-fit:contain}.s .scr{position:absolute;inset:0;background:linear-gradient(#0000 42%,#000c);pointer-events:none}
.s .tb table{border-collapse:collapse;width:100%;height:100%;table-layout:fixed;font:inherit;color:inherit;text-align:inherit}.s .tb td,.s .tb th{border:0;border-bottom:1.5px solid var(--ln);padding:.35em .55em;vertical-align:middle;overflow-wrap:break-word;font-weight:inherit;text-align:inherit}.s .tb th{font-weight:700;border-bottom:3px solid var(--hd)}
.s .ft,.s .no{position:absolute;bottom:20px;font-size:16px;line-height:20px}.s .ft{left:72px}.s .no{right:0;width:90px;text-align:center;font-variant-numeric:tabular-nums}`;
const PRINT=`.print .s{position:relative;break-after:page;break-inside:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}.print .s:last-child{break-after:auto}`;

// Text that is too long for its place gets smaller. Returns the scale, never below half.
function fitText(el){const t=el.querySelector('.t');if(!t)return 1;let k=1;el.style.setProperty('--k',1);const over=()=>t.offsetHeight>el.clientHeight+2||t.scrollWidth>t.clientWidth+2;while(k>.5&&over()){k=Math.round((k-.05)*100)/100;el.style.setProperty('--k',k)}return k}
const usedFonts=d=>{const t=themeOf(d);return new Set([d.hd||t.hd,d.bd||t.bd,...d.slides.flatMap(s=>s.els.map(e=>e.s?.fam).filter(Boolean))])};
// One web page with the presentation in it
const page=(deck,html,fonts,lang)=>`<!DOCTYPE html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${esc(deck.title)}</title>
<style>${fonts}</style><style>html,body{margin:0;height:100%;background:#000}@media screen{body{overflow:hidden}}${CSS}${PLAY}
@media print{@page{size:1280px 720px;margin:0}html,body{height:auto;background:none}.deck.play{overflow:visible;height:auto}.play .s{position:relative;visibility:visible;opacity:1;transform:none!important;translate:none!important;scale:none!important;break-after:page;print-color-adjust:exact;-webkit-print-color-adjust:exact}.play .s [data-f].off{opacity:1}.ui,.zoomed,.blank{display:none!important}}</style></head>
<body><div class="deck tr-${deck.trans||'fade'}">
${html}
</div>
<script>
const player=${player};
player(document.querySelector('.deck'),{hash:true,lang:${JSON.stringify(lang)},notes:${JSON.stringify(deck.slides.map(s=>esc(s.notes||'').replace(/\n/g,'<br>'))).replace(/</g,'\\u003c')}});
</script></body></html>`;
