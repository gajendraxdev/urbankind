import type { FastifyInstance } from "fastify";
import { communityWorkflows } from "./community.ts";
import { contributionsWorkflows } from "./contributions.ts";
import { issuesWorkflows } from "./issues.ts";
import { missionsWorkflows } from "./missions.ts";
import { moderationWorkflows } from "./moderation.ts";
import { organisationsWorkflows } from "./organisations.ts";
import { discussionRoutes } from "./discussions.ts";
import { communityModerationRoutes } from "./community-moderation.ts";
import { authorityRoutes } from "./authorities.ts";
import { privacyRequestRoutes } from "./privacy-requests.ts";
import { supportRoutes } from "./support.ts";
export async function workflowRoutes(app: FastifyInstance) {
  await supportRoutes(app);
  await privacyRequestRoutes(app);
  await authorityRoutes(app);
  await contributionsWorkflows(app);
  await organisationsWorkflows(app);
  await issuesWorkflows(app);
  await missionsWorkflows(app);
  await communityWorkflows(app);
  await moderationWorkflows(app);
  await discussionRoutes(app);
  await communityModerationRoutes(app);
}
