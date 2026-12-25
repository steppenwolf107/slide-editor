// Text editor of the Slide Editor, built from CodeMirror 6. build.mjs bundles it into index.html as the global "Ed".
import {EditorState,Compartment} from '@codemirror/state';
import {EditorView,keymap,ViewPlugin,Decoration,MatchDecorator,placeholder} from '@codemirror/view';
import {defaultKeymap,history,historyKeymap,indentWithTab,undo,redo,undoDepth,redoDepth} from '@codemirror/commands';
import {autocompletion,completionKeymap,snippetCompletion,acceptCompletion,startCompletion} from '@codemirror/autocomplete';
import {syntaxHighlighting,HighlightStyle} from '@codemirror/language';
import {markdown,markdownLanguage} from '@codemirror/lang-markdown';
import {search,searchKeymap,openSearchPanel} from '@codemirror/search';
import {tags as t} from '@lezer/highlight';

const colours=HighlightStyle.define([
  {tag:t.heading,fontWeight:'700'},{tag:t.strong,fontWeight:'700'},{tag:t.emphasis,fontStyle:'italic'},
  {tag:[t.link,t.url],color:'var(--c-link)'},{tag:t.monospace,color:'var(--c-code)'},{tag:[t.processingInstruction,t.meta,t.contentSeparator],color:'var(--mute)'}]);
const look=EditorView.theme({
  '&':{height:'100%',fontSize:'var(--ed,15px)',backgroundColor:'var(--bg)',color:'var(--ink)'},'&.cm-focused':{outline:'none'},
  '.cm-scroller':{fontFamily:'ui-monospace,Consolas,Menlo,"DejaVu Sans Mono",monospace',lineHeight:'1.6',overscrollBehavior:'contain'},
  '.cm-content':{padding:'10px 0 40vh',caretColor:'var(--acc)'},'.cm-line':{padding:'0 16px'},
  '.cm-slide':{borderTop:'1px solid var(--line)',marginTop:'10px',paddingTop:'8px'},
  '.cm-head':{color:'var(--mute)'},'.cm-head *':{fontWeight:'400 !important'},'.cm-math':{color:'var(--c-math)'},'.cm-cite':{color:'var(--c-cite)',fontWeight:'600'},'.cm-cmd':{color:'var(--c-math)'},'.cm-div':{color:'var(--c-div)'},
  '.cm-cursor':{borderLeftColor:'var(--acc)'},'.cm-selectionMatch':{backgroundColor:'transparent'},
  '.cm-panels':{backgroundColor:'var(--field)',color:'var(--ink)',borderColor:'var(--line)'},'.cm-panel.cm-search':{padding:'8px 36px 8px 12px',fontSize:'14px'},'.cm-textfield':{backgroundColor:'var(--bg)',color:'var(--ink)',border:'1px solid var(--line)',borderRadius:'6px',padding:'6px 8px',fontSize:'16px'},'.cm-button':{backgroundImage:'none',backgroundColor:'var(--bg)',color:'var(--ink)',border:'1px solid var(--line)',borderRadius:'6px',padding:'6px 10px'},
  '.cm-tooltip':{backgroundColor:'var(--bg)',color:'var(--ink)',border:'1px solid var(--line)',borderRadius:'8px',overflow:'hidden',boxShadow:'0 8px 28px #0003'},
  '.cm-tooltip.cm-tooltip-autocomplete > ul':{fontFamily:'inherit',maxHeight:'15em'},'.cm-tooltip.cm-tooltip-autocomplete > ul > li':{padding:'7px 12px',display:'flex',gap:'12px',alignItems:'baseline'},
  '.cm-tooltip-autocomplete ul li[aria-selected]':{backgroundColor:'var(--acc)',color:'var(--on)'},'.cm-completionDetail':{marginLeft:'auto',fontStyle:'normal',opacity:'.8',maxWidth:'22em',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'},'.cm-completionIcon':{display:'none'},'.cm-completionMatchedText':{textDecoration:'none',fontWeight:'700'}});
const deco=c=>Decoration.mark({class:c});
const words=new MatchDecorator({regexp:/\$\$[^$]+\$\$|(?<![\\$])\$(?!\s)(?:\\.|[^\\$`])+?(?<!\s)\$(?!\d)|(?<![\w.])@[\p{L}\d_][\w:.#%&+?~\/-]*\w|\\[a-zA-Z]+|^\s*:{3,}.*$|^\s*\. \. \.\s*$/gmu,
  decoration:m=>deco(m[0][0]=='$'?'cm-math':m[0][0]=='@'?'cm-cite':m[0][0]=='\\'?'cm-cmd':'cm-div')});
const marks=ViewPlugin.fromClass(class{constructor(v){this.decorations=words.createDeco(v)}update(u){this.decorations=words.updateDeco(u,this.decorations)}},{decorations:v=>v.decorations});
// A line above each slide, and a quiet header
const slides=ViewPlugin.fromClass(class{constructor(v){this.decorations=this.make(v)}update(u){if(u.docChanged||u.viewportChanged)this.decorations=this.make(u.view)}
  make(v){const d=v.state.doc,out=[];let end=0;if(d.lines>1&&/^---\s*$/.test(d.line(1).text))for(let i=2;i<=Math.min(d.lines,80);i++)if(/^(---|\.\.\.)\s*$/.test(d.line(i).text)){end=i;break}
    for(const r of v.visibleRanges)for(let p=r.from;p<=r.to;){const l=d.lineAt(p);if(l.number<=end)out.push(Decoration.line({class:'cm-head'}).range(l.from));else if(/^#{1,2}\s|^-{3,}\s*$|^\s*\\begin\{frame\}|^#{1,2}$/.test(l.text))out.push(Decoration.line({class:'cm-slide'}).range(l.from));p=l.to+1}
    return Decoration.set(out,true)}},{decorations:v=>v.decorations});

export function create(parent,o){
  const complete=async ctx=>{
    const line=ctx.state.doc.lineAt(ctx.pos),before=line.text.slice(0,ctx.pos-line.from);let m;
    if((m=/(?<![\w.])@([\p{L}\d_][\w:.-]*)?$/u.exec(before))||(m=/\\(?:cite|citep|citet|parencite|textcite|autocite)(?:\[[^\]]*\])?\{(?:[^{}]*,\s*)?([\w:.-]*)$/.exec(before))){const w=m[1]||'';return{from:ctx.pos-w.length,options:o.sources(),filter:true,validFor:/^[\w:.-]*$/}}
    if((m=/(?:!\[[^\]]*\]\(|background-image="?|\\includegraphics(?:\[[^\]]*\])?\{)([^)"}\s]*)$/.exec(before)))return{from:ctx.pos-m[1].length,options:o.pictures(),validFor:/^[\w.-]*$/};
    if((m=/\\([a-zA-Z]*)$/.exec(before)))return{from:ctx.pos-m[0].length,options:commands,validFor:/^\\[a-zA-Z]*$/};
    return null};
  const commands=o.commands.map(([label,detail,tpl,boost])=>tpl?snippetCompletion(tpl,{label,detail,boost}):{label,detail,boost});
  const state=text=>EditorState.create({doc:text,extensions:[history(),markdown({base:markdownLanguage}),syntaxHighlighting(colours),look,marks,slides,EditorView.lineWrapping,search({top:true}),
    autocompletion({override:[complete],icons:false,activateOnTypingDelay:60}),placeholder(o.placeholder||''),
    keymap.of([{key:'Tab',run:acceptCompletion},...o.keys,...completionKeymap,...searchKeymap,...historyKeymap,...defaultKeymap,indentWithTab]),
    EditorView.contentAttributes.of({'aria-label':o.label,autocapitalize:'sentences',spellcheck:'true'}),
    EditorView.domEventHandlers({paste:(e,v)=>o.paste(e),drop:(e,v)=>{const p=v.posAtCoords({x:e.clientX,y:e.clientY});return o.drop(e,p)}}),
    EditorView.updateListener.of(u=>{if(u.docChanged)o.change();else if(u.selectionSet)o.move()})]});
  const v=new EditorView({state:state(o.text||''),parent});
  return{view:v,get text(){return v.state.doc.toString()},load(s){v.setState(state(s))},get pos(){return v.state.selection.main},get line(){return v.state.doc.lineAt(v.state.selection.main.head).number-1},
    replace(from,to,insert,sel,quiet){v.dispatch({changes:{from,to,insert},selection:sel==null?undefined:typeof sel=='number'?{anchor:sel}:sel,scrollIntoView:sel!=null&&!quiet,userEvent:'input'})},
    go(line,focus){const l=v.state.doc.line(Math.max(1,Math.min(v.state.doc.lines,line+1)));v.dispatch({selection:{anchor:l.to},effects:EditorView.scrollIntoView(l.from,{y:'start',yMargin:30})});if(focus)v.focus()},
    undo(){undo(v)},redo(){redo(v)},get can(){return[undoDepth(v.state)>0,redoDepth(v.state)>0]},find(){openSearchPanel(v)},suggest(){v.focus();startCompletion(v)},focus(){v.focus()}}}
