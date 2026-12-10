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
    const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(range) ? range : today;
    const res =
      range.toLowerCase() === 'all'
        ? await db.execute('SELECT total_paise, items_json, created_at FROM sales_ledger')
        : await db.execute({
            sql: 'SELECT total_paise, items_json, created_at FROM sales_ledger WHERE sale_date = ?',
            args: [targetDate],
          });

    const rows = res.rows as any[];
    const totalOrders = rows.length;
    const totalSalesPaise = rows.reduce((sum, r) => sum + Number(r.total_paise || 0), 0);
    const avgOrderValuePaise = totalOrders > 0 ? Math.round(totalSalesPaise / totalOrders) : 0;

    // Build hourly timeline for graph
    const hourlyMap: Record<string, { sales: number; orders: number }> = {};
    for (const r of rows) {
      const dt = new Date(String(r.created_at || new Date().toISOString()));
      const hr = `${String(dt.getHours()).padStart(2, '0')}:00`;
      if (!hourlyMap[hr]) hourlyMap[hr] = { sales: 0, orders: 0 };
      hourlyMap[hr].sales += Number(r.total_paise || 0) / 100;
      hourlyMap[hr].orders += 1;
    }

    const timeline = Object.entries(hourlyMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, v]) => ({
        label,
        totalSales: v.sales,
        totalOrders: v.orders,
        avgOrderValue: v.orders > 0 ? Math.round(v.sales / v.orders) : 0,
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
      topSellingItems: [],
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
