import type { Metadata } from "next";
import Link from "next/link";
import { LegalContact, LegalPage, type LegalSection } from "@/components/legal-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Terms of use",
  description:
    "Guidelines for using UrbanKind, reporting responsibly and taking part in community action.",
};

const sections: LegalSection[] = [
  {
    id: "service",
    title: "Using UrbanKind",
    content: (
      <>
        <p>
          These terms describe use of UrbanKind, an independent platform for civic reporting and
          community participation. By using the service, you agree to follow these terms. If you do
          not agree, do not create an account or submit content.
        </p>
        <p>
          UrbanKind is not a municipal authority, emergency service or guarantee that an issue will
          be resolved. Community reports do not replace an official complaint. For urgent danger,
          contact the appropriate local emergency service directly.
        </p>
      </>
    ),
  },
  {
    id: "accounts",
    title: "Accounts and representation",
    content: (
      <>
        <p>
          Provide accurate account information, protect your sign-in codes and use only accounts you
          are authorised to access. You must be legally permitted to use the service; where
          applicable, a parent or guardian must authorise a minor’s participation.
        </p>
        <p>
          Register or manage an organisation only with permission to represent it. Participation
          preferences and organisation registration do not grant administrative authority or
          official government status. Organisation verification is a manual platform review, not a
          government endorsement or a guarantee of every claim.
        </p>
      </>
    ),
  },
  {
    id: "content",
    title: "Reports, photos and community content",
    content: (
      <>
        <p>
          Share honest observations and only content you own or have permission to use. Clearly
          distinguish first-hand evidence from opinion. Do not submit fabricated evidence,
          impersonation, harassment, hate, threats, spam, unlawful material or unnecessary private
          information about others.
        </p>
        <p>
          You retain ownership of your content. You give UrbanKind permission to store, process,
          display and share it as needed to provide the features and visibility you choose,
          including public civic evidence and configured image analysis. This permission is subject
          to your rights under applicable law and the <Link href="/privacy">Privacy notice</Link>.
        </p>
        <p>
          Public reports, photos and precise report locations can be viewed and shared by others. Do
          not upload sensitive documents or information that should remain confidential. Review an
          image before submitting it; automatic redaction is not provided.
        </p>
      </>
    ),
  },
  {
    id: "participation",
    title: "Safe, responsible participation",
    content: (
      <>
        <p>
          Volunteer only within your abilities, permissions and local rules. Confirm mission
          arrangements with the organising organisation. Do not enter private property without
          permission or undertake hazardous infrastructure work such as electrical, road, drainage
          or water-line repairs.
        </p>
        <p>
          Organisers are responsible for accurate mission information, permissions, safe
          coordination and their commitments. Community confirmations and resolution checks reflect
          user observations; they are not professional inspections, safety certifications or proof
          that every condition has been fixed.
        </p>
      </>
    ),
  },
  {
    id: "contributions",
    title: "Contributions and fundraising",
    content: (
      <>
        <p>
          The current platform supports material and skill pledges and demonstration fundraising.
          Financial contribution features are simulations: UrbanKind does not collect or settle real
          payments through them. Displayed simulated amounts are not receipts, tax documents or
          proof of a real donation.
        </p>
        <p>
          Coordinate any real-world exchange directly with the responsible organisation and check
          its details independently. Do not represent a simulated pledge as money received.
        </p>
      </>
    ),
  },
  {
    id: "automated",
    title: "AI, maps and external services",
    content: (
      <>
        <p>
          AI descriptions, classifications and other suggestions can be wrong or incomplete. Check
          them before relying on them. Map locations, community names and hotspots can be
          approximate. They are not official boundaries, risk assessments or a complete survey of
          city conditions.
        </p>
        <p>
          External websites and community links are operated by others. Their availability, content
          and terms are outside UrbanKind’s control. Linking to a service does not endorse
          everything published there.
        </p>
      </>
    ),
  },
  {
    id: "moderation",
    title: "Access and content review",
    content: (
      <>
        <p>
          UrbanKind may review, restrict or remove content and suspend access to address misuse,
          security problems or legal requirements. Administrative actions and civic review history
          can be recorded. Review availability and response times are not guaranteed.
        </p>
        <p>
          We do not promise that all content has been checked before publication. Raise concerns
          through the contact channel below once it is available; do not retaliate against reporters
          or reviewers.
        </p>
      </>
    ),
  },
  {
    id: "availability",
    title: "Availability and responsibility",
    content: (
      <>
        <p>
          We aim to provide a useful service, but it may change, be interrupted or contain errors.
          Keep copies of information you need. UrbanKind does not guarantee a particular outcome,
          organisation performance, uninterrupted access or the accuracy of all user content.
        </p>
        <p>
          To the extent permitted by applicable law, UrbanKind is not responsible for losses arising
          from inaccurate third-party content, external services or arrangements between
          participants. These terms do not exclude liability or rights that cannot lawfully be
          excluded.
        </p>
      </>
    ),
  },
  { id: "contact", title: "Operator and contact", content: <LegalContact /> },
  {
    id: "changes",
    title: "Changes to these terms",
    content: (
      <p>
        We may update these terms as features and responsibilities change. The date at the top
        identifies the latest revision. Review the terms when returning to the service. Applicable
        legal rights continue to apply.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      kind="terms"
      title="Terms of use"
      summary="The shared responsibilities that help UrbanKind work for everyone."
      sections={sections}
    />
  );
}
