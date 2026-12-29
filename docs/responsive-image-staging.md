# Responsive gallery image staging

Launch work: rooms-os-hub #1507 / #638. Photo selection and approval remain #1544 / #485.

The public gallery intentionally stays unpublished and noindex until the approved photo set arrives. Do not restore placeholder photos as finished work.

## Prepare one approved repo image

Run from the repository root:

```powershell
node scripts/prepare-gallery-image.mjs images/<approved-file>.jpg .local/image-staging/<new-name>
```

The command accepts an explicit file inside the repo images directory. It does not scan photo libraries or access Drive. Output must be a new directory under ignored local staging; reruns refuse to overwrite it. Originals remain untouched. Partial outputs after an encoder failure stay available for inspection; use a new output directory when retrying.

Each image produces 800, 1600 and 2400px widths, capped at its oriented source width with duplicate sizes removed. AVIF, WebP and JPEG variants use sRGB with source metadata removed. EXIF orientation is applied before resizing. The manifest records actual dimensions, byte sizes and srcset candidates for each format.

## Import after selection approval

Review the derivatives and confirm source rights/selection approval. In a separate PR, copy each approved output folder, including its manifest.json, to `images/gallery/<slug>/`. Add one entry per photo to `launch/gallery-photos.json`, in display order:

```json
[{ "slug": "folder-name", "category": "landscape", "title": "Caption title", "meta": "Optional place", "alt": "What the photograph shows" }]
```

Then run `npm run gallery:update`. It writes AVIF, WebP and JPEG sources with srcset, sizes, width and height into gallery.html. The first picture loads eagerly and the rest load lazily. `npm run check` fails if the page and the list disagree. The page heading, its noindex tag, the navigation and the sitemap still describe an unpublished gallery, so change those in the same PR. Originals stay outside derivative output.

`npm run gallery:browser` checks format fallback, layout stability, sizes, the enlarged preview and page weight, using test patterns generated in code. The sizes list in `scripts/gallery-markup.mjs` must follow the gallery columns in styles.css.

Run npm run build, node scripts/check-images.mjs and npm run test:launch. Compare actual gallery bytes against the original baseline before claiming the 40% reduction required by #638. The current empty public gallery cannot establish that comparison.

## Verification, 14 November 2026

The synthetic regression fixture checks orientation, all three formats, actual responsive widths, no upscaling, original byte preservation, metadata removal, sRGB and overwrite refusal. No personal photos are chosen or published by this batch. Browser gallery layout, final captions/alt approval and measured real-photo savings remain blocked on approved selection. About/contact source and SEO build checks already pass; contact receipt and final-domain live SEO still need their launch evidence. No DNS, mail, first-public-deploy or launch approval action is included.
