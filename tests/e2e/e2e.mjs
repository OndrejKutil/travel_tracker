import assert from 'node:assert';
import { launch, outside } from './_browser.mjs';
const B=process.env.BASE;
(async()=>{const b=await launch();
 const c=await b.newContext({viewport:{width:1280,height:900}}),p=await c.newPage(),bad=[];let calls=[],down=false;p.setDefaultTimeout(process.env.CI ? 40000 : 8000);
 p.on('pageerror',e=>bad.push(e.stack));p.on('console',m=>{if(m.type()==='error'&&!down&&!outside(m))bad.push(m.text())});
 await p.route(/localhost:\d+\/rest/,r=>{if(down)return r.abort();calls.push([r.request().url().split('/').pop(),r.request().postDataJSON()]);return r.continue()});
 const ok=m=>console.log('ok ',m),h=x=>p.evaluate(x=>{travel.go('/'+x)},x),h1=()=>p.textContent('h1'),last=f=>calls.filter(x=>x[0]===f).at(-1)?.[1],day=k=>p.click(`.cal:popover-open [data-key="${k}"]`);
 const add=async(q,sel)=>{await p.fill('#place',q);const o=p.locator('#place-results [role=option]',{hasText:sel}).first();await o.waitFor();await p.waitForTimeout(100);await o.click()};
 await p.clock.install({time:'2026-12-10T10:00:00Z'}); // the calendar opens on this month; the clock runs on, the map needs it
 await p.goto(B+'/signin');assert.equal(await h1(),'Your travels');await p.fill('#email','a@b.c');await p.fill('#pass','nope');await p.click('form .btn');await p.waitForSelector('text=Wrong email or password.');bad.splice(bad.findIndex(m=>/400/.test(m)),1); // the browser logs the refused password
 await p.fill('#pass','demo');await p.click('form .btn');await p.waitForSelector('h1:has-text("16 countries")');ok('sign in, heading counts only cities as cities');
 await p.click('main .pill');await p.click('.menu:popover-open >> text="2025"');assert.match(await h1(),/in 2025$/);await p.click('main .pill');await p.click('.menu:popover-open >> text="All years"');ok('year filter');
 // new trip
 await p.click('text=Add a trip');await p.click('form .btn');await p.waitForSelector('text=Add a place, or give it a name.');
 await add('soča','River');await add('sněžka','Śnieżka');
 await p.waitForFunction(()=>travel.draft.stops[1].elevation===1603,null,{timeout:9000});ok('Soča river and Sněžka with its height');
 assert.equal(await p.getAttribute('#name','placeholder'),'Slovenia and Czechia');
 await p.click('form > fieldset > .when .pick');const cur=await p.locator('.cal:popover-open .title').first().textContent();assert.equal(cur,'November 2026');
 await day('2026-11-20');await day('2026-11-11');assert.deepEqual(await p.evaluate(()=>[travel.draft.start,travel.draft.end]),['2026-11-11','2026-11-20']);ok('calendar: a stretch, picked backwards');
 await p.click('form > fieldset > .when .pick');await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter');await p.keyboard.press('PageDown');await p.keyboard.press('Enter');
 assert.deepEqual(await p.evaluate(()=>[travel.draft.start,travel.draft.end]),['2026-11-19','2026-12-01']);ok('calendar: keyboard');
 await p.click('form > fieldset > .when .pick');await p.click('.cal:popover-open >> text="Year"');assert.deepEqual(await p.evaluate(()=>[travel.draft.start,travel.draft.end]),['2026',null]);
 await p.click('.cal:popover-open >> text="Month"');await day('2026-08');await day('2026-08');assert.equal(await p.textContent('form > fieldset > .when .pick span'),'August 2026');ok('calendar: a whole month, a whole year');
 await p.click('.stop-head >> nth=1');await p.click('.stop .pick');await p.waitForSelector('.cal:popover-open .within');await day('2026-08-05');await day('2026-08-05');assert.equal(await p.locator('.stop >> text=Poland').count(),1);await p.click('.stop >> text="On foot"');await p.click('.stop >> text="Favourite"');await p.fill('#stopnote','<b>Fog</b>');
 await p.fill('#people','Jana');await p.keyboard.press('Enter');await p.click('.chips >> text="Eva"');await p.focus('.grip >> nth=1');await p.keyboard.press('ArrowUp');assert.equal(await p.evaluate(()=>[...document.querySelectorAll('.grip')].indexOf(document.activeElement)),0);await p.click('form .actions .btn');await p.waitForSelector('.route');
 let s=last('travel_save_trip').p;assert.equal(s.stops[0].city,'Śnieżka / Sněžka');assert.equal(s.stops[0].country,'CZ');assert.deepEqual([s.stops[0].kind,s.stops[0].elevation,s.stops[0].arrived_by,s.stops[0].favourite,s.stops[0].arrived,s.stops[0].notes],['peak',1603,'foot',true,'2026-08-05','<b>Fog</b>']);assert.equal(s.stops[1].kind,'nature');assert.deepEqual(s.people,['Jana','Eva']);assert(!('osm' in s.stops[0]));
 const t=await p.textContent('#main');for(const x of ['Czechia and Slovenia','With','Jana, Eva','Highest point','1,603 m','Farthest from home','<b>Fog</b>'])assert(t.includes(x),x);assert.equal(await p.locator('.route b').count(),0);ok('saved with every new field, shown on the trip');
 // editing an older trip keeps ids
 const id=await p.evaluate(()=>travel.trips.find(t=>t.name==='Japan').id);await h('edit/'+id);await p.waitForSelector('.stop-head');await p.fill('#notes','x');await p.click('form .actions .btn');await p.waitForSelector('.route');s=last('travel_save_trip');assert(s.p.stops.every(x=>x.id));assert.equal(s.p_id,id);ok('editing an older trip');
 // map card
 await h('');await p.waitForSelector('h1:has-text("countries")');await p.fill('#find','triglav');await p.waitForSelector('#find-results >> text=Bohinj');await p.keyboard.press('Enter');await p.waitForSelector('#card >> text=2,864 m');
 await p.click('#card >> text="Add to a trip"');await p.click('.menu:popover-open >> text="New trip"');await p.waitForSelector('.stop-head >> text=Triglav');ok('find on the map, add to a new trip');
 await p.waitForFunction(()=>!travel.map.isMoving()&&travel.map.getZoom()>8);const box=await p.locator('#map').boundingBox();await p.waitForTimeout(1500);
 const spot=await p.evaluate(()=>{const f=travel.map.queryRenderedFeatures({layers:['peak-name']}).map(f=>({n:f.properties.name,...travel.map.project(f.geometry.coordinates)})).find(q=>q.x>80&&q.x<500&&q.y>150&&q.y<700&&!/^Triglav$/.test(q.n));return f});
 await p.mouse.click(box.x+spot.x,box.y+spot.y+4);await p.waitForSelector('#card h3');await p.click('#card >> text="Add to this trip"');assert.equal(await p.locator('.stop-head').count(),2);assert.equal(await p.evaluate(()=>travel.draft.stops[1].country!==null&&travel.draft.stops[1].kind),'peak');ok('click a peak on the map to add it: '+spot.n);
 await h('trips');await p.waitForSelector('text=Your changes were not saved');ok('warns about unsaved changes');
 // home
 await h('profile');await p.click('.setting button:has-text("Move")');await p.fill('#find','olomouc');await p.waitForSelector('#find-results [role=option]');await p.keyboard.press('Enter');await p.click('#card >> text="This is my home"');await p.waitForSelector('text=Home is Olomouc');assert.equal(last('travel_set_home').p.name,'Olomouc');await p.click('#toast button');await p.waitForSelector('text=Home is Brno');if(await p.evaluate(()=>document.body.classList.contains('full')))await p.keyboard.press('Escape');ok('home, with undo');
 // places, old links
 for(const [x,w] of [['countries','Slovenia'],['places/peak','2,864 m'],['places/favourites','Triglav'],['country/SI','Trips']]){await h(x);await p.waitForSelector(`#main >> text=${w} >> nth=0`)}ok('places pages and old links');
 // idea
 await h('new-idea');await p.waitForSelector('#timing');await add('matterhorn','Peak');await p.fill('#timing','Summer');await p.click('form .actions .btn');await p.waitForSelector('text=Plan this trip');assert.equal(last('travel_save_trip').p.idea,true);
 await p.click('text=Edit idea');await p.click('text=Delete idea');await p.waitForSelector('#toast >> text=Deleted');await p.click('#toast button');await p.waitForSelector('text=Plan this trip');ok('idea, delete and undo');
 // failures
 down=true;await p.route(/openfreemap|amazonaws/,r=>r.abort());await p.reload();await p.waitForSelector('text=your copy from');await p.waitForTimeout(1500);assert(await p.evaluate(()=>travel.map.queryRenderedFeatures({layers:['countries']}).length>5));await p.screenshot({path:'shots/down.png'});ok('database and map service down: saved copy and country map still show');
 await h('profile');await p.click('text=Sign out');assert.equal(await h1(),"Every trip on one map");assert.equal(await p.evaluate(()=>localStorage.length&&JSON.stringify(localStorage).includes('Triglav')),false);ok('sign out removes the copy');
 await b.close();if(bad.length){console.log('ERRORS',[...new Set(bad)].slice(0,8));process.exit(1)}console.log('ALL PASSED')})().catch(e=>{console.log('FAIL',e.message.slice(0,700),e.stack.split('\n').filter(l=>l.includes('e2e.js'))[0]);process.exit(1)})
