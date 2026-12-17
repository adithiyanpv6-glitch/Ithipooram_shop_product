import { NextResponse } from 'next/server';
import { ensureTursoSchema } from '@/lib/tursoDb';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const range = searchParams.get('range') || 'Today';
    const db = await ensureTursoSchema();

    const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const today = istNow.toISOString().slice(0, 10);
    const rangeLower = range.toLowerCase();

    let res;
    if (rangeLower === 'all') {
      res = await db.execute('SELECT sale_date, total_paise, items_json, created_at FROM sales_ledger ORDER BY sale_date ASC, created_at ASC');
    } else if (rangeLower === 'week' || rangeLower === '7d') {
      const weekAgo = new Date(istNow.getTime() - 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      res = await db.execute({
        sql: 'SELECT sale_date, total_paise, items_json, created_at FROM sales_ledger WHERE sale_date >= ? ORDER BY sale_date ASC, created_at ASC',
        args: [weekAgo],
      });
    } else if (rangeLower === 'month' || rangeLower === '30d') {
      const monthAgo = new Date(istNow.getTime() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      res = await db.execute({
        sql: 'SELECT sale_date, total_paise, items_json, created_at FROM sales_ledger WHERE sale_date >= ? ORDER BY sale_date ASC, created_at ASC',
        args: [monthAgo],
      });
    } else {
      const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(range) ? range : today;
      res = await db.execute({
        sql: 'SELECT sale_date, total_paise, items_json, created_at FROM sales_ledger WHERE sale_date = ? ORDER BY created_at ASC',
        args: [targetDate],
      });
    }

    const rows = res.rows as any[];
    const totalOrders = rows.length;
    const totalSalesPaise = rows.reduce((sum, r) => sum + Number(r.total_paise || 0), 0);
    const avgOrderValuePaise = totalOrders > 0 ? Math.round(totalSalesPaise / totalOrders) : 0;

    // Build timeline (by day for multi-day ranges, by IST hour for Today)
    const isMultiDay = rangeLower === 'all' || rangeLower === 'week' || rangeLower === '7d' || rangeLower === 'month' || rangeLower === '30d';
    const bucketMap: Record<string, { sales: number; orders: number }> = {};
    const itemMap: Record<string, { name: string; qty: number; revenuePaise: number }> = {};

    for (const r of rows) {
      let label: string;
      if (isMultiDay) {
        label = String(r.sale_date || today);
      } else {
        const dt = new Date(new Date(String(r.created_at || new Date().toISOString())).getTime() + 5.5 * 60 * 60 * 1000);
        label = `${String(dt.getUTCHours()).padStart(2, '0')}:00`;
      }
      if (!bucketMap[label]) bucketMap[label] = { sales: 0, orders: 0 };
      bucketMap[label].sales += Number(r.total_paise || 0) / 100;
      bucketMap[label].orders += 1;

      try {
        const items = JSON.parse(String(r.items_json || '[]'));
        for (const it of items) {
          const name = String(it.name || it.item_name || 'Item');
          const qty = Number(it.quantity || it.qty || 1);
          const rev = Number(it.pricePaise || 0) * qty;
          if (!itemMap[name]) itemMap[name] = { name, qty: 0, revenuePaise: 0 };
          itemMap[name].qty += qty;
          itemMap[name].revenuePaise += rev;
        }
      } catch {
        // ignore malformed items_json
      }
    }

    const timeline = Object.entries(bucketMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, v]) => {
        const salesPaise = Math.round(v.sales * 100);
        const aovPaise = v.orders > 0 ? Math.round(salesPaise / v.orders) : 0;
        return {
          label,
          salesPaise,
          ordersCount: v.orders,
          aovPaise,
          totalSales: Math.round(v.sales),
          totalOrders: v.orders,
          avgOrderValue: Math.round(aovPaise / 100),
        };
      });

    const topSellingItems = Object.values(itemMap)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 10)
      .map((it) => ({
        name: it.name,
        qty: it.qty,
        quantity: it.qty,
        totalPaise: it.revenuePaise,
        revenuePaise: it.revenuePaise,
      }));

    return NextResponse.json({
      kpis: {
        grossSalesPaise: totalSalesPaise,
        paidOrdersCount: totalOrders,
        averageOrderValuePaise: avgOrderValuePaise,
      },
      todayOrders: totalOrders,
      todaySalesPaise: totalSalesPaise,
      runningOrders: 0,
      toCollectPaise: 0,
      activeTablesCount: 0,
      avgOrderValuePaise,
      topSellingItems,
      timeline,
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        todayOrders: 0,
        todaySalesPaise: 0,
        runningOrders: 0,
        toCollectPaise: 0,
        activeTablesCount: 0,
        avgOrderValuePaise: 0,
        timeline: [],
        error: err?.message,
      },
      { status: 200 }
    );
  }
}
