// Puts everything into one index.html: node build.mjs
import {build} from 'esbuild';import fs from 'node:fs';
const rd=f=>fs.readFileSync(f,'utf8'),b64=f=>fs.readFileSync(f).toString('base64'),N='node_modules/';
const ed=await build({entryPoints:['src/editor.js'],bundle:true,minify:true,format:'iife',globalName:'Ed',write:false,target:'safari16.4',legalComments:'none'});
const safe=s=>s.replace(/<\/script/gi,'<\\/script').replace(/<!--/g,'<\\!--');
const math=rd(N+'katex/dist/katex.min.css').replace(/src:url\(fonts\/([\w-]+)\.woff2\)[^}]*/g,(m,f)=>`src:url(data:font/woff2;base64,${b64(N+'katex/dist/fonts/'+f+'.woff2')}) format("woff2")`);
const LAT='U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',EXT='U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
const ff=(n,f,r,it)=>`@font-face{font-family:"${n}";font-style:${it?'italic':'normal'};font-weight:200 900;font-display:swap;src:url(data:font/woff2;base64,${b64(f)}) format("woff2");unicode-range:${r}}`;
const S=N+'@fontsource-variable/source-serif-4/files/source-serif-4-latin-';
const parts={LOGO:rd('src/logo.txt'),SWITCHER:rd('src/switcher.html'),ENGINE:safe(rd('src/engine.js')),APP:safe(rd('src/app.js')),EDITOR:safe(ed.outputFiles[0].text),KATEX:safe(rd(N+'katex/dist/katex.min.js')),MARKED:safe(rd(N+'marked/lib/marked.umd.js').replace(/\n?\/\/# sourceMappingURL.*/,'')),MATHCSS:math,
  FONTS:ff('Hanken Grotesk','fonts/hanken-grotesk-latin-ext.woff2',EXT)+ff('Hanken Grotesk','fonts/hanken-grotesk-latin.woff2',LAT),SERIF:ff('Source Serif 4',S+'wght-normal.woff2',LAT)+ff('Source Serif 4',S+'wght-italic.woff2',LAT,1)};
let h=rd('src/app.html');for(const[k,v]of Object.entries(parts)){const a=`/*{{${k}}}*/`;if(h.split(a).length!=2)throw Error(k);h=h.split(a).join(v)}
fs.writeFileSync('index.html',h);console.log('index.html',Math.round(h.length/1024)+' KB');
