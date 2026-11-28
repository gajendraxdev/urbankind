import { sql, type SQL } from "drizzle-orm";
import { demoVisible, interactiveDemo } from "./demo-data.ts";

/** A public comment shares the author's current photo, not their private profile. */
export function hasPublicComment(authorId: SQL) {
  return sql`EXISTS(
    SELECT 1 FROM discussion_comments avatar_comment
    JOIN discussion_threads avatar_thread ON avatar_thread.id=avatar_comment.thread_id
    WHERE avatar_comment.author_id=${authorId} AND avatar_comment.state='visible' AND (
      (avatar_thread.kind='issue' AND EXISTS(
        SELECT 1 FROM issues i WHERE i.id=avatar_thread.issue_id AND i.slug=avatar_thread.ref
        AND i.publication_status='published' AND ${demoVisible("i")}
      )) OR (avatar_thread.kind='post' AND EXISTS(
        SELECT 1 FROM posts p JOIN organisations o ON o.id=p.org_id
        WHERE p.id=avatar_thread.post_id AND p.id::text=avatar_thread.ref AND ${demoVisible("o")}
      )) OR (avatar_thread.kind='mission' AND EXISTS(
        SELECT 1 FROM missions m JOIN organisations o ON o.id=m.org_id
        WHERE m.id=avatar_thread.mission_id AND m.slug=avatar_thread.ref
        AND ((NOT m.demo AND NOT o.demo) OR ${interactiveDemo("m")})
      ))
    )
  )`;
}
