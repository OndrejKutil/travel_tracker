// What the three planner tests share.
import assert from 'node:assert';
import { launch, outside } from './_browser.mjs';
const B=process.env.BASE;
export const b=await launch();export const bad=[];const calls=[];

export const open=async(o,h)=>{const p=await(await b.newContext(o)).newPage();p.setDefaultTimeout(process.env.CI ? 40000 : 8000);p.on('pageerror',e=>bad.push(e.stack));p.on('console',m=>m.type()==='error'&&!outside(m)&&!/400/.test(m.text())&&bad.push(m.text()));p.on('request',r=>/rpc\/travel_plan_/.test(r.url())&&calls.push([r.url().split('travel_plan_')[1],r.postDataJSON()]));await p.goto(B+'#signin');await p.fill('#email','a@b.c');await p.fill('#pass','demo');await p.click('form .btn');await p.waitForSelector('#head nav a[aria-current]');await p.waitForTimeout(600);await go(p,h);return p};
export const go=async(p,h)=>{await p.evaluate(h=>{travel.go('/'+h)},h);await p.waitForTimeout(500)};
export const ok=m=>console.log('ok ',m),plan=async(p)=>{const r=await p.request.post(process.env.API+'/rest/v1/rpc/travel_plans',{data:{},headers:{Authorization:'Bearer test'}});return (await r.json()).find(x=>x.trip===130)};
export const names=p=>p.$$eval('.plan .words b',x=>x.map(y=>y.textContent));
const mid=async(p,s)=>{const r=await p.locator(s).first().boundingBox();return[r.x+r.width/2,r.y+r.height/2]};
export const drag=async(p,a,to,dy=0)=>{await p.locator(a).first().scrollIntoViewIfNeeded();const[x,y]=await mid(p,a),[u,v]=await mid(p,to);await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+8,y+8,{steps:3});await p.mouse.move(u,v+dy,{steps:12});await p.waitForTimeout(150);await p.mouse.up();await p.waitForTimeout(300)};
export const done=async which=>{await b.close();console.log(which,bad.length?['ERRORS',...new Set(bad)].slice(0,6):'ALL PASSED');if(bad.length)process.exit(1)};
// The database orders rows by day, so the one added last is the one with the highest id.
export const newest=list=>list.reduce((a,x)=>x.id>a.id?x:a);
