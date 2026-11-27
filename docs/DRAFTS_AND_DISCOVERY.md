# Drafts, account continuation and discovery UX

## Report drafts

Report text and its processed photo are stored together in one versioned IndexedDB record. Each document reserves its record with a Web Lock and keeps its reference in session storage. Saves atomically replace that record; reloads reclaim it. A duplicated tab forks only when another document already holds the record, preserving the original expiry. The root provider claims existing drafts even when the initial page is outside reporting. This keeps one current record per saved tab instead of accumulating versions on every save and restore.

Expired records are reclaimed before saving or forking, including when a quota-limited write would otherwise fail. Clearing deletes the owned record and reference, while a failed fork cannot delete another tab's source. Fresh orphan records created by the previous implementation retain their seven-day compatibility window. Safe saving requires IndexedDB, session storage and Web Locks; failure leaves the current form usable and explains that the draft could not be saved. Draft data is validated before restoration, and an orphaned legacy photo is never restored without report metadata.

Saving accepts incomplete text and a missing photo. Publishing still requires a signed-in account, valid report fields, a photo and confirmation of the map location. Changing coordinates resets that confirmation and clears the previous place's address and neighbourhood. Reverse geocoding fills automatic fields for the current pin while preserving manual edits for that pin. Old responses cannot fill a newer pin, and restoring the same pin preserves its text.

The saved copy is local to the current browser tab, including during sign-in and Google redirects. Closing the tab or clearing browser data may remove access to it; it is not an account-synced draft. The UI states this explicitly. Drafts older than seven days cannot be restored; expiry is not a background deletion service. Older-format drafts show a photo/location review warning because their original cross-tab pairing cannot be proven.

Storage failures keep the current form available and explain how to continue. Clearing the saved copy leaves the current form intact. Cleanup after successful creation is best effort, so a storage error cannot misrepresent a successfully created report as a failed submission.

Description suggestions are optional and leave editing and local draft saving available. Requests have a ten-second deadline and a cancel action. Saving or submitting cancels the pending request; late responses preserve edited metadata and are ignored if the description changed. The Settings sidebar resets adjacent panel margins so its grid supplies exactly one 22px gap.

## Account continuation

Shared navigation helpers preserve safe local return paths when switching sign-in/signup and finishing onboarding. An explicit action such as `/report` takes priority over organisation registration. Default organisation onboarding still leads to organisation setup. A cancelled/failed Google flow retains a safe return path and shows an actionable sign-in message.

Email inputs are frozen during requests. Verification has a visible resend cooldown, a separate change-email action and a connection retry if account options cannot load. Development verification codes remain development-only.

## Maps and legal navigation

Explore, guest home and member home render the map even with no published reports. Empty states explain the absence of reports without inventing activity or pins. With no chosen location and no reports, the map starts at world scale. Filters can be cleared in one action. Report and mission details have read-only location maps and directions links. Existing Google Maps and Leaflet fallback share the same location/zoom inputs.

Privacy and Terms remain in the landing footer and signup consent text. Signed-in users can find them in Settings; repeated application-wide legal footers are removed. Settings links, draft feedback, map captions and compact empty states use responsive layouts and accessible status messages.

## Verification

`apps/web/test/report-draft.test.ts` covers partial drafts, cross-tab text/photo isolation, repeated saves/reloads without version accumulation, cleanup before quota-limited writes, failed writes, corrupt and expired data, legacy recovery and safe authentication continuation. `report-workflow.test.ts` covers pin changes, stale geocoding, manual edits, suggestion deadlines, cancellation/retry and preservation of edits made while a request is pending. The isolated API lifecycle suite checks cancelled Google redirects and unsafe return-path rejection.

Disposable local browser checks verified partial saves and reloads, organisation signup returning to the saved report, manually entered address preservation, two-tab green/blue photo isolation, saved-copy clearing, empty-area maps for visitors and members, report/mission detail maps, legal links in Settings and 390px layouts without horizontal overflow. Detail-page data was synthetic; no production reports or accounts were modified. These checks establish application behavior, not live Google OAuth approval or provider accuracy.
