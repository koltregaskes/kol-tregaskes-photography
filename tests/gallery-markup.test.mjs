import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GALLERY_SIZES, galleryItem, renderGallery } from '../scripts/gallery-markup.mjs';
import { checkImageMarkup } from '../scripts/check-images.mjs';

const variants = [800, 1600].flatMap(width => [['avif', 'avif'], ['webp', 'webp'], ['jpeg', 'jpg']]
  .map(([format, ext]) => ({ file: `${width}.${ext}`, format, width, height: width / 2 })));
const photo = { slug: 'test-one', category: 'landscape', title: 'Pattern <one>', alt: 'Blue & grey test pattern' };

test('gallery offers AVIF, then WebP, then JPEG, each with widths and sizes', () => {
  const html = galleryItem(photo, variants);
  assert.ok(html.indexOf('image/avif') < html.indexOf('image/webp') && html.indexOf('image/webp') < html.indexOf('<img'));
  for (const ext of ['avif', 'webp', 'jpg']) {
    assert.ok(html.includes(`srcset="images/gallery/test-one/800.${ext} 800w, images/gallery/test-one/1600.${ext} 1600w" sizes="${GALLERY_SIZES}"`));
  }
  assert.match(html, /<img src="images\/gallery\/test-one\/800\.jpg"/);
  assert.match(html, /width="1600" height="800"/);
  assert.ok(html.includes('Pattern &lt;one&gt;') && html.includes('alt="Blue &amp; grey test pattern"'));
  assert.deepEqual(checkImageMarkup(html), []);
});
test('only the first gallery picture loads eagerly', () => {
  assert.match(galleryItem(photo, variants, true), /fetchpriority="high"/);
  assert.doesNotMatch(galleryItem(photo, variants, true), /loading="lazy"/);
  assert.match(galleryItem(photo, variants), /loading="lazy"/);
});
test('incomplete gallery entries are refused', () => {
  assert.throws(() => galleryItem({ ...photo, alt: ' ' }, variants), /needs alt/);
  assert.throws(() => galleryItem({ ...photo, slug: '../x' }, variants), /slug/);
  assert.throws(() => galleryItem(photo, variants.filter(v => v.format !== 'jpeg')), /no jpeg/);
  assert.throws(() => renderGallery('<main></main>', [], () => variants), /markers/);
});
test('rendering is repeatable and an empty list restores the empty page', () => {
  const page = fs.readFileSync('gallery.html', 'utf8');
  const empty = renderGallery(page, [], () => variants);
  const full = renderGallery(empty, [photo], () => variants);
  assert.equal(renderGallery(full, [photo], () => variants), full);
  assert.equal(renderGallery(full, [], () => variants), empty);
  assert.throws(() => renderGallery(page, [photo, photo], () => variants), /unique/);
});
