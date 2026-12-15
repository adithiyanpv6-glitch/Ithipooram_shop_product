import { NextResponse } from 'next/server';
import { ensureDailyMenuTable } from '@/lib/tursoDb';

export const dynamic = 'force-dynamic';

async function getDailyMenuCategories() {
  const { db, tableName } = await ensureDailyMenuTable();
  const res = await db.execute(`SELECT * FROM "${tableName}" ORDER BY item_name ASC`);
  const items = (res.rows as any[]).map((row) => ({
    id: String(row.id),
    name: String(row.item_name),
    malayalamName: '',
    pricePaise: Number(row.price || 0) * 100,
    currentStock: Number(row.current_stock ?? 0),
    stockCount: Number(row.current_stock ?? 0),
    inStock: Number(row.current_stock ?? 0) > 0,
    station: 'Main Kitchen',
    image: '',
  }));

  return items.length > 0
    ? [{ id: 'CAT-1', name: 'Kerala Specials', items }]
    : [];
}

export async function GET() {
  try {
    const categories = await getDailyMenuCategories();
    return NextResponse.json(categories, {
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Database error' }, { status: 500 });
  }
}

function computeStockUpdate(prevFirst: number, prevSecond: number, prevStock: number, qty: number) {
  if (prevFirst === 0) {
    return { firstAdded: qty, secondAdded: 0, totalQty: qty };
  }
  if (prevStock === 0) {
    const secondAdded = prevSecond + qty;
    return { firstAdded: prevFirst, secondAdded, totalQty: prevFirst + secondAdded };
  }
  if (prevSecond === 0) {
    return { firstAdded: qty, secondAdded: 0, totalQty: qty };
  }
  const secondAdded = Math.max(0, prevSecond + (qty - prevStock));
  return { firstAdded: prevFirst, secondAdded, totalQty: prevFirst + secondAdded };
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { db, tableName, logDate } = await ensureDailyMenuTable();

    const id = body.id || `ITEM-${Date.now()}`;
    const name = String(body.name || '').trim();
    if (!name) {
      return NextResponse.json({ error: 'Item name is required' }, { status: 400 });
    }
    const priceRupees = Math.round(Number(body.pricePaise || 0) / 100);
    const qty = Number(body.currentStock ?? 30);
    const nowIso = new Date().toISOString();

    const existing = await db.execute({
      sql: `SELECT id, current_stock, first_added, second_added, total_quantity FROM "${tableName}" WHERE LOWER(item_name) = LOWER(?)`,
      args: [name],
    });

    if (existing.rows.length > 0) {
      const row = existing.rows[0] as any;
      const { firstAdded, secondAdded, totalQty } = computeStockUpdate(
        Number(row.first_added || 0),
        Number(row.second_added || 0),
        Number(row.current_stock || 0),
        qty,
      );
      await db.execute({
        sql: `UPDATE "${tableName}"
              SET price = ?, current_stock = ?, first_added = ?, second_added = ?, total_quantity = ?, remaining = ?, added_date_and_time = ?
              WHERE id = ?`,
        args: [priceRupees, qty, firstAdded, secondAdded, totalQty, qty, nowIso, String(row.id)],
      });
    } else {
      await db.execute({
        sql: `INSERT INTO "${tableName}"
              (id, item_name, price, current_stock, added_date_and_time, first_added, second_added, total_quantity, remaining, log_date, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [id, name, priceRupees, qty, nowIso, qty, 0, qty, qty, logDate, nowIso],
      });
    }

    const categories = await getDailyMenuCategories();
    return NextResponse.json({ ok: true, categories });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to save item' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const id = String(body.id || body.itemId || '');
    if (!id) {
      return NextResponse.json({ error: 'Item ID is required' }, { status: 400 });
    }
    const { db, tableName } = await ensureDailyMenuTable();
    const qty = Number(body.currentStock ?? body.stockCount ?? body.stock ?? body.quantity ?? 0);
    const nowIso = new Date().toISOString();

    const hasPriceUpdate = body.pricePaise !== undefined || body.price !== undefined;
    const priceRupees = body.pricePaise !== undefined
      ? Math.round(Number(body.pricePaise) / 100)
      : Math.round(Number(body.price || 0));

    const existing = await db.execute({
      sql: `SELECT price, current_stock, first_added, second_added FROM "${tableName}" WHERE id = ?`,
      args: [id],
    });

    if (existing.rows.length > 0) {
      const row = existing.rows[0] as any;
      const nextPrice = hasPriceUpdate ? priceRupees : Number(row.price || 0);
      const { firstAdded, secondAdded, totalQty } = computeStockUpdate(
        Number(row.first_added || 0),
        Number(row.second_added || 0),
        Number(row.current_stock || 0),
        qty,
      );
      await db.execute({
        sql: `UPDATE "${tableName}"
              SET price = ?, current_stock = ?, first_added = ?, second_added = ?, total_quantity = ?, remaining = ?, added_date_and_time = ?
              WHERE id = ?`,
        args: [nextPrice, qty, firstAdded, secondAdded, totalQty, qty, nowIso, id],
      });
    }

    const categories = await getDailyMenuCategories();
    return NextResponse.json({ ok: true, categories });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Update failed' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const itemId = searchParams.get('itemId');
    const { db, tableName } = await ensureDailyMenuTable();

    if (itemId) {
      await db.execute({ sql: `DELETE FROM "${tableName}" WHERE id = ?`, args: [itemId] });
    }

    const categories = await getDailyMenuCategories();
    return NextResponse.json({ ok: true, categories });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Delete failed' }, { status: 500 });
  }
}
