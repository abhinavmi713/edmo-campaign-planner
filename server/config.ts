import { randomBytes } from "node:crypto";
import "dotenv/config";
import { ROLES, type Role } from "@shared/domain";

export interface SeedUser {
  email: string;
  name: string;
  role: Role;
}

function parseSeedUsers(raw: string | undefined): SeedUser[] {
  if (!raw?.trim()) throw new Error("SEED_USERS is not set. Copy .env.example to .env and fill it in.");
  return raw
    .split(";")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [email, name, role] = entry.split("|").map((part) => part?.trim());
      if (!email || !name || !ROLES.includes(role as Role)) {
        throw new Error(`Invalid SEED_USERS entry "${entry}". Use email|name|role with role ${ROLES.join(" or ")}.`);
      }
      return { email: email.toLowerCase(), name, role: role as Role };
    });
}

function required(env: NodeJS.ProcessEnv, key: string): string {
  const value = env[key]?.trim();
  if (!value) throw new Error(`${key} is not set. Copy .env.example to .env and fill it in.`);
  return value;
}

function sessionSecret(env: NodeJS.ProcessEnv): string {
  if (env.SESSION_SECRET) return env.SESSION_SECRET;
  if (env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set in production.");
  return randomBytes(32).toString("hex");
}

function llmConfig(env: NodeJS.ProcessEnv) {
  const apiKey = env.LLM_API_KEY?.trim();
  if (!apiKey) return null;
  return { apiKey, baseUrl: required(env, "LLM_BASE_URL").replace(/\/$/, ""), model: required(env, "LLM_MODEL") };
}

function loadConfig(env: NodeJS.ProcessEnv) {
  return {
    port: Number(env.PORT) || 4000,
    production: env.NODE_ENV === "production",
    sessionSecret: sessionSecret(env),
    databaseUrl: env.DATABASE_URL?.trim() || null,
    databaseSsl: env.DATABASE_SSL === "true",
    sqliteFile: env.SQLITE_FILE?.trim() || "data/planner.sqlite",
    seedUsers: parseSeedUsers(env.SEED_USERS),
    launchBaseUrl: required(env, "LAUNCH_BASE_URL").replace(/\/$/, ""),
    llm: llmConfig(env),
  };
}

export type Config = ReturnType<typeof loadConfig>;

let current: Config | null = null;

export function config(): Config {
  current ??= loadConfig(process.env);
  return current;
}
