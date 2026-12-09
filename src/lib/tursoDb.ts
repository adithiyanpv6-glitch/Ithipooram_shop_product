import { createClient, type Client } from '@libsql/client/web';

let client: Client | null = null;

export function getTursoClient(): Client {
  if (!client) {
    const url = process.env.TURSO_DATABASE_URL || 'file:local_turso.db';
    const authToken = process.env.TURSO_AUTH_TOKEN;
    client = createClient({ url, authToken });
  }
  return client;
}

export async function ensureTursoSchema(): Promise<Client> {
  return getTursoClient();
}

export function getIstDateDDMMYYYY(dateInput?: string): string {
  if (dateInput && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    const [y, m, d] = dateInput.split('-');
    return `${d}-${m}-${y}`;
  }
  const now = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const d = String(now.getUTCDate()).padStart(2, '0');
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const y = now.getUTCFullYear();
  return `${d}-${m}-${y}`;
}

export async function ensureDailyMenuTable(dateInput?: string): Promise<{ db: Client; tableName: string; logDate: string }> {
  const db = getTursoClient();
  const logDate = getIstDateDDMMYYYY(dateInput);
  const tableName = `${logDate}_menu_stock`;

  await db.execute(`
    CREATE TABLE IF NOT EXISTS "${tableName}" (
      id TEXT PRIMARY KEY,
      item_name TEXT NOT NULL,
      price INTEGER NOT NULL,
      current_stock INTEGER NOT NULL DEFAULT 0,
      added_date_and_time TEXT NOT NULL,
      first_added INTEGER NOT NULL DEFAULT 0,
      second_added INTEGER NOT NULL DEFAULT 0,
      total_quantity INTEGER NOT NULL DEFAULT 0,
      remaining INTEGER NOT NULL DEFAULT 0,
      log_date TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `);

  return { db, tableName, logDate };
}
