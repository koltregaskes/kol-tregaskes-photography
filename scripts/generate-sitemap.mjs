#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const sitemapPath = path.join(repoRoot, 'sitemap.xml');
const digestDir = path.join(repoRoot, 'news-digests');
const baseUrl = 'https://koltregaskesphotography.com';
const checkOnly = process.argv.includes('--check');

const pages = [
  { file: 'index.html', loc: '/' },
  { file: 'news.html', loc: '/news.html' },
  { file: 'topics.html', loc: '/topics.html' },
  { file: 'blog.html', loc: '/blog.html' },
  { file: 'blog-portfolio-sync-note.html', loc: '/blog-portfolio-sync-note.html' },
  { file: 'blog-welcome.html', loc: '/blog-welcome.html' },
  { file: 'about.html', loc: '/about.html' },
  { file: 'contact.html', loc: '/contact.html' }
];

async function getLatestDigestDate() {
  const entries = await fs.readdir(digestDir, { withFileTypes: true });
  const digestNames = entries
    .filter((entry) => entry.isFile() && /^digest-\d{4}-\d{2}-\d{2}\.md$/.test(entry.name))
    .map((entry) => entry.name)
    .sort((left, right) => right.localeCompare(left));

  return digestNames[0]?.slice('digest-'.length, 'digest-YYYY-MM-DD'.length) || null;
}

async function buildSitemap() {
  const latestDigestDate = await getLatestDigestDate();
  // Only emit a date backed by published content. Git and checkout timestamps
  // can change between generation and CI without any content change.
  const urlBlocks = pages.map((page) => [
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

async function main() {
  const sitemap = await buildSitemap();

  if (checkOnly) {
    const current = await fs.readFile(sitemapPath, 'utf8');
    // Normalise CRLF so a Windows checkout (core.autocrlf=true) compares equal.
    if (current.replace(/\r\n/g, '\n').trim() !== sitemap.trim()) {
      throw new Error('sitemap.xml is out of date. Run `npm run sitemap:update`.');
    }
    return;
  }

  await fs.writeFile(sitemapPath, sitemap, 'utf8');
  const seo = spawnSync(process.execPath, [path.join(scriptDir, 'seo.mjs')], { stdio: 'inherit' });
  if (seo.status !== 0) throw new Error('SEO generation failed');
  console.log(`Updated ${sitemapPath}`);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
