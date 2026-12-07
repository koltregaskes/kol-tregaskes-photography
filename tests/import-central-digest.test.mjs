import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { compileRegistry } from '../source-permissions.mjs';
import { prepareCentralDigest } from '../scripts/import-central-digest.mjs';
import { assessRoutedFeedFreshness, formatReport } from '../scripts/check-routed-feed-freshness.mjs';

const registry = compileRegistry(JSON.parse(fs.readFileSync('launch/source-permissions.json', 'utf8')));
const clock = new Date('2026-12-06T06:00:00Z');
const filename = 'digest-2026-12-05.md';
const header = '# Central export\n**2026-12-05** | 6 stories';
const article = (title, url, source, date, tags = 'photography, photo_editing') => [
  `## [${title}](${url})`, `*${source}* | ${date} | Score: 0.82`, `Tags: ${tags}`,
  '> Copied source prose', '![Remote picture](https://example.invalid/remote.jpg)'
].join('\n');
const eligible = article('digiKam release', 'https://www.digikam.org/news/release/', 'digiKam', '05/12/2026');
const exportOf = (...entries) => [header, ...entries].join('\n\n---\n\n');

test('central importer requires verified publishers, photography routing, and real non-future story dates', () => {
  const output = prepareCentralDigest(exportOf(
    eligible,
    eligible,
    article('Off-topic', 'https://www.digikam.org/news/other/', 'digiKam', '05/12/2026', 'game_release'),
    article('Wrong host', 'https://example.invalid/story', 'digiKam', '05/12/2026'),
    article('Future story', 'https://www.digikam.org/news/future/', 'digiKam', '06/12/2026'),
    article('Bad date', 'https://www.digikam.org/news/bad/', 'digiKam', '30/11/202A'),
    article('Excluded site', 'https://www.digitalcameraworld.com/latest', 'Digital Camera World', '05/12/2026')
  ), filename, registry, clock);
  assert.equal(output.feed.origin, 'central-digest');
  assert.equal(output.feed.edition, '2026-12-05');
  assert.equal(output.feed.article_count, 1);
  assert.equal(output.feed.articles[0].date, '2026-12-05T00:00:00.000Z');
  assert.doesNotMatch(output.digest, /Copied source prose|Remote picture|Future story|Off-topic/);
  assert.match(output.digest, /\*digiKam\* \| 05\/12\/2026/);
  assert.match(formatReport(assessRoutedFeedFreshness(output.feed, clock)), /Mac photography publisher/);
});

test('an empty or stale central edition fails without being promoted as fresh', () => {
  assert.throws(() => prepareCentralDigest(exportOf(), filename, registry, clock), /0 dated, licensed/);
  assert.throws(() => prepareCentralDigest(exportOf(eligible), filename, registry, new Date('2026-12-08')), /stale edition/);
  assert.throws(() => assessRoutedFeedFreshness({ origin: 'central-digest', articles: [] }, clock), /0 published stories/);
});
