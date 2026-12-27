// The pictures on the landing page, from the made-up trips: node run.mjs _shots, after a build. Then build again.
import { mkdirSync, writeFileSync } from 'node:fs';
import { launch, signIn } from './_browser.mjs';

const out = new URL('../../frontend/public/landing/', import.meta.url);
mkdirSync(out, { recursive: true });
const b = await launch();
for (const [end, viewport] of [['', { width: 1160, height: 680 }], ['-phone', { width: 390, height: 620 }]]) {
  const p = await (await b.newContext({ viewport, deviceScaleFactor: 2, hasTouch: !!end, isMobile: !!end })).newPage();
  await p.goto(`${process.env.BASE}#signin`);
  await signIn(p);
  await p.addStyleTag({ content: ':root { scrollbar-gutter: auto; }' });
  for (const [name, hash] of [['map', ''], ['plan', 'trip/130/day/2027-04-18']]) {
    await p.evaluate(h => { location.hash = h; scrollTo(0, 0); }, hash);
    await p.waitForTimeout(6000);   // map tiles
    const png = (await p.screenshot()).toString('base64');
    const webp = await p.evaluate(async png => {
      const img = new Image();
      img.src = `data:image/png;base64,${png}`;
      await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
      c.getContext('2d').drawImage(img, 0, 0);
      return c.toDataURL('image/webp', 0.86).split(',')[1];
    }, png);
    writeFileSync(new URL(`${name}${end}.webp`, out), Buffer.from(webp, 'base64'));
    await p.screenshot({ path: `shots/landing-src-${name}${end}.png` });
  }
}
await b.close();
