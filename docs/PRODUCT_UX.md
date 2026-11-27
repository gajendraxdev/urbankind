# Product UI and interaction patterns

The working application prioritises tasks and content. The landing page explains the product;
secondary explanations in the application are available through an explicit info button.

## Shared presentation

- `app/product.css` scopes the application layout, navigation, cards, forms and responsive rules
  under `product-surface`. Marketing layouts keep their own stylesheet.
- `components/context-help.tsx` and `app/context-help.css` provide optional, touch-accessible
  guidance. Help opens on click, receives keyboard focus, closes with Escape, and stays within the
  viewport. It does not depend on hover.
- `PageHeading` keeps the page title and primary action visible. Its description defaults to
  optional help. Use `descriptionMode="inline"` for actual content or metadata, such as a campaign
  summary or an update date. Do not hide user-generated content as help.
- Field labels, errors, publication status, public-comment notices, demo labels and simulated
  contribution disclosures remain visible. Secondary copy must not conceal a permission or an
  action's consequences.
- `SectionNavigation` provides keyboard-operated desktop sections and a custom mobile picker.
  Organisation and admin sections use the same component as account settings.
- `RetainedSections` lazily mounts visited workspace/admin sections and retains their form state.
  Organisation changes reset the scope; successful creation resets only the saved section.
  Retained maps observe container sizing when sections become visible again.
- Comments use compact bubbles with author/time above, actions below and indented replies.
  Own comments have a subtle green background. Styling does not change discussion permissions.

## Core journeys

- Navigation groups discovery, participation and progress. Reporting has a prominent action;
  the account menu exposes activity, settings, relevant workspaces and logout.
- Discovery uses one location control in the header. The optional nearby prompt can be dismissed
  without requiring location permission or preventing exploration elsewhere.
- Reporting progresses through Photo, Location and Details. Completed values remain available
  when moving backwards. Each step validates before advancing, and final submission validates
  all steps. Moving to Details must not submit the form.
- A partial report can be saved or carried into account creation. Restored locations require
  confirmation again. The existing upload, publication checks and session-expiry recovery remain
  authoritative; a successful submission is not automatically public.
- Settings separates basic profile, public profile/privacy, notifications and legal information.
  Its forms stay mounted across section changes to preserve unsaved edits.
- Issue details provide direct section links and a full-photo viewer with keyboard dismissal.

## Local verification

The redesign was checked with synthetic member, organisation-owner and admin sessions in the
isolated test fixture. Browser checks covered desktop and 320/390/850-pixel layouts, section
navigation, settings, public navigation, help focus/Escape, photo-viewer focus restoration,
photo selection, report-step navigation, draft save/reload, private report submission, normal
comments and threaded replies. No production data or provider configuration was modified.

The full local application suite, credential-free provider simulation and production build
remain the release gates described in [TESTING.md](TESTING.md). Demo comments and other demo
actions retain their existing read-only rules. Deployment is a separate operation.
