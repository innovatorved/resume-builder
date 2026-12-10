import { type Client, createClient } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";

let _client: Client | null = null;
let _db: LibSQLDatabase<typeof schema> | null = null;

function getClient(): Client {
  if (!_client) {
    const rawUrl = process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL;
    const url = rawUrl?.trim();
    const rawAuthToken = process.env.TURSO_AUTH_TOKEN;
    const authToken = rawAuthToken?.trim();

    if (!url) throw new Error("TURSO_DATABASE_URL or DATABASE_URL is required");
    if (url.startsWith("libsql://") && !authToken) {
      throw new Error("TURSO_AUTH_TOKEN is required");
    }

    _client = createClient({
      url,
      authToken,
    });
  }
  return _client;
}

function getDb(): LibSQLDatabase<typeof schema> {
  if (!_db) {
    _db = drizzle(getClient(), { schema });
  }
  return _db;
}

export const client: Client = new Proxy({} as Client, {
  get(_target, prop, receiver) {
    const instance = getClient();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export const db: LibSQLDatabase<typeof schema> = new Proxy({} as LibSQLDatabase<typeof schema>, {
  get(_target, prop, receiver) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
