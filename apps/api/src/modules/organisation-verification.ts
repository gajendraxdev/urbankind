import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { z } from "zod";
import type { OrganisationVerification } from "@urbankind/shared";
import { query } from "../domain.ts";
import { conflict } from "../errors.ts";
import { lockOrganisation } from "../services/organisation-access.ts";
import { requireViewer } from "./access.ts";

const paramsSchema = z.object({
  slug: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .max(100),
});
const submissionSchema = z.object({
  registrationNumber: z.string().trim().min(4).max(120),
  note: z.string().trim().min(20).max(2000),
  expectedRevision: z.number().int().nonnegative().optional(),
});

export async function organisationVerificationRoutes(app: FastifyInstance) {
  app.get("/workspace/:slug/verification", async (request, reply) => {
    const user = requireViewer(request),
      { slug } = paramsSchema.parse(request.params);
    const data = await app.db.transaction(async (tx) => {
      const org = await lockOrganisation(tx, slug, user.id);
      if (org.kind === "government")
        throw conflict("View authority identity and service scope in the Authority section.");
      const [row] = await query<{
        verified: boolean;
        verification_status: string;
        review_revision: number;
        registration_number: string | null;
        verification_note: string | null;
      }>(
        tx,
        sql`SELECT verified,verification_status,review_revision,registration_number,verification_note FROM organisations WHERE id=${org.id}`,
      );
      // The existing column contains submission evidence while pending, and the
      // administrator's response after a decision. Keep both private and label them correctly.
      const reviewed =
        row.verification_status === "rejected" || row.verification_status === "verified";
      const result: OrganisationVerification = {
        status: row.verification_status,
        verified: row.verified,
        revision: Number(row.review_revision),
        registrationNumber: row.registration_number ?? "",
        evidenceNote: row.verification_status === "pending" ? (row.verification_note ?? "") : "",
        reviewNote: reviewed ? (row.verification_note ?? "") : "",
      };
      return result;
    });
    reply.header("Cache-Control", "private,no-store");
    return reply.data(data);
  });

  app.post("/organisations/:slug/verification", async (request, reply) => {
    const user = requireViewer(request),
      { slug } = paramsSchema.parse(request.params);
    const b = submissionSchema.parse(request.body);
    await app.db.transaction(async (tx) => {
      const org = await lockOrganisation(tx, slug, user.id);
      if (org.kind === "government")
        throw conflict(
          "Submit your authority identity and service scope from the Authority section.",
        );
      const changed = await query(
        tx,
        sql`UPDATE organisations SET registration_number=${b.registrationNumber},verification_note=${b.note},verification_status='pending',review_revision=review_revision+1 WHERE id=${org.id} AND NOT verified AND (${b.expectedRevision ?? null}::integer IS NULL OR review_revision=${b.expectedRevision ?? null}) RETURNING id`,
      );
      if (!changed.length)
        throw conflict(
          "This verification request changed or was already approved. Reload its current status before continuing.",
        );
      await tx.execute(
        sql`INSERT INTO audit_logs(actor_id,action,target,detail) VALUES(${user.id},'organisation.verification_submitted',${slug},'Identity evidence submitted for manual review.')`,
      );
    });
    return reply.data({ saved: true });
  });
}
