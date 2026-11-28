# Organisation and event support

Each organisation is the intended recipient of its own support. The current payment provider is mock only: no card or bank details are requested, no money is collected, no settlement occurs and successful mock orders are never counted as real funds. Existing seeded content and historical campaign contributions remain unchanged.

## Donation lifecycle

Public organisation and event pages use the same heart-shaped Support control. Organisation owners explicitly enable direct support after UrbanKind identity verification. Published campaigns remain a separate, budgeted purpose. Event support is available through its published campaign or enabled organiser support; cancelled/closed/completed events do not accept new targeted orders.

The shared Support control checks the public server eligibility before rendering. Disabled or unverified organisations and ineligible events have no Support button. If the optional eligibility request fails, the profile remains available without that action. Checkout independently rechecks current eligibility when creating or completing an order.

An authenticated donor selects a recipient/purpose and a whole-rupee amount between 100 and 50,000. The server resolves the organisation and purpose, checks eligibility, and creates a 30-minute pending order. A per-account request UUID makes retries idempotent; reusing it with another amount or purpose returns 409. Checkout displays the recipient, purpose, amount and mock-mode notice. The donor can complete, fail or cancel the mock payment. Completed decisions are idempotent; incompatible transitions cannot change a terminal record. Retrying a failed/cancelled/expired payment creates a new order.

Only the donor can complete/cancel an order. Owners/managers can read their organisation's reporting, without donor login email or bank information. Notifications, successful mock totals and order status are written in one transaction. Real-fund totals remain zero. A payment record is explicitly labelled as a test record and is not a tax receipt.

Donors have paginated order history. Organisation workspaces have paginated support reporting and owner-controlled support settings. Campaign progress combines legacy simulated contributions with successful mock orders, labelled as simulated, and never records the same checkout twice.

Clearing checkout details after an access denial aborts and invalidates pending reads, so an older response cannot restore them. A fresh authorised read is required for recovery. Reporting outages keep unsaved support settings mounted while showing an independent retry action; account changes and access denial clear private snapshots. Expired form submissions preserve the selected organisation, workspace section and other query parameters through sign-in.

## Verification visibility

A compact workspace card shows unverified, pending, rejected and verified states on mobile and desktop. Its action opens the appropriate Verification or Authority section. Ordinary team members see status without a management action. Owners/managers can view private submission details and review feedback; outsiders cannot. Rejected requests display the review response and permit correction/resubmission. Pending requests show their state clearly.

Authority application saves refresh the top status immediately. Government workspace status also refreshes on focus, reconnect and while visible, without remounting existing drafts. If an external review changes the status, the detail panel hides stale feedback and offers an explicit reload with a draft-discard notice. Handling controls require both current verification and approved loaded service scope.

UrbanKind verification is manual identity review. Payment-provider KYC and live payment collection remain unimplemented and separate. No mock result can activate real payments.

## API contract

| Endpoint                                     | Access and behavior                                                                                                                                 |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /support/:kind/:slug`                   | Public support context; kind is organisation, mission or campaign. Includes eligibility, recipient, purpose and clearly separated mock/real totals. |
| `POST /donation-orders`                      | Donor; `{kind, slug, amount, requestKey}` creates/reuses an owned pending mock order.                                                               |
| `GET /donation-orders/:id`                   | Donor or recipient organisation manager; private order record and allowed donor actions.                                                            |
| `POST /donation-orders/:id/complete`         | Donor only; `{outcome: success or failure}` invokes the mock adapter.                                                                               |
| `POST /donation-orders/:id/cancel`           | Donor only; cancels a pending order.                                                                                                                |
| `GET /me/donations`                          | Own paginated order history.                                                                                                                        |
| `GET /workspace/:slug/support`               | Owner/manager; support settings, mock totals and paginated reporting.                                                                               |
| `POST /organisations/:slug/support-settings` | Owner only; `{enabled, message, expectedRevision}`. Identity verification required to enable.                                                       |
| `GET /workspace/:slug/verification`          | Owner/manager; private review status, current registration evidence and review response.                                                            |

Pagination uses `limit` (1 to 60, default 25) and optional owned order UUID `before`. All private responses disable caching. No provider credentials or real payment endpoint is introduced.

The legacy `POST /campaigns/contribute` immediate-write endpoint is retired with HTTP 410 and records nothing. Clients must start a donation order and use checkout; cancelled events and revoked identity cannot be bypassed through the old route. Historical contribution rows remain readable and unchanged.
