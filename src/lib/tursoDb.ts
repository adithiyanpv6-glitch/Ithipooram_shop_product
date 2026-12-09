import { createClient, type Client } from '@libsql/client/web';

let client: Client | null = null;
let initialized = false;

export function getTursoClient(): Client {
  if (!client) {
    const url = process.env.TURSO_DATABASE_URL || 'file:local_turso.db';
    const authToken = process.env.TURSO_AUTH_TOKEN;
    client = createClient({ url, authToken });
  }
  return client;
}

export async function ensureTursoSchema(): Promise<Client> {
  const db = getTursoClient();
  if (initialized) return db;

  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS waiters (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      waiter_id TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS waiter_bills (
      id TEXT PRIMARY KEY,
      waiter_id TEXT NOT NULL,
      waiter_name TEXT NOT NULL,
      order_number TEXT NOT NULL,
      items_json TEXT NOT NULL,
      total_paise INTEGER NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      sent_at TEXT
    );

    CREATE TABLE IF NOT EXISTS menu_stock (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      malayalam_name TEXT,
      category TEXT NOT NULL,
      price_paise INTEGER NOT NULL,
      current_stock INTEGER NOT NULL DEFAULT 30,
      in_stock INTEGER NOT NULL DEFAULT 1,
      station TEXT NOT NULL DEFAULT 'Main Kitchen',
      image TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sales_ledger (
      id TEXT PRIMARY KEY,
      order_number TEXT NOT NULL,
      waiter_id TEXT,
      waiter_name TEXT,
      items_json TEXT NOT NULL,
      total_paise INTEGER NOT NULL,
      payment_mode TEXT DEFAULT 'CASH',
      sale_date TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tables_master (
      id TEXT PRIMARY KEY,
      room_name TEXT NOT NULL,
      table_code TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 4,
      status TEXT NOT NULL DEFAULT 'AVAILABLE'
    );
  `);

  initialized = true;
  return db;
}
