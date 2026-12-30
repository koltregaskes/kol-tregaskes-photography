// Current kol-tregaskes-photography workflows on main, as of 30 December 2026.
// The alert workflows themselves are omitted so they cannot record their own runs.
export const WATCHED_WORKFLOWS = [
  "Launch acceptance",
  "Deploy KT Photography to Pages",
  "Refresh routed feed",
  "Release gate (pre-promotion preview check)",
  "Routed feed freshness",
  "Security checks",
  "SEO contract",
  "Site Validation",
  "pages-build-deployment",
];

// Daily UTC crons taken from the workflow files on main.
export const SCHEDULED_WORKFLOWS = [
  {
    name: "Refresh routed feed",
    path: ".github/workflows/refresh-routed-feed.yml",
    cron: "15 5 * * *",
  },
  {
    name: "Site Validation",
    path: ".github/workflows/site-validation.yml",
    cron: "15 6 * * *",
  },
  {
    name: "Routed feed freshness",
    path: ".github/workflows/routed-feed-freshness.yml",
    cron: "30 6 * * *",
  },
];

export const ALERT_WORKFLOW_NAMES = [
  "Workflow failure alert",
  "Missed schedule alert",
];
