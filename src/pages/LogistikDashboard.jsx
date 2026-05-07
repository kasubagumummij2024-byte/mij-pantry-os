import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import LogistikLayout from '../components/LogistikLayout';

export default function LogistikDashboard() {
  const [stockGalon, setStockGalon] = useState(0);
  const [kitchenItems, setKitchenItems] = useState([]);
  
  // Form Tambah Galon
  const [inQty, setInQty] = useState('');
  const [inNotes, setInNotes] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchInventoryData();
  }, []);

  const fetchInventoryData = async () => {
    try {
      // 1. Kalkulasi Stok Galon (Total Masuk - Total Keluar)
      const { data: waterData, error: waterErr } = await supabase.from('water_transactions').select('*');
      if (waterErr) throw waterErr;
      
      let totalIn = 0;
      let totalOut = 0;
      if (waterData) {
        waterData.forEach(trx => {
          if (trx.type === 'IN') totalIn += trx.qty;
          if (trx.type === 'OUT') totalOut += trx.qty;
        });
      }
      setStockGalon(totalIn - totalOut);

      // 2. Tarik Data Stok Dapur (View Only untuk Logistik)
      const { data: kitchenData, error: kitchenErr } = await supabase
        .from('kitchen_inventory')
        .select('*')
        .order('item_name');
      if (kitchenErr) throw kitchenErr;
      setKitchenItems(kitchenData || []);

    } catch (error) {
      console.error("Gagal menarik data inventaris:", error.message);
    }
  };

  const handleAddGalon = async (e) => {
    e.preventDefault();
    if (!inQty || inQty <= 0) return alert("Masukkan jumlah galon yang valid!");

    setLoading(true);
    try {
      const { error } = await supabase.from('water_transactions').insert([{
        type: 'IN',
        qty: parseInt(inQty),
        notes: inNotes || 'Pengadaan Galon Baru',
        transaction_date: new Date().toLocaleDateString('en-CA')
      }]);

      if (error) throw error;
      
      alert(`Berhasil! ${inQty} Galon telah ditambahkan ke gudang.`);
      setInQty('');
      setInNotes('');
      fetchInventoryData(); // Refresh tampilan stok
    } catch (error) {
      alert("Gagal menambah stok galon: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <LogistikLayout title="Dashboard Gudang & Inventaris">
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
            <p className="text-sm font-medium text-blue-100 mt-4 z-10 relative">Stok ini akan otomatis berkurang jika ada pengambilan oleh Pramubakti.</p>
          </div>

          {/* Form Pengadaan Galon Baru */}
          <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
            <h3 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2"><span>🚛</span> Input Pengadaan Galon</h3>
            <form onSubmit={handleAddGalon} className="space-y-6">
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase mb-2">Jumlah Masuk (Galon)</label>
                <input 
                  type="number" min="1" required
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
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 h-full">
          <div className="mb-6 border-b border-slate-100 pb-4 flex justify-between items-end">
            <div>
              <h3 className="text-xl font-bold text-slate-800">Monitoring Logistik Dapur</h3>
              <p className="text-xs text-slate-500 mt-1 font-medium">Diperbarui langsung oleh Koordinator Pantry.</p>
            </div>
            <button onClick={fetchInventoryData} className="text-blue-600 font-bold text-sm hover:underline">↻ Refresh</button>
          </div>

          <div className="space-y-4">
            {kitchenItems.length === 0 ? (
              <p className="text-center text-slate-400 text-sm py-8">Belum ada data inventaris dapur.</p>
            ) : (
              kitchenItems.map(item => (
                <div key={item.id} className="flex justify-between items-center p-5 rounded-2xl border border-slate-50 hover:bg-slate-50 transition group">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center text-xl group-hover:scale-110 transition">
                      {item.item_name.includes('Beras') ? '🌾' : item.item_name.includes('Minyak') ? '🛢️' : item.item_name.includes('Gula') ? '🍚' : '📦'}
                    </div>
                    <div>
                      <p className="font-bold text-slate-700">{item.item_name}</p>
                      <p className={`text-[10px] font-extrabold uppercase tracking-widest mt-1 ${item.status === 'Habis' ? 'text-rose-500' : item.status === 'Menipis' ? 'text-amber-500' : 'text-emerald-500'}`}>
                        Status: {item.status}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-black text-slate-800">{item.qty}</p>
                    <p className="text-[10px] font-bold text-slate-400 uppercase">{item.unit}</p>
                  </div>
                </div>
              ))
            )}
          </div>
          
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