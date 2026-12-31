import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  assessSchedule,
  expectedFireUtc,
} from "../.github/scripts/missed-schedules.mjs";
import { SCHEDULED_WORKFLOWS } from "../.github/scripts/watched-workflows.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const freshness = SCHEDULED_WORKFLOWS.find((item) => item.name === "Routed feed freshness");
const validation = SCHEDULED_WORKFLOWS.find((item) => item.name === "Site Validation");

test("scheduled photography workflows include freshness and validate", () => {
  assert.equal(Boolean(freshness), true);
  assert.equal(Boolean(validation), true);
  assert.equal(freshness.cron, "30 6 * * *");
  assert.equal(validation.cron, "15 6 * * *");
});

test("a schedule that started inside the grace window is ok", () => {
  const now = new Date("2026-12-30T07:00:00.000Z");
  const assessment = assessSchedule({
    workflow: freshness,
    now,
    runs: [
      {
        id: 11,
        event: "schedule",
        created_at: "2026-12-30T06:32:00.000Z",
      },
    ],
  });
  assert.equal(assessment.status, "ok");
});

test("a scheduled run that starts after the grace deadline is still missed", () => {
  const now = new Date("2026-12-30T08:20:00.000Z");
  const assessment = assessSchedule({
    workflow: freshness,
    now,
    runs: [
      {
        id: 12,
        event: "schedule",
        created_at: "2026-12-30T07:40:00.000Z",
      },
    ],
  });
  assert.equal(assessment.status, "missed");
  assert.equal(assessment.sourceEventId, "schedule:Routed feed freshness:2026-12-30");
});

test("a schedule that never started after grace is missed", () => {
  const now = new Date("2026-12-30T07:45:00.000Z");
  const assessment = assessSchedule({
    workflow: freshness,
    now,
    runs: [
      {
        id: 10,
        event: "schedule",
        created_at: "2026-12-29T15:16:28.000Z",
      },
    ],
  });
  assert.equal(assessment.status, "missed");
  assert.equal(assessment.sourceEventId, "schedule:Routed feed freshness:2026-12-30");
  assert.equal(expectedFireUtc(freshness.cron, now).toISOString(), "2026-12-30T06:30:00.000Z");
});

test("a last scheduled run older than 26 hours is stale inside the grace window", () => {
  const now = new Date("2026-12-30T06:45:00.000Z");
  const assessment = assessSchedule({
    workflow: freshness,
    now,
    runs: [
      {
        id: 9,
        event: "schedule",
        created_at: "2026-12-29T04:00:00.000Z",
      },
    ],
  });
  assert.equal(assessment.status, "stale");
});

test("the missed-schedule recorder fails closed without ROOMS_OS_DATABASE_URL", () => {
  const result = spawnSync(process.execPath, [".github/scripts/check-missed-schedules.mjs"], {
    cwd: repoRoot,
    encoding: "utf8",
    env: {
      ...process.env,
      ROOMS_OS_DATABASE_URL: "",
      GITHUB_REPOSITORY: "koltregaskes/kol-tregaskes-photography",
    },
  });
  const output = `${result.stdout}\n${result.stderr}`;
  assert.equal(result.status, 1);
  assert.match(output, /NOT DELIVERED/);
  assert.match(output, /ROOMS_OS_DATABASE_URL is not set/);
  assert.equal(/postgres(?:ql)?:\/\//i.test(output), false);
});
