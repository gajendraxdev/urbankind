import { buildApp } from "./app.ts";

const { app, ready } = buildApp();
await ready;
const port = Number(process.env.PORT ?? 4000);
await app.listen({ port, host: process.env.API_HOST ?? "127.0.0.1" });
app.log.info(`API http://localhost:${port}`);
