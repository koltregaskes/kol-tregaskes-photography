import { pathToFileURL } from "node:url";
import { insertAlertEvent, redact, writeSummary } from "./record-alert.mjs";
import { WATCHED_WORKFLOWS } from "./watched-workflows.mjs";

const required = [
  "ALERT_RUN_ID",
  "ALERT_REPOSITORY",
  "ALERT_WORKFLOW",
  "ALERT_HTML_URL",
  "ALERT_OCCURRED_AT",
];

function detailLines() {
  return [
    `- Repository: ${process.env.ALERT_REPOSITORY || ""}`,
    `- Workflow: ${process.env.ALERT_WORKFLOW || ""}`,
    `- Conclusion: ${process.env.ALERT_CONCLUSION || ""}`,
    `- Run: ${process.env.ALERT_HTML_URL || ""}`,
    `- Run ID: ${process.env.ALERT_RUN_ID || ""}`,
    `- SHA: ${process.env.ALERT_HEAD_SHA || ""}`,
    `- Branch: ${process.env.ALERT_HEAD_BRANCH || ""}`,
    `- Event: ${process.env.ALERT_EVENT || ""}`,
    `- Actor: ${process.env.ALERT_TRIGGERING_ACTOR || process.env.ALERT_ACTOR || ""}`,
    `- Time: ${process.env.ALERT_OCCURRED_AT || ""}`,
  ];
}

export function shouldRecordWorkflowFailure({
  workflow,
  conclusion,
  headBranch,
  eventName,
} = {}) {
  if (!WATCHED_WORKFLOWS.includes(workflow)) return false;
  if (conclusion !== "failure" && conclusion !== "timed_out") return false;
  if (eventName === "pull_request" || eventName === "pull_request_target") return false;
  return headBranch === "main" || eventName === "schedule";
}

export async function recordWorkflowAlert() {
  const missing = required.filter((name) => !process.env[name]);
  if (!process.env.ROOMS_OS_DATABASE_URL || missing.length > 0) {
    const reasons = [];
    if (!process.env.ROOMS_OS_DATABASE_URL) {
      reasons.push("ROOMS_OS_DATABASE_URL is not set on this repository.");
    }
    if (missing.length > 0) reasons.push(`Missing payload: ${missing.join(", ")}.`);
    writeSummary("NOT DELIVERED: workflow failure alert", [
      `Reason: ${reasons.join(" ")}`,
      "",
      ...detailLines(),
      "",
      "Route: public.rooms_os_alert_events in rooms-os-cloud-postgres / neondb.",
      "Key: (source_system, source_stream, source_event_id) = (github-actions, owner/repo, run id).",
      "Reader: public.rooms_os_alert_feed_v, which Rooms OS NOW already reads.",
      "TLS: verified certificates, rejectUnauthorized true.",
      "This workflow does not open a GitHub Issue. Issues stay disabled.",
    ]);
    process.exit(1);
  }

  const repository = process.env.ALERT_REPOSITORY;
  const runId = String(process.env.ALERT_RUN_ID);
  const workflow = process.env.ALERT_WORKFLOW;
  const conclusion = process.env.ALERT_CONCLUSION || "failure";
  const htmlUrl = process.env.ALERT_HTML_URL;
  const headSha = process.env.ALERT_HEAD_SHA || "";
  const headBranch = process.env.ALERT_HEAD_BRANCH || "";
  const eventName = process.env.ALERT_EVENT || "";
  const actor = process.env.ALERT_ACTOR || "";
  const triggeringActor = process.env.ALERT_TRIGGERING_ACTOR || actor;
  const occurredAt = process.env.ALERT_OCCURRED_AT;
  const workflowPath = process.env.ALERT_WORKFLOW_PATH || "";

  if (!shouldRecordWorkflowFailure({ workflow, conclusion, headBranch, eventName })) {
    writeSummary("SKIPPED: workflow failure alert", [
      "Reason: this run is not a watched main or scheduled failure.",
      "",
      ...detailLines(),
    ]);
    return;
  }

  const metadata = {
    repository,
    workflow,
    workflowPath,
    workflowRunId: runId,
    conclusion,
    headSha,
    headBranch,
    event: eventName,
    triggeringActor,
    actor,
    linearIssue: "KOL-6328",
    route: "rooms_os_alert_events",
    producer: "workflow-failure-alert",
    issuesEnabled: false,
    tls: "rejectUnauthorized",
  };

  const summary = [
    `${workflow} ${conclusion} in ${repository}.`,
    `Run ${runId} on ${headBranch} at ${headSha.slice(0, 7) || "unknown"}.`,
    `Event ${eventName || "unknown"}, actor ${triggeringActor || "unknown"}, time ${occurredAt}.`,
    htmlUrl,
  ].join(" ");

  try {
    const result = await insertAlertEvent({
      repository,
      sourceEventId: runId,
      eventKind: "workflow_failure",
      severity: "WARN",
      title: `${workflow} failed`,
      summary,
      sourceRefType: "github_actions_run",
      sourceUrl: htmlUrl,
      occurredAt,
      metadata,
    });

    writeSummary("DELIVERED: workflow failure alert", [
      `Alert id: ${result.alertId}`,
      `Ingested at: ${result.ingestedAt}`,
      result.deduped
        ? "Deduped: this run id was already in rooms_os_alert_events."
        : "Inserted one rooms_os_alert_events row.",
      "",
      ...detailLines(),
      "",
      "Route: public.rooms_os_alert_events. Reader: public.rooms_os_alert_feed_v.",
    ]);
  } catch (error) {
    writeSummary("NOT DELIVERED: workflow failure alert", [
      `Reason: ${redact(error)}`,
      "",
      ...detailLines(),
    ]);
    process.exit(1);
  }
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  await recordWorkflowAlert();
}
