import { conflict } from "../errors.ts";

export function requireLiveRecord(record: { demo?: boolean }) {
  if (record.demo)
    throw conflict("Demo examples are read-only. Create a real community report instead.");
}
