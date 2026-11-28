# Loading and image delivery

Discovery lists use database cursor pagination. The default page has 12 records; `limit` accepts 1–50 and is applied in SQL before rows are returned. Home uses bounded previews of four issues, four upcoming missions and three organisations. Full totals remain independent from those previews.

Maps use their own lightweight report-point contract and visible-area query. Panning or zooming schedules a debounced area read. List pagination does not hide resolved reports. The map query remains bounded, applies publication and selected-location filters on the server, and identifies partial results.

Map refreshes retain the last successful pins while updating. Failures show a retry action and identify the retained results as previous results. A successful empty response clears old pins normally; changing scope remounts the map so another location's pins are never retained.

Organisation details return bounded initial issue and mission collections with separate totals and continuation cursors. `GET /organisations/:slug/issues` and `/missions` accept validated `limit` and `before` queries. Issue ordering keeps open reports above resolutions; mission cursors retain chronological start-time and ID ordering with full timestamp precision. Each collection has its own Load more action.

## Image sizes

| Use             | Maximum long edge | Format |
| --------------- | ----------------- | ------ |
| Map pin, avatar | 128 px            | WebP   |
| Card or list    | 384 px            | WebP   |
| Detail          | 1,600 px          | WebP   |

Derivatives retain the complete frame and do not upscale. Original image references remain unchanged. Full-screen evidence viewing can still request the original. Cards and below-the-fold photos use browser lazy loading and asynchronous decoding.

Bundled cards expose responsive sources using each encoded file's actual width, including portrait images. Browser size hints follow the card layout breakpoints. Wide uploaded-image tiles explicitly request detail-sized bytes when dimensions are unavailable; compact report cards and map pins retain their smaller roles. No request-time image encoder or shared cache is introduced for private uploads.

## Bundled seed assets

Run `pnpm assets:prepare` locally to generate derivatives beside each source under `apps/web/public/media`. Filenames hash the actual encoded bytes, so codec or recipe changes produce new immutable URLs. `image-variants.json` records the recipe, each preserved source hash, its variants, dimensions and byte counts. The generated small client lookup selects the right sibling. A detail image already smaller than its recompression is reused instead of making it heavier.

`pnpm assets:verify` checks the bytes, dimensions, hashes and association of every size. The existing provenance files and originals are preserved. Variant generation does not reseed people, organisations, issue content or counters. Deployment transfers the prepared static files; no batch image conversion runs during application startup. Only hashed bundled variants receive public immutable cache headers.

## Uploaded images

Uploaded originals and their derivatives remain in the same configured provider. `/media/<original-key>?size=thumb`, `card` or `detail` authorises the original first; private profile and unpublished evidence rules still apply. Direct derivative storage keys do not grant public access. Signed object-storage redirects and private media remain uncached by shared caches. Missing legacy derivatives fall back to the original until controlled backfill completes.

Preparing files and changing the database's seed content are separate operations. Existing fictional-content remarks, ownership and public references remain intact.
