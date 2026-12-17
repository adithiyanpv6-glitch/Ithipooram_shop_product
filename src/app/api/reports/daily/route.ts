import { NextResponse } from 'next/server';
import { ensureTursoSchema, ensureDailyMenuTable } from '@/lib/tursoDb';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get('date') || new Date().toISOString().slice(0, 10);
    const db = await ensureTursoSchema();

    const salesRes = await db.execute({
      sql: 'SELECT id, order_number, waiter_id, waiter_name, items_json, total_paise, payment_mode, created_at FROM sales_ledger WHERE sale_date = ? ORDER BY created_at DESC',
      args: [date],
    });

    const { tableName } = await ensureDailyMenuTable(date);
    const menuRes = await db.execute(`SELECT id, item_name AS name, price, current_stock, first_added, second_added, total_quantity, remaining FROM "${tableName}" ORDER BY item_name ASC`);

    const salesRows = salesRes.rows as any[];
    const menuRows = menuRes.rows as any[];

    const totalOrders = salesRows.length;
    const totalCollectedPaise = salesRows.reduce((sum, r) => sum + Number(r.total_paise || 0), 0);

    // Individual waiter performance
    const waiterMap: Record<string, { waiterId: string; waiterName: string; orders: number; totalPaise: number }> = {};
    // Item-wise sold & revenue
    const itemSoldMap: Record<string, { qtySold: number; revenuePaise: number }> = {};

    for (const row of salesRows) {
      const wId = String(row.waiter_id || 'ADMIN');
      const wName = String(row.waiter_name || wId);
      if (!waiterMap[wId]) {
        waiterMap[wId] = { waiterId: wId, waiterName: wName, orders: 0, totalPaise: 0 };
      }
      waiterMap[wId].orders += 1;
      waiterMap[wId].totalPaise += Number(row.total_paise || 0);

      try {
        const items = JSON.parse(String(row.items_json || '[]'));
        for (const it of items) {
          const itemId = String(it.id || it.name);
          const qty = Number(it.quantity || 0);
          const rev = Number(it.pricePaise || 0) * qty;
          if (!itemSoldMap[itemId]) itemSoldMap[itemId] = { qtySold: 0, revenuePaise: 0 };
          itemSoldMap[itemId].qtySold += qty;
          itemSoldMap[itemId].revenuePaise += rev;
        }
      } catch {
        // ignore malformed items_json
      }
    }

    const stockTracking = menuRows.map((m) => {
      const id = String(m.id);
      const remaining = Number(m.current_stock ?? 0);
      const soldInfo = itemSoldMap[id] || { qtySold: 0, revenuePaise: 0 };
      return {
        id,
        name: String(m.name),
        category: String(m.category || ''),
        firstAdded: Number(m.first_added ?? 0),
        secondAdded: Number(m.second_added ?? 0),
        totalStock: Number(m.total_quantity ?? (remaining + soldInfo.qtySold)),
        qtySold: soldInfo.qtySold,
        remainingStock: remaining,
        revenuePaise: soldInfo.revenuePaise,
      };
    });

    return NextResponse.json({
      date,
      totalOrders,
      totalCollectedPaise,
      waiterPerformance: Object.values(waiterMap),
      stockTracking,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to load report' }, { status: 500 });
  }
}
