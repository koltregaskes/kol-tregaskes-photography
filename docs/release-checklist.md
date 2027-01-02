# Release checklist

A merge to `main` publishes the live site (`.github/workflows/pages.yml`). **Merging needs Kol's yes. Nothing else here needs one.**

## 1. Run, in order (Node 24, Python 3)

Run steps 1 and 3 in the same terminal.

```sh
npm ci
npm run build
node --test tests/*.test.mjs
SITE="/tmp/site-$(git rev-parse --short HEAD)"
node scripts/build-public.mjs --output "$SITE"
```

## 2. Open a PR; these must be green on the exact head commit

`release-gate` · `validate` · `seo` · `security` · `External link launch acceptance` · `launch`

A green run on an older commit does not count.

## 3. Look at it

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory "$SITE"
```

Open http://127.0.0.1:8765 at 390 and 1440 wide: home, gallery, the pages you changed, contact.

## 4. Publish

Kol's yes, then merge. In the Pages run, `build` and `deploy` must both pass. Never use `skip_gate`.

## 5. Check live

Check the run from step 4, not just the newest one: a feed refresh or a later merge starts its own Pages run. Paste this line, type that run's number (the digits at the end of its web address) and press Enter:

```sh
read -r RUN
```

Then look before downloading anything:

```sh
gh run view "$RUN" --json headSha,conclusion
gh run list --workflow pages.yml --branch main --status success --limit 1 --json databaseId,headSha
```

**Stop unless** the first shows the merge commit and `success`, and the second shows the same run number and commit. A different number means a newer release has replaced this one: check that one instead. Only then paste (the artifact is kept one day):

```sh
GOT="$(mktemp -d)"
LIVE="$(mktemp -d)"
gh run download "$RUN" --name github-pages --dir "$GOT"
tar -xf "$GOT/artifact.tar" -C "$LIVE"
node scripts/check-live.mjs "$LIVE" https://koltregaskesphotography.com/
```

It must exit 0 with nothing mismatched or unverified.

## Undo

Open a PR that reverts the merge commit, then repeat steps 2, 4 and 5.
