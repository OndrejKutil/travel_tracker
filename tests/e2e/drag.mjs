import assert from 'node:assert';
import { launch, outside } from './_browser.mjs';
const B=process.env.BASE;
(async()=>{const b=await launch();let bad=[];
const open=async o=>{const c=await b.newContext(o),p=await c.newPage();p.setDefaultTimeout(process.env.CI ? 40000 : 8000);p.on('pageerror',e=>bad.push(e.stack));p.on('console',m=>m.type()==='error'&&!outside(m)&&bad.push(m.text()));await p.goto(B+'#signin');await p.fill('#email','a@b.c');await p.fill('#pass','demo');await p.click('form .btn');await p.waitForSelector('#head nav a[aria-current]');await p.waitForTimeout(800);await p.evaluate(()=>{travel.go(('/edit/'+travel.trips.find(t=>t.name=='Soča valley').id))});await p.waitForSelector('.grip');await p.waitForTimeout(400);return p};
const ord=p=>p.evaluate(()=>travel.draft.stops.map(s=>s.city)),rows=p=>p.$$eval('.stop-head b',x=>x.map(y=>y.textContent)),ok=m=>console.log('ok ',m);
const mid=async(p,s,n)=>{const r=await p.locator(s).nth(n).boundingBox();return[r.x+r.width/2,r.y+r.height/2,r.height]};
const p=await open({viewport:{width:1280,height:1000}});const o=await ord(p);console.log(o);
let [x,y]=await mid(p,'.grip',0),[,y3]=await mid(p,'.grip',2);await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y+20,{steps:4});await p.mouse.move(x+5,y3+4,{steps:10});await p.waitForTimeout(300);await p.screenshot({path:'shots/drag.png'});await p.mouse.up();await p.waitForTimeout(400);
let e=[o[1],o[2],o[0],...o.slice(3)];assert.deepEqual(await ord(p),e);assert.deepEqual(await rows(p),e);ok('handle: first to third');
[x,y]=await mid(p,'.stop-head',o.length-1);await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y-1000,{steps:15});await p.waitForTimeout(200);await p.mouse.up();await p.waitForTimeout(400);e=[e.at(-1),...e.slice(0,-1)];
// going far above the window scrolls and clamps to first
assert.deepEqual(await ord(p),e);assert.equal(await p.locator('.stop-head[aria-expanded=true]').count(),0);ok('row: last to first, letting go does not open it');
await p.click('.stop-head >> nth=1');assert.equal(await p.locator('.stop').count(),1);ok('a plain click still opens');
await p.evaluate(()=>scrollTo(0,0));[x,y]=await mid(p,'.grip',1);await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y+80,{steps:8});await p.waitForTimeout(150);await p.keyboard.press('Escape');await p.waitForTimeout(300);await p.mouse.up();assert.deepEqual(await ord(p),e);assert.equal(await p.locator('.stop').count(),1);ok('Escape puts it back, details open again');
[x,y]=await mid(p,'.grip',1);await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y-90,{steps:8});await p.mouse.up();await p.waitForTimeout(400);e=[e[1],e[0],...e.slice(2)];assert.deepEqual(await ord(p),e);ok('an opened place can be dragged');
await p.click('form .actions .btn');await p.waitForSelector('.route');assert.deepEqual(await p.evaluate(()=>travel.trips.find(t=>t.name=='Soča valley').stops.map(s=>s.city)),e);ok('order saved');
const m=await open({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),cdp=await m.context().newCDPSession(m),T=(t,a,b2)=>cdp.send('Input.dispatchTouchEvent',{type:t,touchPoints:t==='touchEnd'?[]:[{x:a,y:b2}]}),mo=await ord(m);
let [a,q]=await mid(m,'.grip',0),[,q2]=await mid(m,'.grip',1);await T('touchStart',a,q);for(let i=1;i<=10;i++){await T('touchMove',a,q+(q2-q+6)*i/10);await m.waitForTimeout(20)}await m.waitForTimeout(250);await m.screenshot({path:'shots/drag-m.png'});await T('touchEnd');await m.waitForTimeout(400);assert.deepEqual(await ord(m),[mo[1],mo[0],...mo.slice(2)]);ok('touch: handle drags');
const s0=await m.evaluate(()=>scrollY);[a,q]=await mid(m,'.stop-head',2);await T('touchStart',a,q);for(let i=1;i<=10;i++){await T('touchMove',a,q-15*i);await m.waitForTimeout(20)}await T('touchEnd');await m.waitForTimeout(300);assert((await m.evaluate(()=>scrollY))>s0);assert.deepEqual(await ord(m),[mo[1],mo[0],...mo.slice(2)]);ok('touch: the row still scrolls the page');
assert.equal(await m.evaluate(()=>document.documentElement.scrollWidth),390);console.log(bad.length?bad:'ALL PASSED');await b.close()})().catch(e=>{console.error(e);process.exit(1)})
