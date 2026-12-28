// every screen, laptop and phone: target size, contrast, names, overflow
import { launch } from './_browser.mjs';
const O='shots/ui-';
const audit=()=>{const out=[],vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>1&&r.height>1&&s.visibility!=='hidden'&&e.checkVisibility()};
 const rgb=c=>{const m=c.match(/[\d.]+/g).map(Number);return m.length<4?[...m,1]:m},lum=c=>{const f=c.slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*f[0]+.7152*f[1]+.0722*f[2]};
 const bg=e=>{for(;e;e=e.parentElement){const c=rgb(getComputedStyle(e).backgroundColor);if(c[3]>.9)return c}return[31,39,50,1]};
 const nm=e=>(e.getAttribute('aria-label')||e.textContent||e.placeholder||e.id||e.className).toString().trim().slice(0,30);
 for(const e of document.querySelectorAll('button,a[href],input,textarea')){if(!vis(e)||e.closest('.maplibregl-control-container'))continue;const a=getComputedStyle(e,'::after');if(a.position==='absolute'&&a.inset==='0px')continue;const r=e.getBoundingClientRect();if(r.height<44||r.width<36)out.push(`small ${Math.round(r.width)}x${Math.round(r.height)} ${nm(e)}`);
  if(!(e.getAttribute('aria-label')||e.textContent.trim()||e.labels?.length))out.push('no name '+e.outerHTML.slice(0,80))}
 for(const e of document.querySelectorAll('body *')){if(!vis(e)||e.closest('#map')||e.disabled||![...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()))continue;const s=getComputedStyle(e),a=lum(rgb(s.color)),b=lum(bg(e)),k=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);if(k<4.5)out.push(`contrast ${k.toFixed(1)} ${nm(e)}`)}
 if(document.documentElement.scrollWidth>innerWidth)out.push('TOO WIDE');const hs=[...document.querySelectorAll('h1,h2,h3')].filter(vis).map(h=>+h.tagName[1]);if(hs.filter(x=>x===1).length!==1)out.push('h1 count');hs.reduce((a,b)=>{if(b>a+1)out.push(`heading jump ${a}>${b}`);return b},1);
 return [...new Set(out)]};
(async()=>{const b=await launch();
await Promise.all([['d',{viewport:{width:1280,height:850}}],['m',{viewport:{width:390,height:844},hasTouch:true,isMobile:true}]].map(async([n,o])=>{const p=await(await b.newContext(o)).newPage();p.setDefaultTimeout(process.env.CI ? 40000 : 8000);p.on('pageerror',e=>console.log(e.message));
 const snap=async s=>{await p.waitForTimeout(1300);const r=await p.evaluate(audit);console.log(n,s,r.length?r.join(' | '):'ok');await p.screenshot({path:O+n+'-'+s+'.png',fullPage:n==='m'})},h=x=>p.evaluate(x=>{travel.go('/'+x)},x);
 await p.goto(process.env.BASE+'/signin');await snap('signin');await p.fill('#email','a@b.c');await p.fill('#pass','demo');await p.click('form .btn');await p.waitForSelector('#head nav a[aria-current]');await snap('home');
 for(const x of ['trip/20','trip/130/all','trip/130/day/2027-04-18','trip/130/day/2027-04-21','trip/130/bookings','trip/130/lists','trip/130/lists/packing','trip/130/lists/mine','trip/12/diary','trip/8/diary','trip/130/stay/2','trip/130/transport/1','trips','places','ideas','country/SI','profile','new','new-idea','new-day'])  {await h(x);await snap(x.replace(/\//g,'-'))}
 await p.evaluate(()=>{travel.go(('/trip/'+travel.trips.find(t=>t.name=='Soča valley').id))});await snap('trip');await p.click('text=Edit trip');await p.click('.stop-head >> nth=2');await p.waitForTimeout(400);await snap('edit');await p.click('form > fieldset > .when .pick, .when .pick >> nth=-1');await snap('cal');await p.keyboard.press('Escape');await h('trips');await h('trip/130/day/2027-04-18');await p.click('.plan .head >> nth=0');await p.click('text=Add to this day');await snap('plan-open');await h('trip/130/bookings');await p.click('.ticket-head >> nth=0');await snap('ticket-open');
 await h('profile');await p.click('.setting:has(b:text-is("Password")) button');await p.click('text=Delete account');await snap('profile-open');
 await p.click('text=Sign out');await snap('landing');await p.click('#head a:text-is("Sign in")');await p.click('text=Forgot your password?');await snap('forgot');
 await p.goto(process.env.BASE+'/oauth/consent?authorization_id=none');await snap('consent-signin');
}));await b.close()})()
