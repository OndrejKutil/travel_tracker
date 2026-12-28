// How every test starts Chrome. CHROME_PATH points elsewhere when it is not installed the usual way.
import { chromium } from 'playwright-core';

export const launch = async (more = {}) => {
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    headless: true,
    // On Windows the graphics card draws the map: without it Chrome keeps every core busy.
    args: [...(process.platform === 'win32' ? ['--use-angle=d3d11'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--ignore-gpu-blocklist'],
    ...more,
  });
  // The service worker would answer in place of what a test puts between the page and the network.
  const context = browser.newContext.bind(browser);
  browser.newContext = o => context({ serviceWorkers: 'block', ...o });
  browser.newPage = async o => (await browser.newContext(o)).newPage();
  return browser;
};

export const signIn = async (p, email = 'a@b.c', password = 'demo') => {
  await p.waitForSelector('#head');
  if (!(await p.isVisible('#email'))) await p.evaluate(() => { travel.go('/signin'); });
  await p.fill('#email', email);
  await p.fill('#pass', password);
  await p.click('form .btn');
  await p.waitForSelector('#head nav a[aria-current]');
};

// A map tile or font host on the internet that did not answer: not the page's fault. Our own servers are local,
// so anything wrong with those still counts. The browser reports it itself, or the map does, naming the address.
export const outside = m => {
  const named = /AJAXError: Failed to fetch \(0\): (\S+)/.exec(m.text());
  if (!named && !/net::ERR_/.test(m.text())) return false;
  return !/\/\/(localhost|127\.0\.0\.1)[:/]/.test(named ? named[1] : m.location().url);
};
