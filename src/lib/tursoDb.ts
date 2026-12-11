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

const initializedDailyTables = new Set<string>();

export async function ensureDailyMenuTable(dateInput?: string): Promise<{ db: Client; tableName: string; logDate: string }> {
  const db = getTursoClient();
  const logDate = getIstDateDDMMYYYY(dateInput);
  const tableName = `${logDate}_menu_stock`;

  if (initializedDailyTables.has(tableName)) {
    return { db, tableName, logDate };
  }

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

  const nowIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const yestIst = new Date(nowIst.getTime() - 24 * 60 * 60 * 1000);
  const yestDate = `${String(yestIst.getUTCDate()).padStart(2, '0')}-${String(yestIst.getUTCMonth() + 1).padStart(2, '0')}-${yestIst.getUTCFullYear()}`;
  const yestTable = `${yestDate}_menu_stock`;

  // Auto-carryover item names & prices from yesterday with 0 stock if today's table is empty
  if (!dateInput) {
    try {
      const countRes = await db.execute(`SELECT COUNT(*) AS cnt FROM "${tableName}"`);
      const cnt = Number((countRes.rows[0] as any)?.cnt || 0);
      if (cnt === 0) {
        const yestRes = await db.execute(`SELECT id, item_name, price FROM "${yestTable}"`);
        const nowIso = new Date().toISOString();
        for (const r of yestRes.rows as any[]) {
          await db.execute({
            sql: `INSERT OR IGNORE INTO "${tableName}"
                  (id, item_name, price, current_stock, added_date_and_time, first_added, second_added, total_quantity, remaining, log_date, created_at)
                  VALUES (?, ?, ?, 0, ?, 0, 0, 0, 0, ?, ?)`,
            args: [String(r.id), String(r.item_name), Number(r.price || 0), nowIso, logDate, nowIso],
          });
        }
      }
    } catch {
      // yesterday's table may not exist yet
    }
  }

  initializedDailyTables.add(tableName);
  return { db, tableName, logDate };
}
