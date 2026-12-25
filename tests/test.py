# Runs the app in Chrome: python3 tests/test.py [folder for pictures]
import re,http.server,threading,functools,json,sys,os,io,zipfile,tempfile,struct,zlib
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));OUT=sys.argv[1] if len(sys.argv)>1 else tempfile.mkdtemp()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT));threading.Thread(target=srv.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{srv.server_port}/';fails=[]
def ok(name,c,info=''):
    print('ok  ' if c else 'FAIL',name,'' if c else info);c or fails.append(name)
import time
def wait(pg,js):
    # polls, because the security policy of the app forbids eval in the page
    for _ in range(80):
        if pg.evaluate('!!('+js+')'):return
        pg.wait_for_timeout(100)
    raise SystemExit('waited too long for '+js)
def png(w,h,rgb):
    raw=b''.join(b'\0'+bytes(rgb)*w for _ in range(h));c=lambda t,d:struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
    return b'\x89PNG\r\n\x1a\n'+c(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+c(b'IDAT',zlib.compress(raw))+c(b'IEND',b'')
CR={'message':{'type':'journal-article','title':['Random effects <i>structure</i>'],'author':[{'given':'Dale J.','family':'Barr'},{'given':'Roger','family':'Levy'}],'container-title':['Journal of Memory and Language'],'issued':{'date-parts':[[2013,4]]},'volume':'68','issue':'3','page':'255-278','DOI':'10.1016/j.jml.2012.11.001','publisher':'Elsevier'}}
def route(r):
    u=r.request.url;h={'access-control-allow-origin':'*'}
    if 'works?' in u:r.fulfill(json={'message':{'items':[CR['message']]}},headers=h)
    elif '10.1016' in u:r.fulfill(json=CR,headers=h)
    elif 'datacite' in u:r.fulfill(json={'data':{'attributes':{'doi':'10.48550/arxiv.1','titles':[{'title':'A preprint'}],'creators':[{'name':'Roe, Jane','givenName':'Jane','familyName':'Roe'}],'publicationYear':2021,'publisher':'arXiv','types':{'resourceTypeGeneral':'Preprint'}}}},headers=h)
    else:r.fulfill(status=404,body='',headers=h)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
    x=b.new_context(viewport={'width':1440,'height':900},locale='en-GB',accept_downloads=True,service_workers='block');errs=[]
    x.route(re.compile('^https://'),route);g=x.new_page();g.on('pageerror',lambda e:errs.append(str(e)));g.on('console',lambda m:m.type=='error' and '404' not in m.text and errs.append(m.text))
    g.goto(URL);wait(g,'window.slides?.deck');ev=g.evaluate
    fresh=lambda:ev('slides.fresh()');shot=lambda n:(g.wait_for_timeout(250),g.screenshot(path=f'{OUT}/{n}.png'))
    ok('starts almost empty',ev('slides.deck.slides.length')==2,ev('slides.deck.slides.length'))
    g.click('.cm-content');g.keyboard.press('Control+End');g.keyboard.type('Model\n\n$\\bet',delay=15);g.wait_for_timeout(300);shot('1-suggest')
    ok('suggests LaTeX',g.locator('.cm-tooltip-autocomplete li').first.inner_text().startswith('\\beta'));g.keyboard.press('Enter');g.keyboard.type('_1$');fresh()
    ok('formula shown',ev("slides.deck.slides[1].html.includes('katex')"))
    # own commands and formula dialog
    g.keyboard.press('Escape');g.click('#tools button[title^="Insert a formula"]');g.fill('#fT','\\frac{1}{2}');shot('2-formula');g.click('dialog button.go');fresh();ok('formula block',ev('slides.cur.src').rstrip().endswith('$$\n\\frac{1}{2}\n$$'),ev('slides.cur.src'))
    # pictures
    big=os.path.join(OUT,'My photo (1).png');open(big,'wb').write(png(3000,1500,(40,130,110)));sm=os.path.join(OUT,'map.png');open(sm,'wb').write(png(600,400,(220,150,60)))
    with g.expect_file_chooser() as f:g.click('#tools button[title="Insert pictures"]')
    f.value.set_files([big]);wait(g,"slides.cur.files.size==1&&slides.cur.src.includes('My-photo')");fresh()
    i=ev("(()=>{const f=[...slides.cur.files][0];return[f[0],f[1].w]})()");ok('photo scaled and named',i==['My-photo-1.png',2560],i)
    g.wait_for_timeout(300);box=g.locator('#pv').bounding_box();z=box['width']/1280
    fig=ev("(()=>{const i=document.querySelector('#pvs').shadowRoot.querySelector('.fig img').getBoundingClientRect();return[i.x+i.width/2,i.y+i.height/2,i.width]})()")
    g.mouse.click(fig[0],fig[1]);ok('picture bar opens',g.locator('#img').is_visible());shot('3-picture')
    g.mouse.move(fig[0],fig[1]);g.mouse.down();g.mouse.move(fig[0]+90,fig[1]-60,steps=6);shot('4-drag');g.mouse.up();g.wait_for_timeout(400);s=ev('slides.cur.src');ok('drag makes it free','.absolute' in s and 'left=' in s,s[-300:])
    w0=ev("+slides.deck.imgs[0].kv.width");c=g.locator('#sel i[data-h=se]').bounding_box();g.mouse.move(c['x']+15,c['y']+15);g.mouse.down();g.mouse.move(c['x']-65,c['y']-25,steps=5);g.mouse.up();g.wait_for_timeout(400);w1=ev("+slides.deck.imgs[0].kv.width");ok('resize',w1<w0-50,(w0,w1))
    c=g.locator('#sel i[data-h=s]').bounding_box();g.mouse.move(c['x']+15,c['y']+15);g.mouse.down();g.mouse.move(c['x']+15,c['y']-30,steps=5);g.mouse.up();g.wait_for_timeout(400);ok('crop',ev("+slides.deck.imgs[0].kv.height")>0)
    g.fill('#iCap','A caption');g.press('#iCap','Tab');g.fill('#iCred','Photo: J. Test, CC BY 4.0');g.press('#iCred','Tab');g.wait_for_timeout(400);ok('caption and credit',ev("slides.deck.slides[1].html.includes('A caption')&&slides.deck.slides[1].html.includes('CC BY 4.0')"));shot('5-free')
    for k in('right','full','text'):
        g.click(f'#img [data-l={k}]');g.wait_for_timeout(500);s=ev('slides.cur.src');h=ev('slides.deck.slides[1].html')
        ok('placement '+k,{'right':'half-right' in h,'full':'over' in h.split('>')[0],'text':'background-image' not in s and '![' in s}[k],s[-400:]);shot('6-'+k)
    ok('caption survives','A caption' in ev('slides.cur.src'));
    # sources
    g.click('#tabs button:has-text("Sources")');g.fill('#sQ','https://doi.org/10.1016/j.jml.2012.11.001');g.press('#sQ','Enter');wait(g,'slides.lib.length==1');ok('DOI lookup',ev('slides.lib[0].key')=='barr2013',ev('JSON.stringify(slides.lib)'))
    g.fill('#sQ','10.48550/arXiv.1');g.press('#sQ','Enter');wait(g,'slides.lib.length==2');ok('DataCite lookup',ev('slides.lib[1].f.author')=='Roe, Jane')
    g.fill('#sQ','random effects structure');g.press('#sQ','Enter');g.wait_for_selector('[data-a]');shot('7-search');g.click('[data-a]');ok('no duplicates',ev('slides.lib.length')==2);g.click('#sX')
    g.fill('#sQ','@book{x1, title={T{\\"u}r}, author={M{\\"u}ller, Eva}, year=2020}');g.press('#sQ','Enter');g.wait_for_timeout(200);ok('BibTeX paste',ev("Slides.plain(slides.lib[2].f.title)")=='Tür')
    g.click('[data-c=barr2013]');fresh();g.wait_for_timeout(200);ok('cite',ev("slides.deck.cited.join()")=='barr2013');ok('reference slide',ev("slides.deck.slides.at(-1).title")=='References');shot('8-sources')
    g.select_option('#sSty','ieee');fresh();ok('IEEE',ev("slides.deck.slides.at(-1).html.includes('[1]')"))
    g.click('#sNew');g.fill('[name=f_title]','By hand');g.fill('[name=f_author]','{Office for Water}');g.fill('[name=f_year]','2022');g.click('dialog button.go');ok('enter by hand',ev("slides.lib.at(-1).key")=='officeforwater2022',ev("slides.lib.at(-1).key"))
    # design, slides
    g.click('#tabs button:has-text("Design")');g.click('[data-t=dark]');g.wait_for_timeout(300);g.fill('[data-m=title]','Water: "a" test');g.press('[data-m=title]','Tab');fresh();ok('design',ev("slides.deck.theme=='dark'&&slides.deck.title=='Water: \"a\" test'"),ev('slides.cur.src.slice(0,300)'));shot('9-design');g.click('[data-t=default]')
    g.click('#tabs button:has-text("Text")');n=ev('slides.deck.slides.length');g.click('#tools button[title="New slide"]');g.click('#pop button:has-text("Two columns")');g.wait_for_timeout(400);ok('new slide',ev('slides.deck.slides.length')==n+1);t=ev('slides.deck.slides.map(s=>s.title)');g.click('#nUp');g.wait_for_timeout(400);t2=ev('slides.deck.slides.map(s=>s.title)');ok('move slide',t2[1]==t[2] and t2[2]==t[1],(t,t2))
    g.click('#nCopy');g.wait_for_timeout(300);g.click('#nBin');g.wait_for_timeout(300);ok('copy and delete',ev('slides.deck.slides.length')==n+1)
    # present
    g.click('#present');g.wait_for_timeout(500);R="document.querySelector('#show').shadowRoot";ok('presents',ev(R+".querySelector('.s.on')!=null"));g.keyboard.press('ArrowRight');g.keyboard.press('ArrowRight');shot('10-present');g.keyboard.press('o');shot('11-overview');g.keyboard.press('o')
    with x.expect_page() as pp:g.keyboard.press('s')
    pp.value.wait_for_selector('#a .s');pp.value.screenshot(path=OUT+'/12-speaker.png');pp.value.close();g.keyboard.press('Escape');g.wait_for_timeout(300)
    if ev("!document.querySelector('#show').hidden"):g.keyboard.press('Escape');g.wait_for_timeout(200)
    ok('presenting ends',ev("document.querySelector('#show').hidden"))
    # files
    def dl(t):
        g.click('#more')
        with g.expect_download() as d:g.click(f'#menu button:has-text("{t}")')
        f=os.path.join(OUT,d.value.suggested_filename);d.value.save_as(f);return f
    f=dl('Save project');z=zipfile.ZipFile(f);ok('project file',z.testzip() is None and {'slides.qmd','refs.bib','credits.json','My-photo-1.png'}<=set(z.namelist()),z.namelist())
    H=dl('Save as web page');q=x.new_page();er=[];q.on('pageerror',lambda e:er.append(str(e)));q.goto('file://'+H);q.wait_for_timeout(500);q.keyboard.press('ArrowRight');q.wait_for_timeout(300);q.screenshot(path=OUT+'/13-export.png');ok('web page works alone',not er and q.evaluate("document.querySelectorAll('.s.on').length")==1 and '#2' in q.url,er);q.emulate_media(media='print');q.pdf(path=OUT+'/deck.pdf',prefer_css_page_size=True);q.close()
    from subprocess import run,PIPE
    pg=run(['pdfinfo',OUT+'/deck.pdf'],stdout=PIPE,text=True).stdout;ok('PDF one page per slide',f"Pages:           {ev('slides.deck.slides.length')}" in pg.replace('\t',' '),pg)
    src=ev('slides.cur.src');g.set_input_files('#fOpen',f);wait(g,"slides.cur.files.size==1");g.wait_for_timeout(500);ok('project opens again',ev('slides.cur.src')==src and ev('Object.keys(slides.cur.credits).length')==1)
    # reload keeps everything
    g.wait_for_timeout(900);g.reload();wait(g,'window.slides?.deck');g.wait_for_timeout(400);ok('kept after reload',ev('slides.cur.src')==src and ev('slides.cur.files.size')==1 and ev('slides.lib.length')==4)
    # Beamer, harmful HTML
    t=os.path.join(OUT,'b.tex');open(t,'w').write('\\documentclass{beamer}\n\\title{B}\n\\begin{document}\n\\begin{frame}{One}\n\\begin{itemize}\n\\item a \\cite{barr2013}\n\\end{itemize}\n\\end{frame}\n\\end{document}\n');g.set_input_files('#fOpen',t);wait(g,"slides.deck?.title=='B'");ok('Beamer opens',ev("slides.deck.slides[1].title=='One'&&slides.deck.cited.length==1"))
    t=os.path.join(OUT,'x.qmd');open(t,'w').write('## A <img src=x onerror="window.pwn=1">\n\n<script>window.pwn=1</script><a href="javascript:window.pwn=1">l</a>\n\n![<img src=x onerror=window.pwn=1>](a.png){credit="<img src=x onerror=window.pwn=1>"}\n\n::: {.notes}\n<img src=x onerror=window.pwn=1>\n:::\n\n$\\href{javascript:window.pwn=1}{x}$ [@"<img/src=x/onerror=window.pwn=1>"]\n');g.set_input_files('#fOpen',t);wait(g,"slides.deck?.slides[0]?.title.startsWith('A')");g.wait_for_timeout(400);h=ev('''slides.whole().then(h=>{const d=new DOMParser().parseFromString(h,'text/html');return[...d.querySelectorAll('*')].flatMap(n=>[...n.attributes].filter(a=>/^on/i.test(a.name)||/^\\s*javascript:/i.test(a.value)&&/href|src/i.test(a.name)).map(a=>n.outerHTML.slice(0,200))).concat(d.querySelectorAll('script').length==1?[]:['script'])})''');h2=ev("(()=>{const m=slides.deck.slides.map(s=>s.notes).join('');return /<[^>]*\\son\\w+=/i.test(m)})()");ok('harmful HTML removed',not ev('window.pwn') and not h and not h2,(h,h2))
    g.click('#more');g.click('#menu button:has-text("example")');wait(g,"slides.deck?.title.startsWith('Reading')");g.wait_for_timeout(700);shot('14-example');g.click('#nNext');g.wait_for_timeout(200)
    # tablet, phone, German, dark
    for n,w,h,dark in(('ipad',834,1194,False),('ipad-land',1194,834,True),('phone',390,844,False),('4k',2560,1440,False)):
        c=b.new_context(viewport={'width':w,'height':h},locale='de-CH',color_scheme='dark' if dark else 'light',has_touch=w<1200,is_mobile=w<1200,device_scale_factor=1,service_workers='block');q=c.new_page();q.on('pageerror',lambda e:errs.append(str(e)));q.goto(URL);wait(q,'window.slides?.deck');q.click('#more');q.click('#menu button:has-text("Beispiel")');wait(q,"slides.deck?.title.startsWith('Ein ')");q.wait_for_timeout(600);q.click('#nNext');q.click('#nNext');q.wait_for_timeout(300);q.screenshot(path=f'{OUT}/20-{n}.png')
        q.click('#tabs button:has-text("Quellen")');q.wait_for_timeout(200);q.screenshot(path=f'{OUT}/21-{n}.png');ok('no sideways scroll '+n,q.evaluate('document.documentElement.scrollWidth<=innerWidth'))
        for t in('Bilder','Design'):q.click(f'#tabs button:has-text("{t}")')
        q.wait_for_timeout(200);q.screenshot(path=f'{OUT}/22-{n}.png');c.close()
    ok('no errors',not errs,errs);b.close()
print('failed:',fails or 'none');sys.exit(bool(fails))
