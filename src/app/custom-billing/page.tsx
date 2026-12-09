'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { UserPlus, Trash2, ChevronRight, Users } from 'lucide-react';

interface WaiterRecord {
  id: string;
  name: string;
  waiterId: string;
  createdAt: string;
}

interface WaiterBill {
  id: string;
  waiterId: string;
  status: 'ACTIVE' | 'SENT_TO_ADMIN' | 'PRINTED';
}

export default function CustomBillingPage() {
  const [waiters, setWaiters] = useState<WaiterRecord[]>([]);
  const [bills, setBills] = useState<WaiterBill[]>([]);
  const [name, setName] = useState('');
  const [waiterId, setWaiterId] = useState('');
  const [error, setError] = useState('');

  const STORAGE_KEY = 'ithipooram_waiter_billing';

  const readLocalStore = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return { waiters: [], bills: [] };
  };

  const writeLocalStore = (store: { waiters: WaiterRecord[]; bills: WaiterBill[] }) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {}
  };

  const fetchBillingData = useCallback(async () => {
    try {
      const res = await fetch('/api/waiter-billing', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setWaiters(data.waiters || []);
        setBills(data.bills || []);
        return;
      }
    } catch {
      // Offline APK fallback
    }
    const local = readLocalStore();
    setWaiters(local.waiters || []);
    setBills(local.bills || []);
  }, []);

  useEffect(() => {
    fetchBillingData();
    const interval = setInterval(fetchBillingData, 4000);
    return () => clearInterval(interval);
  }, [fetchBillingData]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim() || !waiterId.trim()) {
      setError('Enter both Waiter Name and Waiter ID');
      return;
    }
    try {
      const res = await fetch('/api/waiter-billing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'REGISTER_WAITER', name: name.trim(), waiterId: waiterId.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setWaiters(data.store.waiters);
        setName('');
        setWaiterId('');
        return;
      }
      if (res.status === 409) {
        setError(data.error || 'Waiter ID already exists');
        return;
      }
    } catch {
      // Offline APK fallback
    }

    const local = readLocalStore();
    if (local.waiters.some((w: WaiterRecord) => w.waiterId.toLowerCase() === waiterId.trim().toLowerCase())) {
      setError('Waiter ID already exists');
      return;
    }
    const newWaiter: WaiterRecord = {
      id: `W-${Date.now()}`,
      name: name.trim(),
      waiterId: waiterId.trim(),
      createdAt: new Date().toISOString(),
    };
    local.waiters.push(newWaiter);
    writeLocalStore(local);
    setWaiters([...local.waiters]);
    setName('');
    setWaiterId('');
  };

  const handleDeleteWaiter = async (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm('Delete this waiter and all their bills from the database?')) return;
    const res = await fetch('/api/waiter-billing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'DELETE_WAITER', waiterId: id }),
    });
    if (res.ok) {
      const data = await res.json();
      setWaiters(data.store.waiters);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 pb-28 px-4 pt-5 max-w-md mx-auto">
      <header className="text-center mb-5">
        <h1 className="text-xl font-black tracking-tight text-zinc-900">
          Waiters Billing Section
        </h1>
        <p className="text-xs text-zinc-500 mt-1">
          Tap a waiter&apos;s name to view their bills &amp; connect their phone
        </p>
      </header>

      {/* Register Waiter Form */}
      <form
        onSubmit={handleRegister}
        className="bg-white border border-zinc-200 rounded-2xl p-4 mb-5 space-y-3 shadow-sm"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-zinc-800">
          <UserPlus className="w-4 h-4 text-zinc-900" />
          <span>Register Waiter</span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <input
            type="text"
            placeholder="Waiter Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
          />
          <input
            type="text"
            placeholder="Waiter ID (e.g. W1)"
            value={waiterId}
            onChange={(e) => setWaiterId(e.target.value)}
            className="bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
          />
        </div>

        {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}

        <button
          type="submit"
          className="w-full bg-zinc-900 hover:bg-black text-white font-black text-sm py-2.5 rounded-xl transition-colors"
        >
          + Add Waiter
        </button>
      </form>

      {/* Waiter Names List (Clean Rectangles) */}
      <div className="space-y-3">
        {waiters.length === 0 ? (
          <div className="text-center py-10 bg-white border border-dashed border-zinc-300 rounded-2xl">
            <Users className="w-8 h-8 text-zinc-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-zinc-600">No waiters registered yet</p>
            <p className="text-xs text-zinc-400 mt-1">Register a waiter above to get started</p>
          </div>
        ) : (
          waiters.map((w) => {
            const pendingCount = bills.filter(
              (b) => b.waiterId === w.waiterId && b.status === 'SENT_TO_ADMIN'
            ).length;

            return (
              <Link
                key={w.id}
                href={`/custom-billing/waiter?id=${encodeURIComponent(w.waiterId)}&name=${encodeURIComponent(w.name)}`}
                className="w-full bg-white border border-zinc-200 hover:border-zinc-400 rounded-2xl p-4 flex items-center justify-between shadow-sm transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-zinc-900 text-white font-black text-sm flex items-center justify-center">
                    {w.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h2 className="text-base font-black text-zinc-900">{w.name}</h2>
                    <p className="text-xs text-zinc-500">
                      ID: {w.waiterId}
                      {pendingCount > 0 && (
                        <span className="ml-2 text-amber-600 font-bold">
                          • {pendingCount} pending
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={(e) => handleDeleteWaiter(e, w.waiterId)}
                    className="p-2 text-zinc-400 hover:text-rose-600 rounded-lg"
                    title="Remove Waiter"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <ChevronRight className="w-5 h-5 text-zinc-400" />
                </div>
              </Link>
            );
          })
        )}
      </div>
    </div>
  );
}
