import { missions, missionSignups, type Database } from "@urbankind/db";
import { and, count, eq } from "drizzle-orm";
import { conflict, notFound } from "../errors.ts";
import { notifyUsers } from "./notifications.ts";

export async function joinMission(db: Database, slug: string, user: { id: string; name: string }) {
  return db.transaction(async (tx) => {
    const [mission] = await tx.select().from(missions).where(eq(missions.slug, slug)).for("update");
    if (!mission) throw notFound("That mission is not scheduled.");

    // Eligibility and capacity must be read after obtaining the same row lock
    // used when completion closes the mission, including requests already waiting.
    if (mission.status !== "open" || mission.startsAt.getTime() <= Date.now())
      throw conflict("This mission is no longer accepting volunteers.");
    const [total] = await tx
      .select({ n: count() })
      .from(missionSignups)
      .where(eq(missionSignups.missionId, mission.id));
    const [existing] = await tx
      .select({ userId: missionSignups.userId })
      .from(missionSignups)
      .where(and(eq(missionSignups.missionId, mission.id), eq(missionSignups.userId, user.id)));
    const volunteers = total.n + mission.baseVolunteers;
    if (existing) return { added: false, volunteers, goal: mission.volunteerGoal };
    if (volunteers >= mission.volunteerGoal) throw conflict("This mission is full.");
    await tx
      .insert(missionSignups)
      .values({ missionId: mission.id, userId: user.id, displayName: user.name });
    await notifyUsers(tx, [user.id], {
      title: "Your mission registration is confirmed.",
      href: `/missions/${mission.slug}`,
      kind: "mission_signup",
    });
    return { added: true, volunteers: volunteers + 1, goal: mission.volunteerGoal };
  });
}
