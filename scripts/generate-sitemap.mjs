#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const baseUrl = 'https://koltregaskesphotography.com';
const pages = [
  { file: 'index.html', loc: '/' },
  { file: 'news.html', loc: '/news.html' },
  { file: 'topics.html', loc: '/topics.html' },
  { file: 'blog.html', loc: '/blog.html' },
  { file: 'blog-welcome.html', loc: '/blog-welcome.html' },
  { file: 'about.html', loc: '/about.html' },
  { file: 'contact.html', loc: '/contact.html' },
  { file: 'privacy.html', loc: '/privacy.html' }
];

function getLatestDigestDate(root) {
  const digestNames = fs.readdirSync(path.join(root, 'news-digests'), { withFileTypes: true })
    .filter((entry) => entry.isFile() && /^digest-\d{4}-\d{2}-\d{2}\.md$/.test(entry.name))
    .map((entry) => entry.name)
    .sort((left, right) => right.localeCompare(left));

  return digestNames[0]?.slice('digest-'.length, 'digest-YYYY-MM-DD'.length) || null;
}

export function buildSitemap(root = repoRoot, { gallery = false } = {}) {
  const latestDigestDate = getLatestDigestDate(root);
  const routes = gallery ? [...pages, { file: 'gallery.html', loc: '/gallery.html' }] : pages;
  // Only emit a date backed by published content. Git and checkout timestamps
  // can change between generation and CI without any content change.
  const urlBlocks = routes.map((page) => [
    '  <url>',
    `    <loc>${baseUrl}${page.loc}</loc>`,
    ...(page.file === 'news.html' && latestDigestDate
      ? [`    <lastmod>${latestDigestDate}</lastmod>`]
      : []),
    '  </url>'
  ].join('\n'));

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urlBlocks,
    '</urlset>',
    ''
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const sitemapPath = path.join(repoRoot, 'sitemap.xml');
  const sitemap = buildSitemap();
  if (process.argv.includes('--check')) {
    // Normalise CRLF so a Windows checkout (core.autocrlf=true) compares equal.
    if (fs.readFileSync(sitemapPath, 'utf8').replace(/\r\n/g, '\n').trim() !== sitemap.trim()) {
      throw new Error('sitemap.xml is out of date. Run `npm run sitemap:update`.');
    }
  } else {
    fs.writeFileSync(sitemapPath, sitemap, 'utf8');
    execFileSync(process.execPath, [path.join(scriptDir, 'seo.mjs')], { stdio: 'inherit' });
    console.log(`Updated ${sitemapPath}`);
  }
}
