// The pictures of the landing page (a made-up trip), the share picture and the app icons:
// node run.mjs _shots, after a build. Then build again.
import { readFileSync, writeFileSync } from 'node:fs';
import { launch, signIn } from './_browser.mjs';

const out = new URL('../../frontend/public/', import.meta.url);
const b = await launch();
const B = process.env.BASE;

for (const day of [18, 19, 20]) {
  const p = await b.newPage({ viewport: { width: 1360, height: 744 }, deviceScaleFactor: 2 });
  await p.goto(`${B}#signin`);
  await signIn(p);
  await p.evaluate(d => { location.hash = `trip/130/day/2027-04-${d}`; }, day);
  await p.addStyleTag({ content: '#tools, #legend, .maplibregl-ctrl-attrib { display: none !important; }' });
  await p.waitForTimeout(9000);   // map tiles
  const png = (await p.locator('#map').screenshot()).toString('base64');
  const webp = await p.evaluate(async png => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: 1188, height: 1080 });
    const h = (img.width * 1080) / 1188;
    c.getContext('2d').drawImage(img, 0, (img.height - h) / 2, img.width, h, 0, 0, 1188, 1080);
    return c.toDataURL('image/webp', 0.8).split(',')[1];
  }, png);
  writeFileSync(new URL(`landing/day${day}.webp`, out), Buffer.from(webp, 'base64'));
  await p.close();
}

// What a link to the page looks like in a chat: the top of the landing page without its form.
{
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
  await p.goto(B);
  await p.addStyleTag({ content: `:root { scrollbar-gutter: auto; } .bare { --side: 72px !important; } .bare #head { top: 24px; }
    #head .in, .ask form, .ask .btn { display: none !important; } .hero { height: 630px !important; } .hero canvas { mask: none; }
    .home { font-size: 1.75rem !important; } .home .mark { width: 40px; height: 40px; } .ask { top: 54%; } .ask h1 { font-size: 5.5rem; }` });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: new URL('share.png', out).pathname.replace(/^\/(\w:)/, '$1') });
  await p.close();
}

// Phones round the corners of an icon themselves, so these are square.
const svg = readFileSync(new URL('icon.svg', out), 'utf8').replace(/ rx="[^"]*"/, '');
for (const size of [180, 192, 512]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<style>body { margin: 0 } svg { display: block; width: 100vw }</style>${svg}`);
  await p.screenshot({ path: new URL(`icon-${size}.png`, out).pathname.replace(/^\/(\w:)/, '$1') });
  await p.close();
}
await b.close();
