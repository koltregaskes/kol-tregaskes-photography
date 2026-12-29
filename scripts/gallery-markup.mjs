// Write the gallery's responsive <picture> markup into gallery.html.
//   node scripts/gallery-markup.mjs          update the page
//   node scripts/gallery-markup.mjs --check  fail if the page is out of date
// launch/gallery-photos.json lists approved photos: [{slug, title, meta, category, alt}].
// Each slug is a folder of prepare-gallery-image.mjs output in images/gallery/.
// An empty list leaves the gallery empty. This script never touches image files.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const START = '<!-- gallery:start -->';
const END = '<!-- gallery:end -->';
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Column width of .gallery-masonry inside .gallery-section. Keep in step with styles.css:
// 1, 2 or 3 columns, 6px gutters, side padding clamp(20px, 5vw, 80px), content up to 1400px.
export const GALLERY_SIZES = [
  '(max-width: 400px) calc(100vw - 40px)',
  '(max-width: 480px) 90vw',
  '(max-width: 768px) calc(45vw - 3px)',
  '(max-width: 1555px) calc(30vw - 4px)',
  '463px'
].join(', ');

const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

export function galleryItem(photo, variants, eager = false) {
  for (const key of ['slug', 'category']) if (!SLUG.test(photo[key] ?? '')) throw new Error(`Gallery photo needs a lowercase, hyphenated ${key}`);
  for (const key of ['title', 'alt']) if (typeof photo[key] !== 'string' || !photo[key].trim()) throw new Error(`Gallery photo ${photo.slug} needs ${key}`);
  const of = format => variants.filter(v => v.format === format).sort((a, b) => a.width - b.width);
  const url = v => `images/gallery/${photo.slug}/${v.file}`;
  const srcset = format => of(format).map(v => `${url(v)} ${v.width}w`).join(', ');
  for (const format of ['avif', 'webp', 'jpeg']) if (!of(format).length) throw new Error(`Gallery photo ${photo.slug} has no ${format} sizes`);
  const jpegs = of('jpeg');
  // The largest size sets width and height, so the browser reserves the right space before loading.
  const { width, height } = jpegs.at(-1);
  const loading = eager ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"';
  return `<div class="gallery-item" data-category="${photo.category}">
    <picture>
        <source type="image/avif" srcset="${srcset('avif')}" sizes="${GALLERY_SIZES}">
        <source type="image/webp" srcset="${srcset('webp')}" sizes="${GALLERY_SIZES}">
        <img src="${url(jpegs[0])}" srcset="${srcset('jpeg')}" sizes="${GALLERY_SIZES}" width="${width}" height="${height}" alt="${escape(photo.alt)}" ${loading}>
    </picture>
    <div class="gallery-item-overlay"><div><div class="gallery-item-title">${escape(photo.title)}</div>${photo.meta ? `<div class="gallery-item-meta">${escape(photo.meta)}</div>` : ''}</div></div>
</div>`;
}

export function renderGallery(html, photos, readVariants) {
  const start = html.indexOf(START), end = html.indexOf(END);
  if (start < 0 || end < start) throw new Error('gallery.html is missing its gallery markers');
  if (new Set(photos.map(p => p.slug)).size !== photos.length) throw new Error('Gallery slugs must be unique');
  const items = photos.map((photo, i) => galleryItem(photo, readVariants(photo.slug), i === 0)).join('\n');
  const block = items && `\n<section class="gallery-section" aria-label="Photographs"><div class="gallery-section-inner gallery-masonry">\n${items}\n</div></section>\n`;
  return html.slice(0, start + START.length) + block + html.slice(end);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const readVariants = slug => {
    if (!SLUG.test(slug ?? '')) throw new Error('Gallery photo needs a lowercase, hyphenated slug');
    const folder = path.join('images/gallery', slug);
    const { variants } = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8'));
    for (const v of variants) if (!fs.existsSync(path.join(folder, v.file))) throw new Error(`Missing gallery image: ${slug}/${v.file}`);
    return variants;
  };
  const before = fs.readFileSync('gallery.html', 'utf8');
  const photos = JSON.parse(fs.readFileSync('launch/gallery-photos.json', 'utf8'));
  const after = renderGallery(before, photos, readVariants);
  if (process.argv.includes('--check')) {
    if (after !== before) { console.error('gallery.html is out of date. Run npm run gallery:update.'); process.exit(1); }
  } else if (after !== before) fs.writeFileSync('gallery.html', after);
  console.log(`Gallery markup ready: ${photos.length} photographs`);
}
