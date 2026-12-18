import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import knex, { type Knex } from "knex";
import { config, type SeedUser } from "./config";

const migrations: Record<string, Knex.Migration> = {
  "001_initial_schema": {
    async up(k) {
      await k.schema.createTable("users", (t) => {
        t.string("id").primary();
        t.string("email").notNullable().unique();
        t.string("name").notNullable();
        t.string("role").notNullable();
      });

      await k.schema.createTable("event_briefs", (t) => {
        t.string("id").primary();
        t.string("title").notNullable();
        t.string("event_type").notNullable();
        t.string("program").notNullable();
        t.string("event_date").notNullable();
        t.string("event_time").notNullable();
        t.string("audience").notNullable();
        t.integer("registration_goal").notNullable();
        t.integer("paid_budget").notNullable();
        t.string("status").notNullable();
        t.string("created_by").notNullable().references("users.id");
        t.string("created_at").notNullable();
        t.string("updated_at").notNullable();
        t.string("approved_at");
        t.string("launched_at");
      });

      await k.schema.createTable("recommendations", (t) => {
        t.string("id").primary();
        t.string("brief_id").notNullable().references("event_briefs.id").onDelete("CASCADE");
        t.string("channel").notNullable();
        t.text("audience").notNullable();
        t.text("reason").notNullable();
        t.integer("budget").notNullable();
        t.integer("cost_per_registration").notNullable();
        t.integer("estimated_registrations").notNullable();
        t.boolean("selected").notNullable();
        t.integer("position").notNullable();
        t.unique(["brief_id", "channel"]);
        t.index("brief_id");
      });

      await k.schema.createTable("assets", (t) => {
        t.string("id").primary();
        t.string("brief_id").notNullable().references("event_briefs.id").onDelete("CASCADE");
        t.string("kind").notNullable();
        t.string("channel");
        t.text("content").notNullable();
        t.string("status").notNullable();
        t.text("errors").notNullable();
        t.integer("version").notNullable();
        t.string("generator").notNullable();
        t.string("updated_at").notNullable();
        t.string("approved_by").references("users.id");
        t.string("approved_at");
        t.string("external_ref");
        t.string("live_url");
        t.index("brief_id");
      });

      await k.schema.createTable("audit_logs", (t) => {
        t.increments("id").primary();
        t.string("user_id").notNullable().references("users.id");
        t.string("brief_id");
        t.string("action").notNullable();
        t.string("item");
        t.text("changes");
        t.string("created_at").notNullable();
        t.index("brief_id");
      });
    },
    async down(k) {
      for (const table of ["audit_logs", "assets", "recommendations", "event_briefs", "users"]) {
        await k.schema.dropTableIfExists(table);
      }
    },
  },
};

const migrationSource: Knex.MigrationSource<string> = {
  getMigrations: async () => Object.keys(migrations).sort(),
  getMigrationName: (name) => name,
  getMigration: async (name) => migrations[name],
};

function connectionConfig(): Knex.Config {
  const { databaseUrl, databaseSsl, sqliteFile } = config();
  if (databaseUrl) {
    return {
      client: "pg",
      connection: { connectionString: databaseUrl, ssl: databaseSsl ? { rejectUnauthorized: false } : false },
      pool: { min: 0, max: 10 },
    };
  }
  const filename = sqliteFile === ":memory:" ? sqliteFile : path.resolve(sqliteFile);
  if (filename !== ":memory:") mkdirSync(path.dirname(filename), { recursive: true });
  return {
    client: "better-sqlite3",
    connection: { filename },
    useNullAsDefault: true,
    pool: {
      min: 1,
      max: 1,
      idleTimeoutMillis: Number.MAX_SAFE_INTEGER,
      afterCreate(conn: { pragma: (sql: string) => void }, done: (err: Error | null, conn: unknown) => void) {
        conn.pragma("foreign_keys = ON");
        if (filename !== ":memory:") conn.pragma("journal_mode = WAL");
        done(null, conn);
      },
    },
  };
}

let instance: Knex | null = null;
let ready: Promise<Knex> | null = null;

export function db(): Knex {
  instance ??= knex(connectionConfig());
  return instance;
}

async function seedUsers(users: SeedUser[]) {
  for (const user of users) {
    await db()("users")
      .insert({ id: randomUUID(), ...user })
      .onConflict("email")
      .merge(["name", "role"]);
  }
}

export function initDb(): Promise<Knex> {
  ready ??= (async () => {
    await db().migrate.latest({ migrationSource });
    await seedUsers(config().seedUsers);
    return db();
  })();
  return ready;
}

export async function closeDb() {
  await instance?.destroy();
  instance = null;
  ready = null;
}

export function now(): string {
  return new Date().toISOString();
}
