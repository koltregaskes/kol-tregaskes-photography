import fs from 'node:fs';
import path from 'node:path';

const sourceDir = 'portfolio';
const outputDir = 'images/portfolio';
const widths = [480, 800, 1200, 1800, 2400];
const formats = ['avif', 'webp'];
const maxBytes = 500_000;
const filePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:jpe?g|png|webp)$/;
const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London'
});
const escape = value => value.replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

function readManifest(root) {
  const folder = path.join(root, sourceDir);
  if (!fs.existsSync(folder)) return [];
  if (!fs.lstatSync(folder).isDirectory()) throw new Error('portfolio must be a regular directory');
  const manifest = path.join(folder, 'manifest.json');
  if (!fs.lstatSync(manifest, { throwIfNoEntry: false })?.isFile()) {
    throw new Error('Add a regular portfolio/manifest.json file');
  }
  const { photos } = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  if (!Array.isArray(photos) || photos.length > 20) {
    throw new Error('portfolio/manifest.json requires a photos array of up to 20 entries');
  }

  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/London' }).format(new Date());
  const slugs = new Set();
  return photos.map((photo, index) => {
    const { file, title, place, date, alt, keepCameraLens = false, camera, lens } = photo ?? {};
    const field = `Portfolio entry ${index + 1}`;
    if (typeof file !== 'string' || !filePattern.test(file)) {
      throw new Error(`${field} needs a lowercase, hyphenated JPEG, PNG or WebP filename`);
    }
    const slug = file.slice(0, file.lastIndexOf('.'));
    if (slugs.has(slug)) throw new Error(`${field} duplicates the filename stem ${slug}`);
    slugs.add(slug);
    for (const [key, value] of Object.entries({ title, place, alt })) {
      if (typeof value !== 'string' || !value.trim()) throw new Error(`${field} needs ${key}`);
    }
    const day = new Date(`${date}T12:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(day.valueOf())
        || day.toISOString().slice(0, 10) !== date || date > today) {
      throw new Error(`${field} needs a valid, non-future date in YYYY-MM-DD format`);
    }
    if (typeof keepCameraLens !== 'boolean' || [camera, lens].some(
      value => value !== undefined && (typeof value !== 'string' || !value.trim())
    )) throw new Error(`${field} has invalid camera or lens settings`);
    const input = path.join(folder, file);
    if (!fs.lstatSync(input, { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`${field} is missing a regular input file: ${file}`);
    }
    return { input, slug, title, place, date, alt, keepCameraLens, camera, lens };
  });
}

async function makeDerivatives(sharp, output, photo, isHero, generated) {
  const folder = path.join(outputDir, photo.slug);
  fs.mkdirSync(path.join(output, folder), { recursive: true });
  const meta = await sharp(photo.input).metadata();
  if (!['jpeg', 'png', 'webp'].includes(meta.format) || (meta.pages ?? 1) !== 1) {
    throw new Error(`Unsupported still image: ${photo.slug}`);
  }

  if (photo.keepCameraLens && meta.exif && (!photo.camera || !photo.lens)) {
    const { default: readExif } = await import('exif-reader');
    let original;
    try {
      original = readExif(meta.exif);
    } catch (error) {
      throw new Error(`Cannot read camera/lens EXIF for ${photo.slug}; supply the approved model names in the manifest or omit keepCameraLens.`, { cause: error });
    }
    const camera = original.Image?.Model;
    const lens = original.Photo?.LensModel;
    if (!photo.camera && typeof camera === 'string') photo.camera = camera.trim();
    if (!photo.lens && typeof lens === 'string') photo.lens = lens.trim();
  }

  const { width, height } = meta.autoOrient;
  const maxWidth = Math.max(1, Math.round(Math.min(width, (3200 * width) / height)));
  const sizes = [...new Set(widths.slice(0, isHero ? 5 : 4).map(size => Math.min(size, maxWidth)))];
  const variants = { avif: [], webp: [] };
  for (const size of sizes) {
    for (const format of formats) {
      const file = `${folder}/${size}.${format}`;
      const image = sharp(photo.input).rotate().resize({ width: size, withoutEnlargement: true }).toColourspace('srgb');
      // Sharp strips the original metadata. Add back only explicitly approved fields.
      const ifd0 = photo.keepCameraLens && photo.camera ? { Model: photo.camera } : {};
      const ifd2 = photo.keepCameraLens && photo.lens ? { LensModel: photo.lens } : {};
      if (photo.keepCameraLens && (photo.camera || photo.lens)) {
        image.withExif({ IFD0: ifd0, IFD2: ifd2 });
      }
      const qualities = format === 'avif' ? [50, 40, 30, 20] : [80, 65, 50, 35];
      for (const quality of qualities) {
        const { data, info } = await image.clone().toFormat(format, { quality }).toBuffer({ resolveWithObject: true });
        if (data.length > maxBytes) continue;
        fs.writeFileSync(path.join(output, file), data, { flag: 'wx' });
        variants[format].push({ file, width: info.width, height: info.height });
        generated.push(file);
        break;
      }
    }
  }
  if (formats.some(format => !variants[format].length)) {
    throw new Error(`Could not encode ${photo.slug} in both formats within the 500 KB image limit`);
  }
  return variants;
}

function picture(photo, sizes, eager = false) {
  const srcset = format => photo.variants[format].map(({ file, width }) => `${file} ${width}w`).join(', ');
  const { file, width, height } = photo.variants.webp.find(candidate => candidate.width >= 800)
    ?? photo.variants.webp.at(-1);
  const loading = eager ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"';
  return `<picture>
    <source type="image/avif" srcset="${srcset('avif')}" sizes="${sizes}">
    <img src="${file}" srcset="${srcset('webp')}" sizes="${sizes}" width="${width}" height="${height}" alt="${escape(photo.alt)}" ${loading}>
</picture>`;
}

function caption(photo) {
  const equipment = photo.keepCameraLens ? [photo.camera, photo.lens].filter(Boolean) : [];
  return `<strong>${escape(photo.title)}</strong> <span>${escape(photo.place)} · <time datetime="${photo.date}">${dateFormat.format(new Date(`${photo.date}T12:00:00Z`))}</time>${equipment.length ? ` · ${equipment.map(escape).join(' · ')}` : ''}</span>`;
}

export async function buildGallery(output, files, root = '.') {
  const photos = readManifest(root);
  if (!photos.length) return false;
  const { default: sharp } = await import('sharp');
  for (const [index, photo] of photos.entries()) {
    photo.variants = await makeDerivatives(sharp, output, photo, index === 0, files);
  }

  const hero = photos[0];
  const feature = `<figure class="home-feature-photo">
    ${picture(hero, '(max-width: 768px) calc(100vw - 32px), (max-width: 1440px) 50vw, 688px', true)}
    <figcaption>${caption(hero)}</figcaption>
</figure>`;
  const figures = photos.map(photo => `<figure class="portfolio-card">
    <div class="gallery-item" data-full-image="${photo.variants.webp.at(-1).file}">
        ${picture(photo, '(max-width: 540px) calc(100vw - 32px), (max-width: 900px) 50vw, 400px')}
    </div>
    <figcaption>${caption(photo)}</figcaption>
</figure>`).join('\n');

  for (const file of files.filter(file => file.endsWith('.html'))) {
    const target = path.join(output, file);
    let html = fs.readFileSync(target, 'utf8');
    const current = file === 'gallery.html' ? ' class="active" aria-current="page"' : '';
    html = html.replace(/(<nav\b[^>]*\bclass="main-nav"[^>]*>[\s\S]*?<\/a>)/,
      `$1\n                <a href="gallery.html"${current}>Gallery</a>`);
    if (file === 'index.html') {
      html = html.replace('class="home-hero"', 'class="home-hero home-hero-with-photo"')
        .replace('<!-- portfolio hero -->', () => feature);
    }
    if (file === 'gallery.html') {
      html = html.replace(/<meta name="robots" content="noindex, follow">\r?\n/, '')
        .replace('<!-- portfolio gallery -->', () => `<div class="gallery-section"><div class="gallery-section-inner gallery-grid portfolio-grid">${figures}</div></div>`)
        .replaceAll('Find photographs by Kol Tregaskes on 500px and browse prints on Redbubble.',
          'Selected landscapes, architecture and documentary photographs by Kol Tregaskes.')
        .replace('Explore selected landscapes, architecture and documentary work on', 'Find more photographs on');
    }
    fs.writeFileSync(target, html);
  }
  return true;
}
