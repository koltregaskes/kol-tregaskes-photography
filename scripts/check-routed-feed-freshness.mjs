/* eslint-disable no-console */
/**
 * Fails once the committed routed feed is a day old.
 *
 * This check runs on a schedule so a missed refresh is visible. The refresh
 * workflow is what fetches sources and commits the feed. This check does not
 * fetch or invent articles.
 */
import { validateCoverage, coverageMessage } from './source-coverage.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const FEED_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'news-digests', 'news-feed-latest.json')
const WARN_AFTER_DAYS = 1
const HARD_MAX_DAYS = 3
const MISSING_SOURCE = 'The 05:15 UTC refresh uses the site catalogue at scripts/routed-feed/config/sources.json and fetches endpoints reviewed in launch/source-permissions.json. It commits a fresh file even when a successful fetch yields no matching articles. Insufficient coverage preserves the previous feed. Check the refresh run for source and configuration errors.'

export function assessRoutedFeedFreshness(feed, now = new Date()) {
  if (!feed || typeof feed !== 'object' || !Array.isArray(feed.articles)) {
    throw new Error('Routed feed is missing articles.')
  }

  if (feed.origin === 'central-digest' && feed.articles.length === 0) {
    throw new Error('Central photography digest contains 0 published stories.');
  }
  const nowMs = new Date(now).getTime()
  if (!Number.isFinite(nowMs)) {
    throw new Error('Routed feed freshness clock is invalid.')
  }

  const generatedMs = new Date(feed.generated).getTime()
  if (!Number.isFinite(generatedMs)) {
    throw new Error('Routed feed generated timestamp is missing or invalid.')
  }

  const itemTimes = feed.articles.map((article, index) => {
    const time = new Date(article?.date).getTime()
    if (!Number.isFinite(time)) {
      throw new Error(`Routed feed article ${index + 1} date is missing or invalid.`)
    }
    return time
  })
  if ([generatedMs, ...itemTimes].some(time => time > nowMs + 300000)) throw new Error('Routed feed timestamp is in the future.');
  const newestMs = itemTimes.length ? Math.max(...itemTimes) : null
  const coverage = feed.acquisition === undefined ? null : validateCoverage(feed.acquisition)
  const ageDays = (nowMs - generatedMs) / 86_400_000

  return {
    ageDays,
    central: feed.origin === 'central-digest',
    generatedAt: new Date(generatedMs).toISOString(),
    newestItemAt: newestMs === null ? null : new Date(newestMs).toISOString(),
    coverage,
    warn: ageDays >= WARN_AFTER_DAYS,
    hardFail: ageDays > HARD_MAX_DAYS,
  }
}

export function formatReport(assessment) {
  return [
    `Routed feed generation is ${assessment.ageDays.toFixed(1)} days old (generated ${assessment.generatedAt}, newest item ${assessment.newestItemAt || 'not available; no source timestamp is claimed'}, informational only).`,
    `This check fails at ${WARN_AFTER_DAYS} day so a missed refresh is visible before a ${HARD_MAX_DAYS}-day age.`,
    coverageMessage(assessment.coverage),
    `Missing source: ${assessment.central ? 'Check the Mac photography publisher and its central digest input.' : MISSING_SOURCE}`,
  ].join(' ')
}

function main() {
  const feed = JSON.parse(fs.readFileSync(FEED_PATH, 'utf8'))
  const assessment = assessRoutedFeedFreshness(feed)
  const report = formatReport(assessment)
  if (assessment.coverage?.status === 'failed') {
    console.error(`::error title=Source coverage lost::${report}`)
    process.exitCode = 1
    return
  }
  if (assessment.coverage?.status === 'degraded') console.error(`::warning title=Some sources unavailable::${coverageMessage(assessment.coverage)}`)
  if (assessment.warn) {
    console.error(`::error title=Routed feed is going stale::${report}`)
    process.exitCode = 1
    return
  }
  console.log(report)
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) {
  try {
    main()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error(`::error title=Routed feed check failed::${message}`)
    process.exitCode = 1
  }
}

export { FEED_PATH, WARN_AFTER_DAYS, HARD_MAX_DAYS, MISSING_SOURCE }
