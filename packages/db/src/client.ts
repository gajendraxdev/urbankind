import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.ts";

export function createDb(databaseUrl: string) {
  const sql = postgres(databaseUrl, { max: 1 });
  return drizzle(sql, { schema });
}

export type Database = ReturnType<typeof createDb>;
