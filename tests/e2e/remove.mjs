import assert from 'node:assert';
import { launch } from './_browser.mjs';

(async()=>{const b=await launch();const p=await(await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true})).newPage();p.setDefaultTimeout(process.env.CI ? 40000 : 8000);const bad=[];p.on('pageerror',e=>bad.push(e.message));
await p.goto(process.env.BASE+'/signin');await p.fill('#email','a@b.c');await p.fill('#pass','demo');await p.click('form .btn');await p.waitForSelector('#head nav a[aria-current]');await p.waitForTimeout(800);await p.evaluate(()=>{travel.go(('/edit/'+travel.trips.find(t=>t.name=='Soča valley').id))});await p.waitForSelector('.grip');
const ord=()=>p.evaluate(()=>travel.draft.stops.map(s=>s.city)),o=await ord();
await p.click('.stop-head >> nth=1');const r=p.locator('text=Remove Lake Bled');assert.equal(await r.evaluate(e=>getComputedStyle(e).color),'rgb(240, 168, 160)');await r.scrollIntoViewIfNeeded();await p.screenshot({path:'shots/rm1.png'});
await r.click();assert.equal((await ord()).length,o.length-1);await p.waitForTimeout(300);await p.screenshot({path:'shots/rm2.png'});await p.click('#toast button');assert.deepEqual(await ord(),o);console.log('ok remove is red, undo puts it back in place');
const v=await p.locator('form .actions .btn').boundingBox();assert(v.y+v.height<=844);console.log('ok save always in view');
await p.click('text="Cancel"');assert.equal(await p.locator('text=Discard changes').count(),1);assert((await p.evaluate(()=>location.pathname)).startsWith('/edit'));await p.click('text=Discard changes');await p.waitForSelector('.route');console.log('ok cancel asks once when there are changes');
await p.click('text=Edit trip');await p.waitForSelector('.grip');await p.click('text="Cancel"');await p.waitForSelector('.route');console.log('ok cancel leaves at once without changes');console.log(bad.length?bad:'ALL PASSED');await b.close()})().catch(e=>{console.error(e);process.exit(1)})
