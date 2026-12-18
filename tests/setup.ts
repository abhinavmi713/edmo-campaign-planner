import { afterAll } from "vitest";

process.env.NODE_ENV = "test";
process.env.SQLITE_FILE = ":memory:";
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "";
process.env.SESSION_SECRET = "test-session-secret";
process.env.SEED_USERS = "maya@connected.example.edu|Maya Patel|marketing;sam@connected.example.edu|Sam Rivera|advisor";
process.env.LAUNCH_BASE_URL = "https://connected.example.edu/events";
process.env.LLM_API_KEY = "";

const { initDb, closeDb } = await import("../server/db");

await initDb();

afterAll(async () => {
  await closeDb();
});
