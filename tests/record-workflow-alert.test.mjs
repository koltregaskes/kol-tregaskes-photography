import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { shouldRecordWorkflowFailure } from "../.github/scripts/record-workflow-alert.mjs";
import { WATCHED_WORKFLOWS } from "../.github/scripts/watched-workflows.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("current main workflows include routed-feed freshness and Site Validation", () => {
  assert.equal(WATCHED_WORKFLOWS.includes("Routed feed freshness"), true);
  assert.equal(WATCHED_WORKFLOWS.includes("Site Validation"), true);
  assert.equal(WATCHED_WORKFLOWS.includes("Refresh routed feed"), true);
  assert.equal(WATCHED_WORKFLOWS.includes("Workflow failure alert"), false);
  assert.equal(WATCHED_WORKFLOWS.includes("Missed schedule alert"), false);
});

test("only watched main or scheduled failures are recorded", () => {
  assert.equal(
    shouldRecordWorkflowFailure({
      workflow: "Routed feed freshness",
      conclusion: "failure",
      headBranch: "main",
      eventName: "schedule",
    }),
    true,
  );
  assert.equal(
    shouldRecordWorkflowFailure({
      workflow: "Site Validation",
      conclusion: "timed_out",
      headBranch: "main",
      eventName: "push",
    }),
    true,
  );
  assert.equal(
    shouldRecordWorkflowFailure({
      workflow: "Site Validation",
      conclusion: "failure",
      headBranch: "feature",
      eventName: "pull_request",
    }),
    false,
  );
  assert.equal(
    shouldRecordWorkflowFailure({
      workflow: "Site Validation",
      conclusion: "failure",
      headBranch: "main",
      eventName: "pull_request",
    }),
    false,
  );
  assert.equal(
    shouldRecordWorkflowFailure({
      workflow: "Site Validation",
      conclusion: "success",
      headBranch: "main",
      eventName: "schedule",
    }),
    false,
  );
});

test("a missing ROOMS_OS_DATABASE_URL fails closed and prints no connection string", () => {
  const result = spawnSync(process.execPath, [".github/scripts/record-workflow-alert.mjs"], {
    cwd: repoRoot,
    encoding: "utf8",
    env: {
      ...process.env,
      ROOMS_OS_DATABASE_URL: "",
      ALERT_RUN_ID: "1",
      ALERT_REPOSITORY: "koltregaskes/kol-tregaskes-photography",
      ALERT_WORKFLOW: "Site Validation",
      ALERT_HTML_URL: "https://github.com/koltregaskes/kol-tregaskes-photography/actions/runs/1",
      ALERT_OCCURRED_AT: "2026-12-30T06:15:00Z",
      ALERT_CONCLUSION: "failure",
      ALERT_HEAD_BRANCH: "main",
      ALERT_EVENT: "schedule",
    },
  });

  const output = `${result.stdout}\n${result.stderr}`;
  assert.equal(result.status, 1);
  assert.match(output, /NOT DELIVERED/);
  assert.match(output, /ROOMS_OS_DATABASE_URL is not set/);
  assert.equal(/postgres(?:ql)?:\/\//i.test(output), false);
});
