# Iconography and public notices

Lucide React is the shared icon source. Named imports in `apps/web/components/icons.tsx` keep a reviewed set of symbols; `IconName` rejects unknown names at type checking. SVGs are decorative and hidden from assistive technology; their adjacent text or button labels supply meaning.

`apps/web/lib/iconography.ts` maps civic categories, navigation and the six reference modules. `CategoryIcon`, `ModuleIcon` and `ModuleLinks` supply consistent visual treatments. Categories keep their stored identifiers; Noise is an additive category. Sanitation remains supported for existing reports. Category icons are used in report selection, discovery filters, report cards/details and insights. Module links lead to implemented features; CityImpact links to the real activity and verified-resolution totals in city insights.

The supplied `urbankind-icon.svg` is the canonical brand artwork. Browser favicons and the Apple touch icon are rasterisations of that same SVG. `public/logo.svg` remains a compatible copy for existing direct links.

## Public notices

`/privacy` and `/terms` are public server-rendered pages, available without sign-in or an API response. They use UrbanKind as the operator name. The notices describe implemented behaviour, including public evidence, optional profiles, browser drafts, configured external providers, retained civic history and simulated fundraising. Links appear in the public footer, login/signup and the application footer.

The operator has not supplied a public contact address. Both notices explicitly disclose that gap and the absence of in-app account deletion. Set `LEGAL_CONTACT_EMAIL` in the server shared environment when a real public address is available. It is read at request time by the web server and deliberately displayed publicly. It is never inferred from `ADMIN_EMAILS`, SMTP credentials or other private settings. This environment variable is optional; no existing environment values need changing for these pages to render.

These pages document current product behaviour; adding them alone does not establish legal compliance. The operator should review them for its actual legal identity, applicable jurisdiction, contact/grievance process and provider arrangements before treating them as final legal documents.

## Google Search Console

The supplied `google927257f3e90e0261.html` is copied unchanged into `apps/web/public`, making it available without authentication at `/google927257f3e90e0261.html`. Keep it in future releases to retain HTML-file ownership verification. After deployment, verify the HTTPS URL returns the supplied content before selecting Verify in Search Console. Adding this file does not itself complete Google's verification process.
