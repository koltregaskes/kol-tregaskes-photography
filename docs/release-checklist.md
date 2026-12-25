# Branch-to-main release checklist

Status: documentation draft, not a release approval or evidence of a completed release.
Verified by source inspection on 25 December 2026 against main revision `b0c1b93859f8c81954dcc373ea69f573565520e7`.
Source checklist: [24 December comment on hub #635](https://github.com/koltregaskes/rooms-os-hub/issues/635#issuecomment-8021131292).
Task: [hub #635](https://github.com/koltregaskes/rooms-os-hub/issues/635).

This document covers a future authorised release. Adding it does not authorise a merge,
workflow dispatch, deployment, installation, new server, access change or spend.
Keep #635 open until the checklist is in the repository and one real release has
been taken through it with linked evidence. The 25 December documentation assignment
is narrower than that original acceptance condition.

## 0. Authority, revision and scope

- [ ] Obtain release/publication approval through the existing authorised route.
  Record the decision separately from the draft PR approval. No command grants consent.
- [ ] Inspect the working tree with `git status --short`; stop on unrelated changes.
  From an existing authorised checkout, use `git fetch origin main` and
  `git switch -c <release-branch> origin/main` only after branch-write approval.
  Record `git rev-parse HEAD`. Never push directly to main.
- [ ] Record the source PR, exact reviewed head SHA, intended change and rollback owner.
  Re-read the workflows if the candidate changes them; this runbook is a pinned snapshot.

Basis: [.github/workflows/release-gate.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/release-gate.yml) checks a PR head; [scripts/publish-via-gate.sh](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/scripts/publish-via-gate.sh) describes main's required
`release-gate` and the rejected direct-bot-push route. That source statement is not
an independent inspection of today's branch-protection settings. Do not weaken rules
or bypass a refusal if a merge is rejected.

## 1. Local checks and the exact public artifact

Use an existing approved environment with Node 24, npm, Python 3 and the repository's
pinned dependencies. Do not install tools, download a browser or start a server merely
because this document lists a command. Obtain any required approval first.

- [ ] Run `node --version`, then `npm ci` in that approved environment.
- [ ] Run `npm run build` and `node --test tests/*.test.mjs`.
  `build` runs `npm run check` followed by `node scripts/seo.mjs --check`;
  `check` runs site validation, HTML checking and contact configuration checking.
  This is more than the original checklist's `npm run validate` alone.
- [ ] After a public-content edit, run `node scripts/seo.mjs` if derived SEO files
  need regeneration; inspect its diff, then run `node scripts/seo.mjs --check`.
  Do not regenerate files as a way to conceal failing checks.
- [ ] Build the deployable file set separately:
  `node scripts/build-public.mjs --output <new-unused-artifact-directory>`.
  Use a new directory each time: the builder refuses an existing output and deletes nothing.
- [ ] Keep authoring documentation outside the public file set. `docs/` is blocked
  by the builder and explicitly rejected by the Pages allowlist verification.

Basis: [package.json](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/package.json), [.github/workflows/site-validation.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/site-validation.yml), [.github/workflows/seo.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/seo.yml), [scripts/build-public.mjs](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/scripts/build-public.mjs) and [.github/workflows/pages.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/pages.yml).
`npm run build` does not itself produce the allowlisted Pages directory.
Record command, source SHA, exit status and log/evidence location; a source inspection
or a list of commands is not a successful execution.

## 2. Open a PR and verify the current-head checks

- [ ] Push only the approved feature branch and open a draft PR for review.
  Moving out of draft, requesting review and merging are separate governed actions.
- [ ] Check the actual PR head SHA against each check run. A success on an earlier
  head does not qualify after edits. Missing, skipped, pending or action-required checks
  are not passing evidence. Explain any missing workflow before promotion.
- [ ] Collect the following workflow/job results for a human-authored release:

| Workflow file / displayed workflow | Job(s) | Actual commands or behaviour |
| --- | --- | --- |
| [.github/workflows/release-gate.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/release-gate.yml) / Release gate (pre-promotion preview check) | `release-gate` | Builds the allowlist; serves on loopback; invokes the pinned shared gate; uploads `release-gate-report`. |
| [.github/workflows/site-validation.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/site-validation.yml) / Site Validation | `validate` | `npm ci`; `npm run check`; `node --test tests/*.test.mjs`; `node scripts/check-public-links.mjs`. |
| [.github/workflows/seo.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/seo.yml) / SEO contract | `seo` | `node scripts/seo.mjs --check`; `python3 scripts/check-seo-contract.py`; `node --test tests/seo-contract.test.mjs`. |
| [.github/workflows/security.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/security.yml) / Security checks | `security` | `npm ci`; `npm audit --audit-level=moderate`; `node scripts/security-check.mjs`; `node scripts/check-public-boundary.mjs`. |
| [.github/workflows/security.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/security.yml) / Security checks | `external-links` (External link launch acceptance) | Offline external-link policy tests and `node scripts/check-external-links.mjs`; reporting steps described below. |
| [.github/workflows/launch.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/launch.yml) / Launch acceptance | `launch` | `npm ci`; `npm run build`; installed Edge version; `node scripts/launch-browser.mjs`; overflow, news-state, contact, unavailable-source browser checks; `node scripts/check-images.mjs`. |

These workflows all declare `pull_request` triggers without path filters at the
inspected revision. This table is the checklist's acceptance requirement, not a claim
that every listed job is configured as a required branch-protection context.

For `external-links`, distinguish the blocking external crawl from
`check-news-links.mjs` and the deliberately planted 404 probe, which use
`continue-on-error: true`. The final step verifies the planted failure was handled
as intended. Inspect the final job conclusion; do not call the deliberately failing
probe a regression, or call report-only news failures a clean destination check.

## 3. Preview: runner-local, not a hosted preview

- [ ] Inspect the `release-gate` run's build, server and gate steps and download its
  `release-gate-report` artifact if available. Missing report files are tolerated by
  the upload step, so an absent report is not proof that the gate passed.
- [ ] The actual CI preview command is
  `python3 -m http.server 8765 --bind 127.0.0.1` from the generated site directory.
  This is runner-local. There is no hosted preview URL produced by this workflow.
- [ ] Record the gate invocation and inspect warnings as well as the exit result:

```sh
node .release-gate/shared/website-tools/release-gate/gate.mjs \
  --site kol-tregaskes-photography \
  --base http://127.0.0.1:8765 \
  --stale warn \
  --report release-gate-report.json
```

The shared checkout is pinned to `1f7d4d007fcfe95c028ded1369126719a62a2664` in
`koltregaskes/ai-resource-hub`; do not silently substitute its current main.
This document verifies the invocation, not the complete internals of that shared gate.
`--stale warn` means a passing gate is not freshness acceptance.

Basis: [.github/workflows/release-gate.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/release-gate.yml). The separate [.github/workflows/launch.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/launch.yml) workflow supplies browser checks;
do not describe the loopback gate as equivalent to manual visual acceptance.

## 4. Independent review, then authorised promotion

- [ ] Obtain an independent review of the exact final human-authored PR head.
  Link the review and check results. This is a procedural release requirement, not
  something proven by a workflow file. Do not approve your own change as independent.
- [ ] The authorised maintainer may squash-merge only after approval and acceptable
  current-head evidence. This build/documentation job does not perform that merge.
  Preserve the PR and resulting main commit SHA.
- [ ] After any branch update, repeat affected checks and review; do not carry
  evidence forward from a different head without justification.

Automated feed exception: [.github/workflows/refresh-routed-feed.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/refresh-routed-feed.yml) calls
`bash scripts/publish-via-gate.sh "chore: refresh routed news feed" refresh-routed-feed`
after its own validation. [scripts/publish-via-gate.sh](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/scripts/publish-via-gate.sh) opens/reuses `bot/publish-refresh-routed-feed`,
waits for `release-gate` and squash-merges through the API. It does not collect the
whole human-release check set or independent human review. Document that distinction;
do not invent a review receipt or use the automation as authority to merge other work.
Do not execute that publisher manually as part of this checklist exercise.

## 5. Pages build and deployment evidence

- [ ] Locate the [.github/workflows/pages.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/pages.yml) run for the authorised release. Record run URL, event, ref,
  reported head SHA, actual checkout revision and the intended main merge SHA.
  The workflow checks out the moving branch `main` for main runs: its event/head
  metadata alone is not proof of the artifact's source revision.
- [ ] Inspect the `build` job: allowlisted build, exclusion proof, gate step and
  `github-pages` upload must succeed. Ordinary release evidence must not use
  `skip_gate=true`; that input bypasses the gate and is not accepted here.
- [ ] Inspect the `deploy` job and its Pages environment URL. A passing build alone
  is not deployment. Branch runs use `rehearse`, not `deploy`; `gate_probe=broken`
  also prevents deployment. Neither is evidence of a live release.
- [ ] Retain the exact `github-pages` artifact immediately: retention is one day.
  It contains `artifact.tar`. Also retain the release-gate report and relevant logs.
  Do not substitute a later local rebuild for the actual deployment artifact.

Triggers in [.github/workflows/pages.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/pages.yml): push to main, manual dispatch, and completion of
`Refresh routed feed` on main. That completion can be success OR failure: a failed
refresh is not itself proof that deployment was blocked. Inspect the Pages run.
The deploy job requires `refs/heads/main` and `gate_probe != broken`.
No dispatch is requested or performed by this document.

## 6. Live smoke and exact-byte proof

- [ ] Extract `artifact.tar` into a new local directory without replacing existing
  files. Use `tar -tf artifact.tar` to inspect and `tar -xf artifact.tar -C <new-directory>`
  in an approved local workspace. The artifact source is the Pages run in step 5.
- [ ] From a checkout containing the inspected checker, run:

```sh
node scripts/check-live.mjs <extracted-artifact-directory> https://koltregaskesphotography.com/
```

  Record the checker source revision, command, timestamp, summary and exit status.
  Accept only exit 0 with all enumerated files matched and zero mismatched/unverified.
  The checker requires HTTPS and a trailing slash, uses a four-minute deadline,
  and ignores hidden paths except `.well-known`; `.nojekyll` is therefore not
  independently compared by this command. Do not claim literally every artifact
  file was compared, or that byte equality proves freshness or source truth.
- [ ] For feed changes, run from a checkout of the intended deployed revision:

```sh
node scripts/check-public-feed-proof.mjs <private-evidence-directory>/public-feed-proof.json
```

  It reads this checkout's `news-digests/news-feed-latest.json`, not an arbitrary
  artifact argument. Accept only exit 0 and `status: match`. It rejects stale
  generation and requires the committed feed hash to match its fixed HTTPS destination.
  Compare against the deployment artifact and note any intervening refresh; do not
  silently compare today's checkout with yesterday's release.
- [ ] The daily [.github/workflows/routed-feed-freshness.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/routed-feed-freshness.yml) workflow is separate evidence: it runs freshness and
  public-feed proof and retains `public-feed-proof` for 30 days. One passing run
  proves neither a multi-day observation window nor notification delivery.

Basis: [scripts/check-live.mjs](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/scripts/check-live.mjs), [scripts/check-public-feed-proof.mjs](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/scripts/check-public-feed-proof.mjs), [.github/workflows/routed-feed-freshness.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/routed-feed-freshness.yml) and the README's artifact-download procedure.
If the deployment artifact has expired or a network/HTTP check fails, mark verification
incomplete. Do not replace missing evidence with a green badge or a homepage-only fetch.

## 7. Failed release and recovery

- [ ] Stop promotion when checks fail or evidence is missing. Identify whether the
  failure concerns the candidate, deployment, external destination or readback.
- [ ] For a faulty live change, the authorised owner prepares a narrowly scoped
  revert PR, obtains independent approval and checks, then uses the same Pages and
  live verification steps. Preserve fresh feed data rather than restoring an old
  tree wholesale. Record the recovery PR, commit, run, artifact and readback.
- [ ] Do not change Pages source, force-push main, restart a legacy writer, alter
  DNS, bypass the gate or rerun an old deployment assuming it republishes old bytes.

Basis: README's rollback instructions; [.github/workflows/pages.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/pages.yml) rebuilds the checked-out branch.
`git revert --no-commit <faulty-commit>` is a possible preparation command only in
an approved isolated branch with a clean tree. Inspect its complete diff before
committing; never execute it automatically or target an unverified commit.

## 8. Evidence receipt for one real release

Use this template without inventing results. Keep sensitive output out of GitHub.
No command in this document has been executed merely by writing the checklist.

```text
PR and intended change:
Release/publication approval reference:
Final reviewed PR head SHA / independent review URL:
Local command results and source revision:
PR workflow/job run URLs at that head:
Preview gate report and warnings:
Main merge SHA:
Pages run URL / event / reported head SHA / actual checkout SHA:
Build / gate / deploy conclusions (gate not skipped):
Retained github-pages artifact and release-gate report:
Checker revision / live-check timestamp / exit code / counts:
Feed proof checkout SHA / timestamp / status / hashes (if relevant):
Known gaps or intervening automated refresh:
Recovery evidence, if needed:
Operational owner's acceptance:
```

Post the evidence receipt to the existing authorised issue route; posting is a
separate confirmed action. The workflow/job links and actual command outputs from
steps 1-7 support this receipt. Documentation alone must not close hub #635.

## Corrections to the 24 December checklist

1. Use `npm run build` plus the test command, not validation alone; public artifact
   construction is a separate `build-public.mjs` invocation.
2. Include `Launch acceptance`, which is a current PR workflow.
3. Treat independent review and the full check set as procedural requirements;
   the bot script explicitly waits only for `release-gate`.
4. Capture actual checkout SHA and one-day artifact retention, not just run head SHA.
5. A green release gate uses stale warnings; obtain separate feed proof.
6. Scope live-byte proof honestly: the checker excludes most hidden files.

The current README still describes legacy branch Pages/direct publishing. This
runbook follows [.github/workflows/pages.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/pages.yml) and [.github/workflows/refresh-routed-feed.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/refresh-routed-feed.yml) instead. It neither edits the README nor calls
legacy `publish:digests`, `refresh:news` or `refresh:news:scrape` as release steps.
Those commands can have publishing side effects and are not validation substitutes.

## Pinned source index

Sources were opened in full; source inspection is not execution or CI verification.
Recheck these files when workflows change.

- [.github/workflows/release-gate.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/release-gate.yml)
- [.github/workflows/site-validation.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/site-validation.yml)
- [.github/workflows/seo.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/seo.yml)
- [.github/workflows/security.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/security.yml)
- [.github/workflows/launch.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/launch.yml)
- [.github/workflows/pages.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/pages.yml)
- [.github/workflows/refresh-routed-feed.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/refresh-routed-feed.yml)
- [.github/workflows/routed-feed-freshness.yml](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/.github/workflows/routed-feed-freshness.yml)
- [scripts/publish-via-gate.sh](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/scripts/publish-via-gate.sh)
- [package.json](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/package.json)
- [scripts/build-public.mjs](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/scripts/build-public.mjs)
- [scripts/check-live.mjs](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/scripts/check-live.mjs)
- [scripts/check-public-feed-proof.mjs](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/scripts/check-public-feed-proof.mjs)
- [README.md](https://github.com/koltregaskes/kol-tregaskes-photography/blob/b0c1b93859f8c81954dcc373ea69f573565520e7/README.md)
