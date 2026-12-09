'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Plus, Minus, Send, CheckCircle2, ShoppingBag, ArrowLeft, UtensilsCrossed } from 'lucide-react';

interface MenuItem {
  id: string;
  name: string;
  pricePaise: number;
  inStock?: boolean;
  stockCount?: number;
  categoryName?: string;
}

interface CartItem {
  id: string;
  name: string;
  pricePaise: number;
  quantity: number;
}

interface LocalOrder {
  id: string;
  orderNumber: string;
  items: CartItem[];
  totalPaise: number;
  status: 'ACTIVE' | 'COMPLETED';
  createdAt: string;
}

function WaiterScreenContent() {
  const searchParams = useSearchParams();
  const waiterId = searchParams.get('id') || 'W1';
  const waiterName = searchParams.get('name') || 'Waiter 1';

  const [view, setView] = useState<'HOME' | 'MENU'>('HOME');
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<LocalOrder[]>([]);
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [sending, setSending] = useState(false);

  // Load live menu & today's completed orders for this waiter from Turso
  useEffect(() => {
    const loadMenuAndOrders = async () => {
      try {
        const res = await fetch(`/api/menu?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          const cats = Array.isArray(data) ? data : (data.categories || []);
          const flat: MenuItem[] = [];
          cats.forEach((cat: any) => {
            (cat.items || []).forEach((item: any) => {
              flat.push({
                id: item.id,
                name: item.name,
                pricePaise: item.pricePaise,
                inStock: item.inStock !== false,
                stockCount: item.stockCount,
                categoryName: cat.name,
              });
            });
          });
          setMenuItems(flat);
        }
      } catch {
        // ignore
      }

      try {
        const billRes = await fetch(`/api/waiter-billing?t=${Date.now()}`, { cache: 'no-store' });
        if (billRes.ok) {
          const billData = await billRes.json();
          const today = new Date().toISOString().slice(0, 10);
          const todaysCompleted: LocalOrder[] = (billData.bills || [])
            .filter(
              (b: any) =>
                b.waiterId === waiterId &&
                String(b.createdAt || '').slice(0, 10) === today
            )
            .map((b: any) => ({
              id: b.id,
              orderNumber: b.orderNumber,
              items: b.items || [],
              totalPaise: b.totalPaise,
              status: 'COMPLETED' as const,
              createdAt: b.createdAt,
            }));

          setOrders((prev) => {
            const activeOnly = prev.filter((o) => o.status === 'ACTIVE');
            return [...activeOnly, ...todaysCompleted];
          });
        }
      } catch {
        // ignore
      }
    };
    loadMenuAndOrders();
    const interval = setInterval(loadMenuAndOrders, 5000);
    return () => clearInterval(interval);
  }, [waiterId]);

  const startNewOrder = () => {
    setEditingOrderId(null);
    setCart([]);
    setView('MENU');
  };

  const openActiveOrder = (order: LocalOrder) => {
    setEditingOrderId(order.id);
    setCart([...order.items]);
    setView('MENU');
  };

  const updateCartQty = (item: MenuItem, delta: number) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.id === item.id);
      if (!existing) {
        if (delta <= 0) return prev;
        return [...prev, { id: item.id, name: item.name, pricePaise: item.pricePaise, quantity: delta }];
      }
      const nextQty = existing.quantity + delta;
      if (nextQty <= 0) {
        return prev.filter((c) => c.id !== item.id);
      }
      return prev.map((c) => (c.id === item.id ? { ...c, quantity: nextQty } : c));
    });
  };

  const cartTotalPaise = cart.reduce((sum, i) => sum + i.pricePaise * i.quantity, 0);

  const saveToActiveOrders = () => {
    if (cart.length === 0) return;
    if (editingOrderId) {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === editingOrderId ? { ...o, items: cart, totalPaise: cartTotalPaise } : o
        )
      );
    } else {
      const now = new Date();
      const yyyymmdd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
      const seq = String(orders.length + 1).padStart(3, '0');
      const newOrder: LocalOrder = {
        id: `ORD-${Date.now()}`,
        orderNumber: `${waiterId}-${yyyymmdd}-${seq}`,
        items: cart,
        totalPaise: cartTotalPaise,
        status: 'ACTIVE',
        createdAt: now.toISOString(),
      };
      setOrders((prev) => [newOrder, ...prev]);
    }
    setCart([]);
    setEditingOrderId(null);
    setView('HOME');
  };

  const completeAndSendBill = async (order: LocalOrder) => {
    setSending(true);
    try {
      const res = await fetch('/api/waiter-billing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SEND_BILL',
          id: order.id,
          waiterId,
          waiterName,
          orderNumber: order.orderNumber,
          items: order.items,
          totalPaise: order.totalPaise,
          createdAt: order.createdAt,
        }),
      });
      if (res.ok) {
        setOrders((prev) =>
          prev.map((o) => (o.id === order.id ? { ...o, status: 'COMPLETED' } : o))
        );
      }
    } finally {
      setSending(false);
    }
  };

  const activeOrders = orders.filter((o) => o.status === 'ACTIVE');
  const completedOrders = orders.filter((o) => o.status === 'COMPLETED');

  if (view === 'MENU') {
    return (
      <div className="min-h-screen w-full bg-zinc-50 text-zinc-900 pb-28 px-3 pt-4">
        <header className="flex items-center justify-between mb-4">
          <button
            onClick={() => setView('HOME')}
            className="p-2 bg-white border border-zinc-200 rounded-xl text-zinc-800 shadow-sm"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="text-center">
            <h1 className="text-base font-black text-zinc-900">Select Menu Items</h1>
            <p className="text-[11px] text-zinc-500">{waiterName} ({waiterId})</p>
          </div>
          <div className="w-9" />
        </header>

        <div className="space-y-2.5">
          {menuItems.map((item) => {
            const qty = cart.find((c) => c.id === item.id)?.quantity || 0;
            const outOfStock = item.inStock === false || item.stockCount === 0;

            return (
              <div
                key={item.id}
                className={`bg-white border border-zinc-200 rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-sm ${
                  outOfStock ? 'opacity-50' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-zinc-900 truncate">{item.name}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs font-black text-zinc-900">
                      ₹{(item.pricePaise / 100).toFixed(2)}
                    </span>
                    {typeof item.stockCount === 'number' && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700 border border-zinc-200">
                        Stock: {item.stockCount}
                      </span>
                    )}
                    {outOfStock && (
                      <span className="text-[10px] font-bold text-rose-600">Out of Stock</span>
                    )}
                  </div>
                </div>

                {!outOfStock && (
                  <div className="flex items-center gap-2 shrink-0">
                    {qty > 0 && (
                      <>
                        <button
                          onClick={() => updateCartQty(item, -1)}
                          className="w-8 h-8 rounded-xl bg-zinc-100 border border-zinc-300 flex items-center justify-center text-zinc-900"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-5 text-center text-sm font-black text-zinc-900">{qty}</span>
                      </>
                    )}
                    <button
                      onClick={() => updateCartQty(item, 1)}
                      className="w-8 h-8 rounded-xl bg-zinc-900 text-white flex items-center justify-center font-black"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {cart.length > 0 && (
          <div className="fixed bottom-4 left-4 right-4 max-w-md mx-auto">
            <button
              onClick={saveToActiveOrders}
              className="w-full bg-zinc-900 hover:bg-black text-white font-black text-sm py-3.5 rounded-2xl shadow-2xl flex items-center justify-between px-5"
            >
              <span>{editingOrderId ? 'Update Order' : 'Save Active Order'} ({cart.reduce((s, i) => s + i.quantity, 0)} items)</span>
              <span>₹{(cartTotalPaise / 100).toFixed(2)}</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-zinc-50 text-zinc-900 pb-12 px-3 pt-5">
      {/* Header */}
      <header className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-lg font-black text-zinc-900">{waiterName}</h1>
          <p className="text-xs text-zinc-500">Waiter ID: {waiterId}</p>
        </div>
        <button
          onClick={startNewOrder}
          className="bg-zinc-900 hover:bg-black text-white font-black text-xs px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          New Order
        </button>
      </header>

      {/* Active Orders Section */}
      <section className="mb-6">
        <div className="flex items-center gap-2 mb-3">
          <ShoppingBag className="w-4 h-4 text-zinc-700" />
          <h2 className="text-sm font-black uppercase tracking-wider text-zinc-700">
            Active Orders ({activeOrders.length})
          </h2>
        </div>

        {activeOrders.length === 0 ? (
          <div className="bg-white border border-dashed border-zinc-300 rounded-2xl p-6 text-center">
            <UtensilsCrossed className="w-7 h-7 text-zinc-400 mx-auto mb-2" />
            <p className="text-xs text-zinc-500">No active orders. Tap &ldquo;New Order&rdquo; to start.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {activeOrders.map((order) => (
              <div
                key={order.id}
                className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-black text-zinc-900">Order {order.orderNumber}</span>
                  <span className="text-sm font-black text-zinc-900">
                    ₹{(order.totalPaise / 100).toFixed(2)}
                  </span>
                </div>
                <p className="text-xs text-zinc-500">
                  {order.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => openActiveOrder(order)}
                    className="bg-zinc-100 hover:bg-zinc-200 border border-zinc-300 text-zinc-900 font-bold text-xs py-2.5 rounded-xl"
                  >
                    + Add Items
                  </button>
                  <button
                    disabled={sending}
                    onClick={() => completeAndSendBill(order)}
                    className="bg-zinc-900 hover:bg-black text-white font-black text-xs py-2.5 rounded-xl inline-flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send Bill
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Completed Orders Section */}
      <section>
        <div className="flex items-center gap-2 mb-3">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <h2 className="text-sm font-black uppercase tracking-wider text-zinc-700">
            Completed Orders ({completedOrders.length})
          </h2>
        </div>

        {completedOrders.length === 0 ? (
          <p className="text-xs text-zinc-400">No completed orders yet.</p>
        ) : (
          <div className="space-y-2.5">
            {completedOrders.map((order) => (
              <div
                key={order.id}
                className="bg-white border border-zinc-200 rounded-2xl p-3.5 flex items-center justify-between shadow-sm"
              >
                <div>
                  <p className="text-xs font-black text-zinc-900">Order {order.orderNumber}</p>
                  <p className="text-[11px] text-zinc-500">
                    {order.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-black text-zinc-900">
                    ₹{(order.totalPaise / 100).toFixed(2)}
                  </p>
                  <span className="text-[10px] text-emerald-600 font-bold">Sent to Admin</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function WaiterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0C0E12] text-white p-6">Loading Waiter POS...</div>}>
      <WaiterScreenContent />
    </Suspense>
  );
}
