import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import LogistikLayout from '../components/LogistikLayout';

export default function LogistikDashboard() {
  const [items, setItems] = useState([]);
  
  // State Khusus Galon
  const [galonId, setGalonId] = useState(null);
  const [stockGalon, setStockGalon] = useState(0);
  
  // Form Tambah Galon
  const [inQty, setInQty] = useState('');
  const [inNotes, setInNotes] = useState('');
  const [loading, setLoading] = useState(false);

  // Filter & Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;

  useEffect(() => {
    fetchInventoryData();
  }, []);

  const fetchInventoryData = async () => {
    try {
      // Tarik Data Stok Dapur menggunakan skema baru
      const { data, error } = await supabase
        .from('kitchen_inventory')
        .select('*')
        .eq('is_active', true)
        .order('name', { ascending: true });
        
      if (error) throw error;

      if (data) {
        setItems(data);
        
        // 1. Ekstrak Data Galon secara otomatis
        const galonData = data.find(i => (i.name || '').toLowerCase().includes('galon'));
        if (galonData) {
          setGalonId(galonData.id);
          setStockGalon(parseFloat(galonData.stock) || 0);
        } else {
          setGalonId(null);
          setStockGalon(0);
        }
      }
    } catch (error) {
      console.error("Gagal menarik data inventaris:", error.message);
    }
  };

  const handleAddGalon = async (e) => {
    e.preventDefault();
    if (!galonId) return alert("Gagal: Item 'Galon' belum didaftarkan di Dapur Pusat!");
    if (!inQty || parseFloat(inQty) <= 0) return alert("Masukkan jumlah galon yang valid!");

    setLoading(true);
    try {
      const parsedQty = parseFloat(inQty);
      const newStock = stockGalon + parsedQty;

      // 1. Update Stok Galon di Inventory Dapur
      const { error: invErr } = await supabase.from('kitchen_inventory').update({ stock: newStock }).eq('id', galonId);
      if (invErr) throw invErr;

      // 2. Catat Riwayat Transaksi (Sesuai Skema Baru)
      const { error: trxErr } = await supabase.from('kitchen_transactions').insert([{
        item_id: galonId,
        item_name: 'Air Galon (Logistik)',
        action: 'Terima',
        qty: parsedQty,
        actor_name: 'Tim Logistik',
        notes: inNotes || 'Pengadaan Galon Baru',
        status: 'Selesai'
      }]);
      if (trxErr) throw trxErr;
      
      alert(`Berhasil! ${parsedQty} Galon telah ditambahkan ke gudang.`);
      setInQty('');
      setInNotes('');
      fetchInventoryData(); // Refresh tampilan stok
    } catch (error) {
      alert("Gagal menambah stok galon: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  // --- LOGIKA FILTER, PAGINATION, & PERINGATAN ---
  const filteredItems = items.filter(i => searchQuery ? (i.name || '').toLowerCase().includes(searchQuery.toLowerCase()) : true);
  const totalPages = Math.ceil(filteredItems.length / itemsPerPage) || 1;
  const currentData = filteredItems.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
  
  // Mencari barang yang kritis (Stok <= 5 dan Habis Pakai) kecuali Galon karena galon punya UI sendiri
  const lowStockItems = items.filter(i => 
    parseFloat(i.stock) <= 5 && 
    i.item_type === 'Habis Pakai' && 
    !(i.name || '').toLowerCase().includes('galon')
  );

  return (
    <LogistikLayout title="Dashboard Gudang & Inventaris">
      
      {/* 🚨 ALARM STOK MENIPIS (WARNING) 🚨 */}
      {lowStockItems.length > 0 && (
        <div className="mb-8 bg-rose-50 border border-rose-200 p-6 rounded-[2rem] shadow-sm animate-fade-in flex flex-col md:flex-row items-center gap-6">
          <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center text-3xl shrink-0 animate-pulse">
            ⚠️
          </div>
          <div className="flex-1">
            <h3 className="text-rose-700 font-black text-lg mb-1">PERHATIAN: STOK BAHAN BAKU MENIPIS!</h3>
            <p className="text-rose-600 text-sm font-medium mb-3">Segera lakukan pengadaan untuk barang-barang berikut agar Dapur tidak kehabisan:</p>
            <div className="flex flex-wrap gap-2">
              {lowStockItems.map(item => (
                <span key={item.id} className="bg-white border border-rose-200 text-rose-700 px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm">
                  {item.name} <span className="text-rose-400 ml-1">({parseFloat(item.stock)} {item.unit})</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* KOLOM KIRI: MANAJEMEN GALON AIR */}
        <div className="space-y-8">
          
          {/* Kartu Sisa Stok Galon */}
          <div className="bg-blue-600 p-8 rounded-[2rem] shadow-lg shadow-blue-600/30 relative overflow-hidden text-white">
            <div className="absolute top-[-20%] right-[-10%] text-[150px] opacity-20">💧</div>
            <p className="text-xs font-extrabold text-blue-200 uppercase tracking-widest mb-2 z-10 relative">Sisa Stok Galon Saat Ini</p>
            <div className="flex items-end gap-3 z-10 relative mt-4">
              <span className="text-7xl font-black">{stockGalon}</span>
              <span className="text-xl font-bold text-blue-200 mb-2">Galon</span>
            </div>
            <p className="text-sm font-medium text-blue-100 mt-4 z-10 relative">Stok ini akan otomatis sinkron dengan Dapur dan berkurang jika ada pengambilan oleh Pramubakti.</p>
          </div>

          {/* Form Pengadaan Galon Baru */}
          <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
            <h3 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2"><span>🚛</span> Input Pengadaan Galon</h3>
            <form onSubmit={handleAddGalon} className="space-y-6">
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase mb-2">Jumlah Masuk (Galon)</label>
                <input 
                  type="number" min="1" step="any" required
                  value={inQty} onChange={(e) => setInQty(e.target.value)}
                  className="w-full px-5 py-4 border-2 border-blue-100 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none font-black text-2xl text-blue-700 text-center transition" 
                  placeholder="0"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase mb-2">Keterangan / Nomor PO</label>
                <input 
                  type="text" 
                  value={inNotes} onChange={(e) => setInNotes(e.target.value)}
                  className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none font-bold text-slate-700 text-sm" 
                  placeholder="Contoh: Pembelian rutin minggu ke-2"
                />
              </div>
              <button type="submit" disabled={loading} className="w-full py-4 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-2xl font-bold shadow-md transition">
                {loading ? "Menyimpan..." : "➕ Tambahkan ke Stok Gudang"}
              </button>
            </form>
          </div>
        </div>

        {/* KOLOM KANAN: MONITORING STOK DAPUR */}
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 h-full flex flex-col">
          <div className="mb-6 border-b border-slate-100 pb-4 flex justify-between items-end gap-4">
            <div>
              <h3 className="text-xl font-bold text-slate-800">Monitoring Logistik Dapur</h3>
              <p className="text-xs text-slate-500 mt-1 font-medium">Diperbarui langsung oleh Koordinator Pantry.</p>
            </div>
            <button onClick={fetchInventoryData} className="text-blue-600 font-bold text-sm hover:underline shrink-0">↻ Refresh</button>
          </div>

          {/* Kolom Pencarian */}
          <div className="mb-6">
            <input 
              type="text" placeholder="🔍 Cari nama barang..." 
              value={searchQuery} onChange={(e) => {setSearchQuery(e.target.value); setCurrentPage(1);}} 
              className="w-full px-5 py-3 bg-slate-50 border border-slate-100 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500" 
            />
          </div>

          <div className="space-y-4 flex-1">
            {currentData.length === 0 ? (
              <p className="text-center text-slate-400 text-sm py-8">Barang tidak ditemukan.</p>
            ) : (
              currentData.map(item => {
                const stockVal = parseFloat(item.stock) || 0;
                // Kalkulasi Dinamis Status Barang
                const computedStatus = stockVal <= 0 ? 'Habis' : stockVal <= 5 ? 'Menipis' : 'Aman';
                const itemNameLower = (item.name || '').toLowerCase();
                // Deteksi Ikon Otomatis dari nama barang
                const icon = itemNameLower.includes('beras') ? '🌾' : itemNameLower.includes('minyak') ? '🛢️' : itemNameLower.includes('gula') ? '🍚' : item.item_type === 'Aset Peminjaman' ? '🍽️' : '📦';

                return (
                  <div key={item.id} className="flex justify-between items-center p-5 rounded-2xl border border-slate-50 hover:bg-slate-50 transition group">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center text-2xl group-hover:scale-110 transition">
                        {icon}
                      </div>
                      <div>
                        <p className="font-bold text-slate-700">{item.name}</p>
                        <p className={`text-[10px] font-extrabold uppercase tracking-widest mt-1 ${computedStatus === 'Habis' ? 'text-rose-500' : computedStatus === 'Menipis' ? 'text-amber-500' : 'text-emerald-500'}`}>
                          Status: {computedStatus}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={`text-2xl font-black ${stockVal <= 0 ? 'text-rose-500' : 'text-slate-800'}`}>{stockVal}</p>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">{item.unit}</p>
                    </div>
                  </div>
                )
              })
            )}
          </div>
          
          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex justify-between items-center mt-6 pt-4 border-t border-slate-100">
              <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="px-4 py-2 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-slate-600 font-bold text-xs rounded-lg">← Prev</button>
              <span className="text-xs font-bold text-slate-400">Hal {currentPage} / {totalPages}</span>
              <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="px-4 py-2 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-slate-600 font-bold text-xs rounded-lg">Next →</button>
            </div>
          )}

          <div className="mt-8 bg-blue-50 p-4 rounded-xl border border-blue-100 flex items-start gap-3">
            <span className="text-xl">💡</span>
            <p className="text-xs font-medium text-blue-800 leading-relaxed">
              Tim Logistik hanya dapat <strong>memantau</strong> status barang dapur di atas. Jika status menunjukkan <span className="text-rose-600 font-bold">Habis</span> atau <span className="text-amber-600 font-bold">Menipis</span>, segera lakukan proses pengadaan barang.
            </p>
          </div>

        </div>

      </div>
    </LogistikLayout>
  );
}