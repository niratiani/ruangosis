import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  sqlClient?: ReturnType<typeof postgres>;
};

const databaseUrl =
  process.env.DATABASE_URL ??
  "postgresql://unconfigured:unconfigured@127.0.0.1:5432/ruangosis";

if (!process.env.DATABASE_URL && process.env.NODE_ENV === "development") {
  console.warn(
    "Peringatan: DATABASE_URL belum dikonfigurasi. Salin .env.example menjadi .env untuk menghubungkan PostgreSQL.",
  );
}

/**
 * Koneksi PostgreSQL tunggal (di-cache saat dev hot-reload).
 * `prepare: false` kompatibel dengan Transaction Pooler (mis. Supavisor/PgBouncer).
 */
export const sqlClient =
  globalForDb.sqlClient ??
  postgres(databaseUrl, {
    prepare: false,
    max: process.env.NODE_ENV === "production" ? 10 : 5,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.sqlClient = sqlClient;
}

export const db = drizzle(sqlClient, { schema });

export type Database = typeof db;
export type DbTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
