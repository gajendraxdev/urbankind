import type { Metadata } from "next";
import Link from "next/link";
import { LegalContact, LegalPage, type LegalSection } from "@/components/legal-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Privacy",
  description:
    "How UrbanKind handles account details, location, public reports, photos and optional profiles.",
};

const sections: LegalSection[] = [
  {
    id: "overview",
    title: "Your information, at a glance",
    content: (
      <>
        <p>
          UrbanKind connects people and organisations around civic reports and community action. We
          use information to provide accounts, show relevant local activity, coordinate
          contributions, protect the service and record progress.
        </p>
        <p>
          Your login email is not part of your public profile. Reports, photos and locations become
          public after publication checks or admin approval. Pending submissions are visible only to
          their reporter and authorised administrators. Optional personal profiles start private;
          you choose whether to publish them.
        </p>
      </>
    ),
  },
  {
    id: "collection",
    title: "What we collect and why",
    content: (
      <ul>
        <li>
          <strong>Accounts:</strong> email, display name, sign-in records and session information
          let you access your account. Google sign-in, when enabled, supplies identity information
          such as your verified email, name and available profile photo. When your account has no
          photo and you have not removed one, we may copy the Google photo into UrbanKind’s image
          storage. You can replace or remove it in Settings; later sign-ins preserve that choice.
        </li>
        <li>
          <strong>Location:</strong> a browsing location helps show nearby activity. Device location
          is requested only when you choose that option. Report and mission coordinates identify the
          place you are contributing to, independently of your home community.
        </li>
        <li>
          <strong>Profiles:</strong> optional photos, bios, skills, interests, languages,
          availability and links describe how you want to participate. Organisation records can
          include a story, service areas, team memberships and deliberately entered public contact
          details.
        </li>
        <li>
          <strong>Activity:</strong> reports, confirmations, mission registrations, contributions,
          updates, evidence and review decisions support community workflows and their history.
        </li>
        <li>
          <strong>Operations:</strong> hosting and application logs may record request details such
          as network address, time, route and errors to operate and protect the service.
        </li>
      </ul>
    ),
  },
  {
    id: "public",
    title: "What other people can see",
    content: (
      <>
        <p>
          Published reports include public evidence, their precise location, description, status and
          the reporter display name. Public missions, organisation profiles, updates and
          contribution requests are visible to visitors. Avoid including home addresses, personal
          contact details, faces or vehicle plates unless appropriate and you have permission.
        </p>
        <p>
          A personal profile is published only when you choose public visibility. Sharing your broad
          community and publishing individual external links are separate choices. Private profiles
          and unpublished links are excluded from public profile responses. Authorised
          administrators and organisation managers can access information needed for their roles.
        </p>
        <p>
          Public comments and replies display your name and current profile photo, even if your
          personal profile is private. This does not publish your profile page or its private
          details. Organisation links marked members-only are returned only to current organisation
          members. Authority application evidence, review contacts and reviewer notes are available
          only to organisation managers and platform administrators; approved services, public work
          updates and completion evidence are public.
        </p>
        <p>
          Public content can be copied, indexed or shared by others. Making a profile private cannot
          remove copies already made elsewhere.
        </p>
      </>
    ),
  },
  {
    id: "providers",
    title: "Services that help UrbanKind work",
    content: (
      <>
        <p>
          Depending on configuration, service providers process information needed for their
          function: an email provider delivers sign-in codes; Google provides sign-in, place search,
          geocoding or maps; map tiles may come from OpenStreetMap-related providers; hosting and
          Cloudflare R2 or compatible storage keep application data and photos.
        </p>
        <p>
          When image analysis is enabled, a processed report photo and the submitted title,
          description, category, address and neighbourhood are sent to the OpenAI API for a
          relevance and consistency check. Results help decide whether to publish or request admin
          review; they cannot verify where a photo was taken. The request asks OpenAI not to store
          the response, but this does not itself guarantee that all provider-side retention is
          disabled. Provider terms and processing settings also apply. AI is assistive and does not
          certify accuracy or automatically redact faces and plates.
        </p>
        <p>
          Maps, external fonts and linked community services can receive browser connection details.
          Following a WhatsApp, Discord, Instagram or other external link takes you to that service
          and its own privacy terms. Providers may process data in countries other than your own.
        </p>
      </>
    ),
  },
  {
    id: "storage",
    title: "Cookies and browser storage",
    content: (
      <>
        <p>
          UrbanKind uses a session cookie for sign-in and a community cookie for browsing context.
          The server stores a hash of the session token; session validity is limited to 14 days.
          Sign-in codes expire after 10 minutes. Expiry limits validity and does not guarantee
          immediate deletion of every expired database record.
        </p>
        <p>
          Your chosen browsing location and an unfinished report can be kept in local browser
          storage. A draft photo can be saved in IndexedDB so you can return after signing in.
          Shared-device users should sign out and clear site data when appropriate. Clearing browser
          storage can remove an unsent draft.
        </p>
      </>
    ),
  },
  {
    id: "retention",
    title: "How long information is kept",
    content: (
      <>
        <p>
          Account, organisation and civic activity records are kept to provide the service, maintain
          evidence and review history, and address operational or legal needs. There is currently no
          automatic account deletion workflow or single fixed deletion period for all records.
        </p>
        <p>
          Removing a comment replaces it with a public placeholder and preserves replies. Its text
          remains stored for author restoration and moderation. Hidden comments and abuse reports
          remain available to authorised reviewers; reporting reasons are not posted publicly.
        </p>
        <p>
          Tracked uploads that remain unattached for more than seven days are eligible for
          background cleanup. Photos attached to civic reports and completion evidence are retained
          as part of their history, including earlier resolution rounds. Cleanup depends on the
          worker running successfully. Private storage does not make published evidence private;
          authorised media links can remain valid until their expiry.
        </p>
      </>
    ),
  },
  {
    id: "choices",
    title: "Your choices and requests",
    content: (
      <>
        <p>
          You can browse without choosing a home community, decline device-location access, edit
          optional profile details, keep your profile private and unpublish external links. Manage
          available preferences in <Link href="/settings">Settings</Link> and your{" "}
          <Link href="/you">account</Link>.
        </p>
        <p>
          For access, correction, deletion, withdrawal or concerns beyond the available controls,
          submit a private request in Settings, Privacy, or use the contact details below when
          available. Requests may need identity checks and may be limited where records must be
          retained. We cannot promise to erase public evidence or copies held by other services
          automatically.
        </p>
      </>
    ),
  },
  { id: "contact", title: "Operator and contact", content: <LegalContact /> },
  {
    id: "changes",
    title: "Updates to this notice",
    content: (
      <p>
        We update this notice when the service or its data handling changes and show the revision
        date above. Read the <Link href="/terms">Terms of use</Link> for participation rules and
        service limits.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      kind="privacy"
      title="Privacy policy"
      summary="What you share, what becomes public, and the choices you have."
      sections={sections}
    />
  );
}
