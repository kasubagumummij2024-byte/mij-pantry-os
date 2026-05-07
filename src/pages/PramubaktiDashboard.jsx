import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import PramubaktiLayout from '../components/PramubaktiLayout';

export default function PramubaktiDashboard() {
  const [activeTab, setActiveTab] = useState('galon'); // 'galon' atau 'dapur'
  const [loading, setLoading] = useState(false);

  // === STATE GALON ===
  const [stockGalon, setStockGalon] = useState(0);
  const [galonOutQty, setGalonOutQty] = useState(1);
  const [galonLocation, setGalonLocation] = useState('');

  // === STATE DAPUR ===
  const [kitchenItems, setKitchenItems] = useState([]);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [kitchenOutQty, setKitchenOutQty] = useState(1);
  const [kitchenLocation, setKitchenLocation] = useState('');

  // Tarik data secara spesifik setiap kali tab berubah (REAL-TIME SYNC)
  useEffect(() => {
    if (activeTab === 'galon') {
      fetchGalonStock();
    } else if (activeTab === 'dapur') {
      fetchKitchenItems();
    }
  }, [activeTab]);

  // --- FUNGSI TARIK DATA ---
  const fetchGalonStock = async () => {
    try {
      const { data } = await supabase.from('water_transactions').select('type, qty');
      let totalIn = 0, totalOut = 0;
      if (data) {
        data.forEach(trx => {
          if (trx.type === 'IN') totalIn += trx.qty;
          if (trx.type === 'OUT') totalOut += trx.qty;
        });
      }
      setStockGalon(totalIn - totalOut);
    } catch (error) { console.error(error); }
  };

  const fetchKitchenItems = async () => {
    try {
      // Tarik barang dapur yang statusnya aktif dan stoknya lebih dari 0
      const { data } = await supabase
        .from('kitchen_inventory')
        .select('*')
        .eq('is_active', true)
        .gt('qty', 0)
        .order('item_name');
      setKitchenItems(data || []);
      
      // Reset pilihan jika barang yang sedang dipilih tiba-tiba habis di database
      if (selectedItemId && data && !data.find(i => i.id === selectedItemId)) {
        setSelectedItemId('');
      }
    } catch (error) { console.error(error); }
  };

  // --- FUNGSI AMBIL GALON ---
  const handleTakeGalon = async (e) => {
    e.preventDefault();
    if (galonOutQty <= 0) return alert("Jumlah tidak valid!");
    if (!galonLocation) return alert("Lokasi tujuan wajib diisi!");
    if (galonOutQty > stockGalon) return alert("Stok galon tidak mencukupi.");

    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase.from('water_transactions').insert([{
        type: 'OUT', qty: galonOutQty, notes: `Tujuan: ${galonLocation}`,
        user_id: user?.id, transaction_date: new Date().toLocaleDateString('en-CA')
      }]);
      if (error) throw error;
      
      alert(`Berhasil! ${galonOutQty} Galon dikirim ke ${galonLocation}.`);
      setGalonOutQty(1); setGalonLocation(''); fetchGalonStock(); 
    } catch (error) { alert("Gagal mencatat: " + error.message); } 
    finally { setLoading(false); }
  };

  // --- FUNGSI AMBIL BARANG DAPUR ---
  const handleTakeKitchen = async (e) => {
    e.preventDefault();
    if (!selectedItemId) return alert("Pilih barang yang diambil!");
    if (kitchenOutQty <= 0) return alert("Jumlah tidak valid!");
    if (!kitchenLocation) return alert("Keterangan/Lokasi wajib diisi!");

    const selectedItem = kitchenItems.find(item => item.id === selectedItemId);
    if (kitchenOutQty > selectedItem.qty) return alert(`Stok ${selectedItem.item_name} hanya tersisa ${selectedItem.qty} ${selectedItem.unit}!`);

    setLoading(true);
    try {
      const newTotalQty = selectedItem.qty - kitchenOutQty;
      let newStatus = 'Aman';
      if (newTotalQty === 0) newStatus = 'Habis';
      else if (newTotalQty <= 5) newStatus = 'Menipis';

      const { error: trxErr } = await supabase.from('kitchen_transactions').insert([{
        item_id: selectedItemId, type: 'OUT', qty: kitchenOutQty, 
        notes: `Pramubakti: ${kitchenLocation}`
      }]);
      if (trxErr) throw trxErr;

      const { error: invErr } = await supabase.from('kitchen_inventory')
        .update({ qty: newTotalQty, status: newStatus, last_updated: new Date().toISOString() })
        .eq('id', selectedItemId);
      if (invErr) throw invErr;

      alert(`Berhasil! ${selectedItem.item_name} telah diambil.`);
      setKitchenOutQty(1); setKitchenLocation(''); setSelectedItemId(''); 
      fetchKitchenItems(); 
    } catch (error) { alert("Gagal mencatat: " + error.message); } 
    finally { setLoading(false); }
  };

  const activeItem = kitchenItems.find(i => i.id === selectedItemId);

  return (
    <PramubaktiLayout title="Layanan Operasional">
      
      {/* MENU TAB SWITCHER */}
      <div className="flex bg-slate-100 p-1.5 rounded-2xl mb-8 shadow-inner">
        <button 
          onClick={() => setActiveTab('galon')}
          className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all ${activeTab === 'galon' ? 'bg-white text-cyan-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
        >
          💧 Ambil Galon
        </button>
        <button 
          onClick={() => setActiveTab('dapur')}
          className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all ${activeTab === 'dapur' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
        >
          ☕ Ambil Dapur
        </button>
      </div>

      {/* =========================================
          KONTEN TAB 1: AMBIL GALON
          ========================================= */}
      {activeTab === 'galon' && (
        <div className="animate-fade-in">
          <div className="bg-cyan-600 p-8 rounded-[2rem] shadow-lg shadow-cyan-600/30 relative overflow-hidden text-white mb-6">
            <div className="absolute top-[-20%] right-[-5%] text-[120px] opacity-20">🧊</div>
            <div className="flex justify-between items-start z-10 relative">
               <p className="text-xs font-extrabold text-cyan-200 uppercase tracking-widest mb-2">Sisa Galon Gudang</p>
               <button onClick={fetchGalonStock} className="text-[10px] bg-cyan-500/50 hover:bg-cyan-500 px-3 py-1.5 rounded-lg font-bold transition">↻ Refresh</button>
            </div>
            <div className="flex items-end gap-3 z-10 relative mt-2">
              <span className="text-7xl font-black">{stockGalon}</span><span className="text-xl font-bold text-cyan-200 mb-2">Galon</span>
            </div>
          </div>

          <div className="bg-white p-6 md:p-8 rounded-[2rem] shadow-sm border border-slate-100">
            <form onSubmit={handleTakeGalon} className="space-y-6">
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-3">Jumlah (Galon)</label>
                <div className="flex items-center gap-4">
                  <button type="button" onClick={() => setGalonOutQty(Math.max(1, galonOutQty - 1))} className="w-14 h-14 rounded-2xl bg-slate-100 font-black text-2xl hover:bg-slate-200 active:scale-95 transition">-</button>
                  
                  {/* INPUT GALON SEKARANG BISA DIKETIK MANUAL */}
                  <input 
                    type="number" min="1" required 
                    value={galonOutQty === 0 ? '' : galonOutQty} 
                    onChange={(e) => setGalonOutQty(parseInt(e.target.value) || 0)}
                    onBlur={() => { if(galonOutQty < 1) setGalonOutQty(1) }} // Auto-koreksi jika dikosongkan
                    className="flex-1 px-5 py-4 bg-cyan-50 border border-cyan-100 rounded-2xl text-center font-black text-3xl text-cyan-700 outline-none focus:ring-2 focus:ring-cyan-400 transition" 
                  />
                  
                  <button type="button" onClick={() => setGalonOutQty(galonOutQty + 1)} className="w-14 h-14 rounded-2xl bg-slate-100 font-black text-2xl hover:bg-slate-200 active:scale-95 transition">+</button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Lokasi / Ruangan</label>
                <input type="text" required value={galonLocation} onChange={(e) => setGalonLocation(e.target.value)} className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:ring-cyan-500 outline-none font-bold text-slate-700" placeholder="Cth: Kelas 7A / Ruang Guru" />
              </div>
              <button type="submit" disabled={loading || stockGalon <= 0} className="w-full py-5 bg-cyan-500 hover:bg-cyan-600 disabled:bg-slate-300 text-white rounded-2xl font-black text-lg shadow-xl shadow-cyan-500/30 active:scale-95 transition-all mt-4">
                {loading ? "Menyimpan..." : "✅ Catat Pengambilan"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* =========================================
          KONTEN TAB 2: AMBIL BARANG DAPUR
          ========================================= */}
      {activeTab === 'dapur' && (
        <div className="animate-fade-in">
          <div className="bg-orange-50 p-6 md:p-8 rounded-[2rem] shadow-sm border border-orange-100">
            
            <div className="mb-6 flex justify-between items-center">
              <div className="flex items-center gap-3">
                <span className="text-3xl">☕</span>
                <div>
                  <h3 className="font-bold text-orange-900 text-lg">Inventaris Dapur</h3>
                  <p className="text-xs font-medium text-orange-700">Ambil Gula, Kopi, dll.</p>
                </div>
              </div>
              <button onClick={fetchKitchenItems} className="text-[10px] bg-orange-200 hover:bg-orange-300 text-orange-800 px-3 py-1.5 rounded-lg font-bold transition">↻ Refresh Data</button>
            </div>

            <form onSubmit={handleTakeKitchen} className="space-y-6">
              
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Pilih Barang</label>
                <select 
                  value={selectedItemId} onChange={(e) => setSelectedItemId(e.target.value)}
                  className="w-full px-5 py-4 bg-white border border-slate-200 rounded-2xl outline-none font-bold text-slate-700 appearance-none shadow-sm focus:ring-2 focus:ring-orange-400"
                >
                  <option value="">-- Pilih Bahan --</option>
                  {kitchenItems.map(item => (
                    <option key={item.id} value={item.id}>{item.item_name} (Sisa: {item.qty} {item.unit})</option>
                  ))}
                </select>
              </div>

              {activeItem && (
                <div className="bg-white p-4 rounded-xl border border-slate-100 flex items-center justify-between shadow-sm animate-fade-in">
                  <span className="text-xs font-bold text-slate-400">Stok Maksimal:</span>
                  <span className="text-lg font-black text-orange-600">{activeItem.qty} <span className="text-sm font-bold">{activeItem.unit}</span></span>
                </div>
              )}

              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-3">Jumlah Diambil</label>
                <div className="flex items-center gap-4">
                  <button type="button" onClick={() => setKitchenOutQty(Math.max(0.1, kitchenOutQty - (activeItem?.unit === 'Kg' || activeItem?.unit === 'Liter' ? 0.5 : 1)))} className="w-14 h-14 rounded-2xl bg-white border border-slate-200 font-black text-2xl hover:bg-slate-50 active:scale-95 transition">-</button>
                  
                  {/* INPUT DAPUR SEKARANG BISA DIKETIK MANUAL */}
                  <div className="flex-1 flex items-center bg-orange-100 border border-orange-200 rounded-2xl overflow-hidden focus-within:ring-2 focus-within:ring-orange-400 transition">
                    <input 
                      type="number" min="0.1" step="0.1" required 
                      value={kitchenOutQty === 0 ? '' : kitchenOutQty} 
                      onChange={(e) => setKitchenOutQty(parseFloat(e.target.value) || 0)} 
                      onBlur={() => { if(kitchenOutQty <= 0) setKitchenOutQty(1) }}
                      className="w-full px-5 py-4 bg-transparent text-center font-black text-3xl text-orange-700 outline-none" 
                    />
                    <span className="pr-5 font-bold text-orange-600 uppercase text-xs">{activeItem?.unit || '-'}</span>
                  </div>
                  
                  <button type="button" onClick={() => setKitchenOutQty(kitchenOutQty + (activeItem?.unit === 'Kg' || activeItem?.unit === 'Liter' ? 0.5 : 1))} className="w-14 h-14 rounded-2xl bg-white border border-slate-200 font-black text-2xl hover:bg-slate-50 active:scale-95 transition">+</button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Tujuan / Keperluan</label>
                <input type="text" required value={kitchenLocation} onChange={(e) => setKitchenLocation(e.target.value)} className="w-full px-5 py-4 bg-white border border-slate-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none font-bold text-slate-700 shadow-sm" placeholder="Cth: Tamu Yayasan / Rapat Pimpinan" />
              </div>

              <button type="submit" disabled={loading || !selectedItemId} className="w-full py-5 bg-orange-500 hover:bg-orange-600 disabled:bg-slate-300 text-white rounded-2xl font-black text-lg shadow-xl shadow-orange-500/30 active:scale-95 transition-all mt-4">
                {loading ? "Menyimpan..." : "✅ Catat Pengambilan Dapur"}
              </button>

            </form>
          </div>
        </div>
      )}

    </PramubaktiLayout>
  );
}