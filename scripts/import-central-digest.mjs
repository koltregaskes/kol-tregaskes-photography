import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { compileRegistry, assertPublishedItem } from '../source-permissions.mjs';

const site = 'Kol Tregaskes Photography';
const editionPattern = /^digest-(\d{4}-\d{2}-\d{2})\.md$/;
const londonDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/London' });
const photographyTags = new Set([
  'photography', 'camera', 'camera_release', 'lens', 'photo_editing', 'lightroom',
  'photoshop', 'capture_one', 'photography_ai', 'photography_technique', 'photography_business'
]);
const excludedTags = /^(?:crypto(?:_|$)|gaming(?:_|$)|game_)/;
const sourceDate = date => {
  const [day, month, year] = date.split('/');
  const stamp = `${year}-${month}-${day}T00:00:00.000Z`;
  const instant = new Date(stamp);
  return Number.isFinite(instant.valueOf()) && instant.toISOString() === stamp ? instant : null;
};

export function prepareCentralDigest(markdown, filename, registry, now = new Date()) {
  const edition = editionPattern.exec(filename)?.[1];
  const editionDate = new Date(`${edition}T00:00:00Z`);
  if (!edition || Number.isNaN(editionDate.valueOf()) || editionDate.toISOString().slice(0, 10) !== edition
      || edition > londonDay.format(now) || now - editionDate >= 2 * 86_400_000) {
    throw new Error('Central photography digest has a missing, invalid, future or stale edition date.');
  }
  if (!new RegExp(`^\\*\\*${edition}\\*\\* \\|`, 'm').test(markdown)) {
    throw new Error('Central photography digest header does not match the edition filename.');
  }
  const articles = [];
  const sections = [];
  const seen = new Set();
  for (const block of markdown.replaceAll('\r', '').split(/\n---+\n/)) {
    const headline = /^## \[([^\n]+)\]\((https:\/\/[^\s)]+)\)\s*$/m.exec(block);
    const detail = /^\*([^*\n]+)\* \| (\d{2}\/\d{2}\/\d{4}) \| Score: (\d+(?:\.\d+)?)\s*$/m.exec(block);
    if (!headline || !detail || seen.has(headline[2])) continue;
    const [, title, url] = headline;
    const [, source, declaredDate, score] = detail;
    const permission = registry.get(source);
    const tagList = (/^Tags: ([^\n]+)$/m.exec(block)?.[1] || '').split(',').map(tag => tag.trim());
    const tags = [...new Set(tagList.filter(tag => photographyTags.has(tag)))];
    if (permission?.status !== 'permitted' || !permission.endpoints.length
        || !permission.permitted_fields.includes('headline') || !permission.permitted_fields.includes('link')
        || !tags.length || tagList.some(tag => excludedTags.test(tag))) continue;
    const date = sourceDate(declaredDate);
    if (!date || date > editionDate) continue;
    let link;
    try { link = new URL(url); } catch { continue; }
    if (link.username || link.password || !permission.endpoints.some(endpoint => new URL(endpoint).hostname === link.hostname)) continue;
    const article = { title: title.trim(), url, source, date: date.toISOString(), tags, importance: Number(score) };
    if (!article.title || /[<>]/.test(article.title)) continue;
    assertPublishedItem(article, registry);
    seen.add(url);
    articles.push(article);
    sections.push(`## [${article.title}](${url})\n*${source}* | ${declaredDate} | Score: ${score}\nTags: ${tags.join(', ')}`);
  }
  if (!articles.length) throw new Error(`Central photography digest ${edition} contains 0 dated, licensed photography stories. Check the central source coverage.`);
  return {
    digest: `# ${site} - Photography News Digest\n**${edition}** | ${articles.length} stories\n\n---\n\n${sections.join('\n\n---\n\n')}\n`,
    feed: { generated: now.toISOString(), site, origin: 'central-digest', edition, article_count: articles.length, articles }
  };
}

function importDigest(input, root = '.') {
  if (!input || !fs.lstatSync(input, { throwIfNoEntry: false })?.isFile()) {
    throw new Error('Pass the central digest file to import.');
  }
  const filename = path.basename(input);
  const registry = compileRegistry(JSON.parse(fs.readFileSync(path.join(root, 'launch/source-permissions.json'), 'utf8')));
  const { digest, feed } = prepareCentralDigest(fs.readFileSync(input, 'utf8'), filename, registry);
  const digestDir = path.join(root, 'news-digests');
  const target = path.join(digestDir, filename);
  const feedPath = path.join(digestDir, 'news-feed-latest.json');
  const previous = JSON.parse(fs.readFileSync(feedPath, 'utf8'));
  if (previous.origin === feed.origin && previous.edition > feed.edition) {
    throw new Error('Central photography digest is older than the last published edition.');
  }
  if (previous.origin === feed.origin && previous.edition === feed.edition
      && JSON.stringify(previous.articles) === JSON.stringify(feed.articles)
      && fs.readFileSync(target, 'utf8') === digest) {
    console.log(`Central photography digest ${feed.edition} already imported.`);
    return;
  }
  fs.writeFileSync(target, digest);
  fs.writeFileSync(feedPath, JSON.stringify(feed, null, 2) + '\n');
  console.log(`Central photography digest ${feed.edition}: ${feed.article_count} licensed stories ready.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { importDigest(process.argv[2]); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
