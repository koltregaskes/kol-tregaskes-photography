// Prove the responsive gallery in a browser, using test patterns generated here.
// No photograph is opened. All files live in a temporary folder that is removed afterwards.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { GALLERY_SIZES, renderGallery } from './gallery-markup.mjs';
import { prepareImage } from './prepare-gallery-image.mjs';

const root = process.cwd();
const shots = process.env.GALLERY_SHOTS; // optional folder for screenshots
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.avif': 'image/avif', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const shapes = [[3000, 2000], [2000, 3000], [2400, 3000], [3000, 2000], [2600, 2600], [3000, 2000], [2000, 3000], [3000, 2000], [2600, 2600]];
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
// Resized files round to whole pixels (800x533 is not exactly 3:2), so allow one pixel.
const samePlaces = (a, b) => a.length === b.length && a.every((tile, i) => tile.every((n, j) => Math.abs(n - b[i][j]) <= 1));
const kb = bytes => Math.round(bytes / 1024) + ' KB';

// Colour bands, a ring and seeded texture at three scales. The coarser texture survives
// resizing, so the small sizes still hold detail and the savings are not flattered.
async function pattern(file, width, height, index) {
  const data = Buffer.alloc(width * height * 3);
  let seed = index + 1;
  const cell = (x, y, size, amount) => {
    let n = Math.imul(Math.floor(x / size) + 1, 374761393) ^ Math.imul(Math.floor(y / size) + index + 1, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n >>> 16) % (2 * amount + 1)) - amount;
  };
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const grain = (seed >> 16) % 9 - 4 + cell(x, y, 7, 9) + cell(x, y, 29, 12);
    const ring = Math.abs(Math.hypot(x - width / 2, y - height / 2) - width / 4) < width / 40 ? 70 : 0;
    const band = Math.floor(x / width * 12) % 2 * 22;
    data[i++] = 45 + 60 * y / height + band + ring + grain;
    data[i++] = 60 + 50 * x / width + band + ring + grain;
    data[i++] = 70 + index * 5 + band + ring + grain;
  }
  await sharp(data, { raw: { width, height, channels: 3 } }).jpeg({ quality: 92 }).toFile(file);
}

const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'gallery-check-'));
let browser;
try {
  const originals = path.join(temp, 'originals');
  await fs.mkdir(originals);
  const photos = shapes.map((_, i) => ({ slug: `pattern-${i + 1}`, category: 'test', title: `Test pattern ${i + 1}`, meta: 'Generated', alt: `Generated colour bands and ring, pattern ${i + 1}` }));
  const source = i => path.join(originals, `${photos[i].slug}.jpg`);
  await Promise.all(shapes.map(([w, h], i) => pattern(source(i), w, h, i)));
  const hashes = () => Promise.all(photos.map(async (_, i) => hash(await fs.readFile(source(i)))));
  const before = await hashes();
  const manifests = await Promise.all(photos.map((p, i) => prepareImage(source(i), path.join(temp, 'images/gallery', p.slug))));
  assert.deepEqual(await hashes(), before, 'originals must stay byte-identical');
  console.log(`Originals: ${before.length} files byte-identical after ${manifests.reduce((n, m) => n + m.variants.length, 0)} sizes were made`);

  const page = await fs.readFile(path.join(root, 'gallery.html'), 'utf8');
  const responsive = renderGallery(page, photos, slug => manifests[photos.findIndex(p => p.slug === slug)].variants);
  // The baseline is the same gallery with one full-size original per tile, and the same lazy loading.
  const full = responsive.replace(/<source[^>]*>\s*/g, '').replace(/ srcset="[^"]*" sizes="[^"]*"/g, '')
    .replace(/images\/gallery\/(pattern-\d+)\/\d+\.jpg/g, 'originals/$1.jpg');
  const pages = {
    'full.html': full,
    'responsive.html': responsive,
    // Browsers skip a <source> whose type they do not support; an unknown type takes the same path.
    'no-avif.html': responsive.replaceAll('type="image/avif"', 'type="image/x-unsupported"'),
    'jpeg-only.html': responsive.replaceAll('type="image/avif"', 'type="image/x-unsupported"').replaceAll('type="image/webp"', 'type="image/x-unsupported"'),
    'no-dimensions.html': responsive.replace(/ width="\d+" height="\d+"(?= alt="Generated)/g, '')
  };

  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge' });
  async function open(name, { width, scale = 1, height = 900, delay = 0, until = 'networkidle' }) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale });
    const loaded = new Map();
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.hostname !== 'ktp.test') return route.abort();
      const rel = decodeURIComponent(url.pathname).slice(1);
      const base = /^(originals|images\/gallery)\//.test(rel) ? temp : root;
      const file = path.resolve(base, rel);
      if (!file.startsWith(base + path.sep)) return route.abort();
      try {
        const body = pages[rel] ? Buffer.from(pages[rel]) : await fs.readFile(file);
        if (delay && base === temp) await new Promise(done => setTimeout(done, delay));
        loaded.set(rel, body.length);
        await route.fulfill({ body, contentType: types[path.extname(rel)] || 'application/octet-stream' });
      } catch { await route.fulfill({ status: 404, body: '' }).catch(() => {}); }
    });
    const tab = await context.newPage();
    await tab.addInitScript(() => {
      window.__shift = 0;
      new PerformanceObserver(list => { for (const e of list.getEntries()) window.__shift += e.value; }).observe({ type: 'layout-shift', buffered: true });
    });
    await tab.goto('https://ktp.test/' + name, { waitUntil: until });
    const weigh = () => ({ total: [...loaded.values()].reduce((a, b) => a + b, 0), images: [...loaded].filter(([f]) => /^(originals|images\/gallery)\//.test(f)).reduce((a, [, b]) => a + b, 0) });
    const scroll = async () => {
      for (let y = 0, end = await tab.evaluate(() => document.body.scrollHeight); y < end; y += height / 2) {
        await tab.evaluate(top => scrollTo({ top, behavior: 'instant' }), y);
        await tab.waitForTimeout(40);
      }
      await tab.waitForFunction(() => [...document.querySelectorAll('.gallery-item img')].every(i => i.complete && i.naturalWidth > 0));
      await tab.waitForLoadState('networkidle');
    };
    // offsetTop ignores the tiles' fade-in transform, which moves them by design.
    const tiles = () => tab.evaluate(() => [...document.querySelectorAll('.gallery-item')].map(i => [i.offsetLeft, i.offsetTop, i.offsetWidth, i.offsetHeight]));
    return { context, tab, loaded, weigh, scroll, tiles };
  }

  // Page weight, loading order, missing-AVIF fallback and stability.
  await Promise.all([[390, 1], [390, 3], [1440, 1], [1440, 2]].map(async ([width, scale]) => {
    const [was, now] = await Promise.all(['full.html', 'responsive.html'].map(async name => {
      const view = await open(name, { width, scale });
      const first = view.weigh();
      await view.scroll();
      const all = view.weigh();
      const files = [...view.loaded.keys()];
      const picks = [...new Set(files.filter(f => f.startsWith('images/gallery/')).map(f => path.basename(f)))];
      if (shots && scale === (width === 390 ? 3 : 2)) {
        await view.tab.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
        await view.tab.waitForTimeout(900);
        await view.tab.screenshot({ path: path.join(shots, `gallery-${name === 'full.html' ? 'before' : 'after'}-${width}.png`), fullPage: true });
      }
      const layout = await view.tiles();
      await view.context.close();
      return { first, all, picks, layout };
    }));
    assert.ok(samePlaces(now.layout, was.layout), 'tiles must keep the same places and sizes');
    assert.ok(now.picks.length && now.picks.every(f => f.endsWith('.avif')), 'AVIF is used when supported');
    const saving = 1 - now.all.total / was.all.total;
    assert.ok(saving >= 0.4, `page weight must fall by at least 40% on the test set, got ${(saving * 100).toFixed(1)}%`);
    console.log(`${width}px at ${scale}x: whole page ${kb(was.all.total)} -> ${kb(now.all.total)} (${(saving * 100).toFixed(1)}% less); first view ${kb(was.first.total)} -> ${kb(now.first.total)}; pictures ${kb(was.all.images)} -> ${kb(now.all.images)}; used ${now.picks.join(', ')}`);
  }));

  await Promise.all([['no-avif.html', '.webp'], ['jpeg-only.html', '.jpg']].map(async ([name, ext]) => {
    const view = await open(name, { width: 390, scale: 3 });
    await view.scroll();
    const used = [...view.loaded.keys()].filter(f => f.startsWith('images/gallery/'));
    assert.ok(used.length === photos.length && used.every(f => f.endsWith(ext)), `${name} must load only ${ext}`);
    await view.context.close();
    console.log(`${name}: all ${used.length} pictures shown as ${ext}`);
  }));

  // Hold every picture back, then compare tile positions before and after it arrives.
  async function movement(name, width) {
    const view = await open(name, { width, delay: 1500, until: 'domcontentloaded' });
    // Let the page's own fonts settle, so any shift measured from here on comes from pictures.
    await view.tab.evaluate(async () => {
      const frame = () => new Promise(done => requestAnimationFrame(done));
      await frame(); await document.fonts.ready; await frame(); await frame();
    });
    const early = await view.tab.evaluate(() => ({ loaded: [...document.querySelectorAll('.gallery-item img')].filter(i => i.naturalWidth > 0).length, shift: window.__shift }));
    assert.equal(early.loaded, 0, 'measure before any picture arrives');
    const reserved = await view.tiles();
    await view.scroll();
    const settled = await view.tiles();
    const shift = await view.tab.evaluate(() => window.__shift) - early.shift;
    await view.context.close();
    return { moved: !samePlaces(reserved, settled), shift, fonts: early.shift };
  }
  await Promise.all([390, 1440].map(async width => {
    const { moved, shift, fonts } = await movement('responsive.html', width);
    assert.equal(moved, false, `tiles moved while loading at ${width}`);
    assert.ok(shift < 0.001, `layout shift ${shift} at ${width}`);
    console.log(`${width}px: no tile moved while pictures loaded; layout shift from pictures ${shift.toFixed(4)} (page text and fonts, before any picture: ${fonts.toFixed(4)})`);
  }));
  assert.equal((await movement('no-dimensions.html', 390)).moved, true, 'the movement check must catch missing dimensions');

  // The sizes values must match the real tile width at and around every breakpoint.
  const view = await open('responsive.html', { width: 1440 });
  for (const width of [320, 390, 400, 401, 480, 481, 768, 769, 1024, 1440, 1555, 1556, 1599, 1600, 1920]) {
    await view.tab.setViewportSize({ width, height: 900 });
    const [declared, actual] = await view.tab.evaluate(sizes => {
      const rule = sizes.split(/,\s*(?=\(|\d)/).map(s => s.match(/^(\([^)]*\))?\s*(.*)$/)).find(m => !m[1] || matchMedia(m[1]).matches)[2];
      const probe = document.body.appendChild(document.createElement('div'));
      probe.style.cssText = `position:absolute;width:${rule}`;
      const result = [probe.getBoundingClientRect().width, document.querySelector('.gallery-item img').getBoundingClientRect().width];
      probe.remove();
      return result;
    }, GALLERY_SIZES);
    assert.ok(Math.abs(declared - actual) <= 1, `sizes says ${declared}px but the tile is ${actual}px at ${width}`);
  }
  await view.context.close();
  console.log('sizes matches the real tile width within 1px at 15 widths');

  // Opening the preview must fetch a size sharp enough for the larger picture, and fit it on screen.
  for (const width of [390, 1440]) {
    const view = await open('responsive.html', { width, scale: 2 });
    for (const [index, close] of [[0, false], [1, true]]) {
      if (index === 0) await view.tab.locator('.gallery-item').first().click();
      else await view.tab.locator('.lightbox-next').click();
      await view.tab.waitForFunction(i => { const p = document.getElementById('lightbox-img'); return p.currentSrc.includes(`pattern-${i + 1}/`) && p.complete && p.naturalWidth > 0; }, index);
      await view.tab.waitForLoadState('networkidle');
      const shown = await view.tab.evaluate(() => { const p = document.getElementById('lightbox-img'), b = p.getBoundingClientRect(); return { src: p.currentSrc, w: b.width, h: b.height, vw: innerWidth, vh: innerHeight, ratio: p.width && p.getAttribute('width') / p.getAttribute('height') }; });
      const painted = Math.min(shown.w, shown.h * shown.ratio);
      const picked = Number(path.basename(shown.src, '.avif'));
      const largest = Math.max(...manifests[index].variants.map(v => v.width));
      assert.ok(picked >= Math.min(largest, painted * 2 * 0.8), `preview at ${width} used ${picked}px for ${painted * 2}px`);
      assert.ok(shown.w <= shown.vw * 0.92 + 1 && shown.h <= shown.vh * 0.9 + 1 && painted > shown.vw * 0.35, 'preview fits the screen');
      console.log(`${width}px preview ${index + 1}: ${Math.round(painted)}px wide on screen, used ${path.basename(shown.src)}`);
      if (close) {
        await view.tab.keyboard.press('Escape');
        assert.deepEqual(await view.tab.evaluate(() => ['src', 'srcset', 'sizes'].filter(a => document.getElementById('lightbox-img').hasAttribute(a))), []);
      }
    }
    await view.context.close();
  }
  console.log('Responsive gallery checks passed');
} finally {
  await browser?.close();
  await fs.rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
