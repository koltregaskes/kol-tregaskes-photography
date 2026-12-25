# Release checklist

A merge to `main` publishes the live site (`.github/workflows/pages.yml`). **Merging needs Kol's yes. Nothing else here needs one.**

## 1. Run, in order (Node 24, Python 3)

```sh
npm ci
npm run build
node --test tests/*.test.mjs
node scripts/build-public.mjs --output /tmp/site-$(git rev-parse --short HEAD)
```

## 2. Open a PR; these must be green on the exact head commit

`release-gate` · `validate` · `seo` · `security` · `external-links` · `launch`

A green run on an older commit does not count.

## 3. Look at it

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory /tmp/site-<commit>
```

Open http://127.0.0.1:8765 at 390 and 1440 wide: home, gallery, the pages you changed, contact.

## 4. Publish

Kol's yes, then merge. In the Pages run, `build` and `deploy` must both pass. Never use `skip_gate`.

## 5. Check live

Download the run's `github-pages` artifact (kept one day), unpack `artifact.tar`, then:

```sh
node scripts/check-live.mjs <unpacked-folder> https://koltregaskesphotography.com/
```

It must exit 0 with nothing mismatched or unverified.

## Undo

Open a PR that reverts the merge commit, then repeat steps 2, 4 and 5.
