import { defineConfig } from "drizzle-kit";
import { databaseUrl } from "./src/url.ts";

export default defineConfig({
  schema: ["./src/schema.ts", "./src/community-schema.ts", "./src/authority-schema.ts"],
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: databaseUrl(),
  },
});
