const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
async function checkLoop(page, rotated = false) {
 const position = () => page.evaluate(rotated => (rotated ? document.querySelector('.app-shell') : document.scrollingElement).scrollTop, rotated);
 for (let round=0; round<2; round++) {
  await page.evaluate(rotated=>{const el=rotated?document.querySelector('.app-shell'):document.scrollingElement;el.scrollTop=el.scrollHeight},rotated);
  await page.waitForTimeout(650);
  assert.equal(await page.locator('#slideshowToggle').getAttribute('aria-pressed'),'true');
  assert(await position()<100,'rewind should reach the top');
  const start=await position();await page.waitForTimeout(180);assert(await position()>start,'reading should resume');
 }
 // Escape during the rewind cancels both the rewind and playback.
 await page.evaluate(rotated=>{const el=rotated?document.querySelector('.app-shell'):document.scrollingElement;el.scrollTop=el.scrollHeight},rotated);
 await page.waitForTimeout(120);await page.keyboard.press('Escape');
 const stopped=await position();await page.waitForTimeout(200);assert.equal(await position(),stopped);
 assert.equal(await page.locator('#slideshowToggle').getAttribute('aria-pressed'),'false');
}
async function checkFixedOpener(page, rotated = false) {
 await page.locator('#toolbarClose').click();
 await page.evaluate(rotated=>{const el=rotated?document.querySelector('.app-shell'):document.scrollingElement;el.scrollTop=0},rotated);
 const before=await page.locator('#toolbarOpenFixed').boundingBox();
 await page.evaluate(rotated=>{const el=rotated?document.querySelector('.app-shell'):document.scrollingElement;el.scrollTop+=600},rotated);
 const after=await page.locator('#toolbarOpenFixed').boundingBox();
 assert(await page.evaluate(rotated=>(rotated?document.querySelector('.app-shell'):document.scrollingElement).scrollTop,rotated)>100);
 assert.deepEqual(after,before,'opener must stay fixed while scrolling');
 const viewport=page.viewportSize();assert(after.x>=0&&after.y>=0&&after.x+after.width<=viewport.width&&after.y+after.height<=viewport.height);
 assert(Math.abs(viewport.width-after.x-after.width-12)<2);
 const transform=await page.locator('#toolbarOpenFixed').evaluate(el=>getComputedStyle(el).transform);
 if(rotated){
  assert(Math.abs(viewport.height-after.y-after.height-12)<2,'rotated upper-right is the physical lower-right');
  assert(transform.startsWith('matrix(0, 1, -1, 0,'),'opener must rotate with the images');
  await page.screenshot({path:'/tmp/mbti-rotated-opener-'+viewport.width+'.png'});
  // Physical landscape removes the app-side rotation, even with the menu closed.
  await page.setViewportSize({width:viewport.height,height:viewport.width});
  const native=await page.locator('#toolbarOpenFixed').boundingBox();
  assert(Math.abs(native.y-12)<2);
  assert(Math.abs(viewport.height-native.x-native.width-12)<2);
  assert.equal(await page.locator('#toolbarOpenFixed').evaluate(el=>getComputedStyle(el).transform),'none');
  await page.setViewportSize(viewport);
  const restored=await page.locator('#toolbarOpenFixed').boundingBox();
  assert.deepEqual(restored,after);
 } else {
  assert(Math.abs(after.y-12)<2);
  assert.equal(transform,'none');
 }
 await page.locator('#toolbarOpenFixed').click();assert(await page.locator('#toolbar').isVisible());
}
async function checkImageOnlyView(page, term, count) {
 await page.locator('#imageOnlyToggle').check();
 await page.locator('#searchInput').fill(term);
 assert.equal(await page.locator('#gallery .viewer-card').count(),count);
 assert(await page.locator('#searchInput').isVisible());
 assert(await page.locator('#gallery .card-details').first().isHidden());
 assert.equal(await page.locator('#gallery .viewer-card').first().evaluate(el=>getComputedStyle(el).boxShadow),'none');
 await page.waitForFunction(()=>document.querySelector('#gallery img').naturalWidth===640);
 const dimensions=await page.locator('#gallery img').first().evaluate(el=>({width:el.clientWidth,height:el.clientHeight}));
 assert(Math.abs(dimensions.height/dimensions.width-360/640)<0.02);
 await page.locator('#excludeSearchInput').evaluate((el,value)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}))},term);
 assert.equal(await page.locator('#gallery .viewer-card').count(),0);
 await page.locator('#excludeSearchInput').evaluate(el=>{el.value='';el.dispatchEvent(new Event('input',{bubbles:true}))});
 assert.equal(await page.locator('#gallery .viewer-card').count(),count);
 assert(await page.locator('#gallery .card-details').first().isHidden());
 await page.locator('#imageOnlyToggle').uncheck();
 assert(await page.locator('#gallery .card-details').first().isVisible());
 assert.equal(await page.locator('#searchInput').inputValue(),term);
 await page.locator('#imageOnlyToggle').check();
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try {
 for (const viewport of [{width:1280,height:800},{width:320,height:740},{width:390,height:844},{width:560,height:844}]) {
  const page=await browser.newPage({viewport}); const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://www.gstatic.com/**',async route=>{
   const name=route.request().url().match(/firebase-(\w+)\.js/)[1];
   const src=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
   const imports=src.match(new RegExp('import \\{([^}]+)\\} from "https://www.gstatic.com/firebasejs/12.15.0/firebase-'+name+'\\.js"'))[1].split(',').map(s=>s.trim());
   const body=imports.map(n=> n==='GoogleAuthProvider'?'export class GoogleAuthProvider {}':n==='onAuthStateChanged'?'export function onAuthStateChanged(auth,cb){cb(null)}':n==='onSnapshot'?'export function onSnapshot(q,cb){cb({docs:Array.from({length:40},(_,i)=>({id:String(i),data:()=>({title:"Image "+i,tags:[i%2?"odd":"even"],sortOrder:i,createdAt:{seconds:i},imageUrl:"data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%27640%27%20height=%27360%27%3E%3C/svg%3E"})}))})}':`export function ${n}(){return {}}`).join('\n');
   await route.fulfill({contentType:'application/javascript',body});
  });
  await page.goto('http://127.0.0.1:8000'); await page.waitForFunction(()=>document.querySelectorAll('#gallery img').length===40);
  assert.equal(await page.locator('#gallery .viewer-card').count(),44);
  assert.equal(await page.locator('#gallery .tool-card').count(),4);
  assert(await page.locator('#addTool').isHidden());
  await page.locator('#imageOnlyToggle').check();
  assert.equal(await page.locator('#gallery img').count(),40);
  assert.equal(await page.locator('#gallery iframe').count(),0);
  await page.locator('#imageOnlyToggle').uncheck();
  await page.locator('#searchInput').fill('エニアグラム');
  await page.locator('#searchInput').press('Tab');
  await page.locator('[data-material-id="tool-enneagram"] .tool-start').click();
  const tool = page.frameLocator('.tool-open iframe');
  assert.equal(await tool.locator('input, textarea').count(),0);
  const quadrants = await tool.locator('#keys .family').evaluateAll(groups => groups.map(group => ({
   name:group.dataset.group,codes:[...group.querySelectorAll('button')].map(b=>b.dataset.code),
   x:group.getBoundingClientRect().left,y:group.getBoundingClientRect().top
  })));
  assert.deepEqual(quadrants.map(g=>[g.name,...g.codes]),[
   ['SJ','ISTJ','ISFJ','ESTJ','ESFJ'],['NT','INTJ','INTP','ENTJ','ENTP'],
   ['NF','INFJ','INFP','ENFJ','ENFP'],['SP','ISTP','ISFP','ESTP','ESFP']
  ]);
  const [sj,nt,nf,sp]=quadrants;
  assert(sj.x===nf.x && sj.y===nt.y && nt.x===sp.x && nf.y===sp.y && sj.x<nt.x && sj.y<nf.y);
  async function checkScore(panel,value,level) {
   const element=tool.locator(panel);
   assert.equal(await element.getAttribute('data-level'),level);
   assert.equal(await element.locator('.score').getAttribute('data-level'),level);
   assert.equal(await element.locator('.score').textContent(),String(value));
  }
  const triads=tool.locator('#triads button');
  const groups=['891','234','567','378','126','459','279','135','468','147','258','369'];
  assert.deepEqual(await triads.evaluateAll(buttons=>buttons.map(b=>b.dataset.types)),groups);
  async function checkTriads(high) {
   assert.deepEqual(await triads.evaluateAll(buttons=>buttons.map(b=>b.dataset.level)),
    groups.map(group=>high.includes(group)?'high':'low'));
  }
  const litTypes=()=>tool.locator('svg .sector[data-level=high]').evaluateAll(nodes=>nodes.map(n=>n.id));
  assert.deepEqual(await litTypes(),['t1','t5','t8']);
  await checkTriads(['891','567','378','126','459','135','468','147','258']);
  await checkScore('#t5',1694,'high');
  await tool.locator('#t5 .score').click();
  assert.equal(await tool.locator('#keys button[data-level]').count(),16);
  await checkScore('[data-code=ESFJ]',0,'low');
  await checkScore('[data-code=ISTJ]',179,'mid');
  await checkScore('[data-code=INTJ]',1694,'high');
  assert.deepEqual(await tool.locator('#keys button[data-level=high] .code').allTextContents(),['INTJ','INTP']);
  await checkTriads(['567','459','135','258']);
  await tool.locator('[data-code=ISTJ]').click();
  assert.deepEqual(await litTypes(),['t1','t6']);
  await checkTriads(['891','567','126','135','468','147','369']);
  assert.equal(await tool.locator('#keys button[data-level]').count(),0);
  assert.equal(await tool.locator('svg .sector[data-level]').count(),9);
  await checkScore('#t1',668,'high');
  await checkScore('#t6',497,'high');
  await checkScore('#t5',179,'mid');
  await checkScore('#t7',0,'low');
  await tool.locator('[data-code=INTP]').click();
  await checkScore('#t7',50,'low');
  await tool.locator('#t7 .score').click();
  await checkScore('[data-code=INTP]',50,'low');
  // A group matches any one score >= 400. ISFJ and ISTP stay dim even though
  // the sum of their three scores exceeds 400.
  const thinking=tool.locator('#triads button[data-types="567"]');
  await thinking.click();
  await checkTriads(['567']);
  assert.deepEqual(await litTypes(),['t5','t6','t7']);
  assert.equal(await tool.locator('svg .sector[data-level=low]').count(),6);
  assert.deepEqual(await tool.locator('#keys button[data-level=high] .code').allTextContents(),
   ['ISTJ','INTJ','INTP','ENTP','ENFP','ISFP','ESTP','ESFP']);
  assert.equal(await tool.locator('#keys button[data-level=low]').count(),8);
  assert.equal(await tool.locator('svg .score[data-level], #keys .score[data-level]').count(),0);
  const levels=tool.locator('svg [data-level], #keys [data-level], #triads button[data-level]');
  await thinking.click();
  assert.equal(await levels.count(),0);
  await tool.locator('[data-code=ISTJ]').click();
  await checkScore('#t1',668,'high');
  await tool.locator('#reset').click();
  assert.equal(await levels.count(),0);
  assert.equal(await triads.count(),12);
  await page.locator('.tool-open .tool-close').click();
  assert.equal(await page.locator('#sizeRange').inputValue(),'240');
  assert(await page.locator('#toolbar').isVisible());
  // Filtered dataset, including exclusion, remains the only rendered slideshow content.
  await page.locator('#searchInput').fill('even'); assert.equal(await page.locator('#gallery .viewer-card').count(),20);
  await checkImageOnlyView(page,'even',20);
  await page.locator('#slideshowToggle').click();await page.waitForTimeout(700);
  assert(await page.locator('#toolbar #slideshowControls').count()===1);
  assert.equal(await page.locator('#slideshowControls').evaluate(el=>getComputedStyle(el).position),'static');
  assert(await page.evaluate(()=>scrollY)>10);assert.equal(await page.locator('#slideshowToggle').getAttribute('aria-pressed'),'true');
  if(viewport.width<=560){
   const layout=await page.evaluate(()=>{
    const button=document.querySelector('#slideshowToggle').getBoundingClientRect();
    const speed=document.querySelector('.slideshow-speed').getBoundingClientRect();
    return {buttonTop:button.top,speedTop:speed.top,buttonHeight:button.height,speedHeight:speed.height,
     actions:['orientationToggle','toolbarClose','toolbarToggle'].map(id=>{const el=document.getElementById(id);return {height:el.getBoundingClientRect().height,overflow:el.scrollWidth>el.clientWidth}}),
     overflow:document.documentElement.scrollWidth>innerWidth};
   });
   assert(Math.abs(layout.buttonTop-layout.speedTop)<2);
   assert(layout.buttonHeight<=40&&layout.speedHeight<=40);
   assert(layout.actions.every(action=>action.height<=40&&!action.overflow));
   assert(!layout.overflow);
   await page.screenshot({path:'/tmp/mbti-mobile-toolbar-'+viewport.width+'.png'});
  }
  assert(await page.locator('#imageOnlyToggle').isChecked());
  assert(await page.locator('#gallery .card-details').first().isHidden());
  const p1=await page.evaluate(()=>scrollY);await page.locator('#slideshowSpeed').selectOption('80');await page.waitForTimeout(700);const p2=await page.evaluate(()=>scrollY);assert(p2-p1>40);
  await page.locator('#slideshowToggle').click();const stopped=await page.evaluate(()=>scrollY);await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>scrollY),stopped);
  await checkFixedOpener(page);
  // Large cards still scroll without changing their size.
  await page.locator('#sizeRange').evaluate(el=>{el.value='1180';el.dispatchEvent(new Event('input',{bubbles:true}))});
  await page.locator('#slideshowToggle').click();await page.waitForTimeout(400);assert.equal(await page.locator('#sizeRange').inputValue(),'1180');await page.keyboard.press('Escape');assert.equal(await page.locator('#slideshowToggle').getAttribute('aria-pressed'),'false');
  // The rotated portrait shell is the scroll target, rather than the document.
  if(viewport.width<560){
   await page.evaluate(()=>{document.body.classList.add('landscape-view');document.querySelector('.app-shell').scrollTop=0});
   await page.locator('#slideshowToggle').click();await page.waitForTimeout(600);assert(await page.locator('.app-shell').evaluate(el=>el.scrollTop)>20);
   assert.equal(await page.locator('#toolbar #slideshowControls').count(),1);
   await checkLoop(page,true);
   await checkFixedOpener(page,true);
   await page.evaluate(()=>document.body.classList.remove('landscape-view'));
  }
  // Changing the filter to no results stops playback.
  await page.locator('#slideshowToggle').click();await page.locator('#searchInput').fill('missing');await page.waitForTimeout(100);assert.equal(await page.locator('#slideshowToggle').getAttribute('aria-pressed'),'false');assert.equal(await page.locator('#slideshowStatus').innerText(),'表示対象がありません');
  await page.locator('#searchInput').fill('even');
  await page.locator('#slideshowToggle').click();await checkLoop(page);
  if(viewport.width===1280){
   await page.evaluate(()=>document.body.classList.add('landscape-view'));
   await checkFixedOpener(page);
   await page.evaluate(()=>document.body.classList.remove('landscape-view'));
   await page.emulateMedia({reducedMotion:'reduce'});
   await page.locator('#slideshowToggle').click();await checkLoop(page);
   await page.emulateMedia({reducedMotion:'no-preference'});
   // All images fitting on screen should not cause repeated rewinds or stop playback.
   await page.addStyleTag({content:'#gallery .viewer-card { display:none } #gallery .viewer-card:first-child {display:block; height:1px; overflow:hidden}'});
   await page.evaluate(()=>scrollTo(0,0));
   await page.locator('#slideshowToggle').click();await page.waitForTimeout(600);
   assert.equal(await page.evaluate(()=>document.scrollingElement.scrollHeight-document.scrollingElement.clientHeight),0);
   assert.equal(await page.evaluate(()=>scrollY),0);
   assert.equal(await page.locator('#slideshowToggle').getAttribute('aria-pressed'),'true');
   await page.keyboard.press('Escape');
  }
  assert.deepEqual(errors,[]); console.log('PASS modern image-only toggle, aspect ratio, include/exclude filters, slideshow speed, stop, large cards, empty, looping, fixed menu opener'+(viewport.width<560?', rotated shell':'')+' '+viewport.width);await page.close();
 }
 // Run the real legacy viewer with a deterministic read-only Firestore response.
 const legacy=await browser.newPage({viewport:{width:390,height:844}});
 await legacy.route('http://127.0.0.1:8000/', route=>{
  const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8')
   .replace(/<script type="module">[\s\S]*?<\/script>/, '')
   .replace('script nomodule src="legacy-viewer.js"','script src="legacy-viewer.js"');
  return route.fulfill({contentType:'text/html',body:html});
 });
 await legacy.route('https://firestore.googleapis.com/**',route=>route.fulfill({json:{documents:[{name:'materials/tool-enneagram',fields:{type:{stringValue:'app'}}},...Array.from({length:30},(_,i)=>({name:'materials/'+i,fields:{title:{stringValue:'Image '+i},tags:{arrayValue:{values:[{stringValue:i%2?'odd':'even'}]}},imageUrl:{stringValue:'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%27640%27%20height=%27360%27%3E%3C/svg%3E'}}}))]}}));
 await legacy.goto('http://127.0.0.1:8000/');
 await legacy.waitForFunction(()=>document.querySelectorAll('#gallery .viewer-card').length===30);
 await legacy.locator('#searchInput').fill('odd');assert.equal(await legacy.locator('#gallery .viewer-card').count(),15);
 await checkImageOnlyView(legacy,'odd',15);
 await legacy.locator('#slideshowToggle').click();await legacy.waitForTimeout(600);assert(await legacy.evaluate(()=>scrollY)>10);
 await checkLoop(legacy);
 await legacy.keyboard.press('Escape');assert.equal(await legacy.locator('#slideshowToggle').getAttribute('aria-pressed'),'false');
 console.log('PASS legacy image-only toggle, aspect ratio, include/exclude filters, looping and stop');await legacy.close();
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
