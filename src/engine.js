/* Slide engine: turns Quarto-style Markdown (and simple Beamer LaTeX) into slides.
   The same block is used by the Slide Editor and the R IDE. It needs the globals marked and katex.
   Slides.build(text, env) -> deck     Slides.player(stage, options)     Slides.page(deck, options) -> one HTML file */
const Slides=(()=>{
const W=1280,H=720;
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const yes=v=>/^(true|yes)$/i.test(v||'');

/* ---------- document header ---------- */
const HEAD=/^---[ \t]*\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/;
// Reads "key: value" lines. Nested keys are found by their last name, so "theme" under format > revealjs is "theme".
function head(text){
  const m=text.match(HEAD),o={};if(!m)return{o,end:0,raw:''};
  for(const l of m[1].split('\n')){const k=l.match(/^\s*(?:- )?([\w.-]+)\s*:\s*(.*?)\s*$/);if(!k)continue;
    let v=k[2];const q=v.match(/^(["'])(.*)\1$/);v=q?(q[1]=='"'?q[2].replace(/\\(["\\])/g,'$1'):q[2].replace(/''/g,"'")):v.replace(/\s+#.*$/,'');
    if(v!==''&&!(k[1] in o))o[k[1]]=v}
  return{o,end:m[0].length,raw:m[1]}}
const DECK=['theme','accent','slide-number','footer','logo','slide-sources','width','height'];
// Writes one key back without touching the other lines
function setHead(text,key,val){
  const h=head(text),q=v=>/^(true|false|today|\d+|[\w][\w .-]*)$/.test(v)?v:'"'+v.replace(/(["\\])/g,'\\$1')+'"';
  if(!h.end)return val===''?text:`---\n${key}: ${q(val)}\n---\n\n`+text;
  const L=h.raw.split('\n'),at=L.findIndex(l=>new RegExp('^\\s*'+key+'\\s*:').test(l));
  if(at>=0){if(val==='')L.splice(at,1);else L[at]=L[at].match(/^\s*/)[0]+key+': '+q(val)}
  else if(val!==''){const r=DECK.includes(key)?L.findIndex(l=>/^\s*revealjs\s*:\s*$/.test(l)):-1;
    if(r>=0)L.splice(r+1,0,L[r].match(/^\s*/)[0]+'  '+key+': '+q(val));
    else{const f=L.findIndex(l=>/^format\s*:/.test(l));L.splice(f<0?L.length:f,0,key+': '+q(val))}}
  return'---\n'+L.join('\n')+'\n---\n'+text.slice(h.end)}

/* ---------- attributes: {.class #id key=value} ---------- */
function attrs(s){const a={cls:[],id:'',kv:{}};
  for(const m of String(s||'').matchAll(/\.([\w-]+)|#([\w:-]+)|([\w-]+)=(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|([^\s"'}]+))/g)){
    if(m[1])a.cls.push(m[1]);else if(m[2])a.id=m[2];else a.kv[m[3]]=(m[4]??m[5]??m[6]).replace(/\\(["\\])/g,'$1')}
  return a}
const fmtAttrs=a=>{const p=[...(a.id?['#'+a.id]:[]),...a.cls.map(c=>'.'+c),...Object.entries(a.kv).filter(([,v])=>v!==''&&v!=null).map(([k,v])=>`${k}="${String(v).replace(/(["\\])/g,'\\$1')}"`)];return p.length?`{${p.join(' ')}}`:''};
const IMG=/!\[((?:[^\[\]\\]|\\.|\[[^\[\]]*\](?:\([^()]*\))?)*)\]\(\s*(?:<([^<>\n]+)>|([^\s<>()]+(?:\([^\s()]*\)[^\s<>()]*)*))(?:\s+"[^"\n]*")?\s*\)(?:\{((?:[^{}"\n]|"(?:[^"\\\n]|\\.)*")*)\})?/;
const fmtImg=o=>`![${o.alt||''}](${/[\s()<>]/.test(o.src)?'<'+o.src+'>':o.src})${fmtAttrs(o)}`;
// Length units: a plain number is px on the 1280 x 720 slide, as in Quarto
const len=v=>/^-?[\d.]+$/.test(v)?v+'px':/^-?[\d.]+(px|%|em|cm|mm|in|pt)$/.test(v)?v:'';

/* ---------- LaTeX in the text ---------- */
function group(s,i){ // text in the braces that open at i
  if(s[i]!='{')return null;let d=0;for(let k=i;k<s.length;k++){if(s[k]=='\\'){k++;continue}if(s[k]=='{')d++;else if(s[k]=='}'&&!--d)return{t:s.slice(i+1,k),end:k+1}}return null}
const WRAP={textbf:t=>`**${t}**`,textit:t=>`*${t}*`,emph:t=>`*${t}*`,textsl:t=>`*${t}*`,texttt:t=>'`'+t+'`',underline:t=>`[${t}]{.underline}`,alert:t=>`[${t}]{.alert}`,textsc:t=>`[${t}]{.sc}`,textrm:t=>t,textsf:t=>t,text:t=>t,footnote:t=>`^[${t}]`,caption:t=>`[${t}]{.caption}`,url:t=>`<${t}>`,small:t=>t};
const cites=(k,o,neg)=>`[${k.split(',').map((x,i,a)=>(neg?'-':'')+'@'+x.trim()+(o&&i==a.length-1?', '+o.replace(/~/g,' '):'')).join('; ')}]`;
function texInline(s){
  if(!s.includes('\\'))return s;
  let out='',i=0;
  while(i<s.length){const c=s[i];
    if(c!='\\'){out+=c;i++;continue}
    const m=/^\\([a-zA-Z]+)\*?/.exec(s.slice(i));
    if(!m){if(s[i+1]=='\\'){out+='<br>';i+=2;const v=/^\[[^\]]*\]/.exec(s.slice(i));if(v)i+=v[0].length}else{out+=s.slice(i,i+2);i+=2}continue}
    let j=i+m[0].length;const n=m[1],ov=/^<[\d+\-,.\s]*>/.exec(s.slice(j));if(ov)j+=ov[0].length;
    const op=[];let b;while((b=/^\[([^\]]*)\]/.exec(s.slice(j)))&&/^(cite|parencite|textcite|autocite|footcite|includegraphics|item)/.test(n)){op.push(b[1]);j+=b[0].length}
    const g=group(s,j);
    if(WRAP[n]&&g){out+=WRAP[n](n=='texttt'||n=='url'?g.t:texInline(g.t));i=g.end}
    else if(/^(cite|citep|parencite|autocite|footcite)$/.test(n)&&g){out+=cites(g.t,op.at(-1));i=g.end}
    else if(/^(citet|textcite)$/.test(n)&&g){out+=g.t.split(',').map(x=>'@'+x.trim()).join(', ')+(op.at(-1)?` [${op.at(-1)}]`:'');i=g.end}
    else if(/^(citeyear|citeyearpar)$/.test(n)&&g){out+=cites(g.t,'',1);i=g.end}
    else if(n=='textcolor'&&g){const h=group(s,g.end);if(h){out+=`[${texInline(h.t)}]{color="${g.t}"}`;i=h.end}else{out+=s.slice(i,g.end);i=g.end}}
    else if(n=='href'&&g){const h=group(s,g.end);if(h){out+=`[${texInline(h.t)}](${g.t})`;i=h.end}else{out+=g.t;i=g.end}}
    else if(/^(LaTeX|TeX)$/.test(n)){out+=`$\\${n}$`;i=j+(/^\{\}/.test(s.slice(j))?2:0)}
    else if(/^(vspace|hspace|label|setbeamer\w*|usetheme|usecolortheme|bibliographystyle|graphicspath|pagestyle|includeonly)$/.test(n)&&g){i=g.end;const h=group(s,i);if(h&&/^setbeamer/.test(n))i=h.end}
    else if(/^(centering|noindent|bigskip|medskip|smallskip|newline|hfill|vfill|raggedright|par|normalsize|large|Large|footnotesize|tiny|scriptsize|frenchspacing)$/.test(n))i=j;
    else if(/^(ldots|dots)$/.test(n)){out+='…';i=j+(/^\{\}/.test(s.slice(j))?2:0)}
    else{out+=s.slice(i,j);i=j}}
  return out}
// Splits a line into code or maths (left alone) and text
const outside=(l,f)=>l.split(/(`+[^`]*`+|\$\$[^$]*\$\$|(?<![\\$])\$(?!\s)(?:\\.|[^\\$`])+?(?<!\s)\$(?!\d))/).map((p,i)=>i%2?p:f(p)).join('');
const MATHENV='equation|align|gather|multline|eqnarray|displaymath|alignat|flalign';

/* Works line by line and keeps the number of lines, so a slide always knows where it starts in the text. */
function prepare(text,off,meta){
  const imgs=[],macros=[],L=text.split('\n'),out=[],lists=[],isTex=/\\(begin\{frame\}|documentclass|frametitle)/.test(text);
  let fence='',math=false,pos=off,skip=0,ended=false;
  const keep=(raw,start,alt,src,a)=>{const k=imgs.push({start,end:start+raw.length,alt,src,cls:a.cls,id:a.id,kv:a.kv})-1;return fmtImg({alt,src,cls:a.cls,id:a.id,kv:{...a.kv,pos:k}})};
  for(let n=0;n<L.length;n++){let l=L[n];const start=pos;pos+=l.length+1;
    if(skip){skip--;out.push('');continue}
    if(ended){out.push('');continue}
    const f=l.match(/^\s*(`{3,}|~{3,})/);
    if(f){if(!fence)fence=f[1];else if(f[1].startsWith(fence)&&!l.trim().slice(f[1].length))fence='';out.push(l);continue}
    if(fence){out.push(l);continue}
    if(isTex&&/^\s*%/.test(l)){out.push('');continue}
    // own commands: \newcommand{\E}{\mathbb{E}}, may run over several lines
    if(!math&&/^\s*\\(re|provide)?newcommand|^\s*\\DeclareMathOperator|^\s*\\def\\/.test(l)){
      let k=n,t=l;const open=s=>{let d=0;for(let i=0;i<s.length;i++){if(s[i]=='\\'){i++;continue}d+=s[i]=='{'?1:s[i]=='}'?-1:0}return d};
      while(open(t)>0&&k+1<L.length&&L[k+1].trim())t+='\n'+L[++k];
      macros.push(t.replace(/\\DeclareMathOperator(\*?)\s*\{?(\\[a-zA-Z]+)\}?\s*\{/g,(m,s,c)=>`\\newcommand{${c}}{\\operatorname${s}{`).replace(/(\\operatorname\*?\{[^\n]*)$/gm,'$1}'));skip=k-n;out.push('');continue}
    if(!math){
      // pictures first, while the position in the text is still known
      let q=0,r='';const spans=[...l.matchAll(/`+[^`]*`+/g)].map(m=>[m.index,m.index+m[0].length]);
      const R=new RegExp(IMG.source+'|\\\\includegraphics\\*?(?:<[^>]*>)?(?:\\[([^\\]]*)\\])?\\{([^{}]+)\\}','g');
      for(const m of l.matchAll(R)){if(spans.some(([a,b])=>m.index>=a&&m.index<b))continue;r+=l.slice(q,m.index);q=m.index+m[0].length;
        if(m[6]!=null){const a={cls:[],id:'',kv:{}},g=/(width|height)\s*=\s*([\d.]*)\s*(\\\w+|cm|mm|in|pt|%)?/g;for(const x of(m[5]||'').matchAll(g))a.kv[x[1]]=x[3]?.[0]=='\\'?(+x[2]||1)*100+'%':x[2]+(x[3]||'');r+=keep(m[0],start+m.index,'',m[6].trim(),a)}
        else r+=keep(m[0],start+m.index,m[1],m[2]??m[3],attrs(m[4]))}
      l=r+l.slice(q)}
    // display maths
    if(!math)l=l.replace(/\\\[/g,'$$$$').replace(/\\\]/g,'$$$$').replace(/\\\((.+?)\\\)/g,(m,t)=>'$'+t.trim()+'$');else l=l.replace(/\\\]/g,'$$$$');
    l=l.replace(new RegExp(`\\\\begin\\{(${MATHENV})(\\*?)\\}`,'g'),(m,e)=>math?m:(math='env',e=='displaymath'||e=='equation'?'$$':e=='eqnarray'?'$$\\begin{align*}':`$$\\begin{${e}*}`));
    if(math=='env'){l=l.replace(/\\label\{[^}]*\}/g,'').replace(new RegExp(`\\\\end\\{(${MATHENV})\\*?\\}`),(m,e)=>{math=false;return e=='displaymath'||e=='equation'?'$$':e=='eqnarray'?'\\end{align*}$$':`\\end{${e}*}$$`});out.push(l);continue}
    if((l.match(/\$\$/g)||[]).length%2){math=!math;out.push(l);continue}
    if(math){out.push(l);continue}
    // structure
    if(l.includes('\\')){let m;
      if((m=/^\s*\\(title|subtitle|author|institute|date)\s*(?:\[[^\]]*\])?\s*(?=\{)/.exec(l))){const g=group(l,m[0].length);if(g){meta[m[1]]??=g.t=='\\today'?'today':texInline(g.t).replace(/<br>/g,', ');out.push('');continue}}
      if(/^\s*\\(documentclass|usepackage|usetheme|usecolortheme|usefonttheme|setbeamer\w*|begin\{document\}|maketitle|titlepage|tableofcontents|bibliographystyle|addbibresource|AtBeginSection)/.test(l)){out.push('');continue}
      if(/^\s*\\end\{document\}/.test(l)){ended=true;out.push('');continue}
      l=l.replace(/\\(printbibliography|bibliography\{[^}]*\})(\[[^\]]*\])?/,'::: {#refs}').replace(/^\s*(::: \{#refs\})\s*$/,'$1\uE002');
      if((m=/^\s*\\begin\{frame\}(?:<[^>]*>)?(?:\[[^\]]*\])*\s*/.exec(l))){const g=group(l,m[0].length);lists.length=0;out.push(g?'## '+texInline(g.t)+(l.slice(g.end).trim()?' ':''):'\uE003');continue}
      if((m=/^\s*\\frametitle\s*(?=\{)/.exec(l))){const g=group(l,m[0].length);if(g){const k=out.lastIndexOf('\uE003');if(k>=0&&out.slice(k+1).every(x=>!x.trim()))out[k]='## '+texInline(g.t),out.push('');else out.push('## '+texInline(g.t));continue}}
      if((m=/^\s*\\(section|part)\*?\s*(?=\{)/.exec(l))){const g=group(l,m[0].length);if(g){out.push('# '+texInline(g.t));continue}}
      if(/^\s*\\end\{frame\}/.test(l)){out.push('');continue}
      l=l.replace(/^\s*\\pause\s*$/,'. . .').replace(/\\begin\{(itemize|enumerate)\}(\[<[^\]]*>\])?(\[[^\]]*\])?/g,(x,t,o)=>{lists.push({t,o});return''}).replace(/\\end\{(itemize|enumerate)\}/g,()=>{lists.pop();return''});
      if((m=/^\s*\\item\s*(<[^>]*>)?\s*(?:\[([^\]]*)\])?\s*/.exec(l))){const c=lists.at(-1)||{t:'itemize'};l='   '.repeat(Math.max(0,lists.length-1))+(c.t=='enumerate'?'1. ':'-  ')+(m[1]||c.o?'\uE001':'')+(m[2]?`**${m[2]}** `:'')+l.slice(m[0].length)}
      l=l.replace(/\\begin\{columns\}(\[[^\]]*\])?/,':::: {.columns}').replace(/\\end\{columns\}/,'::::')
        .replace(/\\begin\{column\}\s*\{\s*([\d.]*)\s*\\\w+\s*\}/,(x,w)=>`::: {.column width="${(+w||1)*100}%"}`).replace(/\\end\{column\}/,':::')
        .replace(/\\begin\{(block|alertblock|exampleblock|theorem|lemma|definition|proof|example)\}\s*(?:\{([^}]*)\}|\[([^\]]*)\])?/,(x,e,a,b)=>`::: {.callout-${e=='alertblock'?'important':/example/.test(e)?'tip':'note'} title="${(a||b||(/block/.test(e)?'':e[0].toUpperCase()+e.slice(1))).replace(/"/g,"'")}"}`)
        .replace(/\\end\{(block|alertblock|exampleblock|theorem|lemma|definition|proof|example)\}/,':::')
        .replace(/\\(begin|end)\{(figure|center|table|minipage)\}(\[[^\]]*\])?(\{[^}]*\})?/g,'').replace(/\\begin\{quote\}/,'::: {.quote}').replace(/\\end\{quote\}/,':::');
      l=outside(l,texInline)}
    else if(lists.length&&l.trim())l='   '.repeat(lists.length)+l.trim();
    out.push(l)}
  return{lines:out,imgs,macros}}

/* ---------- bibliography ---------- */
const ACC={'`':'\u0300',"'":'\u0301','^':'\u0302','~':'\u0303','"':'\u0308',c:'\u0327',v:'\u030c',u:'\u0306','=':'\u0304','.':'\u0307',H:'\u030b',k:'\u0328',r:'\u030a'};
const LIG={ss:'ß',ae:'æ',AE:'Æ',oe:'œ',OE:'Œ',o:'ø',O:'Ø',aa:'å',AA:'Å',l:'ł',L:'Ł',i:'i',j:'j'};
const accents=s=>s.replace(/\{?\\([`'^~"=.]|[cvuHkr](?![a-zA-Z]))\s*\{?\\?([a-zA-Z])\}?\}?/g,(m,a,c)=>{const open=(m.match(/\{/g)||[]).length,close=(m.match(/\}/g)||[]).length;return(c+ACC[a]).normalize('NFC')+(close>open?'}'.repeat(close-open):'')}).replace(/\{?\\(ss|ae|AE|oe|OE|aa|AA|o|O|l|L|i|j)(?![a-zA-Z])\}?\s?/g,(m,c)=>LIG[c]);
const plain=s=>accents(String(s||'')).replace(/\\(?:url|href|emph|textit|textbf|textrm|texttt|textsc)\s*/g,'').replace(/\\([&%$#_{}])/g,'$1').replace(/[{}]/g,'').replace(/~/g,' ').replace(/---?/g,'–').replace(/\s+/g,' ').trim();
function parseBib(t){
  const list=[],str={jan:'1',feb:'2',mar:'3',apr:'4',may:'5',jun:'6',jul:'7',aug:'8',sep:'9',oct:'10',nov:'11',dec:'12'};let i=0;
  const ws=()=>{while(/[\s,]/.test(t[i]||''))i++};
  const value=()=>{let v='';for(;;){while(/\s/.test(t[i]||''))i++;
      if(t[i]=='{'){const g=group(t,i);if(!g){i=t.length;return v}v+=g.t;i=g.end}
      else if(t[i]=='"'){let d=0,k=i+1;for(;k<t.length;k++){if(t[k]=='\\'){k++;continue}if(t[k]=='{')d++;else if(t[k]=='}')d--;else if(t[k]=='"'&&!d)break}v+=t.slice(i+1,k);i=k+1}
      else{const m=/^[^\s,#{}"]+/.exec(t.slice(i,i+200));if(!m){return v}v+=str[m[0].toLowerCase()]??m[0];i+=m[0].length}
      while(/\s/.test(t[i]||''))i++;if(t[i]!='#')return v;i++}};
  while((i=t.indexOf('@',i))>=0){const m=/^@\s*([a-zA-Z]+)\s*[{(]/.exec(t.slice(i,i+60));if(!m){i++;continue}
    const type=m[1].toLowerCase();i+=m[0].length;
    if(type=='comment'||type=='preamble'){const g=group(t,i-1);i=g?g.end:i;continue}
    if(type=='string'){ws();const k=/^([^\s=]+)\s*=\s*/.exec(t.slice(i,i+200));if(k){i+=k[0].length;str[k[1].toLowerCase()]=value()}continue}
    const k=/^\s*([^\s,{}]+)\s*,?/.exec(t.slice(i,i+300));if(!k)continue;i+=k[0].length;const e={key:k[1],type,f:{}};
    for(;;){ws();if(i>=t.length||t[i]=='}'||t[i]==')'){i++;break}const n=/^([\w-]+)\s*=\s*/.exec(t.slice(i,i+200));if(!n)break;i+=n[0].length;const v=value().replace(/\s+/g,' ').trim();if(v)e.f[n[1].toLowerCase()]=v}
    const f=e.f;if(!f.year&&f.date)f.year=/\d{4}/.exec(f.date)?.[0]||'';if(!f.journal&&f.journaltitle)f.journal=f.journaltitle;if(f.doi)f.doi=f.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i,'');
    if(!f.publisher&&f.institution&&!/thesis/.test(type))f.publisher=f.institution;if(!f.school&&/thesis/.test(type)&&f.institution)f.school=f.institution;if(!f.address&&f.location)f.address=f.location;
    list.push(e)}
  return list}
const ORDER=['author','editor','title','journal','booktitle','edition','volume','number','pages','publisher','school','address','year','doi','url','urldate','note'];
const toBib=l=>l.map(e=>`@${e.type}{${e.key},\n${[...ORDER.filter(k=>e.f[k]),...Object.keys(e.f).filter(k=>!ORDER.includes(k)&&!/^(date|journaltitle|abstract|file|keywords|institution|location)$/.test(k)&&e.f[k])].map(k=>`  ${k} = {${e.f[k]}}`).join(',\n')}\n}`).join('\n\n')+(l.length?'\n':'');
// Crossref, DataCite (as CSL) and Zotero's CSL JSON
function fromCsl(x){
  const one=v=>Array.isArray(v)?v[0]:v,clean=s=>String(one(s)||'').replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/([{}])/g,'').replace(/\s+/g,' ').trim();
  const names=l=>(l||[]).map(a=>a.family?clean((a['non-dropping-particle']?a['non-dropping-particle']+' ':'')+a.family)+(a.given?', '+clean(a.given):''):`{${clean(a.literal||a.name)}}`).join(' and ');
  const type={'journal-article':'article','article-journal':'article',article:'article','posted-content':'misc',book:'book',monograph:'book','edited-book':'book','book-chapter':'incollection',chapter:'incollection','proceedings-article':'inproceedings','paper-conference':'inproceedings',report:'techreport',thesis:'phdthesis',dissertation:'phdthesis'}[x.type]||'misc';
  const d=one((x.issued||x.published||x['published-print']||{})['date-parts'])||[],f={author:names(x.author),editor:names(x.editor),title:clean(x.title),year:String(d[0]||''),volume:clean(x.volume),number:clean(x.issue),pages:clean(x.page||x['article-number']).replace(/-+/,'--'),publisher:type=='article'?'':clean(x.publisher),doi:clean(x.DOI),url:x.DOI?'':clean(x.URL)};
  const c=clean(x['container-title']);if(c)f[type=='article'||type=='misc'?'journal':'booktitle']=c;
  for(const k in f)if(!f[k])delete f[k];return{type,f}}
function parseRis(t){const T={JOUR:'article',JFULL:'article',BOOK:'book',EBOOK:'book',CHAP:'incollection',CONF:'inproceedings',CPAPER:'inproceedings',RPRT:'techreport',THES:'phdthesis'},l=[];let e;
  for(const r of t.split(/\r?\n/)){const m=/^([A-Z][A-Z0-9])  - ?(.*)$/.exec(r);if(!m)continue;const[,k,v0]=m,v=v0.trim();if(k=='TY'){e={type:T[v]||'misc',f:{},a:[],ed:[]};continue}if(!e||!v&&k!='ER')continue;
    if(k=='ER'){if(e.a.length)e.f.author=e.a.join(' and ');if(e.ed.length)e.f.editor=e.ed.join(' and ');if(e.sp)e.f.pages=e.sp+(e.ep?'--'+e.ep:'');l.push({type:e.type,f:e.f});e=null}
    else if(k=='AU'||k=='A1')e.a.push(v);else if(k=='ED'||k=='A2')e.ed.push(v);else if(k=='TI'||k=='T1')e.f.title=v;else if(k=='PY'||k=='Y1')e.f.year=v.slice(0,4);else if(k=='SP')e.sp=v;else if(k=='EP')e.ep=v;
    else if(/^(T2|JO|JF)$/.test(k))e.f[e.type=='article'?'journal':'booktitle']??=v;else{const n={VL:'volume',IS:'number',PB:'publisher',DO:'doi',UR:'url',CY:'address'}[k];if(n)e.f[n]??=v}}
  return l}
/* Sources from Crossref and DataCite, and from pasted BibTeX, RIS or CSL JSON */
const DOI=/\b10\.\d{4,9}\/[^\s"<>{}]+/;
const get=async u=>{const c=new AbortController,t=setTimeout(()=>c.abort(),15000);try{const r=await fetch(u,{signal:c.signal,headers:{Accept:'application/json'}});if(r.status==404)return null;if(!r.ok)throw Error(r.status);return await r.json()}finally{clearTimeout(t)}};
async function byDoi(d){d=d.replace(/[.,;)\]]+$/,'');const r=await get('https://api.crossref.org/works/'+encodeURIComponent(d));if(r)return fromCsl(r.message);
  const x=(await get('https://api.datacite.org/dois/'+encodeURIComponent(d)))?.data?.attributes;if(!x)return null;const kind={JournalArticle:'article-journal',Book:'book',BookChapter:'chapter',ConferencePaper:'paper-conference',Report:'report',Dissertation:'thesis',Preprint:'misc'}[x.types?.resourceTypeGeneral]||'misc';
  return fromCsl({type:kind,title:x.titles?.[0]?.title,author:(x.creators||[]).map(c=>c.familyName?{family:c.familyName,given:c.givenName}:{literal:c.name}),issued:{'date-parts':[[x.publicationYear]]},publisher:typeof x.publisher=='string'?x.publisher:x.publisher?.name,DOI:x.doi})}
function parseAny(t){if(/@\s*\w+\s*\{/.test(t))return parseBib(t);if(/^TY  -/m.test(t))return parseRis(t);try{const j=JSON.parse(t);return(Array.isArray(j)?j:j.items||[j]).map(x=>({...fromCsl(x),key:/^[\w:.-]+$/.test(x['citation-key']||x.id||'')?x['citation-key']||x.id:''}))}catch{return null}}
// A DOI gives the one source, anything else a list of suggestions
async function find(v){const d=DOI.exec(v);if(d){const e=await byDoi(d[0]);return{exact:!!e,list:e?[e]:[]}}const r=await get('https://api.crossref.org/works?rows=8&query.bibliographic='+encodeURIComponent(v.slice(0,300)));return{list:(r?.message?.items||[]).map(fromCsl).filter(e=>e.f.title)}}
function newKey(e,taken){const a=people(e.f.author||e.f.editor)[0],b=((a?.last||plain(e.f.title).split(' ')[0]||'source').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').replace(/[^\w]/g,'').toLowerCase()||'source')+(e.f.year||'');let k=b,n=0;while(taken.has(k))k=b+(n<26?String.fromCharCode(97+n++):'-'+n++);return k}
function people(s){const l=[];let d=0,c='';for(const w of String(s||'').split(/(\s+and\s+|[{}])/)){if(w=='{')d++;if(w=='}')d--;if(!d&&/^\s+and\s+$/.test(w)){l.push(c);c=''}else c+=w}if(c.trim())l.push(c);
  return l.map(x=>{x=x.trim();if(/^\{[^]*\}$/.test(x)&&group(x,0)?.end==x.length&&!/^\{\\/.test(x))return{last:plain(x),first:''};if(/^others$/i.test(x))return{others:1,last:'',first:''};const p=plain(x);if(p.includes(',')){const q=p.split(/\s*,\s*/);return{last:q[0],first:q.slice(1).reverse().join(' ').trim()}}
    const q=p.split(' ');let i=q.length-1;while(i>1&&/^[a-zà-ÿ]/.test(q[i-1]))i--;return{last:q.slice(i).join(' '),first:q.slice(0,i).join(' ')}})}
const inits=(f,s=' ')=>f.split(/[\s.]+/).filter(Boolean).map(w=>w.split('-').filter(Boolean).map(p=>p[0].toUpperCase()+'.').join('-')).join(s);
const D={en:{and:'and',nd:'n.d.',eds:'Eds.',ed:'Ed.',in:'In',edn:'ed.',p:'p.',pp:'pp.',refs:'References',credits:'Image credits',phd:'Doctoral dissertation',msc:"Master's thesis",sources:'Sources',cont:'continued',missing:'Picture not found',of:'of'},de:{and:'und',nd:'o. J.',eds:'Hrsg.',ed:'Hrsg.',in:'In',edn:'Aufl.',p:'S.',pp:'S.',refs:'Literatur',credits:'Bildnachweis',phd:'Dissertation',msc:'Masterarbeit',sources:'Quellen',cont:'Fortsetzung',missing:'Bild nicht gefunden',of:'von'}};
const link=e=>{const u=e.f.doi?'https://doi.org/'+plain(e.f.doi):/^https?:\/\//.test(e.f.url||'')?e.f.url.replace(/\\([_%&#])/g,'$1'):'';return u?`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(e.f.doi?(u):u)}</a>`:''};
const dot=s=>!s||/[.?!]$/.test(s)?s:s+'.';
function short(e,lang,and='&'){const p=people(e.f.author||e.f.editor),t=D[lang];if(!p.length)return plain(e.f.title).split(' ').slice(0,4).join(' ');const o=p.some(x=>x.others),q=p.filter(x=>!x.others);return q.length>2||o?q[0].last+' et al.':q.map(x=>x.last).join(` ${and=='&'?'&':t.and} `)}
function entry(e,style,lang,sfx=''){const f=e.f,t=D[lang],x=k=>esc(plain(f[k])),au=people(f.author),ed=people(f.editor),pg=x('pages').replace(/-/g,'–'),year=(x('year')||t.nd)+sfx,u=link(e),it=s=>s&&`<i>${s}</i>`,ord=x('edition').replace(/^(\d+)$/,lang=='de'?'$1.':(m,n)=>n+(['th','st','nd','rd'][n%100>10&&n%100<14?0:n%10]||'th'));
  if(style=='ieee'){const nm=l=>{const o=l.some(p=>p.others),q=l.filter(p=>!p.others).map(p=>esc((p.first?inits(p.first)+' ':'')+p.last));return q.length>6||o?q[0]+' et al.':q.length>1?q.slice(0,-1).join(', ')+(q.length>2?',':'')+` ${t.and} `+q.at(-1):q[0]||''};
    const who=nm(au.length?au:ed),T=x('title'),parts=[];if(who)parts.push(who+(au.length||!ed.length?'':', '+(ed.length>1?t.eds:t.ed)));
    if(f.journal||f.booktitle){parts.push(`“${T},”`);parts.push(f.journal?it(x('journal')):t.in.toLowerCase()+' '+it(x('booktitle')));if(f.volume)parts.push('vol. '+x('volume'));if(f.number)parts.push('no. '+x('number'));if(f.publisher&&!f.journal)parts.push(x('publisher'));if(pg)parts.push((/[–,]/.test(pg)?t.pp:t.p)+' '+pg);parts.push(year)}
    else{parts.push(it(T));if(ord)parts.push(ord+' '+t.edn);if(/thesis/.test(e.type))parts.push(/master/.test(e.type)?t.msc:t.phd);const pb=[x('address'),x('school')||x('publisher')||x('howpublished')||x('organization')].filter(Boolean).join(': ');if(pb)parts.push(pb);parts.push(year)}
    return parts.join(', ').replace('”, ','” ')+(u?'. '+u:'.')}
  const nm=(l,rev=true)=>{const o=l.some(p=>p.others),q=l.filter(p=>!p.others).map(p=>esc(rev?p.last+(p.first?', '+inits(p.first):''):(p.first?inits(p.first)+' ':'')+p.last));if(q.length>20)return q.slice(0,19).join(', ')+', … '+q.at(-1);if(o)return q.join(', ')+', et al.';return q.length>1?q.slice(0,-1).join(', ')+(rev&&lang!='de'||q.length>2&&lang!='de'?',':'')+' &amp; '+q.at(-1):q[0]||''};
  const T=x('title'),alone=!(f.journal||f.booktitle),who=au.length?nm(au):ed.length?nm(ed)+` (${ed.length>1?t.eds:t.ed})`:'';let s=who?`${dot(who)} (${year}). ${alone?it(T):T}`:`${alone?it(T):T}. (${year})`;
  if(alone){const b=[];if(ord)b.push(ord+' '+t.edn);if(f.volume)b.push('Vol. '+x('volume'));if(b.length)s+=` (${b.join(', ')})`;if(/thesis/.test(e.type))s+=` [${/master/.test(e.type)?t.msc:t.phd}${f.school?', '+x('school'):''}]`;s=dot(s);const pb=x('publisher')||x('howpublished')||x('organization');if(pb)s+=' '+dot(pb)}
  else if(f.journal){s=dot(s)+' '+it(x('journal')+(f.volume?', '+x('volume'):''))+(f.number?`(${x('number')})`:'')+(pg?', '+pg:'')+'.'}
  else{s=dot(s)+` ${t.in} `+(ed.length&&au.length?nm(ed,false)+` (${ed.length>1?t.eds:t.ed}), `:'')+it(x('booktitle'))+(pg?` (${/[–,]/.test(pg)?t.pp:t.p} ${pg})`:'')+'.'+(f.publisher?' '+dot(x('publisher')):'')}
  return s+(u?' '+u:'')}

/* ---------- code colours, unless the app brings its own ---------- */
function paint(code,lang){const kw=/^(function|if|else|for|while|repeat|break|next|return|in|TRUE|FALSE|NULL|NA|Inf|library|def|import|from|as|class|with|lambda|const|let|var|async|await|new|try|catch|SELECT|FROM|WHERE|GROUP|BY|ORDER|JOIN|ON|AS|AND|OR|INSERT|UPDATE|CREATE|TABLE|true|false|null|None|True|False)$/,c=/^(js|javascript|ts|css|java|c|cpp|json)$/i.test(lang)?'\\/\\/.*|\\/\\*[\\s\\S]*?\\*\\/':/^sql$/i.test(lang)?'--.*':'#.*';
  return code.replace(new RegExp(`(${c})|("(?:[^"\\\\\\n]|\\\\.)*"|'(?:[^'\\\\\\n]|\\\\.)*')|(\\b\\d[\\d.]*(?:e[+-]?\\d+)?L?\\b)|([A-Za-z_.][\\w.]*)|([\\s\\S])`,'g'),(m,a,b,n,w,x)=>a?`<span class="c-comment">${esc(a)}</span>`:b?`<span class="c-string">${esc(b)}</span>`:n?`<span class="c-number">${esc(n)}</span>`:w&&kw.test(w)?`<span class="c-keyword">${w}</span>`:esc(w||x))}

// Text can contain HTML. Everything that could run is removed.
function scrub(B){
  for(const s of B.querySelectorAll('script,iframe,frame,object,embed,link,base,meta,form,noscript,template,animate,set,style'))s.localName=='form'?s.replaceWith(...s.childNodes):s.remove();
  for(const n of B.querySelectorAll('*'))for(const a of [...n.attributes])if(/^on|^srcdoc$|^srcset$/i.test(a.name)||/^(xlink:)?(href|src|action|formaction)$/i.test(a.name)&&/^\s*(javascript|vbscript):|^\s*data:(?!image\/)/i.test(a.value.replace(/[\0-\x1f]/g,'')))n.removeAttribute(a.name)}

/* ---------- text to slides ---------- */
/* env: pic(name) -> address of a picture or '' (may be async), bib: entries, credit(name) -> text, paint(code, lang), lang, name */
async function build(text,env={}){
  text=text.replace(/\r\n?/g,'\n');
  const h=head(text),meta={...h.o},P=prepare(text.slice(h.end),h.end,meta),lang=/^de/i.test(meta.lang||env.lang||'')?'de':'en',t=D[lang],base=text.slice(0,h.end).split('\n').length-1;
  const style=/ieee|vancouver|numeric/i.test(meta['citation-style']||meta.csl||'')?'ieee':'apa',bib=new Map((env.bib||[]).map(e=>[e.key,e])),warn=[],macros={},order=[],kerr=[];
  const tex=(s,d)=>{try{return katex.renderToString(s,{displayMode:d,throwOnError:true,strict:false,macros,globalGroup:true,trust:false})}catch(e){const m=String(e.message||e).replace(/^KaTeX parse error: /,'');kerr.push(m);return`<span class="bad" title="${esc(m)}">${esc(s)}</span>`}};
  // KaTeX knows some short names already, such as \N. An own command of that name replaces it, as it would in LaTeX.
  const def=m=>katex.renderToString(m,{strict:false,macros,globalGroup:true});
  for(const m of P.macros)try{try{def(m)}catch{def(m.replace(/\\(re|provide)?newcommand/g,(x,k)=>k=='re'?'\\newcommand':'\\renewcommand'))}}catch(e){warn.push({line:0,text:String(e.message||e)})}

  /* cut into slides */
  const raw=[];let cur=null,fence='',depth=0,math=false;
  const open=(line,kind,title,a)=>{cur={line:base+line,kind,title,a:attrs(a),body:[]};raw.push(cur);depth=0};
  P.lines.forEach((l,n)=>{
    const f=l.match(/^\s*(`{3,}|~{3,})/);if(f){if(!fence)fence=f[1];else if(f[1].startsWith(fence)&&!l.trim().slice(f[1].length))fence=''}
    if(!fence&&!f){if((l.match(/\$\$/g)||[]).length%2)math=!math;
      if(!math){const d=/^\s*:{3,}\s*(.*?)\s*:*$/.exec(l);if(d)depth+=d[1]?1:-1;
        const g=/^(#{1,2})\s+(.*?)\s*(?:\{([^{}]*)\})?\s*#*\s*$/.exec(l)||/^(#{1,2})()\s*(?:\{([^{}]*)\})?\s*$/.exec(l);
        if(g)return open(n,g[1]=='#'?'sec':'s',g[2],g[3]);
        if(l=='\uE003'||/^\s*(-{3,}|\*{3,})\s*$/.test(l)&&depth<=0&&!(cur?.body.at(-1)||'').trim())return open(n,'s','','')}}
    if(!cur){if(!l.trim())return;open(n,'s','','')}
    cur.body.push(l)});

  /* Markdown with the additions of Pandoc */
  const M=new marked.Marked({gfm:true,extensions:[
    {name:'mb',level:'block',start:s=>{const i=s.indexOf('$$');return i<0?undefined:i},tokenizer(s){const m=/^ {0,3}\$\$([\s\S]+?)\$\$(?:[ \t]*\{[^}]*\})?[ \t]*(?:\n|$)/.exec(s);if(m)return{type:'mb',raw:m[0],text:m[1].trim()}},renderer:x=>`<div class="math">${tex(x.text,true)}</div>\n`},
    {name:'mi',level:'inline',start:s=>{const i=s.indexOf('$');return i<0?undefined:i},tokenizer(s){let m=/^\$\$([\s\S]+?)\$\$/.exec(s);if(m)return{type:'mi',raw:m[0],text:m[1],d:true};m=/^\$(?!\s)((?:\\[\s\S]|[^\\$`])+?)(?<!\s)\$(?!\d)/.exec(s);if(m)return{type:'mi',raw:m[0],text:m[1]}},renderer:x=>x.d?`<span class="math">${tex(x.text,true)}</span>`:tex(x.text,false)},
    {name:'pic',level:'inline',start:s=>{const i=s.indexOf('![');return i<0?undefined:i},tokenizer(s){const m=IMG.exec(s);if(m&&!m.index)return{type:'pic',raw:m[0],src:m[2]??m[3],a:attrs(m[4]),tokens:this.lexer.inlineTokens(m[1])}},
      renderer(x){const k=x.a.kv,e=esc;return`<img data-src="${e(x.src)}" data-c="${e(x.a.cls.join(' '))}"${['width','height','top','left','right','bottom','credit','pos','fit','alt'].map(n=>k[n]!=null?` data-${n}="${e(k[n])}"`:'').join('')}><span class="cap">${this.parser.parseInline(x.tokens)}</span>`}},
    {name:'cb',level:'inline',start:s=>{const i=s.search(/\[[^\[\]]*@/);return i<0?undefined:i},tokenizer(s){const m=/^\[([^\[\]]*@[^\[\]]+)\](?![({])/.exec(s);if(m&&/(^|[\s;-])@[\p{L}\d_]/u.test(m[1]))return{type:'cb',raw:m[0],text:m[1]}},renderer(x){return`<cite data-p="1" data-k="${esc(JSON.stringify(x.text.split(';').map(p=>{const m=/^(.*?)(-?)@([\p{L}\d_](?:[\w:.#$%&+?~\/-]*\w)?|[\p{L}\d_])\s*,?\s*(.*)$/u.exec(p.trim());return m?{pre:m[1].trim(),no:!!m[2],k:m[3],loc:m[4].trim()}:null}).filter(Boolean)))}"></cite>`}},
    {name:'ct',level:'inline',start:s=>{const i=s.search(/(?<![\p{L}\d_.])@[\p{L}\d_]/u);return i<0?undefined:i},tokenizer(s){const m=/^@([\p{L}\d_](?:[\w:.#$%&+?~\/-]*\w)?)(?:\s\[([^\[\]@]+)\])?/u.exec(s);if(m&&!/^(fig|tbl|eq|sec)-/.test(m[1]))return{type:'ct',raw:m[0],k:m[1],loc:m[2]||''}},renderer:x=>`<cite data-k="${esc(JSON.stringify([{k:x.k,loc:x.loc}]))}"></cite>`},
    {name:'fn',level:'inline',start:s=>{const i=s.indexOf('^[');return i<0?undefined:i},tokenizer(s){if(!s.startsWith('^['))return;let d=0;for(let i=1;i<s.length;i++){if(s[i]=='[')d++;else if(s[i]==']'&&!--d)return{type:'fn',raw:s.slice(0,i+1),tokens:this.lexer.inlineTokens(s.slice(2,i))}}},renderer(x){return`<span class="fn">${this.parser.parseInline(x.tokens)}</span>`}},
    {name:'sp',level:'inline',start:s=>{const i=s.indexOf('[');return i<0?undefined:i},tokenizer(s){const m=/^\[((?:[^\[\]\\]|\\.|\[(?:[^\[\]\\]|\\.)*\](?:\([^()]*\)|\{[^{}]*\})?)*)\]\{([^{}\n]*)\}/.exec(s);if(m)return{type:'sp',raw:m[0],a:attrs(m[2]),tokens:this.lexer.inlineTokens(m[1])}},renderer(x){const c=x.a.kv.color||/color:\s*([#\w]+)/.exec(x.a.kv.style||'')?.[1]||'';return`<span class="${esc(x.a.cls.join(' '))}"${/^[#\w]+$/.test(c)?` style="color:${c}"`:''}>${this.parser.parseInline(x.tokens)}</span>`}}],
    renderer:{code({text:c,lang:g}){const n=/[\w+-]+/.exec(g||'')?.[0]||'';return g?`<pre><code>${(env.paint||paint)(c,n)}</code></pre>\n`:`<pre class="out"><code>${esc(c)}</code></pre>\n`}}});
  const inline=s=>M.parseInline(s||'');
  const DP=new DOMParser(),slides=[],cited=new Map(),used=[];
  const pic=async s=>{if(/^data:image\//.test(s)||/^https?:/.test(s))return s;let n=s;try{n=decodeURIComponent(s)}catch{}return await env.pic?.(n)||''};
  const mkImg=async(doc,src,alt)=>{const u=await pic(src);if(!u){const d=doc.createElement('div');d.className='gone';d.textContent=t.missing+': '+src.split('/').pop();return d}const i=doc.createElement('img');i.src=u;i.alt=alt||'';i.draggable=false;return i};
  const creditOf=(src,own)=>own??env.credit?.(src)??'';
  const note=(src,c)=>{if(c&&!used.some(u=>u.src==src&&u.c==c))used.push({src,c,s:slides.length})};

  async function render(r){
    const doc=DP.parseFromString('<body></body>','text/html'),B=doc.body,a=r.a,k=a.kv,kw=kerr.length;
    // ::: blocks and pauses
    let q='',mm=false,pend=[];const md=r.body.map(l=>{
      const f=l.match(/^\s*(`{3,}|~{3,})/);if(f){if(!q)q=f[1];else if(f[1].startsWith(q)&&!l.trim().slice(f[1].length))q='';return l}if(q)return l;
      if((l.match(/\$\$/g)||[]).length%2){mm=!mm;return l}if(mm)return l;
      if(/^\s*\. \. \.\s*$/.test(l))return'\n<div class="pause"></div>\n';
      const d=/^\s*:{3,}\s*(.*?)\s*:*\s*(\uE002?)$/.exec(l);if(!d)return/^#{3,6}\s/.test(l)?l.replace(/\s*\{[^}]*\}\s*$/,''):l;
      if(!d[1])return pend.length?`\n${pend.pop()}\n`:'';
      const x=d[1].startsWith('{')?attrs(d[1].slice(1,-1)):{cls:d[1].split(/\s+/).map(c=>c.replace(/^\./,'')),id:'',kv:{}},co=x.cls.find(c=>c.startsWith('callout-')),nc=x.kv['layout-ncol'];
      if(co)x.cls.push('callout');if(nc)x.cls.push('grid');
      const css=[nc&&/^\d$/.test(nc)?'--n:'+nc:'',x.cls.includes('column')&&len(x.kv.width||'')?'--w:'+len(x.kv.width):'',...(x.cls.includes('absolute')?['top','left','right','bottom','width','height'].map(p=>len(x.kv[p]||'')&&p+':'+len(x.kv[p])):[])].filter(Boolean).join(';');
      const ti=co&&(x.kv.title??({en:{note:'Note',tip:'Tip',important:'Important',warning:'Warning',caution:'Caution'},de:{note:'Hinweis',tip:'Tipp',important:'Wichtig',warning:'Warnung',caution:'Vorsicht'}})[lang][co.slice(8)]);
      const s=`\n<div class="${esc(x.cls.join(' '))}"${x.id?` id="${esc(x.id)}"`:''}${css?` style="${css}"`:''}>${ti?`<b class="ct">${inline(ti)}</b>`:''}\n`;if(d[2])return s+'\n</div>\n';pend.push('</div>');return s}).join('\n')+pend.map(()=>'\n\n</div>').join('');
    B.innerHTML=M.parse(md);scrub(B);
    // pictures become figures
    for(const i of [...B.querySelectorAll('img')]){
      const s=i.dataset,src=s.src??i.getAttribute('src')??'',cap=s.src!=null?i.nextElementSibling:null,c=(s.c||'').split(' ').filter(Boolean),w=len(s.width??i.getAttribute('width')??''),hh=len(s.height??i.getAttribute('height')??'');
      const p=i.parentElement,only=p?.tagName=='P'&&[...p.childNodes].every(n=>n.nodeType==3?!n.data.trim():/^(IMG|BR)$/.test(n.tagName)||n.classList.contains('cap')||n.classList.contains('caption')||n.tagName=='FIGURE');
      const lc=only&&!cap?.textContent.trim()&&p.querySelector('.caption');if(lc&&cap){cap.replaceChildren(...lc.childNodes);lc.remove()}
      let text=cap?.textContent.trim()||'';if(/^plot of chunk /.test(text)){cap.textContent='';text=''}
      const im=await mkImg(doc,src,s.alt||text),abs=c.includes('absolute');
      if(!only&&!abs&&p.tagName!='BODY'&&!p.matches('div')){im.className='inl '+c.join(' ');im.style.width=w;im.style.height=hh;cap?.remove();i.replaceWith(im);continue}
      const g=doc.createElement('figure'),box=doc.createElement('div');box.className='ib';box.append(im);g.append(box);g.className=['fig',...c].join(' ');if(s.pos)g.dataset.pos=s.pos;
      if(abs){for(const n of['top','left','right','bottom','width','height'])if(len(s[n]||''))g.style[n]=len(s[n]);if(hh)g.classList.add('hh')}
      else if(w||hh){g.classList.add('sized');if(w)g.style.width=w;if(hh){g.style.height=hh;g.classList.add('hh')}}
      const cr=creditOf(src,s.credit);
      if(text||cr){const f=doc.createElement('figcaption');if(text)f.append(...cap.childNodes);if(cr){const e=doc.createElement('span');e.className='credit';e.innerHTML=inline(cr);f.append(e);note(src,cr)}g.append(f)}
      cap?.remove();if(only&&!abs){p.before(g);i.remove()}else i.replaceWith(g)}
    for(const p of B.querySelectorAll('p'))if(!p.childNodes.length||!p.textContent.trim()&&!p.querySelector('*'))p.remove();else if([...p.childNodes].every(n=>n.nodeType==3?!n.data.trim():n.tagName=='BR'))p.remove();
    for(const p of B.querySelectorAll('p'))if(p.querySelector('.fig.absolute'))p.after(...p.querySelectorAll('.fig.absolute'));
    scrub(B);
    // notes, footer, pauses
    const notes=[...B.querySelectorAll('.notes')].map(n=>{n.remove();return n.innerHTML}).join('');
    const own=[...B.querySelectorAll('.footer')].map(n=>{n.remove();return n.innerHTML}).join(' ');
    let gid=0;for(const p of [...B.querySelectorAll('.pause')]){const g='g'+gid++;for(let n=p.nextElementSibling;n&&!n.matches('.pause');n=n.nextElementSibling)n.dataset.g=g;p.remove()}
    const tw=doc.createTreeWalker(B,4);for(let n;n=tw.nextNode();)if(n.data.includes('\uE001')){n.data=n.data.replace('\uE001','');n.parentElement.closest('li')?.classList.add('fragment')}
    for(const l of B.querySelectorAll('.incremental li'))l.classList.add('fragment');
    if(yes(meta.incremental))for(const l of B.querySelectorAll('li'))if(!l.closest('.nonincremental,.nostep'))l.classList.add('fragment');
    let step=0,last='';for(const e of B.querySelectorAll('[data-g],.fragment')){const g=e.classList.contains('fragment')?null:e.dataset.g;if(g===null||g!==last)step++;last=g??'';e.dataset.f=step;delete e.dataset.g;e.classList.remove('fragment')}
    // footnotes
    const foot=[...B.querySelectorAll('.fn')].map((f,i)=>{const s=doc.createElement('sup');s.textContent=i+1;const x=f.innerHTML;f.replaceWith(s);return`<sup>${i+1}</sup> ${x}`});
    const bg=k['background-image']||'',pos=k['background-position']||'',size=k['background-size']||'cover',half=bg&&/^(left|right)$/.test(pos)&&/%/.test(size),color=k['background-color']||k.background||'';
    let bgHtml='';if(bg){const i=await mkImg(doc,bg,k['background-alt']||''),d=doc.createElement('div');d.className='bg '+(half?'half '+pos:size=='contain'?'contain':'cover');if(half)d.style.width=len(size.split(/\s/)[0]);const o=parseFloat(k['background-opacity']);if(o>=0&&o<1)i.style.opacity=o;if(!half&&/%/.test(pos)&&/^[\d.% ]+$/.test(pos))i.style.objectPosition=pos;d.append(i);const cr=creditOf(bg,k.credit);if(cr){const e=doc.createElement('span');e.className='credit';e.innerHTML=inline(cr);d.append(e);note(bg,cr)}scrub(d);bgHtml=d.outerHTML}
    const has=!!(r.title||B.textContent.trim()||B.querySelector('img'));
    const cls=['s',r.kind=='sec'?'sec':'',r.kind=='title'?'title':'',...a.cls.filter(c=>/^(center|smaller|dark|light|unnumbered|scrollable)$/.test(c)),half?'half-'+pos:'',bg&&!half?(has&&size!='contain'?'over':'full'):'',!r.title?'notitle':''].filter(Boolean).join(' ');
    const css=[half?'--half:'+len(size.split(/\s/)[0]):'',/^(#[\da-f]{3,8}|[a-z]+)$/i.test(color)?'background-color:'+color:''].filter(Boolean).join(';');
    if(kerr.length>kw)for(const m of kerr.slice(kw))warn.push({line:r.line,slide:slides.length,text:m});
    if(B.querySelector('.gone')||/class="gone"/.test(bgHtml))warn.push({line:r.line,slide:slides.length,text:t.missing});
    const B2=doc.createElement('div');B2.innerHTML=B.innerHTML;
    slides.push({line:r.line,kind:r.kind,cls,css,bg:bgHtml,h:r.title?inline(r.title):'',dom:B2,foot,own,notes,steps:step,a,raw:r})}

  /* title slide */
  const today=/^(today|now|last-modified)$/.test(meta.date||'')?new Date().toLocaleDateString(lang=='de'?'de-CH':'en-GB',{dateStyle:'long'}):/^\d{4}-\d\d-\d\d$/.test(meta.date||'')?new Date(meta.date+'T12:00').toLocaleDateString(lang=='de'?'de-CH':'en-GB',{dateStyle:'long'}):meta.date;
  if(meta.title){await render({kind:'title',line:0,title:'',a:attrs(''),body:[]});const s=slides[0];s.a.kv={};
    const bg=meta['data-background-image'];if(bg){slides.pop();await render({kind:'title',line:0,title:'',a:{cls:[],id:'',kv:{'background-image':bg}},body:[' ']});slides[0].cls=slides[0].cls.replace('full','over')}
    slides[0].dom.innerHTML=`<h1>${inline(meta.title)}</h1>${meta.subtitle?`<p class="sub">${inline(meta.subtitle)}</p>`:''}<p class="by">${[meta.author,meta.institute,today].filter(Boolean).map(x=>`<span>${inline(x)}</span>`).join('')}</p>`;scrub(slides[0].dom);slides[0].line=0}
  for(const r of raw)await render(r);

  /* citations: number in the order of the slides, or author and year */
  const all=[];slides.forEach((s,i)=>{const root=document.implementation.createHTMLDocument('').body;s.h&&(root.innerHTML=s.h);s.hd=root;s.fd=s.foot.map(x=>{const d=root.ownerDocument.createElement('div');d.innerHTML=x;return d});s.nd=root.ownerDocument.createElement('div');s.nd.innerHTML=s.notes;s.cites=[];for(const c of[...root.querySelectorAll('cite[data-k]'),...s.dom.querySelectorAll('cite[data-k]'),...s.fd.flatMap(d=>[...d.querySelectorAll('cite[data-k]')])])all.push([c,s,i])});
  for(const[c,s,i]of all)for(const x of JSON.parse(c.dataset.k)){if(!bib.has(x.k)){warn.push({line:s.line,slide:i,key:x.k,text:'@'+x.k});continue}if(!cited.has(x.k)){cited.set(x.k,cited.size+1);order.push(x.k)}if(!s.cites.includes(x.k))s.cites.push(x.k)}
  const sorted=style=='ieee'?order:[...order].sort((a,b)=>{const n=k=>{const e=bib.get(k);return people(e.f.author||e.f.editor).map(p=>p.last+' '+p.first).join(' ')||plain(e.f.title)};return n(a).localeCompare(n(b),lang)||(bib.get(a).f.year||'').localeCompare(bib.get(b).f.year||'')||plain(bib.get(a).f.title).localeCompare(plain(bib.get(b).f.title),lang)});
  const suf={};if(style=='apa'){const g={};for(const k of sorted){const e=bib.get(k);(g[short(e,lang)+'|'+(e.f.year||'')]??=[]).push(k)}for(const l of Object.values(g))if(l.length>1)l.forEach((k,i)=>suf[k]=String.fromCharCode(97+i))}
  const fill=(c)=>{const l=JSON.parse(c.dataset.k),par=!!c.dataset.p,ln=(k,x)=>`<a href="#ref-${esc(k)}">${x}</a>`,bad=k=>`<span class="bad">${esc(k)}?</span>`;
    const y=k=>esc((plain(bib.get(k).f.year)||t.nd)+(suf[k]||''));
    if(style=='ieee')c.innerHTML=(par?'':l[0]&&bib.has(l[0].k)?esc(short(bib.get(l[0].k),lang,'and'))+' ':'')+l.map(x=>bib.has(x.k)?(x.pre?esc(x.pre)+' ':'')+`[${ln(x.k,cited.get(x.k))}${x.loc?', '+esc(x.loc):''}]`:bad(x.k)).join(', ');
    else if(par)c.innerHTML='('+l.map(x=>bib.has(x.k)?(x.pre?esc(x.pre)+' ':'')+ln(x.k,(x.no?'':esc(short(bib.get(x.k),lang))+', ')+y(x.k))+(x.loc?', '+esc(x.loc):''):bad(x.k)).join('; ')+')';
    else c.innerHTML=l.map(x=>bib.has(x.k)?ln(x.k,`${esc(short(bib.get(x.k),lang,'and'))} (${y(x.k)}${x.loc?', '+esc(x.loc):''})`):bad(x.k)).join('');
    c.removeAttribute('data-k');c.removeAttribute('data-p')};
  for(const[c]of all)fill(c);for(const s of slides)for(const c of s.nd.querySelectorAll('cite[data-k]'))fill(c);

  /* bibliography and image credits, spread over as many slides as they need */
  const items=sorted.map(k=>`<li id="ref-${esc(k)}">${style=='ieee'?`<span class="n">[${cited.get(k)}]</span>`:''}<span>${entry(bib.get(k),style,lang,suf[k]||'')}</span></li>`);
  const spread=(list,cls)=>{const pages=[[]];let u=0;for(const x of list){const n=Math.ceil(x.replace(/<[^>]+>/g,'').length/98)+.45;if(u+n>13.5&&pages.at(-1).length){pages.push([]);u=0}pages.at(-1).push(x);u+=n}return pages.map(p=>`<ul class="${cls}">${p.join('')}</ul>`)};
  const place=(id,list,cls,name)=>{let at=slides.findIndex(s=>s.dom.querySelector('#'+id));if(!list.length){if(at>=0)slides[at].dom.querySelector('#'+id).remove();return}
    if(at<0){if(id=='credits')return;slides.push({line:Infinity,auto:1,kind:'s',cls:'s',css:'',bg:'',h:esc(name),hd:Object.assign(document.implementation.createHTMLDocument('').body,{innerHTML:esc(name)}),dom:Object.assign(document.implementation.createHTMLDocument('').createElement('div'),{innerHTML:`<div id="${id}"></div>`}),fd:[],nd:{innerHTML:''},own:'',steps:0,cites:[],a:attrs('')});at=slides.length-1}
    const s=slides[at],pg=spread(list,cls);s.dom.querySelector('#'+id).outerHTML=pg[0];s.list=1;
    slides.splice(at+1,0,...pg.slice(1).map(p=>({...s,auto:1,steps:0,cites:[],fd:[],nd:{innerHTML:''},hd:Object.assign(document.implementation.createHTMLDocument('').body,{innerHTML:s.hd.innerHTML+` <small>(${t.cont})</small>`}),dom:Object.assign(document.implementation.createHTMLDocument('').createElement('div'),{innerHTML:p})})))};
  place('refs',items,'refs',meta['reference-section-title']||t.refs);
  place('credits',used.map(u=>`<li><span>${esc(u.src.split('/').pop())}: ${inline(u.c)}</span></li>`),'refs',t.credits);

  /* final HTML of each slide */
  const src=yes(meta['slide-sources']),logo=meta.logo?await pic(meta.logo):'',num=meta['slide-number'],total=slides.length;
  const out=slides.map((s,i)=>{const f=[...s.fd.map(d=>`<span>${d.innerHTML}</span>`),...(src&&!s.list?s.cites.map(k=>{const e=bib.get(k),c=plain(e.f.journal||e.f.booktitle||e.f.publisher||e.f.school);return`<span>${style=='ieee'?`[${cited.get(k)}] `:''}${esc(short(e,lang))} (${esc((plain(e.f.year)||t.nd)+(suf[k]||''))}). ${esc(plain(e.f.title))}${c?`. <i>${esc(c)}</i>`:''}</span>`}):[])];
    const ft=s.own||(meta.footer&&s.kind!='title'?inline(meta.footer):''),tt=s.hd.innerHTML;
    const html=`<section class="${s.cls}${s.list?' list':''}" data-steps="${s.steps}"${s.css?` style="${s.css}"`:''}>${s.bg}<div class="in">${tt?`<h2>${tt}</h2>`:''}<div class="b">${s.dom.innerHTML}</div>${f.length?`<div class="foot">${f.join('')}</div>`:''}</div>${logo&&s.kind!='title'?`<img class="logo" src="${esc(logo)}" alt="">`:''}${ft?`<div class="ft">${ft}</div>`:''}${yes(num)&&s.kind!='title'?`<div class="no">${i+1}</div>`:''}</section>`;
    return{html,notes:s.nd.innerHTML,line:s.line,auto:!!s.auto,kind:s.kind,steps:s.steps,title:s.hd.textContent||s.dom.querySelector('h1')?.textContent||'',a:s.a}});
  // titles, footers and credits are only complete here, so everything is cleaned once more as a whole
  const clean=x=>{const d=DP.parseFromString('<body>'+x,'text/html').body;scrub(d);return d.innerHTML};
  for(const s of out){s.html=clean(s.html);s.notes=clean(s.notes)}
  const theme=['default','dark','serif','black'].includes(meta.theme)?meta.theme:/dark|night|league|moon|blood/.test(meta.theme||'')?'dark':'default';
  return{meta,slides:out,imgs:P.imgs,warn,cited:order,credits:used,lang,theme,accent:/^#[\da-f]{6}$/i.test(meta.accent||'')?meta.accent:'',title:plain(meta.title||'')||env.name||'',total,cls:`deck t-${theme}`}}

/* ---------- look ---------- */
const CSS=`
.deck{--bg:#fff;--ink:#17212b;--mute:#566372;--line:#d3dae1;--soft:#f1f4f7;--acc:#1c5fb0;--sans:"Hanken Grotesk","Helvetica Neue",Arial,sans-serif;--hd:var(--sans);--hw:680;position:relative;overflow:hidden;background:var(--bg);-webkit-text-size-adjust:100%}
.t-dark{--bg:#17202a;--ink:#f2f5f8;--mute:#aab7c4;--line:#3a4857;--soft:#222e3a;--acc:#79b8ff}
.t-serif{--ink:#1d1d1f;--mute:#5c5c60;--soft:#f4f4f4;--acc:#a01c30;--sans:"Source Serif 4",Georgia,"Times New Roman",serif;--hw:600}
.t-black{--bg:#000;--ink:#f5f5f5;--mute:#b0b0b0;--line:#3d3d3d;--soft:#1b1b1b;--acc:#ffb84d}
.s,.s *{box-sizing:border-box}
.s{position:absolute;left:0;top:0;width:1280px;height:720px;transform-origin:0 0;overflow:hidden;background:var(--bg);color:var(--ink);font:400 30px/1.4 var(--sans);text-align:left;letter-spacing:0;overflow-wrap:break-word;-webkit-font-smoothing:antialiased}
.s.dark{--bg:#17202a;--ink:#f2f5f8;--mute:#aab7c4;--line:#3a4857;--soft:#222e3a}.s.light{--bg:#fff;--ink:#17212b;--mute:#566372;--line:#d3dae1;--soft:#f1f4f7}
.s .in{position:absolute;inset:0;padding:52px 64px 56px;display:flex;flex-direction:column;gap:22px}
.s .b{flex:1 1 0;min-height:0;display:flex;flex-direction:column;gap:.62em;font-size:calc(1em*var(--k,1))}
.s.smaller{font-size:24px}.s.center .b{justify-content:center}
.s h1,.s h2,.s h3,.s h4{font-family:var(--hd);font-weight:var(--hw);line-height:1.14;margin:0;text-wrap:balance}
.s h2{font-size:46px;flex:none}.s h2 small{font-size:.5em;font-weight:400;color:var(--mute)}.s h3{font-size:1.12em}.s h4{font-size:1em}
.s p,.s ul,.s ol,.s blockquote,.s pre,.s figure,.s table{margin:0}.s .b>*{flex:none;max-width:100%}
.s ul,.s ol{padding-left:1.15em;display:flex;flex-direction:column;gap:.38em}.s li>ul,.s li>ol{margin-top:.38em;font-size:.92em}.s li::marker{color:var(--acc)}.s li>p{margin:0}
.s a{color:var(--acc);text-decoration-thickness:1px;text-underline-offset:.15em}.s cite{font-style:normal}.s cite a,.s .refs a{color:inherit;text-decoration:none}.s cite a:hover{text-decoration:underline}
.s strong{font-weight:700}.s .alert{color:var(--acc);font-weight:600}.s .underline{text-decoration:underline;text-underline-offset:.15em}.s .sc{font-variant:small-caps}.s mark,.s .mark{background:color-mix(in srgb,var(--acc) 24%,transparent);color:inherit;border-radius:.15em;padding:0 .12em}
.s code{font-family:ui-monospace,Consolas,Menlo,"DejaVu Sans Mono",monospace;font-size:.86em;background:var(--soft);border-radius:.2em;padding:.05em .25em}
.s pre{background:var(--soft);border-radius:8px;padding:.7em .95em;font-size:.68em;line-height:1.45;overflow:hidden;white-space:pre-wrap}.s pre code{font-size:1em;background:none;padding:0}.s pre.out{background:none;border:1px solid var(--line)}
.s .c-keyword{color:#8a2f8f}.s .c-string{color:#23713d}.s .c-number,.s .c-atom{color:#a04a00}.s .c-comment{color:var(--mute);font-style:italic}.s .c-builtin,.s .c-fcall{color:#1c5fb0}.s .c-argname{color:#7a5200}
.t-dark .c-keyword,.t-black .c-keyword,.s.dark .c-keyword{color:#e3a1e8}.t-dark .c-string,.t-black .c-string,.s.dark .c-string{color:#8fd9a8}.t-dark :is(.c-number,.c-atom),.t-black :is(.c-number,.c-atom),.s.dark :is(.c-number,.c-atom){color:#f3b27a}.t-dark :is(.c-builtin,.c-fcall),.t-black :is(.c-builtin,.c-fcall),.s.dark :is(.c-builtin,.c-fcall){color:#8fc0fa}.t-dark .c-argname,.t-black .c-argname,.s.dark .c-argname{color:#e2c98a}
.s table{border-collapse:collapse;font-size:.8em;font-variant-numeric:tabular-nums;align-self:flex-start}.s th,.s td{padding:.3em .8em .3em 0;border-bottom:1px solid var(--line);text-align:left}.s :is(th,td)[align=right]{text-align:right}.s :is(th,td)[align=center]{text-align:center}.s thead th{border-bottom:2px solid var(--ink)}
.s blockquote,.s .quote{padding-left:.9em;border-left:4px solid var(--acc);font-size:1.08em}
.s .callout{background:var(--soft);border-radius:8px;padding:.6em .85em;display:flex;flex-direction:column;gap:.3em}.s .callout .ct{color:var(--acc)}.s .callout-important .ct,.s .callout-warning .ct,.s .callout-caution .ct{color:#c2410c}.t-dark :is(.callout-important,.callout-warning,.callout-caution) .ct,.t-black :is(.callout-important,.callout-warning,.callout-caution) .ct{color:#ff9e6b}.s .callout-tip .ct{color:#23713d}.t-dark .callout-tip .ct,.t-black .callout-tip .ct{color:#8fd9a8}
.s .math{display:block;text-align:center;overflow:visible}.s .katex-display{margin:.1em 0}.s .katex{font-size:1.12em}.s .bad{color:#c62828;background:#fdecea;border-radius:.2em;padding:0 .2em;font:.8em ui-monospace,Menlo,monospace;overflow-wrap:anywhere}
.s .columns{display:flex;gap:44px;min-height:0}.s .column{flex:1 1 0;min-width:0;min-height:0;display:flex;flex-direction:column;gap:.62em}.s .column[style*="--w"]{flex:var(--w) 1 0;flex-grow:0;flex-shrink:1;flex-basis:var(--w)}
.s .b>.columns:has(.fig){flex:1 1 0}.s .column>*{flex:none;max-width:100%}
.s .grid{display:grid;grid-template-columns:repeat(var(--n,2),minmax(0,1fr));grid-auto-rows:minmax(0,1fr);gap:20px;min-height:0;flex:1 1 0!important}
.s .fig{display:flex;flex-direction:column;justify-content:center;gap:8px;min-width:0;min-height:0;align-items:center}.s .fig .ib{flex:1 1 0;min-height:0;width:100%;display:flex;justify-content:center}.s .fig img{display:block;max-width:100%;max-height:100%;width:100%;height:100%;object-fit:contain}
.s .b>.fig:not(.sized,.absolute),.s .column>.fig:not(.sized,.absolute){flex:1 1 0;min-height:150px;width:100%}
.s .fig.sized{align-self:center}.s .fig.sized .ib{flex:0 1 auto}.s .fig.sized img{height:auto;max-height:none}.s .fig.sized.hh .ib{flex:1 1 0}.s .fig.sized.hh img{height:100%}
.s .fig.left{align-self:flex-start}.s .fig.right{align-self:flex-end}
.s .absolute{position:absolute;max-width:none!important}.s .fig.absolute{z-index:2}.s .fig.absolute .ib{flex:0 0 auto}.s .fig.absolute img{height:auto;max-height:none}.s .fig.absolute.hh .ib{flex:1 1 0}.s .fig.absolute.hh img{height:100%;object-fit:cover}
.s .fig.cover img,.s .fig.hh.cover img{object-fit:cover}.s .fig.round img{border-radius:14px}
.s figcaption{flex:none;font-size:20px;line-height:1.3;color:var(--mute);text-align:center;max-width:100%}.s .credit{font-size:15px;color:var(--mute);line-height:1.3}.s figcaption .credit{display:block}.s .caption{display:block;font-size:.68em;color:var(--mute);text-align:center}
.s .inl{display:inline-block;height:1.2em;vertical-align:-.2em;max-width:100%}.s .gone{display:grid;place-items:center;width:100%;height:100%;min-height:110px;border:2px dashed var(--line);border-radius:8px;color:var(--mute);font-size:20px;padding:10px;text-align:center}
.s .bg{position:absolute;inset:0}.s .bg img{width:100%;height:100%;display:block;object-fit:cover}.s .bg.contain img{object-fit:contain}.s .bg.half{inset:0 auto 0 0}.s .bg.half.right{inset:0 0 0 auto}.s .bg .credit{position:absolute;right:10px;bottom:8px;background:#000a;color:#fff;padding:2px 9px;border-radius:4px;max-width:70%}.s .credit a{color:inherit}
.s.half-left .in{left:var(--half)}.s.half-right .in{right:var(--half)}.s[class*=half-] .in{padding-inline:52px}.s[class*=half-] h2{font-size:40px}
.s.full .bg.contain .credit{background:#000a}
.s.over{--ink:#fff;--mute:#e3e3e3;--soft:#0008;--line:#fff6;--acc:#ffd479;color:#fff}.s.over .bg::after{content:"";position:absolute;inset:0;background:linear-gradient(#0009,#0003 34%,#0004 58%,#000b)}.s.over .bg .credit{z-index:1}.s.over .in{z-index:1}
.s.title .in{padding:0 96px;justify-content:center}.s.title .b{flex:none;gap:22px}.s.title h1{font-size:72px;line-height:1.05;max-width:15em}.s.title .sub{font-size:34px;color:var(--mute);max-width:28em}.s.title .by{font-size:24px;display:flex;flex-wrap:wrap;gap:.2em 1.8em;margin-top:26px}
.s.title:not(.over){background:var(--acc);--ink:#fff;--mute:#ffffffd9;color:#fff}.t-dark .s.title:not(.over),.t-black .s.title:not(.over){color:#10161d;--ink:#10161d;--mute:#10161dd0}
.s.title.over .in{justify-content:flex-end;padding-bottom:84px}
.s.sec .in{justify-content:center;padding:0 96px}.s.sec h2{font-size:62px;color:var(--acc)}.s.sec .b{flex:none;color:var(--mute)}.s.sec.over h2{color:#fff}.s.sec .bg~.in .b{color:inherit}
.s.over.notitle .in{justify-content:flex-end}.s.over.notitle .b{flex:none}
.s .foot{flex:none;display:flex;flex-direction:column;gap:2px;font-size:15px;line-height:1.35;color:var(--mute);border-top:1px solid var(--line);padding-top:8px;margin-bottom:-14px}.s .foot sup{font-size:.75em}
.s .ft,.s .no{position:absolute;bottom:14px;font-size:15px;color:var(--mute);z-index:1}.s .ft{left:64px;max-width:900px}.s .no{right:28px;font-variant-numeric:tabular-nums}.s .logo{position:absolute;right:28px;top:22px;max-height:48px;max-width:170px;z-index:1}
.s .refs{list-style:none;padding:0;font-size:20px;line-height:1.35;gap:.55em}.s .refs li{display:flex;gap:.7em}.s .refs .n{flex:none;min-width:2.1em;color:var(--mute);font-variant-numeric:tabular-nums}.s .refs li>span:last-child{min-width:0;overflow-wrap:anywhere}.s .refs a{color:var(--acc)}
.s [data-f]{transition:opacity .2s}.s.hide [data-f].off{opacity:0;pointer-events:none}
@media(prefers-reduced-motion:reduce){.s [data-f]{transition:none}}`;
const PLAY=`
.deck.play{width:100%;height:100%;user-select:none;-webkit-user-select:none;touch-action:pan-y;outline:0;cursor:default}
.play .s{visibility:hidden;opacity:0;transition:opacity .22s,visibility 0s .22s}.play .s.on{visibility:visible;opacity:1;transition:opacity .22s;z-index:1}
.play .s .ib img,.play .s img.inl{cursor:zoom-in}
.play .ui{position:absolute;z-index:5;right:calc(10px + env(safe-area-inset-right,0px));bottom:calc(10px + env(safe-area-inset-bottom,0px));display:flex;gap:2px;padding:3px;border-radius:10px;background:#101418d9;color:#fff;transition:opacity .25s;font:600 14px/1 system-ui,sans-serif}
.play.idle .ui{opacity:0;pointer-events:none}.play.idle{cursor:none}.play .ui button{min-width:44px;height:44px;border:0;border-radius:7px;background:none;color:inherit;font:inherit;display:grid;place-items:center;cursor:pointer;padding:0 6px}.play .ui button:focus-visible{outline:2px solid #fff;outline-offset:-3px}@media(hover:hover){.play .ui button:hover{background:#ffffff26}}
.play .ui svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.play .zoomed{position:absolute;inset:0;z-index:6;background:#000;display:grid;place-items:center;cursor:zoom-out}.play .zoomed img{max-width:100%;max-height:100%;width:100%;height:100%;object-fit:contain}
.play .blank{position:absolute;inset:0;z-index:7;background:#000}
.play.all{background:#8a8f94;overflow:auto;touch-action:auto}.play.all .s{visibility:visible;opacity:1;transition:none;cursor:pointer}.play.all .s.on{outline:10px solid var(--acc)}.play.all .s *{pointer-events:none}
@media(prefers-reduced-motion:reduce){.play .s,.play .s.on,.play .ui{transition:none}}`;
const PRINT=`.deck.print{overflow:visible;background:none}.print .s{position:relative;break-after:page;break-inside:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}.print .s:last-child{break-after:auto}`;

/* Makes text smaller where a slide holds too much. Returns the size used (1 = normal), or 0 when it still does not fit. */
function fit(s){const b=s.querySelector('.b');if(!b)return 1;
  // a picture takes the free room, but its frame ends where the picture ends, so the caption sits right below it
  const hug=()=>{for(const i of b.querySelectorAll('.fig:not(.absolute,.sized) .ib img')){const x=i.parentElement;if(i.naturalWidth)x.style.maxHeight=Math.ceil(x.clientWidth*i.naturalHeight/i.naturalWidth)+'px'}};
  const over=()=>{const m=b.getBoundingClientRect(),z=s.getBoundingClientRect().height/720||1;if(b.scrollHeight>b.clientHeight+2)return true;const lim=s.matches('.title,.sec')?s.getBoundingClientRect().bottom-20*z:m.bottom+3*z;for(const e of b.children)if(!e.classList.contains('absolute')&&e.getBoundingClientRect().bottom>lim)return true;for(const c of b.querySelectorAll('.column'))if(c.scrollHeight>c.clientHeight+3)return true;return false};
  s.style.setProperty('--k',1);let k=1;hug();while(k>.56&&over()){k-=.05;s.style.setProperty('--k',k.toFixed(2))}return over()?0:k}

/* Shows the slides: keys, touch, overview, zoom, speaker view. It is also written into exported files, so it only uses its arguments. */
function player(stage,o){
  o=o||{};const doc=stage.ownerDocument,win=doc.defaultView,S=[...stage.querySelectorAll('.s')],de=o.lang=='de',ac=new win.AbortController(),on=(e,t,f,x)=>e.addEventListener(t,f,{signal:ac.signal,...x});
  let i=0,st=0,all=false,idleT,spk=null,t0=Date.now(),z=1,own=false,lock=null,gone=false;
  stage.classList.add('play');stage.tabIndex=-1;
  const lay=()=>{const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;if(all){const n=w>1500?5:w>1000?4:w>620?3:2,g=14,cw=(w-g*(n+1))/n;S.forEach((s,k)=>{s.style.transform=`translate(${g+(k%n)*(cw+g)}px,${g+Math.floor(k/n)*(cw*.5625+g)}px) scale(${cw/1280})`})}
    else{z=Math.min(w/1280,h/720);const f=`translate(${(w-1280*z)/2}px,${(h-720*z)/2}px) scale(${z})`;S.forEach(s=>s.style.transform=f)}};
  const steps=k=>+S[k].dataset.steps||0,done=()=>all||zoomed()||blank();
  const show=(n,s)=>{i=Math.max(0,Math.min(n,S.length-1));st=Math.max(0,Math.min(s,steps(i)));S.forEach((x,k)=>{x.classList.toggle('on',k==i);x.classList.add('hide');x.setAttribute('aria-hidden',k!=i);x.inert=!all&&k!=i});for(const f of S[i].querySelectorAll('[data-f]'))f.classList.toggle('off',+f.dataset.f>st);if(num)num.textContent=`${i+1} / ${S.length}`;if(o.hash)try{win.history.replaceState(null,'','#'+(i+1))}catch(e){}speak();o.onmove&&o.onmove(i)};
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
    if(x.matches('.ib img,img.inl')){zoom(x);return}
    const r=stage.getBoundingClientRect();e.clientX-r.left<r.width*.22?prev():next()});
  on(o.keys||win,'keydown',key);
  const ro=new win.ResizeObserver(()=>{lay()});ro.observe(stage);lay();
  const refit=()=>{for(const s of S)o.fit(s)};refit();doc.fonts&&doc.fonts.ready.then(refit);for(const m of stage.querySelectorAll('.b img'))if(!m.complete)m.addEventListener('load',()=>o.fit(m.closest('.s')),{once:true});
  if(o.hash)on(win,'hashchange',()=>{const n=parseInt(win.location.hash.slice(1));if(n&&n-1!=i)show(n-1,0)});
  // the screen stays on, and leaving full screen with Esc also ends the show in the app
  const awake=()=>{try{win.navigator.wakeLock&&doc.visibilityState=='visible'&&win.navigator.wakeLock.request('screen').then(l=>{lock=l;if(gone)l.release()}).catch(()=>{})}catch(e){}};awake();on(doc,'visibilitychange',awake);
  if(o.auto){on(doc,'fullscreenchange',()=>{if(!doc.fullscreenElement&&!own)exit();own=false});full();own=false}
  show(o.start||(o.hash&&parseInt(win.location.hash.slice(1))-1)||0,0);wake();stage.focus({preventScroll:true});
  return{next,prev,show,exit,full,overview,get at(){return i}}}

// Only the KaTeX fonts that the formulas use
function mathCss(css,html){if(!/class="katex/.test(html))return'';const need=new Set(['KaTeX_Main','KaTeX_Math','KaTeX_Size1','KaTeX_Size2','KaTeX_Size3','KaTeX_Size4']);
  for(const[r,f]of[[/amsrm|mathbb|textbb/,'KaTeX_AMS'],[/mathcal/,'KaTeX_Caligraphic'],[/mathfrak|textfrak/,'KaTeX_Fraktur'],[/mathscr|textscr/,'KaTeX_Script'],[/mathsf|textsf|mathsfit|mathboldsf/,'KaTeX_SansSerif'],[/mathtt|texttt/,'KaTeX_Typewriter']])if(r.test(html))need.add(f);
  return css.replace(/@font-face\{[^}]*\}/g,b=>{const f=/font-family:"?(\w+)/.exec(b)?.[1],bold=/font-weight:700/.test(b),it=/font-style:italic/.test(b);if(!need.has(f))return'';if(f=='KaTeX_Main'&&(bold||it)&&!/mathbf|textbf|mathit|textit|boldsymbol/.test(html))return'';if(f=='KaTeX_Math'&&bold&&!/boldsymbol/.test(html))return'';return b})}
const vars=d=>d.accent?`<style>.deck.t-${d.theme}{--acc:${d.accent}}${onAcc(d.accent,d.theme)}</style>`:'';
// Black or white text on the title slide, whichever is easier to read
function onAcc(a,theme){const c=[1,3,5].map(i=>parseInt(a.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4),l=.2126*c[0]+.7152*c[1]+.0722*c[2],w=l<.3;return`.deck.t-${theme} .s.title:not(.over){color:${w?'#fff':'#10161d'};--ink:${w?'#fff':'#10161d'};--mute:${w?'#ffffffd9':'#10161dd0'}}`}
const inner=d=>d.slides.map(s=>s.html).join('\n');
// One HTML file with everything in it
const page=(d,o={})=>`<!DOCTYPE html>
<html lang="${d.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${esc(d.title)}</title>
<style>${o.fonts||''}${o.math||''}</style><style>html,body{margin:0;height:100%;background:#000}@media screen{body{overflow:hidden}}${CSS}${PLAY}
@media print{@page{size:1280px 720px;margin:0}html,body{height:auto;background:none}.deck.play{overflow:visible;height:auto;background:none}.play .s{position:relative;visibility:visible;opacity:1;transform:none!important;break-after:page;print-color-adjust:exact;-webkit-print-color-adjust:exact}.play .s [data-f].off{opacity:1}.ui,.zoomed,.blank{display:none!important}}</style>${vars(d)}</head>
<body><div class="${d.cls}">
${inner(d)}
</div>
<script>
const fit=${fit};
const player=${player};
player(document.querySelector('.deck'),{fit,hash:true,lang:${JSON.stringify(d.lang)},notes:${JSON.stringify(d.slides.map(s=>s.notes)).replace(/</g,'\\u003c')}});
</script></body></html>`;
return{W,H,build,player,page,fit,CSS,PLAY,PRINT,vars,inner,mathCss,head,setHead,attrs,fmtAttrs,fmtImg,IMG,parseBib,toBib,parseRis,fromCsl,parseAny,find,newKey,entry,short,plain,people,scrub,esc}})();
