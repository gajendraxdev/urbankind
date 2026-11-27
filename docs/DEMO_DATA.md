# Small live demo dataset

The opt-in dataset contains six fictional organisations, eighteen public example profiles,
twelve reports, six volunteer events, three campaigns, six simulated gifts, six resource
requests, six updates, eighteen read-only comments and six example signups. Each organisation
has a coordinator and two neighbours in one of Pune, Mumbai, Bengaluru, Delhi, Hyderabad or
Chennai. All people use varied fictional display names; login addresses use the operator's
private base email with distinct `+org-demo-01` and `+user-demo-01` tags.

Every seeded public name or description is labelled Demo. Existing bundled photography is
illustrative, not evidence of these places or events. No real organisation verification,
payments or AI analysis are claimed. Demo activity remains excluded from impact statistics,
hotspots and civic intelligence. Real records continue to appear alongside clearly marked
examples. Login email addresses are excluded from public profile serializers.

Demo remarks belong to the seeded records; there is no page-wide demo announcement. Sample
comments use the regular comment presentation while retaining their read-only behaviour.

Migration `0013_demo_report_cities` corrects the earlier seed's default-Pune city assignments.
It matches only the twelve exact versioned demo report slugs and the version marker, preserves
report IDs, photos and history, and leaves ordinary reports untouched. Future seeds explicitly
save each report's city. Tests and the packaged-runtime smoke test check each city separately.

## Operations

1. Add the private base email as the repository secret `DEMO_SEED_EMAIL`. Do not commit it or
   put it in workflow inputs that might appear in public logs.
2. Deploy the successful CI artifact using the normal deployment workflow.
3. Run **Manage demo data** on `main` with action `seed`, batch `original`.
4. Use action `hide` to remove that batch from normal discovery, or `show` to restore it.

The workflow requires the current deployed release to match its commit. It runs the compiled
command on the VM; it does not install dependencies or build there. An advisory transaction
lock serialises seeding, and the version marker makes reruns a no-op. Identity or slug
collisions abort the transaction instead of overwriting accounts or appending duplicates.
The seed never creates sessions/login codes, sends email, calls Google/OpenAI, or uploads
objects to R2. It does not erase any data. Hidden demo detail URLs retain their demo labels.

Demo civic targets use the reserved `uk-demo-v1-` namespace. Their public write actions are
disabled on both the API and UI. Resource pledges are independently blocked by parent demo
status. Demo conversations have their own read-only renderer and API. Private login aliases
grant no administrator privileges; normal email authentication and the exact admin allowlist
continue to apply.

To increase the dataset later, implement a new version with its own namespace and tests.
Do not remove the version marker or rename existing identities as a way of reseeding.

## Additive interactive batch

Batch `expansion` inserts 24 additional reports, six linked practice activities, eighteen sample
comments and six example signups across the same six cities. It creates **no organisations or
profiles**: all eighteen existing fictional people are reused as authors, and the existing six
organisations host the new activities. No v1 rows, profile details, organisation covers, markers
or conversations are updated. A conflicting slug, missing dependency or different operator
email aborts the whole transaction. Repeating a successful expansion is a no-op.

Run **Manage demo data** with action `seed`, batch `expansion` after deploying its tested
artifact. The new namespace is `uk-demo-v2-` and the separate marker is `demo_data_v2`.
Actions `show` and `hide` affect only the selected batch. Both visibility and participation
require its enabled, version-2, interactive marker. No migration or automatic startup seed
enables practice on old content.

Signed-in people can comment, reply, edit their own comments, and join or withdraw from the
new practice activities. Normal moderation, authentication, capacity and date checks apply.
The UI labels these fictional activities as practice; signup is not an agreement to attend
an actual event. Repair, authority handling, confirmation and financial workflows remain
blocked for demo records. New signups remain excluded from real volunteer and impact totals.

Thirty distinct bundled images cover road damage, waste, standing water, damaged pavements
and cleanup activities. Each new report and activity uses its own image. The selection is
stable after insertion, rather than changing randomly on every visit. They illustrate a
subject, not an actual incident or an organisation's identity. Wikimedia Commons source,
creator, licence and resize details are recorded in
`apps/web/public/media/demo-v2/sources.json`. Photo details link to `/photo-credits`; the
photographs retain their individual public-domain or Creative Commons terms.

The isolated expansion suite compares every pre-existing row against its original snapshot,
checks all eighteen author references and thirty image hashes, verifies rerun/collision
behaviour, and exercises authenticated participation and disabled-batch protection.
