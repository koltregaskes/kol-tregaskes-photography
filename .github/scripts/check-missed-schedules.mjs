import { pathToFileURL } from "node:url";
import { insertAlertEvent, redact, writeSummary } from "./record-alert.mjs";
import { assessAllSchedules } from "./missed-schedules.mjs";
import { SCHEDULED_WORKFLOWS } from "./watched-workflows.mjs";

function githubHeaders() {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";
  if (!token) {
    throw new Error("GITHUB_TOKEN is not set.");
  }
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "kol-tregaskes-photography-schedule-alert",
  };
}

async function githubJson(url) {
  const response = await fetch(url, { headers: githubHeaders() });
  if (!response.ok) {
    throw new Error(`GitHub API ${response.status} for ${url.replace(/\?.*$/, "")}`);
  }
  return response.json();
}

export async function loadScheduledRuns(repository) {
  const runsByWorkflow = {};
  for (const workflow of SCHEDULED_WORKFLOWS) {
    const encoded = encodeURIComponent(workflow.path);
    const url =
      `https://api.github.com/repos/${repository}/actions/workflows/${encoded}/runs` +
      "?event=schedule&per_page=10";
    const payload = await githubJson(url);
    runsByWorkflow[workflow.name] = Array.isArray(payload.workflow_runs)
      ? payload.workflow_runs
      : [];
  }
  return runsByWorkflow;
}

function detailLines(assessment) {
  return [
    `- Workflow: ${assessment.workflow}`,
    `- Status: ${assessment.status}`,
    `- Expected: ${assessment.expectedAt}`,
    `- Latest scheduled run: ${assessment.latestRunId || "none"}`,
    `- Latest scheduled time: ${assessment.latestCreatedAt || "none"}`,
    `- Event id: ${assessment.sourceEventId}`,
  ];
}

export async function checkMissedSchedules({
  repository = process.env.ALERT_REPOSITORY || process.env.GITHUB_REPOSITORY,
  now = new Date(),
  runsByWorkflow,
} = {}) {
  if (!repository) {
    throw new Error("ALERT_REPOSITORY or GITHUB_REPOSITORY is required.");
  }
  if (!process.env.ROOMS_OS_DATABASE_URL) {
    writeSummary("NOT DELIVERED: missed schedule alert", [
      "Reason: ROOMS_OS_DATABASE_URL is not set on this repository.",
      "",
      "Route: public.rooms_os_alert_events in rooms-os-cloud-postgres / neondb.",
      "TLS: verified certificates, rejectUnauthorized true.",
      "This workflow does not open a GitHub Issue. Issues stay disabled.",
    ]);
    process.exit(1);
  }

  const loaded = runsByWorkflow || (await loadScheduledRuns(repository));
  const assessments = assessAllSchedules(loaded, now);
  const problems = assessments.filter((item) => item.status !== "ok");

  if (problems.length === 0) {
    writeSummary("OK: scheduled workflows", [
      `Repository: ${repository}`,
      `Checked at: ${new Date(now).toISOString()}`,
      ...assessments.map(
        (item) =>
          `- ${item.workflow}: last scheduled run ${item.latestRunId || "none"} at ${item.latestCreatedAt || "none"}`,
      ),
    ]);
    return assessments;
  }

  const delivered = [];
  for (const assessment of problems) {
    const title =
      assessment.status === "stale"
        ? `${assessment.workflow} schedule stale`
        : `${assessment.workflow} schedule missed`;
    const htmlUrl = `https://github.com/${repository}/actions/workflows/${assessment.path.split("/").pop()}`;
    const summary = [
      `${assessment.workflow} ${assessment.status} in ${repository}.`,
      `Expected ${assessment.expectedAt}.`,
      assessment.latestCreatedAt
        ? `Latest scheduled run ${assessment.latestRunId} started ${assessment.latestCreatedAt}.`
        : "No scheduled run was found.",
      htmlUrl,
    ].join(" ");

    const result = await insertAlertEvent({
      repository,
      sourceEventId: assessment.sourceEventId,
      eventKind: "missed_schedule",
      severity: "WARN",
      title,
      summary,
      sourceRefType: "github_actions_schedule",
      sourceUrl: htmlUrl,
      occurredAt: assessment.expectedAt,
      metadata: {
        repository,
        workflow: assessment.workflow,
        workflowPath: assessment.path,
        status: assessment.status,
        expectedAt: assessment.expectedAt,
        latestRunId: assessment.latestRunId,
        latestCreatedAt: assessment.latestCreatedAt,
        linearIssue: "KOL-6328",
        route: "rooms_os_alert_events",
        producer: "missed-schedule-alert",
        issuesEnabled: false,
        tls: "rejectUnauthorized",
      },
    });
    delivered.push({ assessment, result });
  }

  writeSummary("DELIVERED: missed schedule alert", [
    `Repository: ${repository}`,
    ...delivered.flatMap(({ assessment, result }) => [
      "",
      ...detailLines(assessment),
      `- Alert id: ${result.alertId}`,
      `- Ingested at: ${result.ingestedAt}`,
      result.deduped
        ? "- Deduped: this schedule window was already in rooms_os_alert_events."
        : "- Inserted one rooms_os_alert_events row.",
    ]),
    "",
    "Route: public.rooms_os_alert_events. Reader: public.rooms_os_alert_feed_v.",
  ]);
  process.exitCode = 1;
  return assessments;
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  try {
    await checkMissedSchedules();
  } catch (error) {
    writeSummary("NOT DELIVERED: missed schedule alert", [
      `Reason: ${redact(error)}`,
      "",
      "This workflow does not open a GitHub Issue. Issues stay disabled.",
    ]);
    process.exit(1);
  }
}
