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

This downloads the latest Pages run's `github-pages` artifact (kept one day), unpacks it and compares it with the live site:

```sh
RUN=$(gh run list --workflow pages.yml --branch main --limit 1 --json databaseId --jq '.[0].databaseId')
GOT="$(mktemp -d)"
LIVE="$(mktemp -d)"
gh run download "$RUN" --name github-pages --dir "$GOT"
tar -xf "$GOT/artifact.tar" -C "$LIVE"
node scripts/check-live.mjs "$LIVE" https://koltregaskesphotography.com/
```

It must exit 0 with nothing mismatched or unverified.

## Undo

Open a PR that reverts the merge commit, then repeat steps 2, 4 and 5.
