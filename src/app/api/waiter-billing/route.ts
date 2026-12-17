import { NextResponse } from 'next/server';
import { ensureTursoSchema, ensureDailyMenuTable } from '@/lib/tursoDb';

export const dynamic = 'force-dynamic';

export interface WaiterRecord {
  id: string;
  name: string;
  waiterId: string;
  createdAt: string;
}

export interface WaiterBillItem {
  id: string;
  name: string;
  pricePaise: number;
  quantity: number;
}

export interface WaiterBill {
  id: string;
  waiterId: string;
  waiterName: string;
  orderNumber: string;
  items: WaiterBillItem[];
  totalPaise: number;
  status: 'ACTIVE' | 'SENT_TO_ADMIN' | 'PRINTED';
  createdAt: string;
  sentAt?: string;
}

async function readStore() {
  const db = await ensureTursoSchema();
  const [waitersRes, billsRes] = await Promise.all([
    db.execute('SELECT id, name, waiter_id, created_at FROM waiters ORDER BY created_at ASC'),
    db.execute("SELECT id, waiter_id, waiter_name, order_number, items_json, total_paise, status, created_at, sent_at FROM waiter_bills WHERE date(created_at, '+5 hours', '+30 minutes') = date('now', '+5 hours', '+30 minutes') ORDER BY created_at DESC"),
  ]);

  const waiters: WaiterRecord[] = waitersRes.rows.map((r: any) => ({
    id: String(r.id),
    name: String(r.name),
    waiterId: String(r.waiter_id),
    createdAt: String(r.created_at),
  }));

  const bills: WaiterBill[] = billsRes.rows.map((r: any) => ({
    id: String(r.id),
    waiterId: String(r.waiter_id),
    waiterName: String(r.waiter_name),
    orderNumber: String(r.order_number),
    items: JSON.parse(String(r.items_json || '[]')),
    totalPaise: Number(r.total_paise || 0),
    status: String(r.status) as WaiterBill['status'],
    createdAt: String(r.created_at),
    sentAt: r.sent_at ? String(r.sent_at) : undefined,
  }));

  return { waiters, bills };
}

export async function GET() {
  try {
    const store = await readStore();
    return NextResponse.json(store);
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Database error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const db = await ensureTursoSchema();

    if (body.action === 'REGISTER_WAITER') {
      const name = String(body.name || '').trim();
      const waiterId = String(body.waiterId || '').trim();
      if (!name || !waiterId) {
        return NextResponse.json({ error: 'Name and Waiter ID are required' }, { status: 400 });
      }
      const existing = await db.execute({
        sql: 'SELECT id FROM waiters WHERE LOWER(waiter_id) = LOWER(?)',
        args: [waiterId],
      });
      if (existing.rows.length > 0) {
        return NextResponse.json({ error: 'Waiter ID already exists' }, { status: 409 });
      }
      const waiter: WaiterRecord = {
        id: `W-${Date.now()}`,
        name,
        waiterId,
        createdAt: new Date().toISOString(),
      };
      await db.execute({
        sql: 'INSERT INTO waiters (id, name, waiter_id, created_at) VALUES (?, ?, ?, ?)',
        args: [waiter.id, waiter.name, waiter.waiterId, waiter.createdAt],
      });
      const store = await readStore();
      return NextResponse.json({ waiter, store });
    }

    if (body.action === 'DELETE_WAITER') {
      const waiterId = String(body.waiterId || '');
      await db.execute({
        sql: 'DELETE FROM waiters WHERE waiter_id = ?',
        args: [waiterId],
      });
      await db.execute({
        sql: 'DELETE FROM waiter_bills WHERE waiter_id = ?',
        args: [waiterId],
      });
      await db.execute({
        sql: 'DELETE FROM sales_ledger WHERE waiter_id = ?',
        args: [waiterId],
      });
      const store = await readStore();
      return NextResponse.json({ store });
    }

    if (body.action === 'SEND_BILL') {
      const waiterId = String(body.waiterId);
      const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
      const yyyymmdd = istNow.toISOString().slice(0, 10).replace(/-/g, '');
      const prefix = `${waiterId}-${yyyymmdd}-`;

      // Always compute the next unique sequence number on the server to prevent duplicates
      const existingOrdersRes = await db.execute({
        sql: 'SELECT order_number FROM waiter_bills WHERE waiter_id = ? AND order_number LIKE ?',
        args: [waiterId, `${prefix}%`],
      });
      let maxSeq = 0;
      for (const row of existingOrdersRes.rows) {
        const ord = String(row.order_number || '');
        const suffix = parseInt(ord.slice(prefix.length), 10);
        if (!Number.isNaN(suffix) && suffix > maxSeq) {
          maxSeq = suffix;
        }
      }
      const serverOrderNumber = `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;

      const bill: WaiterBill = {
        id: body.id || `WB-${Date.now()}`,
        waiterId,
        waiterName: String(body.waiterName || waiterId),
        orderNumber: serverOrderNumber,
        items: Array.isArray(body.items) ? body.items : [],
        totalPaise: Number(body.totalPaise || 0),
        status: body.status === 'PRINTED' ? 'PRINTED' : 'SENT_TO_ADMIN',
        createdAt: body.createdAt || new Date().toISOString(),
        sentAt: new Date().toISOString(),
      };
      const { tableName } = await ensureDailyMenuTable();
      const today = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);

      await db.batch(
        [
          {
            sql: `INSERT OR REPLACE INTO waiter_bills
                  (id, waiter_id, waiter_name, order_number, items_json, total_paise, status, created_at, sent_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [
              bill.id,
              bill.waiterId,
              bill.waiterName,
              bill.orderNumber,
              JSON.stringify(bill.items),
              bill.totalPaise,
              bill.status,
              bill.createdAt,
              bill.sentAt || new Date().toISOString(),
            ],
          },
          ...bill.items.map((item) => ({
            sql: `UPDATE "${tableName}"
                  SET current_stock = MAX(0, current_stock - ?),
                      remaining = MAX(0, remaining - ?)
                  WHERE id = ?`,
            args: [item.quantity, item.quantity, item.id],
          })),
          {
            sql: `INSERT OR REPLACE INTO sales_ledger
                  (id, order_number, waiter_id, waiter_name, items_json, total_paise, payment_mode, sale_date, created_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [
              bill.id,
              bill.orderNumber,
              bill.waiterId,
              bill.waiterName,
              JSON.stringify(bill.items),
              bill.totalPaise,
              'CASH',
              today,
              bill.createdAt,
            ],
          },
        ],
        'write',
      );

      const store = await readStore();
      return NextResponse.json({ bill, store });
    }

    if (body.action === 'MARK_PRINTED') {
      const billId = String(body.billId || '');
      await db.execute({
        sql: "UPDATE waiter_bills SET status = 'PRINTED' WHERE id = ?",
        args: [billId],
      });
      const store = await readStore();
      return NextResponse.json({ store });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Server error' }, { status: 500 });
  }
}
