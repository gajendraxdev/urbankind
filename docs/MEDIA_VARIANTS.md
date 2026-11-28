# Image variants

The canonical media key and clear processed JPEG remain unchanged. New uploads prepare WebP siblings in the same provider and folder:

| Use                  | Maximum long edge | Example sibling                       |
| -------------------- | ----------------- | ------------------------------------- |
| Map pins and avatars | 128 px            | `community/<original-id>-thumb.webp`  |
| Cards and lists      | 384 px            | `community/<original-id>-card.webp`   |
| Detail previews      | 1,600 px          | `community/<original-id>-detail.webp` |

All variants preserve the complete frame, avoid upscaling and remove image metadata. Shared dimensions and quality live in `packages/shared/src/media-variants.ts`. Encoding and provider writes are sequential to bound native memory use. The normal upload, direct-upload completion, Google photo import and multipart report paths advertise readiness only after the complete set is stored.

Clients request `/media/<original-key>?size=thumb`, `card` or `detail`. The API checks current ownership/public-reference authorization against the **original** key before selecting a sibling. Physical derivative paths are not public API keys. Local responses and cloud redirects remain `private,no-store`; private R2/S3 objects retain signed downloads. Removing a profile photo, hiding its public discussion or unpublishing a report revokes the same access to its thumbnails. Previously issued signed URLs retain their normal expiry behavior.

The additive `0020_media_variants` migration leaves existing media at version 0. Requests for a missing legacy variant fall back to the original immediately, without a provider HEAD request or an encode in the read path. Deleting a canonical media object also removes its three siblings.

## Existing uploaded images

Use the explicit compiled maintenance command after deploying the tested release and migration:

```bash
node /home/ubuntu/deploy/current/api/dist/backfill-media-variants.js \
  /home/ubuntu/deploy/shared/.env --confirm-variants --limit=20 \
  --expect-commit=<deployed-commit>
```

Each batch processes one parent at a time under its row lock. It preserves the original bytes, ownership, references, timestamps and record remarks, updating only variant readiness. Completed parents are skipped on later runs. A failed encode/write leaves readiness at 0 and original reads available; partial siblings are removed on a best-effort basis and can be safely regenerated. The response contains counts and an optional opaque `nextCursor`; pass it as `--after=<nextCursor>` to continue. Restart without a cursor after fixing a failed object to retry failed rows. Maximum batch size is 100. No maintenance runs during startup, migrations or page requests.

Bundled seed photography is prepared locally as a separate asset process. Its derivatives stay beside each source and are mapped by a source-hash manifest, so deploying seed assets does not re-encode images on the VM or rewrite the seeded civic records.

## Validation

Local regressions cover original-byte preservation, size bounds, aspect ratio, no upscaling, metadata stripping, ownership, public-access revocation, direct derivative denial, legacy fallback, partial-write compensation, resumable backfill and additive migrations. The existing local Postman S3 simulation also verifies real SigV4 derivative PUTs and signed WebP reads using dummy credentials; it does not establish live R2 connectivity or browser CORS configuration.
