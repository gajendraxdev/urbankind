# Seeded sample records

The original batch contains six fictional organisations, eighteen profiles, twelve reports,
six activities, three campaigns, six simulated gifts, six resource requests, six updates,
eighteen comments and six initial signups. The additive batch contributes twenty-four reports,
six activities, eighteen comments and six signups using the original people and organisations.
The cities are Pune, Mumbai, Bengaluru, Delhi, Hyderabad and Chennai.

## Application behavior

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

This application change performs no migration, reseed or data rewrite. Seed scripts and the
existing names, summaries, remarks, emails, identifiers, ownership and image references are
unchanged. Public login addresses remain excluded from profile/comment responses. Existing
alias accounts use the operator's private base email and their original plus tags.

Both seed functions remain insert-only and idempotent. Their namespaces and version markers
remain for seeding bookkeeping. Historical show/hide commands update that metadata only;
they no longer hide records or disable actions. Use ordinary moderation/lifecycle controls
to manage records.

The original migration correcting report cities remains historical. Future seeding requires
a separately versioned insert-only batch; do not remove a marker to recreate existing data.

## Assets and verification

Thirty distinct photos in the additive batch have source and licence details in
`apps/web/public/media/demo-v2/sources.json`, linked through `/photo-credits`.
The assets and their references are unchanged.

Regression tests snapshot existing rows, compare the Mumbai home total with its seven-item
issue list, check insights/nearby/hotspots, and exercise normal owner/non-owner behavior,
discussion moderation, signups, pledges, resolution verification and authority review. Provider
checks run against the existing local OpenAI/R2 simulation without live provider calls.
