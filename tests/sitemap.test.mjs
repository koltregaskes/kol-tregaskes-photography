import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

test('checked-in sitemap validates without Git history or matching checkout timestamps', () => {
  mkdirSync('.local', { recursive: true });
  const fixture = mkdtempSync('.local/sitemap-');
  mkdirSync(join(fixture, 'scripts'));
  for (const name of readdirSync('.').filter((name) => name.endsWith('.html'))) {
    const page = join(fixture, name);
    cpSync(name, page);
    utimesSync(page, new Date('2000-01-01'), new Date('2000-01-01'));
  }
  cpSync('sitemap.xml', join(fixture, 'sitemap.xml'));
  cpSync('news-digests', join(fixture, 'news-digests'), { recursive: true });
  cpSync('scripts/generate-sitemap.mjs', join(fixture, 'scripts/generate-sitemap.mjs'));

  const result = spawnSync(process.execPath, ['scripts/generate-sitemap.mjs', '--check'], {
    cwd: fixture,
    encoding: 'utf8',
    env: { ...process.env, GIT_CEILING_DIRECTORIES: join(process.cwd(), '.local') }
  });
  assert.equal(result.status, 0, result.stderr);
});
