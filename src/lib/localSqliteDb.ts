import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection, SQLiteDBConnection } from '@capacitor-community/sqlite';

const DB_NAME = 'ithipooram';
const sqlite = new SQLiteConnection(CapacitorSQLite);
let dbInstance: SQLiteDBConnection | null = null;

/**
 * Initializes the local SQLite database (`ithipooramSQLite.db`) on Android
 * with WAL mode and core POS tables.
 */
export async function getLocalSqliteDb(): Promise<SQLiteDBConnection | null> {
  if (!Capacitor.isNativePlatform()) {
    return null;
  }

  if (dbInstance) {
    return dbInstance;
  }

  const isConn = (await sqlite.isConnection(DB_NAME, false)).result;
  const db = isConn
    ? await sqlite.retrieveConnection(DB_NAME, false)
    : await sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false);

  await db.open();

  await db.execute(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      malayalam_name TEXT,
      category TEXT,
      price_paise INTEGER NOT NULL,
      station TEXT NOT NULL,
      in_stock INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS restaurant_tables (
      id TEXT PRIMARY KEY,
      table_code TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 4,
      status TEXT NOT NULL DEFAULT 'AVAILABLE'
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      customer_code TEXT NOT NULL,
      table_code TEXT NOT NULL,
      items_json TEXT NOT NULL,
      subtotal_paise INTEGER NOT NULL,
      cgst_paise INTEGER NOT NULL,
      sgst_paise INTEGER NOT NULL,
      grand_total_paise INTEGER NOT NULL,
      fulfillment_status TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      payment_mode TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS print_queue (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      receipt_text TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      created_at TEXT NOT NULL
    );
  `);

  dbInstance = db;
  return dbInstance;
}
