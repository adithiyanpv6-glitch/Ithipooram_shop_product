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

  const downloadSalesPdf = async () => {
    if (!report) return;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();

    try {
      const imgRes = await fetch('/stock-report-calligraphy.png');
      if (imgRes.ok) {
        const blob = await imgRes.blob();
        const dataUrl: string = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result));
          reader.readAsDataURL(blob);
        });
        const imgW = 54;
        const imgH = 16;
        doc.addImage(dataUrl, 'PNG', (pageW - imgW) / 2, 10, imgW, imgH);
      }
    } catch {
      doc.setFontSize(18);
      doc.text('IthiPooram', pageW / 2, 20, { align: 'center' });
    }

    doc.setDrawColor(197, 155, 39);
    doc.setLineWidth(0.6);
    doc.line(14, 29, pageW - 14, 29);

    doc.setTextColor(24, 24, 27);
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text('DAILY SALES REPORT', pageW / 2, 36, { align: 'center' });

    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 110);
    doc.text(`Date: ${report.date}`, pageW / 2, 42, { align: 'center' });

    // Summary bar
    doc.setFillColor(24, 24, 27);
    doc.rect(14, 47, pageW - 28, 9, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(
      `Total Orders: ${report.totalOrders}   |   Total Collected: Rs. ${(report.totalCollectedPaise / 100).toFixed(2)}`,
      pageW / 2,
      53,
      { align: 'center' },
    );

    // Waiter Performance Table
    let y = 63;
    doc.setTextColor(24, 24, 27);
    doc.setFontSize(10.5);
    doc.text('Waiter Performance', 14, y);
    y += 3;

    doc.setFillColor(245, 239, 230);
    doc.rect(14, y, pageW - 28, 8, 'F');
    doc.setFontSize(8.5);
    doc.setTextColor(40, 40, 45);
    doc.text('Waiter Name (ID)', 17, y + 5.5);
    doc.text('Orders', 135, y + 5.5, { align: 'right' });
    doc.text('Collected (Rs.)', 193, y + 5.5, { align: 'right' });
    y += 8;

    doc.setFont('helvetica', 'normal');
    if (report.waiterPerformance.length === 0) {
      doc.setTextColor(100, 100, 110);
      doc.text('No waiter sales recorded for this date.', 17, y + 5);
      y += 8;
    } else {
      report.waiterPerformance.forEach((w, idx) => {
        if (idx % 2 === 1) {
          doc.setFillColor(250, 247, 242);
          doc.rect(14, y, pageW - 28, 7, 'F');
        }
        doc.setTextColor(24, 24, 27);
        doc.text(`${w.waiterName} (${w.waiterId})`, 17, y + 4.8);
        doc.text(String(w.orders), 135, y + 4.8, { align: 'right' });
        doc.text((w.totalPaise / 100).toFixed(2), 193, y + 4.8, { align: 'right' });
        y += 7;
      });
    }

    // Item-wise Sales Table
    y += 6;
    if (y > 250) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(24, 24, 27);
    doc.text('Item-Wise Sales Breakdown', 14, y);
    y += 3;

    const drawItemHeader = (startY: number) => {
      doc.setFillColor(245, 239, 230);
      doc.rect(14, startY, pageW - 28, 8, 'F');
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(40, 40, 45);
      doc.text('Item Name', 17, startY + 5.5);
      doc.text('Qty Sold', 135, startY + 5.5, { align: 'right' });
      doc.text('Revenue (Rs.)', 193, startY + 5.5, { align: 'right' });
      return startY + 8;
    };

    y = drawItemHeader(y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);

    const soldItems = report.stockTracking.filter((s) => s.qtySold > 0);
    soldItems.forEach((s, idx) => {
      if (y > 274) {
        doc.addPage();
        y = drawItemHeader(16);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
      }
      if (idx % 2 === 1) {
        doc.setFillColor(250, 247, 242);
        doc.rect(14, y, pageW - 28, 7, 'F');
      }
      doc.setTextColor(24, 24, 27);
      doc.text(String(s.name || '').slice(0, 38), 17, y + 4.8);
      doc.text(String(s.qtySold), 135, y + 4.8, { align: 'right' });
      doc.text((s.revenuePaise / 100).toFixed(2), 193, y + 4.8, { align: 'right' });
      y += 7;
    });

    doc.save(`IthiPooram_Sales_Report_${report.date}.pdf`);
  };

  const downloadStockPdf = async () => {
    if (!report) return;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();

    // Top-center brand calligraphy image
    try {
      const imgRes = await fetch('/stock-report-calligraphy.png');
      if (imgRes.ok) {
        const blob = await imgRes.blob();
        const dataUrl: string = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result));
          reader.readAsDataURL(blob);
        });
        const imgW = 54;
        const imgH = 16;
        doc.addImage(dataUrl, 'PNG', (pageW - imgW) / 2, 10, imgW, imgH);
      }
    } catch {
      doc.setFontSize(18);
      doc.text('IthiPooram', pageW / 2, 20, { align: 'center' });
    }

    // Gold divider line
    doc.setDrawColor(197, 155, 39);
    doc.setLineWidth(0.6);
    doc.line(14, 29, pageW - 14, 29);

    // Title & Date
    doc.setTextColor(24, 24, 27);
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text('STOCK TRACKING REPORT', pageW / 2, 36, { align: 'center' });

    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 110);
    doc.text(`Date: ${report.date}`, pageW / 2, 42, { align: 'center' });

    const drawHeader = (startY: number) => {
      doc.setFillColor(245, 239, 230);
      doc.rect(14, startY, pageW - 28, 8, 'F');
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(40, 40, 45);
      doc.text('Item Name', 17, startY + 5.5);
      doc.text('First Added', 92, startY + 5.5, { align: 'right' });
      doc.text('Second Added', 118, startY + 5.5, { align: 'right' });
      doc.text('Total Stock', 143, startY + 5.5, { align: 'right' });
      doc.text('Sold', 165, startY + 5.5, { align: 'right' });
      doc.text('Remaining', 193, startY + 5.5, { align: 'right' });
      return startY + 8;
    };

    let y = drawHeader(48);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);

    let sumStock = 0;
    let sumSold = 0;
    let sumRem = 0;

    report.stockTracking.forEach((s: any, idx: number) => {
      if (y > 268) {
        doc.addPage();
        y = drawHeader(16);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
      }
      if (idx % 2 === 1) {
        doc.setFillColor(250, 247, 242);
        doc.rect(14, y, pageW - 28, 7, 'F');
      }
      const firstAdded = Number(s.firstAdded ?? s.totalStock ?? 0);
      const secondAdded = Number(s.secondAdded ?? 0);
      const totalStock = Number(s.totalStock ?? 0);
      const qtySold = Number(s.qtySold ?? 0);
      const remaining = Number(s.remainingStock ?? 0);

      sumStock += totalStock;
      sumSold += qtySold;
      sumRem += remaining;

      doc.setTextColor(24, 24, 27);
      doc.text(String(s.name || '').slice(0, 32), 17, y + 4.8);
      doc.text(String(firstAdded), 92, y + 4.8, { align: 'right' });
      doc.text(String(secondAdded), 118, y + 4.8, { align: 'right' });
      doc.text(String(totalStock), 143, y + 4.8, { align: 'right' });
      doc.text(String(qtySold), 165, y + 4.8, { align: 'right' });
      doc.text(String(remaining), 193, y + 4.8, { align: 'right' });
      y += 7;
    });

    // Summary footer bar
    if (y > 272) {
      doc.addPage();
      y = 20;
    }
    y += 4;
    doc.setFillColor(24, 24, 27);
    doc.rect(14, y, pageW - 28, 9, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(
      `Total Items: ${report.stockTracking.length}   |   Total Stock: ${sumStock}   |   Total Sold: ${sumSold}   |   Total Remaining: ${sumRem}`,
      pageW / 2,
      y + 6,
      { align: 'center' },
    );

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
