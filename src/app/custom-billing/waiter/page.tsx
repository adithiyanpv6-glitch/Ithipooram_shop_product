'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import QRCode from 'qrcode';
import { ArrowLeft, QrCode, Printer, CheckCircle2, Clock, X, Copy, Check } from 'lucide-react';

interface WaiterBill {
  id: string;
  waiterId: string;
  waiterName: string;
  orderNumber: string;
  items: { id: string; name: string; pricePaise: number; quantity: number }[];
  totalPaise: number;
  status: 'ACTIVE' | 'SENT_TO_ADMIN' | 'PRINTED';
}

function WaiterBillsDetailContent() {
  const searchParams = useSearchParams();
  const waiterId = searchParams.get('id') || '';
  const waiterName = searchParams.get('name') || waiterId;

  const [bills, setBills] = useState<WaiterBill[]>([]);
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [hostOrigin, setHostOrigin] = useState('http://192.168.43.1:3000');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const origin = window.location.origin;
      if (origin === 'http://localhost' || origin === 'capacitor://localhost') {
        fetch('http://localhost:8080/api/health')
          .then((r) => r.json())
          .then((d) => {
            if (d?.ip) {
              setHostOrigin(`http://${d.ip}:8080`);
            } else {
              setHostOrigin('http://192.168.43.1:8080');
            }
          })
          .catch(() => setHostOrigin('http://192.168.43.1:8080'));
      } else {
        setHostOrigin(origin);
      }
    }
  }, []);

  const waiterUrl = `${hostOrigin}/waiter?id=${encodeURIComponent(waiterId)}&name=${encodeURIComponent(waiterName)}`;

  useEffect(() => {
    QRCode.toDataURL(waiterUrl, { width: 220, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [waiterUrl]);

  const fetchBills = useCallback(async () => {
    try {
      const res = await fetch('/api/waiter-billing', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const filtered = (data.bills || []).filter((b: WaiterBill) => b.waiterId === waiterId);
      setBills(filtered);
    } catch {
      // ignore
    }
  }, [waiterId]);

  useEffect(() => {
    fetchBills();
    const interval = setInterval(fetchBills, 3000);
    return () => clearInterval(interval);
  }, [fetchBills]);

  const handlePrintBill = async (bill: WaiterBill) => {
    await fetch('/api/waiter-billing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'MARK_PRINTED', billId: bill.id }),
    });
    fetchBills();
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const copyLink = () => {
    navigator.clipboard?.writeText(waiterUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 pb-28 px-4 pt-4 max-w-md mx-auto">
      {/* Top Bar with Back, Waiter Name, and Connect Button */}
      <header className="flex items-center justify-between mb-5">
        <Link
          href="/custom-billing"
          className="p-2 bg-white border border-zinc-200 rounded-xl text-zinc-800 shadow-sm"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="text-center">
          <h1 className="text-base font-black text-zinc-900">{waiterName}</h1>
          <p className="text-[11px] text-zinc-500">ID: {waiterId}</p>
        </div>
        <button
          onClick={() => setShowConnectModal(true)}
          className="bg-zinc-900 hover:bg-black text-white font-black text-xs px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 shadow-sm"
        >
          <QrCode className="w-3.5 h-3.5" />
          Connect
        </button>
      </header>

      {/* Sent Bills List */}
      <div className="space-y-3">
        {bills.length === 0 ? (
          <div className="bg-white border border-dashed border-zinc-300 rounded-2xl p-8 text-center">
            <p className="text-sm font-semibold text-zinc-600">No bills sent yet</p>
            <p className="text-xs text-zinc-400 mt-1">
              Tap &ldquo;Connect&rdquo; above to link {waiterName}&apos;s phone
            </p>
          </div>
        ) : (
          bills.map((bill) => (
            <div
              key={bill.id}
              className="bg-white border border-zinc-200 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-sm"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black text-zinc-900">{bill.orderNumber}</span>
                  {bill.status === 'PRINTED' ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600">
                      <CheckCircle2 className="w-3 h-3" /> Printed
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600">
                      <Clock className="w-3 h-3" /> Ready to Print
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-500 mt-1">
                  {bill.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                </p>
                <p className="text-base font-black text-zinc-900 mt-1">
                  ₹{(bill.totalPaise / 100).toFixed(2)}
                </p>
              </div>
              <button
                onClick={() => handlePrintBill(bill)}
                className="shrink-0 bg-zinc-900 hover:bg-black text-white font-black text-xs px-3.5 py-2.5 rounded-xl inline-flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                Print
              </button>
            </div>
          ))
        )}
      </div>

      {/* Connect Pop-up Modal */}
      {showConnectModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-zinc-200 rounded-3xl p-5 w-full max-w-sm space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-zinc-900">Connect {waiterName}</h2>
              <button
                onClick={() => setShowConnectModal(false)}
                className="p-1.5 text-zinc-500 hover:text-zinc-900 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col items-center bg-zinc-50 border border-zinc-200 rounded-2xl p-4">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="Waiter QR Code"
                  className="w-48 h-48 rounded-xl bg-white p-2 border border-zinc-200"
                />
              )}
              <p className="text-[11px] text-zinc-500 mt-3 text-center">
                Connect waiter phone to Admin Hotspot, then scan QR or open link:
              </p>
              <p className="text-xs font-mono text-zinc-800 break-all text-center mt-1">
                {waiterUrl}
              </p>
            </div>

            <button
              onClick={copyLink}
              className="w-full bg-zinc-900 hover:bg-black text-white font-black text-sm py-3 rounded-xl inline-flex items-center justify-center gap-2"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" /> Copied Link
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" /> Copy Waiter Link
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function WaiterBillsDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-zinc-50 p-6">Loading...</div>}>
      <WaiterBillsDetailContent />
    </Suspense>
  );
}
