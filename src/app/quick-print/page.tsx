'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft, Plus, Minus, Printer, UserCheck, ShoppingBag } from 'lucide-react';

interface Waiter {
  id: string;
  name: string;
  waiterId: string;
}

interface MenuItem {
  id: string;
  name: string;
  pricePaise: number;
  inStock: boolean;
  stockCount: number;
}

interface CartItem {
  id: string;
  name: string;
  pricePaise: number;
  quantity: number;
}

export default function QuickPrintPage() {
  const [step, setStep] = useState<'WAITER' | 'MENU' | 'PREVIEW'>('WAITER');
  const [waiters, setWaiters] = useState<Waiter[]>([]);
  const [selectedWaiter, setSelectedWaiter] = useState<Waiter | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [printing, setPrinting] = useState(false);
  const [waiterBillCounts, setWaiterBillCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    fetch(`/api/waiter-billing?t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        setWaiters(d.waiters || []);
        const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
        const todayIso = istNow.toISOString().slice(0, 10);
        const counts: Record<string, number> = {};
        (d.bills || []).forEach((b: any) => {
          if (String(b.createdAt || '').slice(0, 10) === todayIso) {
            counts[b.waiterId] = (counts[b.waiterId] || 0) + 1;
          }
        });
        setWaiterBillCounts(counts);
      })
      .catch(() => {});

    fetch(`/api/menu?t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        const cats = Array.isArray(data) ? data : data.categories || [];
        const flat: MenuItem[] = [];
        cats.forEach((c: any) =>
          (c.items || []).forEach((it: any) =>
            flat.push({
              id: it.id,
              name: it.name,
              pricePaise: it.pricePaise,
              inStock: it.inStock !== false,
              stockCount: it.stockCount ?? it.currentStock ?? 0,
            })
          )
        );
        setMenuItems(flat);
      })
      .catch(() => {});
  }, []);

  const updateQty = (item: MenuItem, delta: number) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.id === item.id);
      if (!existing) {
        if (delta <= 0) return prev;
        return [...prev, { id: item.id, name: item.name, pricePaise: item.pricePaise, quantity: delta }];
      }
      const next = existing.quantity + delta;
      if (next <= 0) return prev.filter((c) => c.id !== item.id);
      return prev.map((c) => (c.id === item.id ? { ...c, quantity: next } : c));
    });
  };

  const totalPaise = cart.reduce((s, i) => s + i.pricePaise * i.quantity, 0);

  const handleConfirmAndPrint = () => {
    if (printing || !selectedWaiter || cart.length === 0) return;
    setPrinting(true);
    try {
      const now = new Date();
      const istNow = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
      const yyyymmdd = istNow.toISOString().slice(0, 10).replace(/-/g, '');
      const nextSeq = (waiterBillCounts[selectedWaiter.waiterId] || 0) + 1;
      setWaiterBillCounts((prev) => ({ ...prev, [selectedWaiter.waiterId]: nextSeq }));
      const seq = String(nextSeq).padStart(3, '0');
      const orderNumber = `${selectedWaiter.waiterId}-${yyyymmdd}-${seq}`;

      // Save to Turso in background so printing starts with 0ms delay
      fetch('/api/waiter-billing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SEND_BILL',
          id: `QP-${Date.now()}`,
          waiterId: selectedWaiter.waiterId,
          waiterName: selectedWaiter.name,
          orderNumber,
          items: cart,
          totalPaise,
          status: 'PRINTED',
          createdAt: now.toISOString(),
        }),
      }).catch(() => {});

      const dateStr = now.toLocaleDateString('en-IN');
      const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      const grandTotal = (totalPaise / 100).toFixed(2);
      const rowsHtml = cart
        .map((i) => {
          const rate = (i.pricePaise / 100).toFixed(0);
          const tot = ((i.pricePaise * i.quantity) / 100).toFixed(0);
          return `<tr>
            <td style="text-align:left;padding:2px 0;">${i.name}</td>
            <td style="text-align:center;">${i.quantity}</td>
            <td style="text-align:right;">${rate}</td>
            <td style="text-align:right;">${tot}</td>
          </tr>`;
        })
        .join('');

      const printWin = window.open('', '_blank', 'width=320,height=600');
      if (printWin) {
        printWin.document.write(`
          <html>
            <head>
              <title>Bill ${orderNumber}</title>
              <style>
                @page { margin: 2mm; size: 58mm auto; }
                body { font-family: monospace; width: 54mm; margin: 0 auto; font-size: 13px; font-weight: 600; color: #000; }
                .center { text-align: center; }
                .bold { font-weight: 900; }
                .line { border-top: 1.5px dashed #000; margin: 6px 0; }
                table { width: 100%; border-collapse: collapse; font-size: 13px; font-weight: 700; }
                th { border-bottom: 1.5px dashed #000; padding-bottom: 3px; font-size: 12px; }
              </style>
            </head>
            <body>
              <div style="height:36px;">&nbsp;</div>
              <div class="center" style="margin-bottom:4px;">
                <img src="${window.location.origin}/brand-calligraphy-cropped.png" alt="ITHI POORAM" style="max-width:44mm;height:auto;filter:contrast(200%);" />
              </div>
              <div class="center">Vanchiyoor, Trivandrum</div>
              <div class="line"></div>
              <div>Inv: ${orderNumber}</div>
              <div>Date: ${dateStr} &nbsp; Time: ${timeStr}</div>
              <div>Waiter: ${selectedWaiter.name} (${selectedWaiter.waiterId})</div>
              <div class="line"></div>
              <table>
                <thead>
                  <tr>
                    <th style="text-align:left;">ITEM</th>
                    <th style="text-align:center;">QTY</th>
                    <th style="text-align:right;">RATE</th>
                    <th style="text-align:right;">TOTAL</th>
                  </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
              </table>
              <div class="line"></div>
              <div class="bold" style="display:flex;justify-content:space-between;font-size:16px;">
                <span>GRAND TOTAL:</span>
                <span>₹${grandTotal}</span>
              </div>
              <div style="font-size:13px;">Payment: [CASH]</div>
              <div class="line"></div>
              <div class="center bold" style="font-size:14px;">നന്ദി! വീണ്ടും വരിക</div>
              <div class="center bold" style="font-size:13px;">Thank You! Visit Again</div>
              <div style="height:36px;">&nbsp;</div>
              <script>
                window.onload = function() {
                  setTimeout(function() { window.focus(); window.print(); }, 150);
                };
              </script>
            </body>
          </html>
        `);
        printWin.document.close();
      } else {
        window.print();
      }
      setCart([]);
      setStep('WAITER');
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-zinc-50 text-zinc-900 pb-28 px-4 pt-4">
      <header className="flex items-center justify-between mb-5">
        <Link href="/" className="p-2 bg-white border border-zinc-200 rounded-xl text-zinc-800 shadow-sm">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-base font-black text-zinc-900">
          {step === 'WAITER' && 'Select Waiter'}
          {step === 'MENU' && `${selectedWaiter?.name} — Select Items`}
          {step === 'PREVIEW' && 'Bill Preview'}
        </h1>
        <div className="w-9" />
      </header>

      {step === 'WAITER' && (
        <div className="space-y-3">
          {waiters.length === 0 ? (
            <div className="bg-white border border-dashed border-zinc-300 rounded-2xl p-8 text-center">
              <UserCheck className="w-8 h-8 text-zinc-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-zinc-600">No waiters registered</p>
              <p className="text-xs text-zinc-400 mt-1">Register waiters in Custom Billing first</p>
            </div>
          ) : (
            waiters.map((w) => (
              <button
                key={w.id}
                onClick={() => {
                  setSelectedWaiter(w);
                  setStep('MENU');
                }}
                className="w-full bg-white border border-zinc-200 hover:border-zinc-400 rounded-2xl p-4 flex items-center justify-between shadow-sm text-left"
              >
                <div>
                  <p className="text-base font-black text-zinc-900">{w.name}</p>
                  <p className="text-xs text-zinc-500">ID: {w.waiterId}</p>
                </div>
                <span className="text-xs font-bold bg-zinc-900 text-white px-3 py-1.5 rounded-xl">Select →</span>
              </button>
            ))
          )}
        </div>
      )}

      {step === 'MENU' && (
        <div className="space-y-2.5">
          {menuItems.map((item) => {
            const qty = cart.find((c) => c.id === item.id)?.quantity || 0;
            const outOfStock = !item.inStock || item.stockCount <= 0;
            return (
              <div
                key={item.id}
                className={`bg-white border border-zinc-200 rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-sm ${
                  outOfStock ? 'opacity-50' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-zinc-900 truncate">{item.name}</p>
                  <p className="text-xs font-black text-zinc-700 mt-0.5">
                    ₹{(item.pricePaise / 100).toFixed(2)} • Stock: {item.stockCount}
                  </p>
                </div>
                {!outOfStock && (
                  <div className="flex items-center gap-2">
                    {qty > 0 && (
                      <>
                        <button onClick={() => updateQty(item, -1)} className="w-8 h-8 rounded-xl bg-zinc-100 border border-zinc-300 flex items-center justify-center">
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-5 text-center text-sm font-black">{qty}</span>
                      </>
                    )}
                    <button onClick={() => updateQty(item, 1)} className="w-8 h-8 rounded-xl bg-zinc-900 text-white flex items-center justify-center">
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {cart.length > 0 && (
            <div className="fixed bottom-20 left-4 right-4 z-50">
              <button
                onClick={() => setStep('PREVIEW')}
                className="w-full bg-zinc-900 hover:bg-black text-white font-black text-sm py-3.5 rounded-2xl shadow-2xl flex items-center justify-between px-5"
              >
                <span className="flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4" /> Preview Bill ({cart.reduce((s, i) => s + i.quantity, 0)} items)
                </span>
                <span>₹{(totalPaise / 100).toFixed(2)}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {step === 'PREVIEW' && (
        <div className="space-y-4">
          <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm font-mono text-sm space-y-2">
            <div className="text-center font-black text-base">ITHI POORAM</div>
            <div className="text-center text-xs text-zinc-500">Vanchiyoor, Trivandrum</div>
            <div className="border-t border-dashed border-zinc-300 my-2" />
            <div className="text-xs">Waiter: {selectedWaiter?.name} ({selectedWaiter?.waiterId})</div>
            <div className="border-t border-dashed border-zinc-300 my-2" />
            {cart.map((c) => (
              <div key={c.id} className="flex justify-between text-xs font-bold">
                <span>{c.quantity}x {c.name}</span>
                <span>₹{((c.pricePaise * c.quantity) / 100).toFixed(2)}</span>
              </div>
            ))}
            <div className="border-t border-dashed border-zinc-300 my-2" />
            <div className="flex justify-between font-black text-base">
              <span>GRAND TOTAL:</span>
              <span>₹{(totalPaise / 100).toFixed(2)}</span>
            </div>
          </div>

          <button
            disabled={printing}
            onClick={handleConfirmAndPrint}
            className="w-full bg-zinc-900 hover:bg-black text-white font-black text-sm py-4 rounded-2xl shadow-lg flex items-center justify-center gap-2"
          >
            <Printer className="w-5 h-5" />
            {printing ? 'Printing...' : 'Print Bill'}
          </button>
        </div>
      )}
    </div>
  );
}
