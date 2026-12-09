import { NextResponse } from 'next/server';
import { ensureTursoSchema } from '@/lib/tursoDb';

export const dynamic = 'force-dynamic';

async function getMenuCategoriesFromTurso() {
  const db = await ensureTursoSchema();
  const res = await db.execute('SELECT * FROM menu_stock ORDER BY category ASC, name ASC');
  const catMap: Record<string, any[]> = {};

  for (const row of res.rows as any[]) {
    const catName = String(row.category || 'Kerala Specials');
    if (!catMap[catName]) catMap[catName] = [];
    catMap[catName].push({
      id: String(row.id),
      name: String(row.name),
      malayalamName: row.malayalam_name ? String(row.malayalam_name) : '',
      pricePaise: Number(row.price_paise || 0),
      currentStock: Number(row.current_stock ?? 30),
      stockCount: Number(row.current_stock ?? 30),
      inStock: Number(row.in_stock ?? 1) !== 0 && Number(row.current_stock ?? 30) > 0,
      station: String(row.station || 'Main Kitchen'),
      image: row.image ? String(row.image) : '',
    });
  }

  return Object.entries(catMap).map(([name, items], idx) => ({
    id: `CAT-${idx + 1}`,
    name,
    items,
  }));
}

export async function GET() {
  try {
    const categories = await getMenuCategoriesFromTurso();
    return NextResponse.json(categories);
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Database error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const db = await ensureTursoSchema();

    const id = body.id || `ITEM-${Date.now()}`;
    const name = String(body.name || '').trim();
    if (!name) {
      return NextResponse.json({ error: 'Item name is required' }, { status: 400 });
    }
    const malayalamName = String(body.malayalamName || '');
    const category = String(body.category || 'Kerala Specials');
    const pricePaise = Number(body.pricePaise || 0);
    const currentStock = Number(body.currentStock ?? 30);
    const inStock = currentStock > 0 ? 1 : 0;
    const station = String(body.station || 'Main Kitchen');
    const image = String(body.image || '');

    await db.execute({
      sql: `INSERT OR REPLACE INTO menu_stock
            (id, name, malayalam_name, category, price_paise, current_stock, in_stock, station, image, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [id, name, malayalamName, category, pricePaise, currentStock, inStock, station, image, new Date().toISOString()],
    });

    const today = new Date().toISOString().slice(0, 10);
    const existingLog = await db.execute({
      sql: 'SELECT id, total_stock FROM daily_stock_log WHERE item_id = ? AND log_date = ?',
      args: [id, today],
    });
    if (existingLog.rows.length > 0) {
      const prevTotal = Number((existingLog.rows[0] as any).total_stock || 0);
      await db.execute({
        sql: `UPDATE daily_stock_log
              SET total_stock = ?, added_stock = ?, remaining_stock = ?
              WHERE id = ?`,
        args: [prevTotal + currentStock, currentStock, currentStock, String((existingLog.rows[0] as any).id)],
      });
    } else {
      await db.execute({
        sql: `INSERT INTO daily_stock_log (id, item_id, item_name, total_stock, added_stock, remaining_stock, log_date, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [`LOG-${id}-${today}`, id, name, currentStock, currentStock, currentStock, today, new Date().toISOString()],
      });
    }

    const categories = await getMenuCategoriesFromTurso();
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
    const db = await ensureTursoSchema();
    const currentStock = Number(body.currentStock ?? body.stockCount ?? 0);
    const inStock = currentStock > 0 ? 1 : 0;

    await db.execute({
      sql: `UPDATE menu_stock
            SET current_stock = ?, in_stock = ?, updated_at = ?
            WHERE id = ?`,
      args: [currentStock, inStock, new Date().toISOString(), id],
    });

    const today = new Date().toISOString().slice(0, 10);
    const existingLog = await db.execute({
      sql: 'SELECT id, total_stock FROM daily_stock_log WHERE item_id = ? AND log_date = ?',
      args: [id, today],
    });
    if (existingLog.rows.length > 0) {
      const prevTotal = Number((existingLog.rows[0] as any).total_stock || 0);
      await db.execute({
        sql: `UPDATE daily_stock_log
              SET total_stock = ?, added_stock = ?, remaining_stock = ?
              WHERE id = ?`,
        args: [prevTotal + currentStock, currentStock, currentStock, String((existingLog.rows[0] as any).id)],
      });
    } else {
      await db.execute({
        sql: `INSERT INTO daily_stock_log (id, item_id, item_name, total_stock, added_stock, remaining_stock, log_date, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [`LOG-${id}-${today}`, id, String(body.name || id), currentStock, currentStock, currentStock, today, new Date().toISOString()],
      });
    }

    const categories = await getMenuCategoriesFromTurso();
    return NextResponse.json({ ok: true, categories });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Update failed' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const itemId = searchParams.get('itemId');
    const categoryId = searchParams.get('categoryId');
    const db = await ensureTursoSchema();

    if (itemId) {
      await db.execute({ sql: 'DELETE FROM menu_stock WHERE id = ?', args: [itemId] });
    } else if (categoryId) {
      await db.execute({ sql: 'DELETE FROM menu_stock WHERE category = ?', args: [categoryId] });
    }

    const categories = await getMenuCategoriesFromTurso();
    return NextResponse.json({ ok: true, categories });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Delete failed' }, { status: 500 });
  }
}
