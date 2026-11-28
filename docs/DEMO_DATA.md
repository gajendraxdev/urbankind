# Seeded sample records

The original batch contains six fictional organisations, eighteen profiles, twelve reports,
six activities, three campaigns, six simulated gifts, six resource requests, six updates,
eighteen comments and six initial signups. The additive batch contributes twenty-four reports,
six activities, eighteen comments and six signups using the original people and organisations.
The cities are Pune, Mumbai, Bengaluru, Delhi, Hyderabad and Chennai.

## Larger interactive showcase

The explicit `showcase` batch adds 60 profiles, 10 organisations, 180 issues, 48 future events,
100 updates, 300 comments, 150 replies, 180 registrations, 400 confirmations, 30 resource requests,
75 pledges and 20 itemised example budgets. It reuses the original sample accounts and groups
alongside the new ones. New private email aliases use the configured base address with distinct
`user-demo-1001` to `user-demo-1060` plus tags; those addresses are never public profile fields.

The issue distribution is 55 reported, 35 action planned, 35 in progress, 20 resolution submitted,
30 verified resolved and 5 reopened, spread across Mumbai (90), Pune (60) and Bengaluru (30).
Later-stage examples have corresponding fictional histories, clearly illustrative outcome
photographs and independent sample review records. They claim no actual incident or real repair.
Existing issue records, people, remarks, ownership and verification remain unchanged.

Only unchanged legacy cover images on the six original fictional groups are enriched. Custom
covers and real organisations are preserved. New sample members are added to eligible sample
groups, with team revisions advanced so already-open management forms cannot silently overwrite
the changes. Profile portraits are registered as owned media and copied as prepared JPEG bytes
to the normal shared upload directory; the VM does not generate or process the illustrations.

All records use normal authentication, membership, discussions, capacity and verification rules.
Organisation metrics now show the total number of organisations and are labelled accordingly;
verification badges and fundraising eligibility still require manual identity review. There is no
real-only exclusion in discovery or metrics, and no new payments or notification emails are seeded.

The batch is transactional, namespace guarded and idempotent. A failed operation removes only
its own newly prepared portrait files. The original two batches remain insert-only. The third
batch's limited cover enrichment and membership additions are explicitly tested and audited.

After a successful CI build and deployment, run **Manage demo data** on main with `action=seed`
and `batch=showcase`. The workflow uses the existing private `DEMO_SEED_EMAIL`, checks the exact
deployed commit, and runs only the compiled seed command. Startup and migrations never seed.
Running it again returns `inserted: false` without duplicating content or image files.

## Application behavior

### Explicit submission support activation

The `enable-support` maintenance action with `batch=showcase` prepares the existing
six original and ten showcase organisations for the owner's requested mock checkout
demonstration. It records an explicit fictional-identity approval, enables direct support,
and also enables support for already-verified real organisations owned by the configured
base account. It never verifies unrelated real organisations or changes event statuses.
Existing demo remarks, images, ownership, discussions and historical contributions remain intact.

Deploy the tested command first, then run **Manage demo data** with `action=enable-support`
and `batch=showcase`. Approval and support settings are atomic, guarded by the expected seed
identities and recorded in audit logs. `demo_support_activation_v1` stores the before-state
for recovery. Rerunning is a no-op, so later owner settings are not silently reset.
Cancelled, closed and completed events remain ineligible. No payment or notification is seeded.
These sample approvals demonstrate application workflows and do not certify real-world identity.

For an existing verified organisation owned by a different account, `enable-verified-support`
requires its exact `organisation` slug. This separate one-time operation changes only mock
support settings, preserves identity decisions, and saves the previous settings under
`verified_support_activation_<slug>`. It cannot verify an unverified organisation.

Seeded records use normal discovery, search, maps, nearby suggestions, counts, charts and
workflows. Their provenance does not grant or remove permissions. They retain the existing
remarks in their content. There is no separate runtime demo mode or read-only UI.

Authentication, ownership, membership, publication/moderation, discussion locks, future dates,
capacity, owned evidence, manual organisation/authority approval and independent resolution
verification still apply. Existing stored locks remain locked until a permitted moderator
changes them through the normal workflow. No account becomes an administrator or an
organisation manager just because it uses the same email base.

Verified totals still require the appropriate recorded status. Contributions retain the
platform's existing simulation behavior; no real payment collection or settlement is added.
Bundled and uploaded report photos can use the normal analysis worker when configured.

## Preservation

The earlier batches' names, summaries, remarks, emails, identifiers and ownership are preserved.
Their issues and image references are unchanged. The only original organisation image changes
are the limited showcase cover enrichment described above. Public login addresses remain
excluded from profile/comment responses. Existing aliases retain their original plus tags.

The original seed functions remain insert-only and idempotent. Their namespaces and version markers
remain for seeding bookkeeping. Historical show/hide commands update that metadata only;
they no longer hide records or disable actions. Use ordinary moderation/lifecycle controls
to manage records.

The original migration correcting report cities remains historical. Future seeding requires
a separately versioned insert-only batch; do not remove a marker to recreate existing data.

## Assets and verification

Thirty distinct photos in the additive batch have source and licence details in
`apps/web/public/media/demo-v2/sources.json`, linked through `/photo-credits`.
The assets and their references are unchanged.

The new collection has 345 distinct licensed photographs and 70 original profile/organisation
illustrations, with JPEG renderings for the 60 profile illustrations. Sources, licences, edits and
hashes are recorded in `apps/web/public/media/demo-v3/sources.json` and linked from `/photo-credits`.
`node scripts/verify-seed-assets.mjs` checks exact category counts, duplicate source/image hashes,
file sizes, dimensions, file existence and source attribution without network requests. CI runs
this check before packaging. All photos are illustrative; no unrelated scene is presented as
actual before-and-after proof of work in India.

Regression tests snapshot existing rows, compare the Mumbai home total with its seven-item
issue list, check insights/nearby/hotspots, and exercise normal owner/non-owner behavior,
discussion moderation, signups, pledges, resolution verification and authority review. Provider
checks run against the existing local OpenAI/R2 simulation without live provider calls.
