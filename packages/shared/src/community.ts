import { z } from "zod";

export const discussionKinds = ["issue", "post", "mission"] as const;
export const discussionParamsSchema = z.object({
  kind: z.enum(discussionKinds),
  ref: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .max(100),
});
export type DiscussionKind = (typeof discussionKinds)[number];
export const positiveId = z.coerce.number().int().positive().safe();
export const commentBodySchema = z.string().trim().min(2).max(2000);
export const moderationNoteSchema = z.string().trim().min(10).max(1000);
export type DiscussionComment = {
  id: number;
  parentId: number | null;
  body: string | null;
  state: "visible" | "removed" | "hidden";
  pinned: boolean;
  revision: number;
  createdAt: string;
  editedAt: string | null;
  author: { name: string; publicId: string | null; avatarUrl: string | null } | null;
  owns: boolean;
  replies: DiscussionComment[];
  replyCount: number;
};
export type DiscussionPage = {
  comments: DiscussionComment[];
  nextBefore: number | null;
  locked: boolean;
  revision: number;
  canModerate: boolean;
  canWrite: boolean;
};
