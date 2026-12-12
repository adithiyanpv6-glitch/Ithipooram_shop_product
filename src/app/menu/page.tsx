'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Home, 
  UtensilsCrossed, 
  BarChart3, 
  MoreHorizontal, 
  Plus, 
  Grid3X3, 
  ChevronRight, 
  Edit3, 
  LogOut, 
  Menu as MenuIcon, 
  X, 
  Upload, 
  Sparkles, 
  ChevronDown,
  Receipt,
  ChefHat,
  Trash2,
  ArrowLeft
} from 'lucide-react';
import { apiRequest, getCurrentUser } from '../../lib/api';

function cleanImageUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  // If user pasted a Google Images search result link, extract direct image URL
  if (trimmed.includes('google.') && trimmed.includes('imgurl=')) {
    try {
      const parsed = new URL(trimmed);
      const direct = parsed.searchParams.get('imgurl');
      if (direct) return decodeURIComponent(direct);
    } catch (e) {}
  }
  return trimmed;
}

export default function MenuItemsPage() {
  const router = useRouter();

  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Add Menu Item Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [itemName, setItemName] = useState('');
  const [itemMalayalamName, setItemMalayalamName] = useState('');
  const [itemCategory, setItemCategory] = useState('');
  const [isFavourite, setIsFavourite] = useState(false);
  const [salePrice, setSalePrice] = useState('');
  const [currentStock, setCurrentStock] = useState('30');
  const [itemImageUrl, setItemImageUrl] = useState('');

  // Quick edit modal
  const [editDish, setEditDish] = useState<any | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editStock, setEditStock] = useState('');

  // Initial load
  const loadMenu = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/menu?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const cats = await res.json();
        if (Array.isArray(cats)) {
          setCategories(cats);
          if (typeof window !== 'undefined') {
            localStorage.setItem('ithipooram_menu_categories', JSON.stringify(cats));
            const flat: any[] = [];
            cats.forEach(c => (c.items || []).forEach((it: any) => flat.push({ ...it, category: c.name })));
            localStorage.setItem('ithipooram_custom_menu_dishes', JSON.stringify(flat));
          }
          return;
        }
      }
      throw new Error('Offline APK mode');
    } catch (e) {
      console.error('Failed to load menu items from server:', e);
      // Fallback to SQLite first, then localStorage
      try {
        const { getLocalSqliteDb } = await import('@/lib/localSqliteDb');
        const db = await getLocalSqliteDb();
        if (db) {
          const res = await db.query('SELECT * FROM menu_items');
          const rows = res.values || [];
          if (rows.length > 0) {
            const catMap: Record<string, any[]> = {};
            rows.forEach((r: any) => {
              const cat = r.category || 'Kerala Specials';
              if (!catMap[cat]) catMap[cat] = [];
              catMap[cat].push({
                id: r.id,
                name: r.name,
                malayalamName: r.malayalam_name || '',
                pricePaise: r.price_paise,
                currentStock: 30,
                inStock: r.in_stock !== 0,
                station: r.station || 'Main Kitchen',
              });
            });
            const sqliteCats = Object.entries(catMap).map(([name, items], idx) => ({
              id: `CAT-SQL-${idx}`,
              name,
              items,
            }));
            setCategories(sqliteCats);
            return;
          }
        }
      } catch {}
      if (typeof window !== 'undefined') {
        const cached = localStorage.getItem('ithipooram_menu_categories');
        if (cached) {
          try {
            const parsed = JSON.parse(cached);
            if (Array.isArray(parsed)) setCategories(parsed);
          } catch (err) {}
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMenu();
  }, []);

  // Flatten dishes
  const allDishes = useMemo(() => {
    const list: any[] = [];
    categories.forEach((cat) => {
      (cat.items || []).forEach((dish: any) => {
        list.push({
          ...dish,
          categoryName: cat.name,
        });
      });
    });
    return list;
  }, [categories]);

  // Distinct category counts
  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    allDishes.forEach((d) => {
      const cat = d.categoryName || 'Non-categorized';
      map[cat] = (map[cat] || 0) + 1;
    });
    return map;
  }, [allDishes]);

  // Filtered dishes
  const displayedDishes = useMemo(() => {
    if (selectedCategory === 'All') return allDishes;
    return allDishes.filter((d) => d.categoryName === selectedCategory);
  }, [allDishes, selectedCategory]);

  const handleSignOut = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('ithipooram_user');
      localStorage.removeItem('ithipooram_token');
    }
    // password-free mode
  };

  // Add Item Handler (Save Item or Save & Next)
  const handleSaveItem = async (keepOpen = false) => {
    if (!itemName.trim()) {
      alert('Item Name is required');
      return;
    }

    const priceNum = parseFloat(salePrice) || 25;
    const stockNum = parseInt(currentStock, 10) || 30;

    const newDish = {
      id: `dish-${Date.now()}`,
      name: itemName.trim(),
      malayalamName: itemMalayalamName.trim() || undefined,
      category: itemCategory || 'Kerala Specials',
      pricePaise: Math.round(priceNum * 100),
      quantity: stockNum,
      isAvailable: true,
    };

    try {
      const res = await fetch('/api/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newDish.name,
          malayalamName: newDish.malayalamName,
          category: newDish.category,
          pricePaise: newDish.pricePaise,
          currentStock: newDish.quantity,
          image: itemImageUrl || '',
          station: 'Main Kitchen',
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.categories && Array.isArray(data.categories)) {
          setCategories(data.categories);
          if (typeof window !== 'undefined') {
            localStorage.setItem('ithipooram_menu_categories', JSON.stringify(data.categories));
            const flat: any[] = [];
            data.categories.forEach((c: any) => (c.items || []).forEach((it: any) => flat.push({ ...it, category: c.name })));
            localStorage.setItem('ithipooram_custom_menu_dishes', JSON.stringify(flat));
          }
        } else {
          await loadMenu();
        }
      } else {
        throw new Error('Offline APK mode');
      }

      // Reset fields
      setItemName('');
      setItemMalayalamName('');
      setSalePrice('');
      setCurrentStock('30');
      setItemImageUrl('');
      if (!keepOpen) {
        setIsAddModalOpen(false);
      }
    } catch (e) {
      // Offline APK fallback: save directly to localStorage
      const updated = [...categories];
      const catName = newDish.category || 'Kerala Specials';
      let catIdx = updated.findIndex((c: any) => c.name === catName);
      if (catIdx === -1) {
        updated.push({ id: `CAT-${Date.now()}`, name: catName, items: [] });
        catIdx = updated.length - 1;
      }
      const offlineItem = {
        id: newDish.id,
        name: newDish.name,
        malayalamName: newDish.malayalamName,
        pricePaise: newDish.pricePaise,
        currentStock: newDish.quantity,
        inStock: newDish.quantity > 0,
        image: itemImageUrl || '',
        station: 'Main Kitchen',
      };
      updated[catIdx] = {
        ...updated[catIdx],
        items: [...(updated[catIdx].items || []), offlineItem],
      };
      setCategories(updated);
      try {
        const { getLocalSqliteDb } = await import('@/lib/localSqliteDb');
        const db = await getLocalSqliteDb();
        if (db) {
          await db.run(
            `INSERT OR REPLACE INTO menu_items (id, name, malayalam_name, category, price_paise, station, in_stock, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              offlineItem.id,
              offlineItem.name,
              offlineItem.malayalamName || '',
              catName,
              offlineItem.pricePaise,
              offlineItem.station,
              offlineItem.inStock ? 1 : 0,
              new Date().toISOString(),
            ]
          );
        }
      } catch {}
      if (typeof window !== 'undefined') {
        localStorage.setItem('ithipooram_menu_categories', JSON.stringify(updated));
        const flat: any[] = [];
        updated.forEach((c: any) => (c.items || []).forEach((it: any) => flat.push({ ...it, category: c.name })));
        localStorage.setItem('ithipooram_custom_menu_dishes', JSON.stringify(flat));
      }
      setItemName('');
      setItemMalayalamName('');
      setSalePrice('');
      setCurrentStock('30');
      setItemImageUrl('');
      if (!keepOpen) {
        setIsAddModalOpen(false);
      }
    }
  };

  const handleRemoveCategory = async (catId: string, catName: string) => {
    if (!confirm(`Are you sure you want to delete category "${catName}" and all its dishes?`)) return;
    try {
      const res = await apiRequest(`/menu?categoryId=${encodeURIComponent(catId || catName)}`, {
        method: 'DELETE',
      });
      if (res && res.categories) {
        setCategories(res.categories);
      } else {
        setCategories((prev) => prev.filter((c) => c.id !== catId && c.name.toLowerCase() !== catName.toLowerCase()));
      }
      if (selectedCategory.toLowerCase() === catName.toLowerCase()) {
        setSelectedCategory('All');
      }
      fetch('/api/google-workspace/sync', { method: 'POST' }).catch(() => {});
    } catch (err: any) {
      alert(err.message || 'Failed to remove category');
    }
  };

  const handleAddCategory = async () => {
    const cat = prompt('Enter new category name:');
    if (cat && cat.trim()) {
      const trimmed = cat.trim();
      const newCat = { id: `cat-${Date.now()}`, name: trimmed, items: [] };
      const updatedCats = [...categories, newCat];
      setCategories(updatedCats);
      try {
        await apiRequest('/menu', {
          method: 'PUT',
          body: JSON.stringify({ categories: updatedCats }),
        });
        fetch('/api/google-workspace/sync', { method: 'POST' }).catch(() => {});
      } catch (err) {
        console.warn('Category persist error:', err);
      }
    }
  };

  // Quick edit stock / price update
  const handleSaveEdit = async () => {
    if (!editDish) return;
    const priceNum = parseFloat(editPrice) || 0;
    const stockNum = parseInt(editStock, 10);

    try {
      const res = await fetch('/api/menu', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId: editDish.id,
          pricePaise: Math.round(priceNum * 100),
          currentStock: isNaN(stockNum) ? undefined : stockNum,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.categories && Array.isArray(data.categories)) {
          setCategories(data.categories);
          if (typeof window !== 'undefined') {
            localStorage.setItem('ithipooram_menu_categories', JSON.stringify(data.categories));
            const flat: any[] = [];
            data.categories.forEach((c: any) => (c.items || []).forEach((it: any) => flat.push({ ...it, category: c.name })));
            localStorage.setItem('ithipooram_custom_menu_dishes', JSON.stringify(flat));
          }
        } else {
          await loadMenu();
        }
      }
    } catch (e) {
      console.error('Failed to update dish:', e);
    }
    setEditDish(null);
  };

  // Delete dish from menu
  const handleDeleteDish = async (dishId: string) => {
    if (!confirm('Are you sure you want to remove this dish from the menu?')) return;
    try {
      const res = await fetch(`/api/menu?itemId=${dishId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        const data = await res.json();
        if (data.categories && Array.isArray(data.categories)) {
          setCategories(data.categories);
          if (typeof window !== 'undefined') {
            localStorage.setItem('ithipooram_menu_categories', JSON.stringify(data.categories));
            const flat: any[] = [];
            data.categories.forEach((c: any) => (c.items || []).forEach((it: any) => flat.push({ ...it, category: c.name })));
            localStorage.setItem('ithipooram_custom_menu_dishes', JSON.stringify(flat));
          }
        } else {
          await loadMenu();
        }
      }
    } catch (e) {
      console.error('Failed to delete dish:', e);
    }
    setEditDish(null);
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#0A0C10] flex flex-col md:flex-row font-sans selection:bg-zinc-800 selection:text-white">
      
      {/* ============================================================== */}
      {/* 1. LEFT SIDEBAR                                                 */}
      {/* ============================================================== */}
      <aside className="hidden md:flex md:w-64 lg:w-72 bg-[#0C0E12] text-zinc-300 flex-col justify-between border-r border-zinc-800 shrink-0 select-none">
        
        {/* Top Brand Logo */}
        <div className="p-4 lg:p-5 border-b border-zinc-800/80">
          <div className="flex items-center justify-between gap-2">
            <Link href="/" className="flex-1 flex items-center justify-start group py-1">
              <img 
                src="/brand-calligraphy-uploaded.png" 
                alt="ഇത്തിപ്പൂരം - Ithi Pooram" 
                className="w-full max-h-16 lg:max-h-20 object-contain invert brightness-200 transition group-hover:scale-102"
              />
            </Link>
            <button 
              onClick={handleSignOut}
              title="Sign Out"
              className="p-1.5 rounded-lg bg-zinc-800/60 hover:bg-zinc-700 text-zinc-400 hover:text-white transition shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="p-4 space-y-1.5 flex-1">
          <Link
            href="/"
            className="flex items-center space-x-3 px-3.5 py-3 rounded-2xl text-zinc-400 hover:bg-zinc-900 hover:text-white font-bold text-sm transition"
          >
            <Home className="w-4 h-4" />
            <span>Home</span>
          </Link>

          <Link
            href="/qr"
            className="flex items-center space-x-3 px-3.5 py-3 rounded-2xl text-zinc-400 hover:bg-zinc-900 hover:text-white font-bold text-sm transition"
          >
            <Grid3X3 className="w-4 h-4" />
            <span>Table</span>
          </Link>

          {/* Dedicated Billing Link */}
          <Link
            href="/billing"
            className="flex items-center space-x-3 px-3.5 py-3 rounded-2xl text-zinc-400 hover:bg-zinc-900 hover:text-white font-bold text-sm transition"
          >
            <Receipt className="w-4 h-4" />
            <span>Billing</span>
          </Link>

          <Link
            href="/menu"
            className="flex items-center space-x-3 px-3.5 py-3 rounded-2xl bg-white text-black font-extrabold text-sm shadow-md transition"
          >
            <UtensilsCrossed className="w-4 h-4" />
            <span>Items</span>
          </Link>

          <Link
            href="/users"
            className="flex items-center justify-between px-3.5 py-3 rounded-2xl text-zinc-400 hover:bg-zinc-900 hover:text-white font-bold text-sm transition"
          >
            <div className="flex items-center space-x-3">
              <MoreHorizontal className="w-4 h-4" />
              <span>More</span>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
          </Link>
        </nav>

        {/* Bottom Actions */}
        <div className="p-4 border-t border-zinc-800/80 space-y-3">
          <Link
            href="/billing"
            className="w-full flex items-center justify-center py-3 px-4 rounded-2xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-white font-extrabold text-xs shadow-sm transition active:scale-98"
          >
            <span>+ Add Order</span>
          </Link>

          <div className="flex items-center justify-between p-2.5 rounded-2xl bg-zinc-900/60 border border-zinc-800">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-xl bg-white text-black font-black text-xs flex items-center justify-center">
                IP
              </div>
              <div className="overflow-hidden">
                <p className="text-xs font-bold text-white truncate">Ithi Pooram</p>
                <p className="text-[10px] text-zinc-400 truncate">Vanchiyoor, TVM</p>
              </div>
            </div>
            <button onClick={handleSignOut} className="text-zinc-500 hover:text-white p-1">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* ============================================================== */}
      {/* 2. MOBILE TOP BAR                                               */}
      {/* ============================================================== */}
      <header className="md:hidden bg-[#0C0E12] text-white p-4 border-b border-zinc-800 flex items-center justify-between sticky top-0 z-40">
        <div className="flex items-center space-x-3 flex-1">
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-2 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-300"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <MenuIcon className="w-5 h-5" />}
          </button>
          <img 
            src="/brand-calligraphy-uploaded.png" 
            alt="ഇത്തിപ്പൂരം" 
            className="h-9 w-auto object-contain invert brightness-200"
          />
        </div>
      </header>

      {/* Mobile Drawer */}
      {isMobileMenuOpen && (
        <div className="md:hidden bg-[#0C0E12] border-b border-zinc-800 px-4 py-3 space-y-2 z-30">
          <Link href="/" onClick={() => setIsMobileMenuOpen(false)} className="flex items-center space-x-3 px-3 py-2.5 rounded-xl text-zinc-300 font-bold text-sm">
            <Home className="w-4 h-4" />
            <span>Home</span>
          </Link>
          <Link href="/qr" onClick={() => setIsMobileMenuOpen(false)} className="flex items-center space-x-3 px-3 py-2.5 rounded-xl text-zinc-300 font-bold text-sm">
            <Grid3X3 className="w-4 h-4" />
            <span>Table</span>
          </Link>
          <Link href="/billing" onClick={() => setIsMobileMenuOpen(false)} className="flex items-center space-x-3 px-3 py-2.5 rounded-xl text-zinc-300 font-bold text-sm">
            <Receipt className="w-4 h-4" />
            <span>Billing</span>
          </Link>
          <Link href="/menu" onClick={() => setIsMobileMenuOpen(false)} className="flex items-center space-x-3 px-3 py-2.5 rounded-xl bg-white text-black font-black text-sm">
            <UtensilsCrossed className="w-4 h-4" />
            <span>Items</span>
          </Link>
          <Link href="/users" onClick={() => setIsMobileMenuOpen(false)} className="flex items-center space-x-3 px-3 py-2.5 rounded-xl text-zinc-300 font-bold text-sm">
            <MoreHorizontal className="w-4 h-4" />
            <span>More</span>
          </Link>
        </div>
      )}

      {/* ============================================================== */}
      {/* 3. MAIN ITEMS WORKSPACE (Designed matching uploaded image)      */}
      {/* ============================================================== */}
      <main className="flex-1 flex flex-col w-full overflow-hidden">
        
        {/* Top Header Bar with Live QR Sync & Red "+ Add Item" Button */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-white border-b border-zinc-200 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-2.5 sm:space-x-3">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && window.history.length > 1) {
                  router.back();
                } else {
                  router.push('/');
                }
              }}
              className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-black font-extrabold text-xs transition cursor-pointer active:scale-95 shadow-xs"
              title="Back to Previous Screen"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <div className="h-6 w-px bg-zinc-200" />
            <h1 className="text-lg sm:text-2xl font-black text-black">Menu Items</h1>
            <span className="hidden sm:inline-flex items-center space-x-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>QR Order Synced</span>
            </span>
          </div>

          <div className="flex items-center space-x-2">
            {/* Live QR Customer View Link */}
            <Link
              href="/order?table=1A"
              target="_blank"
              className="px-3.5 py-2 rounded-2xl border border-zinc-200 hover:border-black text-zinc-700 hover:text-black font-extrabold text-xs flex items-center space-x-1.5 transition shadow-2xs cursor-pointer"
              title="Preview Live QR Menu that customers see on their phones"
            >
              <span>Live QR Menu Preview</span>
              <span className="text-[10px]">&rarr;</span>
            </Link>

            {/* Red Pill "+ Add Item" Button (Matching uploaded screenshot) */}
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-4 py-2 rounded-2xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-extrabold text-xs sm:text-sm flex items-center space-x-1.5 shadow-sm transition active:scale-98 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Add Item</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Two-Column Layout: Left Category Panel + Right Items Table */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          
          {/* Left Sub-Panel: Categories */}
          <div className="w-full md:w-60 lg:w-64 bg-white border-b md:border-b-0 md:border-r border-zinc-200 p-4 space-y-3 shrink-0">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-100">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400">
                CATEGORY
              </span>
              <button 
                type="button"
                onClick={handleAddCategory}
                className="text-[11px] font-extrabold text-zinc-700 hover:text-black flex items-center space-x-0.5 cursor-pointer px-2 py-1 rounded-lg hover:bg-zinc-100 transition"
              >
                <span>+ Add</span>
              </button>
            </div>

            <div className="space-y-1">
              {/* "All" Category Pill */}
              <button
                type="button"
                onClick={() => setSelectedCategory('All')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-extrabold transition cursor-pointer ${
                  selectedCategory === 'All'
                    ? 'bg-blue-50 text-blue-600 shadow-xs'
                    : 'text-zinc-600 hover:bg-zinc-50'
                }`}
              >
                <span>All</span>
                <span className="font-mono text-blue-600">{allDishes.length}</span>
              </button>

              {/* Dynamic Categories */}
              {categories.length === 0 ? (
                <div className="p-3 text-center text-[11px] text-zinc-400 font-semibold border-2 border-dashed border-zinc-200 rounded-xl">
                  No categories yet. Click &ldquo;+ Add&rdquo; above.
                </div>
              ) : (
                categories.map((cat) => {
                  const count = allDishes.filter(
                    (d) => (d.categoryName || '').toLowerCase() === cat.name.toLowerCase()
                  ).length;
                  const isSelected = selectedCategory.toLowerCase() === cat.name.toLowerCase();
                  return (
                    <div
                      key={cat.id || cat.name}
                      className={`group flex items-center justify-between px-3.5 py-2 rounded-2xl text-xs font-bold transition cursor-pointer ${
                        isSelected
                          ? 'bg-zinc-100 text-black font-extrabold shadow-xs'
                          : 'text-zinc-600 hover:bg-zinc-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedCategory(cat.name)}
                        className="flex-1 text-left truncate pr-2 cursor-pointer"
                      >
                        {cat.name}
                      </button>
                      <div className="flex items-center space-x-1.5 shrink-0">
                        <span className="font-mono text-zinc-400 text-[11px]">{count}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveCategory(cat.id, cat.name);
                          }}
                          className="opacity-60 group-hover:opacity-100 p-1 hover:text-red-600 rounded-lg hover:bg-red-50 transition cursor-pointer"
                          title={`Delete category ${cat.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Main Table: Menu Items List */}
          <div className="flex-1 p-4 sm:p-6 pb-36 sm:pb-32 overflow-y-auto">
            <div className="bg-white rounded-3xl border border-zinc-200 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-zinc-800">
                  <thead className="bg-zinc-50 text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 border-b border-zinc-200">
                    <tr>
                      <th className="py-3 px-4 w-10 text-center">
                        <span className="w-3.5 h-3.5 rounded border border-zinc-300 inline-block bg-white" />
                      </th>
                      <th className="py-3 px-4">ITEM NAME</th>
                      <th className="py-3 px-4">PRICE</th>
                      <th className="py-3 px-4">STOCK</th>
                      <th className="py-3 px-4 text-right">ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {displayedDishes.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-16 text-center text-zinc-400 font-medium">
                          No menu items found. Click &quot;+ Add Item&quot; to register your first dish.
                        </td>
                      </tr>
                    ) : (
                      displayedDishes.map((dish: any) => (
                        <tr key={dish.id} className="hover:bg-zinc-50/70 transition">
                          <td className="py-3.5 px-4 text-center">
                            <span className="w-3.5 h-3.5 rounded border border-zinc-300 inline-block bg-white" />
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center space-x-3">
                              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center font-black text-xs text-blue-700 shrink-0">
                                {dish.name.slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <div className="font-extrabold text-black text-sm">{dish.name}</div>
                                {dish.malayalamName && (
                                  <div className="text-[11px] font-semibold text-zinc-500 font-malayalam">
                                    {dish.malayalamName}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono font-extrabold text-black text-sm">
                            ₹{((dish.pricePaise || 0) / 100).toFixed(0)}
                          </td>
                          <td className="py-3.5 px-4">
                            {(() => {
                              const stockVal = dish.currentStock !== undefined && dish.currentStock !== null 
                                ? dish.currentStock 
                                : (dish.quantity !== undefined ? dish.quantity : 30);
                              const isSoldOut = stockVal <= 0 || dish.isAvailable === false;
                              const isLow = stockVal > 0 && stockVal <= 5;
                              return (
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-mono font-bold ${
                                  isSoldOut 
                                    ? 'bg-red-100 text-red-700' 
                                    : isLow 
                                    ? 'bg-amber-100 text-amber-800' 
                                    : 'bg-emerald-50 text-emerald-800'
                                }`}>
                                  {isSoldOut ? '0 (Sold Out)' : `${stockVal} in stock`}
                                </span>
                              );
                            })()}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center space-x-2">
                              <button
                                onClick={() => {
                                  setEditDish(dish);
                                  setEditPrice(((dish.pricePaise || 0) / 100).toString());
                                  const stockVal = dish.currentStock !== undefined && dish.currentStock !== null 
                                    ? dish.currentStock 
                                    : (dish.quantity !== undefined ? dish.quantity : 30);
                                  setEditStock(String(stockVal));
                                }}
                                className="p-1.5 rounded-lg text-zinc-400 hover:text-black hover:bg-zinc-100 transition cursor-pointer"
                                title="Edit Price & Stock"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

        </div>

      </main>

      {/* ============================================================== */}
      {/* ADD MENU ITEM MODAL (Optimized for Mobile Soft Keyboard)        */}
      {/* ============================================================== */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-zinc-200 animate-in zoom-in-95 duration-100 flex flex-col max-h-[92dvh] overflow-hidden my-auto">
            
            {/* Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-zinc-100 shrink-0">
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-bold transition cursor-pointer active:scale-95"
                  title="Back to Menu"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <h2 className="text-base font-black text-black">Add Menu Item</h2>
              </div>
              <button 
                onClick={() => setIsAddModalOpen(false)}
                className="w-8 h-8 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-500 hover:text-black flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Form Body with pb-40 so users can scroll up over mobile keyboard */}
            <div className="flex-1 overflow-y-auto py-3 space-y-4 text-xs pr-1">
              
              {/* Row 1: Item Name & Item Category */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-800 font-extrabold mb-1">
                    Item Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder="e.g. Masala Dosa"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-blue-500 text-xs font-semibold text-black outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <div className="mt-1.5">
                    <input
                      type="text"
                      value={itemMalayalamName}
                      onChange={(e) => setItemMalayalamName(e.target.value)}
                      placeholder="e.g. മസാല ദോശ (Malayalam Name optional)"
                      className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-zinc-800 font-extrabold mb-1">
                    Item Category
                  </label>
                  <div className="relative">
                    <select
                      value={itemCategory}
                      onChange={(e) => setItemCategory(e.target.value)}
                      className="appearance-none w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 text-xs font-bold text-zinc-700 outline-none bg-white cursor-pointer pr-8"
                    >
                      <option value="">Select Category</option>
                      {categories.map((cat) => (
                        <option key={cat.id || cat.name} value={cat.name}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-blue-500">
                      <ChevronDown className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Mark as Favourite Checkbox */}
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="favourite"
                  checked={isFavourite}
                  onChange={(e) => setIsFavourite(e.target.checked)}
                  className="w-4 h-4 rounded border-zinc-300 accent-blue-600"
                />
                <label htmlFor="favourite" className="text-zinc-700 font-semibold cursor-pointer">
                  Mark as Favourite
                </label>
              </div>

              {/* Row 2: Sale Price (Tax Inclusive) & Opening Available Stock */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Sale Price */}
                <div>
                  <label className="block text-zinc-800 font-extrabold mb-1">
                    Sale Price (₹) <span className="text-zinc-500 font-normal text-[11px]">[Price Including Tax]</span>
                  </label>
                  <div className="flex items-center rounded-xl border border-zinc-300 overflow-hidden focus-within:border-black bg-white">
                    <span className="px-3 text-zinc-600 font-bold">₹</span>
                    <input
                      type="number"
                      value={salePrice}
                      onChange={(e) => setSalePrice(e.target.value)}
                      placeholder="e.g. 150"
                      className="flex-1 px-2 py-2.5 text-xs font-bold text-black outline-none font-mono"
                    />
                  </div>
                </div>

                {/* Opening Available Stock */}
                <div>
                  <label className="block text-zinc-800 font-extrabold mb-1">
                    Today&apos;s Opening Stock <span className="text-zinc-500 font-normal text-[11px]">[Available Quantity]</span>
                  </label>
                  <input
                    type="number"
                    value={currentStock}
                    onChange={(e) => setCurrentStock(e.target.value)}
                    placeholder="e.g. 30"
                    className="w-full px-3 py-2.5 rounded-xl border border-zinc-300 text-xs font-bold text-black outline-none focus:border-black font-mono"
                  />
                </div>
              </div>

              {/* Extra spacing padding for mobile keyboard view */}
              <div className="h-28 sm:h-2" />

            </div>

            {/* Bottom Actions: Sticky at bottom */}
            <div className="pt-3 border-t border-zinc-100 flex items-center justify-end space-x-2.5 shrink-0 bg-white">
              <button
                type="button"
                onClick={() => handleSaveItem(false)}
                className="px-5 py-2.5 rounded-xl bg-black hover:bg-zinc-800 text-white font-extrabold text-xs transition cursor-pointer shadow-xs"
              >
                Save Item
              </button>
              <button
                type="button"
                onClick={() => handleSaveItem(true)}
                className="px-5 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 font-extrabold text-xs transition cursor-pointer"
              >
                Save &amp; Next
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Quick Edit Modal */}
      {editDish && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-zinc-200">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-100">
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setEditDish(null)}
                  className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-bold transition cursor-pointer active:scale-95"
                  title="Back to Menu"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <h3 className="font-black text-black text-base">Edit Dish</h3>
              </div>
              <button onClick={() => setEditDish(null)} className="text-zinc-400 hover:text-black">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="my-4 space-y-3.5 text-xs">
              <div className="font-extrabold text-black text-sm">{editDish.name}</div>
              <div>
                <label className="block font-bold text-zinc-700 uppercase tracking-wider mb-1">
                  Price (₹):
                </label>
                <input
                  type="number"
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 font-mono font-bold text-black"
                />
              </div>

              <div>
                <label className="block font-bold text-zinc-700 uppercase tracking-wider mb-1">
                  Available Stock:
                </label>
                <input
                  type="number"
                  value={editStock}
                  onChange={(e) => setEditStock(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 font-mono font-bold text-black"
                />
              </div>

              <div className="pt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => handleDeleteDish(editDish.id)}
                  className="px-3.5 py-2 rounded-xl text-red-600 bg-red-50 hover:bg-red-100 font-bold transition text-xs"
                >
                  Delete Dish
                </button>
                <div className="flex space-x-2">
                  <button
                    type="button"
                    onClick={() => setEditDish(null)}
                    className="px-4 py-2 rounded-xl text-zinc-600 font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    className="px-5 py-2 rounded-xl bg-black text-white font-black hover:bg-zinc-800 transition"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
