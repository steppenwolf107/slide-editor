// Puts everything into one index.html: node build.mjs
import fs from 'node:fs';
import{execFileSync}from'node:child_process';
const rd=f=>fs.readFileSync(f,'utf8'),b64=f=>fs.readFileSync(f).toString('base64'),N='node_modules/';
const safe=s=>s.replace(/<\/script/gi,'<\\/script').replace(/<!--/g,'<\\!--');
const LAT='U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',EXT='U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
const ff=(n,f,w='200 900',it,r=LAT)=>`@font-face{font-family:"${n}";font-style:${it?'italic':'normal'};font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${b64(f)}) format("woff2");unicode-range:${r}}`;
const V=N+'@fontsource-variable/',S=V+'source-serif-4/files/source-serif-4-latin-',B=N+'@fontsource/barlow-condensed/files/barlow-condensed-latin-';
const fonts={hanken:ff('Hanken Grotesk','fonts/hanken-grotesk-latin-ext.woff2','100 900',0,EXT)+ff('Hanken Grotesk','fonts/hanken-grotesk-latin.woff2','100 900'),serif:ff('Source Serif 4',S+'wght-normal.woff2')+ff('Source Serif 4',S+'wght-italic.woff2','200 900',1),outfit:ff('Outfit',V+'outfit/files/outfit-latin-wght-normal.woff2','100 900'),nunito:ff('Nunito',V+'nunito/files/nunito-latin-wght-normal.woff2','200 1000'),barlow:ff('Barlow Condensed',B+'400-normal.woff2','400')+ff('Barlow Condensed',B+'700-normal.woff2','700')};
const parts={LOGO:rd('src/logo.txt'),SWITCHER:rd('src/switcher.html'),FONTS:Object.entries(fonts).map(([k,v])=>`<style id="f-${k}">${v}</style>`).join('\n'),PPTX:safe(rd(N+'pptxgenjs/dist/pptxgen.bundle.js').replace(/\n?\/\/# sourceMappingURL.*/,'')),PLAYER:safe(rd('src/player.js')),MODEL:safe(rd('src/model.js')),APP:safe(rd('src/files.js')+rd('src/app.js'))};
let h=rd('src/app.html');for(const[k,v]of Object.entries(parts)){const a=`/*{{${k}}}*/`;if(h.split(a).length!=2)throw Error(k);h=h.split(a).join(v)}
fs.writeFileSync('index.html',h);
// Only the scripts in this file may run, see csp.py
execFileSync('python3',['csp.py'],{stdio:'inherit'});console.log('index.html',Math.round(h.length/1024)+' KB');
