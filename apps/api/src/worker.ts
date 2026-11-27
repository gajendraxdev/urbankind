import { createDb, databaseUrl } from "@urbankind/db";
import { config } from "./config.ts";
import { processNextJob } from "./services/image-queue.ts";
import { cleanupExpiredUploads } from "./services/upload-cleanup.ts";
import { cleanupUnusedMedia } from "./services/media-cleanup.ts";
const db = createDb(databaseUrl());
let stopping = false;
process.on("SIGINT", () => {
  stopping = true;
});
process.on("SIGTERM", () => {
  stopping = true;
});
if (!config.openaiKey)
  console.log("Image worker is idle: configure OPENAI_API_KEY to enable analysis.");
let lastCleanup = 0;
while (!stopping) {
  if (Date.now() - lastCleanup > 60000) {
    lastCleanup = Date.now();
    await cleanupExpiredUploads(db).catch(() =>
      console.error("Temporary upload cleanup could not complete."),
    );
    await cleanupUnusedMedia(db).catch(() =>
      console.error("Unused image cleanup could not complete."),
    );
  }
  await processNextJob(db).catch(() => console.error("Image worker could not reach its queue."));
  await new Promise((resolve) => setTimeout(resolve, 2000));
}
await db.$client.end();
