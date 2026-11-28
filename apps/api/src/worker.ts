import { createDb, databaseUrl } from "@urbankind/db";
import { config } from "./config.ts";
import { processNextJob } from "./services/image-queue.ts";
import { cleanupExpiredUploads } from "./services/upload-cleanup.ts";
import { cleanupUnusedMedia } from "./services/media-cleanup.ts";
import { processNextNotification } from "./services/notification-delivery.ts";
import { processNextGooglePhoto } from "./services/google-photo-queue.ts";
const db = createDb(databaseUrl());
let stopping = false;
process.on("SIGINT", () => {
  stopping = true;
});
process.on("SIGTERM", () => {
  stopping = true;
});
if (!config.openaiKey)
  console.log(
    "Image analysis is idle until OpenAI is configured; email, profile photos and cleanup remain active.",
  );
// Slow optional object-storage work must not stall notifications or report analysis.
async function profilePhotoLoop() {
  while (!stopping) {
    await processNextGooglePhoto(db).catch(() =>
      console.error("Profile photo worker could not reach its queue."),
    );
    if (!stopping) await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}
const photoWorker = profilePhotoLoop();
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
  await processNextNotification(db).catch(() =>
    console.error("Notification delivery could not reach its queue."),
  );
  await processNextJob(db).catch(() => console.error("Image worker could not reach its queue."));
  await new Promise((resolve) => setTimeout(resolve, 2000));
}
await photoWorker;
await db.$client.end();
