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
