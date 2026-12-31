import { SCHEDULED_WORKFLOWS } from "./watched-workflows.mjs";

export const GRACE_MS = 60 * 60 * 1000;
export const STALE_MS = 26 * 60 * 60 * 1000;

export function parseDailyCron(cron) {
  const parts = String(cron || "").trim().split(/\s+/);
  if (parts.length !== 5 || parts[2] !== "*" || parts[3] !== "*" || parts[4] !== "*") {
    throw new Error(`Unsupported cron: ${cron}`);
  }
  const minute = Number(parts[0]);
  const hour = Number(parts[1]);
  if (!Number.isInteger(minute) || !Number.isInteger(hour) || minute < 0 || minute > 59 || hour < 0 || hour > 23) {
    throw new Error(`Unsupported cron: ${cron}`);
  }
  return { minute, hour };
}

export function utcDateStamp(date) {
  return new Date(date).toISOString().slice(0, 10);
}

export function expectedFireUtc(cron, now = new Date()) {
  const { minute, hour } = parseDailyCron(cron);
  const current = new Date(now);
  const today = Date.UTC(
    current.getUTCFullYear(),
    current.getUTCMonth(),
    current.getUTCDate(),
    hour,
    minute,
    0,
    0,
  );
  if (current.getTime() >= today) return new Date(today);
  return new Date(today - 24 * 60 * 60 * 1000);
}

export function assessSchedule({
  workflow,
  runs = [],
  now = new Date(),
  graceMs = GRACE_MS,
  staleMs = STALE_MS,
} = {}) {
  if (!workflow?.name || !workflow?.cron) {
    throw new Error("Scheduled workflow name and cron are required.");
  }
  const current = new Date(now);
  const expected = expectedFireUtc(workflow.cron, current);
  const scheduled = [...runs]
    .filter((run) => run && run.event === "schedule")
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const latest = scheduled[0] || null;
  const graceDeadlineMs = expected.getTime() + graceMs;
  const startedForWindow = scheduled.some((run) => {
    const createdMs = new Date(run.created_at).getTime();
    return createdMs >= expected.getTime() && createdMs <= graceDeadlineMs;
  });
  const latestAgeMs = latest ? current.getTime() - new Date(latest.created_at).getTime() : Number.POSITIVE_INFINITY;
  const pastGrace = current.getTime() - expected.getTime() >= graceMs;
  const dateStamp = utcDateStamp(expected);

  if (pastGrace && !startedForWindow) {
    return {
      status: "missed",
      workflow: workflow.name,
      path: workflow.path || "",
      expectedAt: expected.toISOString(),
      dateStamp,
      latestRunId: latest ? String(latest.id) : "",
      latestCreatedAt: latest?.created_at || "",
      sourceEventId: `schedule:${workflow.name}:${dateStamp}`,
    };
  }

  if (latestAgeMs >= staleMs) {
    return {
      status: "stale",
      workflow: workflow.name,
      path: workflow.path || "",
      expectedAt: expected.toISOString(),
      dateStamp,
      latestRunId: latest ? String(latest.id) : "",
      latestCreatedAt: latest?.created_at || "",
      sourceEventId: `schedule:${workflow.name}:${dateStamp}`,
    };
  }

  return {
    status: "ok",
    workflow: workflow.name,
    path: workflow.path || "",
    expectedAt: expected.toISOString(),
    dateStamp,
    latestRunId: latest ? String(latest.id) : "",
    latestCreatedAt: latest?.created_at || "",
    sourceEventId: `schedule:${workflow.name}:${dateStamp}`,
  };
}

export function assessAllSchedules(runsByWorkflow, now = new Date()) {
  return SCHEDULED_WORKFLOWS.map((workflow) =>
    assessSchedule({
      workflow,
      runs: runsByWorkflow[workflow.name] || [],
      now,
    }),
  );
}
