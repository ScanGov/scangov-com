// Take the landing page's product screenshots from a local my.scangov.com.
//
//   1. In my.scangov.com: npm start (serves http://localhost:3333 and seeds
//      the accounts; the site must be in SITELIST in its scripts/seed-db.js)
//   2. Here: node scripts/capture-screenshots.mjs [domain]
//
// Writes a light and a dark image, for desktop and phone, of each page to
// public/assets/img/home/, and the matching grades, scores and scan date to
// _data/productShots.json, so the captions and alt text always agree with the
// images. The app's data is shown as is; only the test organization's name is
// hidden.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const domain = process.argv[2] || 'ca.gov';
const base = process.env.APP_URL || 'http://localhost:3333';
const slug = domain.replaceAll('.', '-');
const outDir = new URL('../public/assets/img/home/', import.meta.url).pathname;

// `phoneEnd` and `desktopEnd`: crop just below the nth match of a selector, so
// no card or row is cut in half. The dashboard shows its first two rows and the
// scorecard its first, which keeps both images short.
const card = '.sg-grade-card';
const pages = {
  dashboard: { path: `/profile/${slug}/overview`, desktopEnd: [card, 5], phoneEnd: [card, 2] },
  pulse: { path: `/profile/${slug}/pulse`, desktopEnd: ['main details', 0], phoneEnd: ['main details', 0] },
  tasklist: { path: `/profile/${slug}/tasklist`, desktopEnd: ['main tbody tr', 7], phoneEnd: ['main tbody tr', 2] },
  scorecard: { path: `/public/keySEED-ORG/${slug}/report`, desktopEnd: [card, 2], phoneEnd: [card, 1] },
};
const sizes = {
  desktop: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
};

const data = { domain, shots: {} };

async function capture(browser, mode, size) {
  const context = await browser.newContext({ colorScheme: mode, viewport: sizes[size], deviceScaleFactor: 2, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(base);
  await page.fill('#email', 'admin@example.com');
  await page.fill('#pass', 'welcome');
  await Promise.all([page.waitForNavigation(), page.click('button[type=submit]')]);

  for (const [name, spec] of Object.entries(pages)) {
    const response = await page.goto(base + spec.path, { waitUntil: 'networkidle' });
    if (!response.ok() || !page.url().endsWith(spec.path)) throw new Error(`${spec.path} did not open (${page.url()})`);
    const theme = await page.evaluate(() => document.documentElement.dataset.bsTheme);
    if (theme !== mode) throw new Error(`${name}: asked for ${mode}, the app shows ${theme}`);
    // The scan banner loads after the page, and half-finished numbers would be wrong.
    const { scanning } = await (await page.request.get(`${base}/api/${slug}/scanstatus`)).json();
    if (scanning) throw new Error(`${domain} is being scanned now. Try again when the scan ends.`);
    await page.addStyleTag({ content: '.navbar-org { display: none !important; }' });
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(0, 0);

    const [selector, index] = size === 'phone' ? spec.phoneEnd : spec.desktopEnd;
    const clip = await page.evaluate(({ selector, index, phone, toMenuItem }) => {
      const gap = selector.endsWith('tr') ? 0 : 12;
      const box = (el) => el.getBoundingClientRect();
      const top = phone ? Math.floor(box(document.querySelector('main h1')).top + scrollY - 16) : 0;
      const ends = [...document.querySelectorAll(selector)];
      if (!ends[index]) throw new Error(`No match ${index} for ${selector}`);
      let bottom = box(ends[index]).bottom + gap;
      // Pulse is shorter than the side menu: end between two menu items.
      if (toMenuItem && !phone) {
        const items = [...document.querySelectorAll('main a')].map(box).filter((r) => r.width && r.right < 240);
        bottom = Math.min(...items.map((r) => r.bottom).filter((b) => b >= bottom)) + 1;
      }
      return { x: 0, y: top, width: innerWidth, height: Math.ceil(bottom + scrollY) - top };
    }, { selector, index, phone: size === 'phone', toMenuItem: name === 'pulse' });

    const png = await page.screenshot({ clip, fullPage: true });
    await sharp(png).webp({ quality: 82 }).toFile(`${outDir}${name}-${mode}-${size}.webp`);
    data.shots[name] ??= {};
    const seen = data.shots[name][size];
    if (seen && seen.height !== clip.height) throw new Error(`${name} ${size}: light and dark are different heights`);
    data.shots[name][size] = { width: clip.width, height: clip.height };

    if (mode === 'light' && size === 'desktop') await readFacts(page, name);
  }
  await context.close();
}

// The numbers the captions and alt text use, read from the page in the image.
async function readFacts(page, name) {
  if (name === 'dashboard') {
    data.grades = await page.$$eval('.sg-grade-card', (cards) => Object.fromEntries(cards.map((c) => [
      c.querySelector('.sg-grade-card__header span').textContent.trim().toLowerCase().replaceAll(' ', '_'),
      c.querySelector('.sg-grade-card__value').textContent.trim(),
    ])));
  }
  if (name === 'pulse') {
    const rows = await page.$$eval('.sg-chart-table tr', (trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.trim())));
    const [head, ...body] = rows;
    const point = (row) => Object.fromEntries(head.map((h, i) => [h.toLowerCase(), i ? parseInt(row[i], 10) : longDate(row[i])]));
    data.latest = point(body[0]);
    data.first = point(body.at(-1));
  }
  if (name === 'tasklist') {
    data.tasks = await page.$$eval('main tbody tr', (trs) => trs.slice(0, 3).map((tr) => ({
      pages: Number(tr.children[0].textContent.trim()),
      issue: tr.children[1].innerText.trim().split('\n')[0].trim(),
    })));
  }
  if (name === 'scorecard') {
    const text = await page.innerText('main');
    data.scanned = longDate(text.match(/Last scan: (\S+)/)[1]);
    data.pages = Number(text.match(/Pages: (\d+)/)[1]);
  }
}

function longDate(short) {
  const [m, d, y] = short.split('/').map(Number);
  return new Date(2000 + y, m - 1, d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
try {
  for (const size of Object.keys(sizes)) {
    await Promise.all(['light', 'dark'].map((mode) => capture(browser, mode, size)));
  }
  writeFileSync(new URL('../_data/productShots.json', import.meta.url), `${JSON.stringify(data, null, 2)}\n`);
  console.log(`Captured ${domain}, scanned ${data.scanned}`);
} finally {
  await browser.close();
}
