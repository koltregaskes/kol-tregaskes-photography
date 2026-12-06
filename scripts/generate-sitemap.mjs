#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const baseUrl = 'https://koltregaskesphotography.com';
const newsContent = ['news-app.js', 'news-digests/index.json', 'news-digests/news-feed-latest.json',
  ':(glob)news-digests/digest-*.md'];

const pages = [
  { file: 'index.html', loc: '/' },
  { file: 'news.html', loc: '/news.html', content: newsContent },
  { file: 'topics.html', loc: '/topics.html', content: newsContent },
  { file: 'blog.html', loc: '/blog.html' },
  { file: 'blog-welcome.html', loc: '/blog-welcome.html' },
  { file: 'about.html', loc: '/about.html' },
  { file: 'contact.html', loc: '/contact.html' },
  { file: 'privacy.html', loc: '/privacy.html' }
];

export function buildSitemap(root = repoRoot, { gallery = false } = {}) {
  const routes = gallery ? [
    { file: 'index.html', loc: '/', content: ['portfolio'] },
    ...pages.slice(1),
    { file: 'gallery.html', loc: '/gallery.html', content: ['portfolio'] }
  ] : pages;
  const blocks = routes.map(({ file, loc, content = [] }) => {
    const date = execFileSync('git', ['log', '-1', '--format=%cs', '--', file, ...content], {
      cwd: root,
      encoding: 'utf8'
    }).trim();
    if (!date) throw new Error(`No Git history for ${file}. Commit the page and build with full history.`);

    return [
      '  <url>',
      `    <loc>${baseUrl}${loc}</loc>`,
      `    <lastmod>${date}</lastmod>`,
      '  </url>'
    ].join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...blocks,
    '</urlset>',
    ''
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const sitemapPath = path.join(repoRoot, 'sitemap.xml');
  const sitemap = buildSitemap();
  if (process.argv.includes('--check')) {
    // The tracked snapshot can predate a squash merge or digest commit.
    // Pages builds write fresh dates directly from the deployed commit's history.
    const shape = (xml) => xml.replace(/\r\n/g, '\n')
      .replace(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g, '<lastmod/>');
    if (shape(fs.readFileSync(sitemapPath, 'utf8')) !== shape(sitemap)) {
      throw new Error('Sitemap routes or markup are out of date. Run npm run sitemap:update.');
    }
  } else {
    fs.writeFileSync(sitemapPath, sitemap, 'utf8');
    execFileSync(process.execPath, [path.join(scriptDir, 'seo.mjs')], { stdio: 'inherit' });
    console.log(`Updated ${sitemapPath}`);
  }
}
