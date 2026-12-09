'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import jsPDF from 'jspdf';
import { ArrowLeft, Calendar, FileDown, Package, TrendingUp } from 'lucide-react';

interface WaiterPerf {
  waiterId: string;
  waiterName: string;
  orders: number;
  totalPaise: number;
}

interface StockRow {
  id: string;
  name: string;
  category: string;
  totalStock: number;
  qtySold: number;
  remainingStock: number;
  revenuePaise: number;
}

interface DailyReportData {
  date: string;
  totalOrders: number;
  totalCollectedPaise: number;
  waiterPerformance: WaiterPerf[];
  stockTracking: StockRow[];
}

export default function ReportsPage() {
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState<DailyReportData | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchReport = useCallback(async (dateStr: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/reports/daily?date=${encodeURIComponent(dateStr)}&t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        setReport(data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReport(selectedDate);
  }, [selectedDate, fetchReport]);

  const downloadSalesPdf = () => {
    if (!report) return;
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('ITHI POORAM - Daily Sales Report', 14, 18);
    doc.setFontSize(11);
    doc.text(`Date: ${report.date}`, 14, 26);
    doc.text(`Total Orders: ${report.totalOrders}`, 14, 34);
    doc.text(`Total Amount Collected: Rs. ${(report.totalCollectedPaise / 100).toFixed(2)}`, 14, 42);

    doc.setFontSize(12);
    doc.text('Waiter Performance:', 14, 54);
    doc.setFontSize(10);
    let y = 62;
    doc.text('Waiter Name (ID)', 14, y);
    doc.text('Orders', 110, y);
    doc.text('Collected (Rs.)', 150, y);
    y += 4;
    doc.line(14, y, 195, y);
    y += 6;

    if (report.waiterPerformance.length === 0) {
      doc.text('No waiter sales recorded for this date.', 14, y);
    } else {
      report.waiterPerformance.forEach((w) => {
        doc.text(`${w.waiterName} (${w.waiterId})`, 14, y);
        doc.text(String(w.orders), 110, y);
        doc.text((w.totalPaise / 100).toFixed(2), 150, y);
        y += 7;
      });
    }

    doc.save(`IthiPooram_Sales_Report_${report.date}.pdf`);
  };

  const downloadStockPdf = () => {
    if (!report) return;
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('ITHI POORAM - Daily Stock Tracking', 14, 18);
    doc.setFontSize(11);
    doc.text(`Date: ${report.date}`, 14, 26);

    doc.setFontSize(10);
    let y = 38;
    doc.text('Item', 14, y);
    doc.text('Total', 90, y);
    doc.text('Sold', 115, y);
    doc.text('Left', 140, y);
    doc.text('Revenue (Rs.)', 165, y);
    y += 4;
    doc.line(14, y, 195, y);
    y += 6;

    report.stockTracking.forEach((s) => {
      if (y > 280) {
        doc.addPage();
        y = 20;
      }
      doc.text(s.name.slice(0, 30), 14, y);
      doc.text(String(s.totalStock), 90, y);
      doc.text(String(s.qtySold), 115, y);
      doc.text(String(s.remainingStock), 140, y);
      doc.text((s.revenuePaise / 100).toFixed(2), 165, y);
      y += 7;
    });

    doc.save(`IthiPooram_Stock_Tracking_${report.date}.pdf`);
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 pb-28 px-4 pt-4 max-w-md mx-auto">
      <header className="flex items-center justify-between mb-5">
        <Link href="/" className="p-2 bg-white border border-zinc-200 rounded-xl text-zinc-800 shadow-sm">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-lg font-black text-zinc-900">Reports &amp; Daily PDF</h1>
        <div className="w-9" />
      </header>

      {/* Calendar Date Picker */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-4 mb-4 shadow-sm">
        <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2">
          <Calendar className="w-4 h-4 text-zinc-900" />
          <span>Select Date (All Years)</span>
        </label>
        <input
          type="date"
          value={selectedDate}
          min="2026-01-01"
          max="2035-12-31"
          onChange={(e) => setSelectedDate(e.target.value)}
          className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2.5 text-sm font-bold text-zinc-900"
        />
      </div>

      {/* Download Buttons */}
      <div className="grid grid-cols-1 gap-3 mb-5">
        <button
          onClick={downloadSalesPdf}
          disabled={!report || loading}
          className="w-full bg-zinc-900 hover:bg-black text-white font-black text-sm py-3.5 px-4 rounded-2xl flex items-center justify-between shadow-sm disabled:opacity-50"
        >
          <span className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4" />
            Download Sales Report (PDF)
          </span>
          <FileDown className="w-4 h-4" />
        </button>

        <button
          onClick={downloadStockPdf}
          disabled={!report || loading}
          className="w-full bg-white hover:bg-zinc-100 border border-zinc-300 text-zinc-900 font-black text-sm py-3.5 px-4 rounded-2xl flex items-center justify-between shadow-sm disabled:opacity-50"
        >
          <span className="flex items-center gap-2">
            <Package className="w-4 h-4" />
            Download Stock Tracking (PDF)
          </span>
          <FileDown className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Summary Preview */}
      {report && (
        <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-2 shadow-sm">
          <div className="flex justify-between text-sm">
            <span className="text-zinc-500 font-semibold">Orders on {report.date}:</span>
            <span className="font-black text-zinc-900">{report.totalOrders}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-zinc-500 font-semibold">Total Collected:</span>
            <span className="font-black text-emerald-600">₹{(report.totalCollectedPaise / 100).toFixed(2)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
