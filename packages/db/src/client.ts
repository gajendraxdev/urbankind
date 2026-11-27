import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.ts";
import * as authoritySchema from "./authority-schema.ts";
import * as communitySchema from "./community-schema.ts";

export function createDb(databaseUrl: string) {
  const sql = postgres(databaseUrl, { max: 1 });
  return drizzle(sql, { schema: { ...schema, ...communitySchema, ...authoritySchema } });
}

export type Database = ReturnType<typeof createDb>;
