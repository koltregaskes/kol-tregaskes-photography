import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { buildGallery } from '../scripts/build-gallery.mjs';
import { build, publicFiles } from '../scripts/build-public.mjs';

test('gallery build publishes only sanitised responsive derivatives and only when populated', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ktp-gallery-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const empty = path.join(root, 'empty');
  const emptyFiles = build(empty);
  assert.equal(await buildGallery(empty, emptyFiles, root), false);
  const read = (output, file) => fs.readFileSync(path.join(output, file), 'utf8');
  assert.doesNotMatch(read(empty, 'index.html'), /href="gallery.html"|fetchpriority="high"/);
  assert.match(read(empty, 'gallery.html'), /noindex/);

  const source = path.join(root, 'portfolio');
  fs.mkdirSync(source);
  // A solid-colour orientation and metadata fixture. No photograph is used.
  const fixture = await sharp({ create: { width: 320, height: 560, channels: 3, background: '#543e7a' } })
    .withExif({ IFD0: { Artist: 'Never publish this', Model: 'Example Camera' }, IFD2: { LensModel: 'Example Lens' } })
    .withMetadata({ orientation: 6 })
    .jpeg().toBuffer();
  const photos = Array.from({ length: 12 }, (_, index) => ({
    file: `swatch-${index}.jpg`,
    title: `Swatch <${index}>`,
    place: 'An example',
    date: '2020-05-04',
    alt: 'A purple colour swatch',
    ...(index === 0 ? { keepCameraLens: true } : {})
  }));
  for (const photo of photos) fs.writeFileSync(path.join(source, photo.file), fixture);
  fs.writeFileSync(path.join(source, 'manifest.json'), JSON.stringify({ photos }));

  const output = path.join(root, 'site');
  const files = build(output);
  assert.equal(await buildGallery(output, files, root), true);
  const home = read(output, 'index.html');
  assert.match(home, /href="gallery.html">Gallery/);
  assert.match(home, /srcset="images\/portfolio\/swatch-0\/480.avif 480w, images\/portfolio\/swatch-0\/560.avif 560w"/);
  assert.match(home, /width="560" height="320" alt="A purple colour swatch" fetchpriority="high"/);
  const gallery = read(output, 'gallery.html');
  assert.doesNotMatch(gallery, /noindex/);
  assert.match(gallery, /aria-current="page">Gallery/);
  assert.match(gallery, /Swatch &lt;0&gt;.*4 May 2020/);
  assert.equal([...gallery.matchAll(/<figure class="portfolio-card">/g)].length, 12);
  assert.ok(!fs.existsSync(path.join(output, 'portfolio')));
  const images = files.filter(name => name.startsWith('images/portfolio/'));
  assert.equal(images.length, 48);
  for (const file of images) {
    const image = await sharp(fs.readFileSync(path.join(output, file))).metadata();
    assert.ok(image.size <= 500_000);
    assert.equal(image.xmp, undefined);
    assert.equal(image.iptc, undefined);
    if (file.includes('/swatch-0/')) {
      assert.match(image.exif.toString(), /Example Camera/);
      assert.match(image.exif.toString(), /Example Lens/);
      assert.doesNotMatch(image.exif.toString(), /Never publish this/);
    } else {
      assert.equal(image.exif, undefined);
    }
  }

  photos[0].file = '../outside.jpg';
  fs.writeFileSync(path.join(source, 'manifest.json'), JSON.stringify({ photos }));
  await assert.rejects(buildGallery(output, [], root), /lowercase, hyphenated/);
  fs.writeFileSync(path.join(root, 'public-files.txt'), 'portfolio/\n');
  assert.throws(() => publicFiles(root), /Authoring source cannot be published/);
});
