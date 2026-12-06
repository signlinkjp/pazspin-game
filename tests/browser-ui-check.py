from playwright.sync_api import sync_playwright
from pathlib import Path
import re,json,base64,mimetypes
base=Path(__file__).resolve().parents[1]/'web'
def data(f):return 'data:'+ (mimetypes.guess_type(str(f))[0] or 'application/octet-stream')+';base64,'+base64.b64encode(f.read_bytes()).decode()
html=re.sub(r'<script type="module" src="app.js"></script>|<link rel="stylesheet" href="style.css">','',(base/'index.html').read_text())
css=re.sub(r'url\([\'\"]?(assets/[^)\'\"]+)[\'\"]?\)',lambda m:'url("'+data(base/m[1])+'")',(base/'style.css').read_text())
app=(base/'app.js').read_text().replace("import {playIntro} from './intro.js';",'const playIntro=()=>{};').replace("const cfg=await (await fetch('./config.json')).json();",'const cfg='+ (base/'config.json').read_text().strip()+';')
assets={str(f.relative_to(base)):data(f) for f in (base/'assets/special').glob('*.webp')}
app=app.replace("e.src='assets/special/'+SPECIAL[id].toLowerCase()+'.webp'", "e.src=(window.__assets['assets/special/'+SPECIAL[id].toLowerCase()+'.webp'])")
# Audio playback not under test; avoid network fetch. Same app logic, mock localStorage on about:blank.
app=app.replace("return './assets/audio/'+group+'/'+name+(group==='bgm'?'.m4a':'.wav')","return ''")
with sync_playwright() as p:
 _chrome='/usr/bin/chromium'
 _launch=dict(args=['--no-sandbox','--disable-dev-shm-usage'])
 if Path(_chrome).exists(): _launch['executable_path']=_chrome
 b=p.chromium.launch(**_launch)
 def open_page(storage={}):
  page=b.new_page(viewport={'width':393,'height':852},is_mobile=True,has_touch=True,device_scale_factor=1)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.set_content(html);page.add_style_tag(content=css)
  page.evaluate('''({storage,assets})=>{let d={...storage};Object.defineProperty(window,'localStorage',{value:{getItem:k=>d[k]??null,setItem:(k,v)=>{d[k]=String(v)},removeItem:k=>delete d[k]}});window.__assets=assets;window.Audio=undefined;}''',{'storage':storage,'assets':assets})
  page.evaluate('''async ({app,engine,worldData,collection})=>{const blob=s=>URL.createObjectURL(new Blob([s],{type:'text/javascript'}));const eng=blob(engine);const w=blob(worldData);const col=blob(collection.replace("'./world-data.js'",JSON.stringify(w)));window.__engine=await import(eng);await import(blob(app.replace("'./engine.js'",JSON.stringify(eng)).replace("'./world-collection.js'",JSON.stringify(col))))}''',{'app':app,'engine':(base/'engine.js').read_text(),'worldData':(base/'world-data.js').read_text(),'collection':(base/'world-collection.js').read_text()})
  return page,errors
 page,errors=open_page();page.locator('#newBtn').click();page.wait_for_timeout(100);assert page.locator('#autoState').inner_text()=='ON';print('new auto ON',flush=True)
 def geometry(page):return page.evaluate('''()=>Object.fromEntries(['app','board','reels','chainDock','status','slotStatus'].map(id=>{const e=document.getElementById(id),r=e.getBoundingClientRect();return [id,{x:r.x,y:r.y,w:r.width,h:r.height,b:r.bottom}]}))''')
 page.screenshot(path=str(base.parent/'reports'/'PAZSPIN-v0.2.4-game.png'));g=geometry(page);print('geometry',g,flush=True)
 page.locator('#autoBtn').click();assert page.locator('#autoState').inner_text()=='OFF';page.locator('#settingsBtn').click();assert page.locator('#dragTime').count()==0;page.locator('#showChain').uncheck();page.locator('#closeSettings').click();assert page.locator('#chainDock').evaluate('(e)=>getComputedStyle(e).visibility')=='hidden';assert geometry(page)['board']==g['board'];page.screenshot(path=str(base.parent/'reports'/'PAZSPIN-v0.2.4-chain-off.png'));page.locator('#settingsBtn').click();page.locator('#showChain').check();page.locator('#closeSettings').click();assert geometry(page)['board']==g['board'];print('chain visibility stable',flush=True)
 for w,h in [(320,568),(375,667),(393,852),(430,932)]:
  page.set_viewport_size({'width':w,'height':h});page.wait_for_timeout(60);gg=geometry(page);print(w,h,gg,flush=True);assert gg['board']['w']>=w-12 and gg['reels']['w']>=w-30;assert gg['chainDock']['b']<=h
 st=page.evaluate('''()=>{const eng=window.__engine;const s=JSON.parse(localStorage.getItem('ps-timed-game-v1'));s.board=eng.newBoard();s.board[0]='x';s.board[1]='A';s.board[35]='k';s.spins=0;s.pendingSpin=null;s.rewardQueue=[];s.autoSpin=false;s.remainingMs=100000;return {'ps-timed-game-v1':JSON.stringify(s)}}''')
 assert not errors,errors;page.close();page,errors=open_page(st);page.locator('#resumeBtn').click();assert page.locator('#autoState').inner_text()=='ON';page.locator('#autoBtn').click();page.locator('[data-index="0"]').tap();assert page.locator('#chooseModal').evaluate('(e)=>e.classList.contains("hidden")');assert 'ジョーピー' in page.locator('#status').inner_text();page.screenshot(path=str(base.parent/'reports'/'PAZSPIN-v0.2.4-jopy.png'));page.locator('#cancelSpecial').click();assert page.locator('[data-index="0"]').get_attribute('data-symbol')=='x';page.locator('[data-index="0"]').tap();page.locator('[data-index="1"]').tap();page.wait_for_timeout(150);assert page.locator('.effect-glow').count()>0;page.wait_for_timeout(300);assert page.locator('.effect-glow').count()>0;print('JOPY direct selection / 500 ms glow / cancel pass',flush=True)
 # wait for resolution (actual app has no public busy field; watch DOM match final committed board)
 page.wait_for_timeout(4500)
 pair=page.evaluate('''()=>{const e=window.__engine;const s=JSON.parse(localStorage.getItem('ps-timed-game-v1'));for(let i=0;i<36;i++)for(let j=i+1;j<36;j++)if(!e.isSpecial(s.board[i])&&!e.isSpecial(s.board[j])&&s.board[i]!==s.board[j]&&e.matches(e.swap(s.board,i,j),6).length)return [i,j,s.score];}''')
 if pair:
  i,j,score=pair;x=page.locator(f'[data-index="{i}"]').bounding_box();y=page.locator(f'[data-index="{j}"]').bounding_box();page.mouse.move(x['x']+x['width']/2,x['y']+x['height']/2);page.mouse.down();page.mouse.move(y['x']+y['width']/2,y['y']+y['height']/2,steps=8);page.mouse.up();page.wait_for_timeout(250);assert page.evaluate('JSON.parse(localStorage.getItem("ps-timed-game-v1")).score')>score
 print('drag pass; errors',errors,flush=True);assert not errors
 page.close()
 st2=json.loads(st['ps-timed-game-v1']);st2['spins']=3;st2['remainingMs']=120000;st2['board'][0]='k';st2['board'][1]='j';st2['board'][2]='q';st2['autoSpin']=False
 page,errors=open_page({'ps-timed-game-v1':json.dumps(st2),'ps-settings':json.dumps({'showChain':False})});page.locator('#resumeBtn').click();assert page.locator('#autoState').inner_text()=='ON';assert page.locator('#chainDock').evaluate('(e)=>getComputedStyle(e).visibility')=='hidden'
 page.wait_for_timeout(650);assert page.evaluate('JSON.parse(localStorage.getItem("ps-timed-game-v1")).spins')==2
 page.locator('#autoBtn').click();page.wait_for_timeout(6000);assert page.evaluate('JSON.parse(localStorage.getItem("ps-timed-game-v1")).spins')==2;assert page.evaluate('JSON.parse(localStorage.getItem("ps-timed-game-v1")).pendingSpin') is None
 page.locator('#autoBtn').click();page.wait_for_timeout(650);assert page.evaluate('JSON.parse(localStorage.getItem("ps-timed-game-v1")).spins')==1;page.locator('#autoBtn').click();print('auto start, OFF stops next spin, ON restarts; persisted setting pass',flush=True)
 assert not errors,errors;page.close()
 for kind in ['k','j','q']:
  st3=json.loads(st['ps-timed-game-v1']);st3['board'][0]=kind;st3['spins']=0;st3['remainingMs']=120000
  page,errors=open_page({'ps-timed-game-v1':json.dumps(st3)});page.locator('#resumeBtn').click();page.locator('[data-index="0"]').tap();page.wait_for_timeout(350);assert page.locator('.effect-glow').count()>0,kind;assert not errors,errors;print('500ms effect '+kind+' pass',flush=True);page.close()
 b.close()
