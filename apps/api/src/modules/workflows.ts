import type { FastifyInstance } from "fastify";
import { communityWorkflows } from "./community.ts";
import { contributionsWorkflows } from "./contributions.ts";
import { issuesWorkflows } from "./issues.ts";
import { missionsWorkflows } from "./missions.ts";
import { moderationWorkflows } from "./moderation.ts";
import { organisationsWorkflows } from "./organisations.ts";
export async function workflowRoutes(app: FastifyInstance) {
  await contributionsWorkflows(app);
  await organisationsWorkflows(app);
  await issuesWorkflows(app);
  await missionsWorkflows(app);
  await communityWorkflows(app);
  await moderationWorkflows(app);
}
