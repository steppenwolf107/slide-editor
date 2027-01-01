# Runs the app in Chrome: python3 tests/test.py [folder for pictures]
import http.server,threading,functools,sys,os,re,zipfile,tempfile,struct,zlib,subprocess
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));OUT=sys.argv[1] if len(sys.argv)>1 else tempfile.mkdtemp()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT));threading.Thread(target=srv.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{srv.server_port}/';fails=[]
def ok(n,c,i=''):print('ok  ' if c else 'FAIL',n,'' if c else i);c or fails.append(n)
def wait(pg,js):
    for _ in range(100):
        if pg.evaluate('!!('+js+')'):return
        pg.wait_for_timeout(100)
    raise SystemExit('waited too long for '+js)
def png(w,h,a,b):
    raw=b''.join(b'\0'+b''.join(bytes(a if (x//60+y//60)%2 else b) for x in range(w)) for y in range(h));c=lambda t,d:struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
    return b'\x89PNG\r\n\x1a\n'+c(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+c(b'IDAT',zlib.compress(raw))+c(b'IEND',b'')
P1=os.path.join(OUT,'My photo (1).png');open(P1,'wb').write(png(2800,1400,(40,130,110),(60,160,140)));P2=os.path.join(OUT,'b.png');open(P2,'wb').write(png(500,600,(220,150,60),(200,120,40)))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox']);errs=[]
    def new(w,h,**k):
        c=b.new_context(viewport={'width':w,'height':h},service_workers='block',accept_downloads=True,**k);g=c.new_page();g.on('pageerror',lambda e:errs.append(str(e)));g.on('console',lambda m:m.type=='error' and '404' not in m.text and errs.append(m.text));g.goto(URL);wait(g,'window.slides?.ready');return c,g
    x,g=new(1440,900,locale='en-GB');ev=g.evaluate;shot=lambda n:(g.wait_for_timeout(200),g.screenshot(path=f'{OUT}/{n}.png'))
    E=lambda r,n=0:g.locator(f'#pvs .r-{r}').nth(n);cur='slides.D.slides[slides.at]'
    ok('starts with one title slide',ev('slides.D.slides.length')==1);shot('01-start')
    E('title').click();g.keyboard.type('Water supply 2027');g.keyboard.press('Tab');g.keyboard.type('Planning and next steps');g.keyboard.press('Escape');ok('named after the title slide',ev('slides.D.title')=='Water supply 2027');ok('type on slide',ev(cur+'.els.map(e=>e.html)')==['<p>Water supply 2027</p>','<p>Planning and next steps</p>'],ev(cur+'.els'))
    g.click('#add');shot('02-layouts');g.click('#pop button:has-text("Title and text")');ok('new slide',ev('slides.at')==1)
    E('title').click();g.keyboard.type('Goals');g.keyboard.press('Tab');g.keyboard.type('First');g.keyboard.press('Enter');g.keyboard.type('Second');g.keyboard.press('Enter');g.keyboard.press('Tab');g.keyboard.type('Deeper');g.wait_for_timeout(800);h=ev(cur+'.els[1].html');ok('bullets with levels',h=='<ul><li>First</li><li>Second<ul><li>Deeper</li></ul></li></ul>',h)
    for _ in range(6):g.keyboard.press('Shift+ArrowLeft')
    g.click('#bar [title=Bold]');g.keyboard.press('Escape');ok('bold for marked words','<b>Deeper</b>' in ev(cur+'.els[1].html'),ev(cur+'.els[1].html'))
    g.click('#bar [title=Larger]');s1=ev(cur+'.els[1].s.size');ok('size',s1>28,s1);g.click('#undo');ok('undo',ev(cur+'.els[1].s?.size')is None);g.click('#redo');ok('redo',ev(cur+'.els[1].s.size')==s1)
    # move and resize
    t=E('body').locator('li').first.bounding_box();g.mouse.move(t['x']+20,t['y']+10);g.mouse.down();g.mouse.move(t['x']+120,t['y']+70,steps=6);g.mouse.up();bx=ev(cur+'.els[1].box');ok('drag',bx and bx[0]>72 and bx[1]>164,bx);shot('03-moved')
    hd=g.locator('#ov [data-h=nw]').bounding_box();g.mouse.move(hd['x']+16,hd['y']+16);g.mouse.down();g.mouse.move(hd['x']+200,hd['y']+150,steps=6);g.mouse.up();b2=ev(cur+'.els[1].box');ok('resize',b2[2]<bx[2]-100 and b2[3]<bx[3]-100,(bx,b2))
    g.click('#bar [title=Arrange]');g.click('#pop button:has-text("Back to the layout")');ok('back to the layout',not ev(cur+'.els[1].box'))
    # layout change keeps content
    g.click('#pLay button:has-text("Picture on the right")');ok('layout change keeps text','First' in ev(cur+".els.find(e=>e.ph=='body0').html") and 'Goals' in ev(cur+".els.find(e=>e.ph=='title0').html"))
    with g.expect_file_chooser() as f:g.locator('#pvs .pic').click()
    f.value.set_files([P1]);wait(g,cur+".els.some(e=>e.f)");ok('picture in place, scaled',ev("[...slides.files.values()][0].w")==2560);g.wait_for_timeout(200);shot('04-picture')
    g.locator('#pvs .pic').dblclick();g.locator('#bar input[type=range]').fill('2');q=g.locator('#pvs .pic').bounding_box();g.mouse.move(q['x']+60,q['y']+90);g.mouse.down();g.mouse.move(q['x']+140,q['y']+120,steps=5);g.mouse.up();e=ev(cur+".els.find(e=>e.f)");ok('crop',e['z']==2 and e['px']<50,e);g.click('#bar button:has-text("Done")')
    g.click('#pLay button:has-text("Whole-slide picture")');ok('whole-slide layout keeps picture and text',ev(cur+".els.some(e=>e.ph=='pic0'&&e.f)") and 'First' in ev('JSON.stringify('+cur+')'));shot('05-full');g.click('#undo')
    # shapes, line, table, text box, second picture by drop place
    g.keyboard.press('Escape');g.click('#thumbs .th >> nth=1');g.keyboard.press('Control+m');g.click('#pLay button:has-text("Title only")');E('title').click();g.keyboard.type('Shapes & table');g.keyboard.press('Escape');g.keyboard.press('Escape')
    g.click('#bar button:has-text("Shape")');shot('06-shapes');g.click('#pop button:has-text("Rounded")');g.keyboard.press('Enter');g.keyboard.type('Box');g.keyboard.press('Escape')
    for _ in range(30):g.keyboard.press('ArrowLeft')
    g.keyboard.press('Escape');g.click('#bar button:has-text("Shape")');g.click('#pop button:has-text("Line with arrow")');n=g.locator('#ov [data-h=se]').bounding_box();g.mouse.move(n['x']+16,n['y']+16);g.mouse.down();g.mouse.move(n['x']-10,n['y']-90,steps=6);g.mouse.up();l=ev(cur+'.els.at(-1)');ok('line turns',l.get('flip')==True and l['box'][3]>50,l)
    g.click('#bar button:has-text("Fill")') if g.locator('#bar button:has-text("Fill")').count() else None
    g.keyboard.press('Escape');g.keyboard.press('Escape');g.click('#bar button:has-text("Table")');g.keyboard.press('Enter');g.wait_for_timeout(100)
    if not g.locator('#pvs table[contenteditable=true]').count():g.locator('#pvs table').click()
    g.locator('#pvs th').first.click()
    for t in('Area','2025','2026','North','12','14'):g.keyboard.type(t);g.keyboard.press('Tab')
    g.click('#bar button:has-text("Rows, columns")');g.click('#pop button:has-text("Add column")');g.keyboard.press('Escape');r=ev(cur+'.els.at(-1).rows');ok('table',r[0]==['Area','','2025','2026'] and r[1]==['North','','12','14'],r);ev(cur+".els.at(-1).box=[72,430,1136,200]");g.keyboard.press('ArrowDown');shot('07-table')
    g.keyboard.press('Escape');g.click('#bar button:has-text("Text")');g.keyboard.type('Free text');g.keyboard.press('Escape');ok('text box',ev(cur+'.els.at(-1).html')=='<p>Free text</p>',ev(cur+'.els.at(-1)'));n=ev(cur+'.els.length');g.keyboard.press('Control+c');g.keyboard.press('Control+v');ok('copy and paste',ev(cur+'.els.length')==n+1,ev(cur+'.els.length'));g.keyboard.press('Delete');ok('delete',ev(cur+'.els.length')==n)
    g.click('#bar [title^="Show on click"]') if ev('slides.sel.length') else (E('text').click(),g.keyboard.press('Escape'),g.click('#bar [title^="Show on click"]'));g.click('#pop button:has-text("Appears on click")')
    # long text shrinks
    g.keyboard.press('Escape');g.keyboard.press('Control+m');g.click('#pLay button:has-text("Two columns")');E('body').click()
    for i in range(16):g.keyboard.type(f'Point number {i} with some words');g.keyboard.press('Enter')
    g.keyboard.press('Escape');k=ev("getComputedStyle(document.querySelector('#pvs .r-body')).getPropertyValue('--k')");ok('long text shrinks',k and float(k)<.9,k);g.fill('#nt','My note');g.press('#nt','Tab');ok('notes',ev(cur+'.notes')=='My note')
    # drag slides
    a=ev('slides.D.slides.map(s=>s.id)');t=g.locator('#thumbs .th');p0=t.nth(3).bounding_box();p1=t.nth(1).bounding_box();g.mouse.move(p0['x']+50,p0['y']+30);g.mouse.down();g.mouse.move(p1['x']+50,p1['y']+10,steps=8);g.mouse.up();c2=ev('slides.D.slides.map(s=>s.id)');ok('drag slides',c2==[a[0],a[3],a[1],a[2]],(a,c2));g.click('#undo')
    # themes, layouts: every combination renders without overflow
    g.click('#tabs button:has-text("Theme")');g.wait_for_timeout(300);shot('08-themes');g.click('#pDes button:has-text("Water")');ok('theme',ev('slides.D.theme')=='wasser');g.locator('#pDes .sw button[aria-label="#a8325e"]').click();ok('accent',ev('slides.D.accent')=='#a8325e');g.click('#undo');g.wait_for_timeout(200)
    # tabs over the toolbar
    tb=lambda:ev("document.querySelector('#rt [aria-selected=true]').id.slice(3)");g.keyboard.press('Escape');g.keyboard.press('Escape');g.click('#thumbs .th >> nth=1');E('title').click();ok('selecting opens Format',tb()=='fmt');g.click('#rt-des');ok('text stays open while changing the tab',ev("!!document.querySelector('#pvs [contenteditable=true]')") and tb()=='des');g.click('#rt-fmt');g.keyboard.press('Escape');g.keyboard.press('Escape');ok('letting go returns to the tab before',tb()=='des',tb())
    g.click('#bar [title="Theme"]');g.wait_for_timeout(200);shot('08b-design');g.click('#pop button:has-text("Water")');ok('theme from the tab',ev('slides.D.theme')=='wasser');g.click('#undo');n=ev('!!slides.D.nums');g.click('#bar button:has-text("Number")');ok('slide number',ev('!!slides.D.nums')!=n);g.click('#undo');g.click('#bar button:has-text("Footer")');g.fill('dialog input','AWA');g.keyboard.press('Enter');ok('footer',ev('slides.D.footer')=='AWA',ev('[slides.D.footer,document.querySelectorAll("dialog").length,document.activeElement.outerHTML.slice(0,200)]'));g.click('#undo');g.click('#bar [title^="Accent"]');g.click('#pop button[aria-label="#2f8f4e"]');ok('accent from the tab',ev('slides.D.accent')=='#2f8f4e');g.click('#undo')
    g.click('#rt-lay');a=ev('slides.D.slides.map(s=>s.id)');g.click('#bar [title="Move slide forward"]');ok('slide forward',ev('slides.D.slides.map(s=>s.id)')==[a[1],a[0],*a[2:]] and ev('slides.at')==0,(a,ev('slides.D.slides.map(s=>s.id)'),ev('slides.at')));g.click('#bar [title="Move slide back"]');ok('slide back',ev('slides.D.slides.map(s=>s.id)')==a);g.click('#bar [title^="Background of"]');g.click('#pop button[aria-label="Accent"]');ok('background',re.match('#[0-9a-f]{6}$',ev(cur+'.bg.c')));shot('08c-slide');g.click('#bar [title^="Background of"]');g.click('#pop button:has-text("None")');ok('background from the theme',not ev(cur+'.bg'));l0=ev(cur+'.layout');g.click('#bar button:has-text("Layout")');g.click('#pop button:has-text("Two columns")');ok('layout from the tab',ev(cur+'.layout')=='two');g.click('#undo');ok('layout undone',ev(cur+'.layout')==l0)
    g.click('#rt-view');g.click('#bar button:has-text("Notes")');ok('notes hidden',g.locator('#notes').is_hidden());g.click('#bar button:has-text("Notes")');g.click('#bar button:has-text("Panel")');ok('panel hidden',g.locator('#side').is_hidden());shot('08d-view');g.click('#bar button:has-text("Panel")');g.click('#bar button:has-text("From the start")');g.wait_for_timeout(500);ok('presents from the start',ev("[...document.querySelectorAll('#show .s')].findIndex(x=>x.classList.contains('on'))")==0);g.keyboard.press('Escape');g.wait_for_timeout(300);g.keyboard.press('Escape') if g.locator('#show').is_visible() else None
    g.focus('#rt-view');g.keyboard.press('ArrowRight');ok('arrow keys change tabs',tb()=='fmt' and g.locator('#bar .tip').is_visible());g.click('#rt-ins')
    # present
    g.click('#thumbs .th >> nth=2');g.keyboard.press('Control+Enter');g.wait_for_timeout(500);ok('presents',g.locator('#show .s.on').count()==1);ok('hidden until click',g.locator('#show .s.on .off').count()==1);g.mouse.click(1000,450);g.wait_for_timeout(300);ok('appears on click',g.locator('#show .s.on .off').count()==0);shot('09-present');g.keyboard.press('o');shot('10-overview');g.keyboard.press('o')
    with x.expect_page() as pp:g.keyboard.press('s')
    pp.value.wait_for_selector('#a .s');pp.value.screenshot(path=OUT+'/11-speaker.png');pp.value.close();g.keyboard.press('Escape');g.wait_for_timeout(300)
    if g.locator('#show').is_visible():g.keyboard.press('Escape');g.wait_for_timeout(200)
    ok('presenting ends',g.locator('#show').is_hidden())
    def dl(t):
        g.click('#more')
        with g.expect_download(timeout=60000) as d:g.click(f'#menu button:has-text("{t}")')
        f=os.path.join(OUT,re.sub(r'.*\.','deck.',d.value.suggested_filename));d.value.save_as(f);return f
    Z=dl('Save project');ok('project file',{'deck.json','pictures/My-photo-1.png'}==set(zipfile.ZipFile(Z).namelist()),zipfile.ZipFile(Z).namelist())
    H=dl('Web page');q=x.new_page();er=[];q.on('pageerror',lambda e:er.append(str(e)));q.goto('file://'+H);q.wait_for_timeout(500);q.keyboard.press('ArrowRight');q.wait_for_timeout(500);q.screenshot(path=OUT+'/12-web.png');ok('web page works alone',not er and q.locator('.s.on').count()==1,er);q.pdf(path=OUT+'/deck.pdf',prefer_css_page_size=True);q.close();ok('PDF one page per slide',re.search(r'Pages:\s+4\b',subprocess.run(['pdfinfo',OUT+'/deck.pdf'],capture_output=True,text=True).stdout))
    X=dl('PowerPoint');ok('PowerPoint file',len([n for n in zipfile.ZipFile(X).namelist() if re.match(r'ppt/slides/slide\d',n)])==4)
    d0=ev('JSON.stringify(slides.D.slides)');g.set_input_files('#fOpen',Z);g.wait_for_timeout(1200);ok('project opens again',ev('JSON.stringify(slides.D.slides)')==d0 and ev('slides.files.size')==1);g.wait_for_timeout(900);g.reload();wait(g,'window.slides?.ready');ok('kept after reload',ev('JSON.stringify(slides.D.slides)')==d0)
    # all layouts and themes, filled
    r=ev('''()=>{const F=[...slides.files.keys()][0],k=new Map(),o={url:()=>slides.files.get(F).url,k,n:7},tx={title:'Water supply in the region',sub:'Planning and next steps',body:'<ul><li>First point with a few words</li><li>Second point<ul><li>One level deeper</li></ul></li><li>Third point</li></ul>',label:'Heading',cap:'Caption of the picture',quote:'Good water needs good planning, and planning needs good data.',number:'87 %'};let h='';const low=[];
      for(const l of LAYOUTS.concat(THEMES.flatMap(()=>[]))){}
      const mk=(l,i)=>({id:'q'+i,layout:l.id,els:l.slots.map((q,j)=>({id:'q'+i+'-'+j,t:q.role=='pic'?'pic':'text',role:q.role,ph:q.k,f:F,html:q.role=='body'?tx.body:'<p>'+(tx[q.role]||'')+'</p>'}))});
      LAYOUTS.forEach((l,i)=>h+=slideHtml({theme:'klar',nums:1,slides:[]},mk(l,i),o));THEMES.forEach((t,i)=>{for(const l of['title','two','number'])h+=slideHtml({theme:t.id,nums:1,footer:'Footer',slides:[]},mk(LAYOUTS.find(x=>x.id==l),t.id+l),o);for(const k of['page','title']){const p=palette({theme:t.id},{layout:k=='page'?'text':'title'});for(const c of['ink','mute','acc'])if(contrast(p[c].slice(0,7),p.bg)<(c=='acc'?3:4.5))low.push([t.id,k,c])}});
      document.body.insertAdjacentHTML('beforeend','<div id="ALL" style="position:fixed;inset:0;z-index:99;background:#777;display:grid;grid-template-columns:repeat(8,1fr);gap:4px;overflow:hidden">'+h.replace(/<section/g,'<div class="deck" style="aspect-ratio:16/9;overflow:hidden"><section').replace(/<\\/section>/g,'</section></div>')+'</div>');const bad=[];for(const s of document.querySelectorAll('#ALL .s')){s.style.transform='scale('+s.parentNode.clientWidth/1280+')';for(const e of s.querySelectorAll('.tx')){const k=fitText(e);if(k<1)bad.push([e.dataset.id,k])}}return[low,bad]}''');ok('colours readable in all themes',not r[0],r[0]);print('    shrunk:',r[1]);g.set_viewport_size({'width':2400,'height':1000});g.wait_for_timeout(300);ev("document.querySelectorAll('#ALL .s').forEach(s=>s.style.transform='scale('+s.parentNode.clientWidth/1280+')')");shot('15-all');ev("document.querySelector('#ALL').remove()");g.set_viewport_size({'width':1440,'height':900})
    # harmful project
    bad='{"title":"x</script><script>window.pwn=1</script>","theme":"klar","slides":[{"id":"\\"><img src=x onerror=window.pwn=1>","layout":"text","bg":{"c":"red;}<img>"},"notes":"<img src=x onerror=window.pwn=1>","els":[{"id":"a","t":"text","role":"title","ph":"title0","html":"<img src=x onerror=window.pwn=1><a href=\\"javascript:window.pwn=1\\">l</a>","s":{"color":"red\\"><img src=x onerror=window.pwn=1>","size":"40"}},{"t":"pic","f":"\\"><img src=x onerror=window.pwn=1>","ph":"zz","round":"1\\"><img src=x>"}]}]}'
    B=os.path.join(OUT,'bad.zip');zipfile.ZipFile(B,'w').writestr('deck.json',bad);g.set_input_files('#fOpen',B);g.wait_for_timeout(500);n=ev("slides.whole().then(h=>[...new DOMParser().parseFromString(h,'text/html').querySelectorAll('*')].filter(n=>[...n.attributes].some(a=>/^on/i.test(a.name)||/^javascript:/i.test(a.value))||n.localName=='script').length)");ok('harmful project is harmless',n==1 and not ev('window.pwn') and ev('slides.D.title').startswith('x<'),n)
    x.close()
    # taking over presentations of the first version
    c,g=new(1280,800,locale='de-CH');g.evaluate("""()=>new Promise(r=>{localStorage.clear();const q=indexedDB.open('slide-editor',1);q.onupgradeneeded=()=>['decks','files','kv'].forEach(s=>q.result.createObjectStore(s));q.onsuccess=()=>{const t=q.result.transaction('decks','readwrite');t.objectStore('decks').put({id:'o',t:1,src:'---\\ntitle: "Alt"\\n---\\n\\n## Eins\\n\\n- a **b**\\n- c\\n\\n# Teil\\n'},'o');t.oncomplete=()=>{q.result.close();r()}}})""");g.reload();wait(g,'window.slides?.ready');ok('old presentation taken over',g.evaluate("slides.D.title=='Alt'&&slides.D.slides.length==3&&slides.D.slides[1].els[1].html.includes('<b>b</b>')"),g.evaluate('JSON.stringify(slides.D)'));c.close()
    # sizes
    for n,w,h,dark in(('ipad',834,1194,0),('ipad-land',1194,834,1),('phone',390,844,0),('phone-land',844,390,0),('4k',2560,1440,0)):
        c,g=new(w,h,locale='de-CH',color_scheme='dark' if dark else 'light',has_touch=w<1200,is_mobile=w<1200);g.set_input_files('#fOpen',Z);g.wait_for_timeout(900);g.evaluate('slides.go(1)');g.wait_for_timeout(300);g.screenshot(path=f'{OUT}/20-{n}.png')
        if w<1200:
            r=g.locator('#pvs .r-title').bounding_box();g.touchscreen.tap(r['x']+40,r['y']+r['height']/3);g.wait_for_timeout(200);ok('tap edits '+n,g.locator('#pvs [contenteditable=true]').count()==1);w<1100 and (g.click('#sideB') if g.locator('#sideB').is_visible() else (g.click('#more'),g.locator('#menu button.nar').nth(1).click()));g.wait_for_timeout(350);g.click('#tabs button:has-text("Design")');g.wait_for_timeout(300);g.screenshot(path=f'{OUT}/21-{n}.png')
        ok('no sideways scroll '+n,g.evaluate('document.documentElement.scrollWidth<=innerWidth'));c.close()
    # duplicates keep their look, notes stay with their slide and are saved at once
    c,g=new(1300,850,locale='en-GB');ev=g.evaluate;g.locator('#pvs .r-title').click();g.keyboard.type('Big');g.keyboard.press('Escape');g.keyboard.press('Control+d');g.wait_for_timeout(150)
    r=ev("[...document.querySelectorAll('#pvs .r-title')].map(e=>getComputedStyle(e).fontSize)");ok('duplicate keeps its size',len(r)==2 and r[0]==r[1],r)
    g.focus('#nt');g.keyboard.type('Note A');g.keyboard.press('Control+m');g.wait_for_timeout(200);ok('notes field follows the slide',g.input_value('#nt')=='' and ev('slides.D.slides[0].notes')=='Note A',ev('slides.D.slides.map(s=>s.notes)'))
    g.wait_for_timeout(1700);g.focus('#nt');g.keyboard.type('Late');ev('slides.saveNow()');g.reload();wait(g,'window.slides?.ready');ok('last words are saved on leaving',ev('slides.D.slides[1].notes')=='Late',ev('slides.D.slides.map(s=>s.notes)'));c.close()
    x,g=new(900,700,locale='en-GB');r=g.evaluate('''async()=>{const c=document.createElement('canvas');c.width=c.height=20;const a=new Uint8Array(await(await new Promise(r=>c.toBlob(r,'image/jpeg'))).arrayBuffer()),m=new TextEncoder().encode('http://ns.adobe.com/xap/1.0/ GPSLatitude'),b=new Uint8Array([...a.slice(0,2),255,225,0,m.length+2,...m,...a.slice(2)]);return/GPSLatitude/.test(await(await prep(new File([b],'a.jpg',{type:'image/jpeg'}))).blob.text())}''');ok('location removed from pictures',r is False,r);x.close()
    # a line break copied from PowerPoint must not damage the exported file
    import base64,io,zipfile,xml.dom.minidom as md
    x2,g=new(900,700,locale='en-GB');r=g.evaluate('''async()=>{const d=slides.D,v=String.fromCharCode(11);d.title=d.footer='T'+v;d.slides[0].notes='N'+v;d.slides[0].els[0].html='<p>A'+v+'B</p>';const u=new Uint8Array(await(await slides.makePptx()).arrayBuffer());let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s)}''')
    z=zipfile.ZipFile(io.BytesIO(base64.b64decode(r)));bad=[]
    for n in z.namelist():
        if n.endswith(('.xml','.rels')):
            try:md.parseString(z.read(n))
            except Exception as e:bad.append((n,str(e)))
    ok('PowerPoint file is valid',not bad,bad);x2.close()
    ok('no errors',not errs,errs);b.close()
print('failed:',fails or 'none');sys.exit(bool(fails))
