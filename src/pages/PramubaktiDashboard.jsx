import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import PramubaktiLayout from '../components/PramubaktiLayout';

export default function PramubaktiDashboard() {
  const [activeTab, setActiveTab] = useState('galon'); // 'galon' atau 'dapur'
  const [loading, setLoading] = useState(false);
  const [pramubaktiName, setPramubaktiName] = useState('Pramubakti'); // Menyimpan nama aktor

  // === STATE GALON ===
  const [galonData, setGalonData] = useState(null); // Menyimpan objek galon dari database
  const [galonOutQty, setGalonOutQty] = useState(1);
  const [galonLocation, setGalonLocation] = useState('');

  // === STATE DAPUR ===
  const [kitchenItems, setKitchenItems] = useState([]);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [kitchenOutQty, setKitchenOutQty] = useState(1);
  const [kitchenLocation, setKitchenLocation] = useState('');

  useEffect(() => {
    fetchUser();
    fetchInventory();
  }, [activeTab]);

  // Mengambil nama pramubakti yang sedang login untuk dicatat di riwayat
  const fetchUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      // REVISI: Mengubah 'nama' menjadi 'full_name' agar sesuai dengan kolom di tabel profiles
      const { data: profile } = await supabase.from('profiles').select('full_name').eq('id', user.id).single();
      if (profile?.full_name) setPramubaktiName(profile.full_name);
    }
  };

  // --- FUNGSI TARIK DATA (Disatukan ke tabel kitchen_inventory) ---
  const fetchInventory = async () => {
    try {
      const { data } = await supabase.from('kitchen_inventory').select('*').eq('is_active', true);
      
      if (data) {
        // 1. Pisahkan Data Galon
        const galon = data.find(i => (i.name || '').toLowerCase().includes('galon'));
        setGalonData(galon || null);

        // 2. Pisahkan Data Dapur (Selain galon, yang habis pakai, dan stok > 0)
        const others = data.filter(i => 
          !(i.name || '').toLowerCase().includes('galon') && 
          i.item_type === 'Habis Pakai' && 
          parseFloat(i.stock) > 0
        ).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        
        setKitchenItems(others);

        // Reset pilihan jika barang tiba-tiba habis
        if (selectedItemId && !others.find(i => i.id === selectedItemId)) {
          setSelectedItemId('');
        }
      }
    } catch (error) { console.error(error); }
  };

  const getActorName = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return 'Pramubakti';
      const { data: profile } = await supabase.from('profiles').select('full_name').eq('id', user.id).single();
      return profile?.full_name || 'Pramubakti';
    } catch (err) {
      return 'Pramubakti';
    }
  };

  // --- FUNGSI AMBIL GALON ---
  const handleTakeGalon = async (e) => {
    e.preventDefault();
    if (!galonData) return alert("Master Galon belum terdaftar di Dapur Pusat!");
    if (galonOutQty <= 0) return alert("Jumlah tidak valid!");
    if (!galonLocation) return alert("Lokasi tujuan wajib diisi!");
    
    const currentStock = parseFloat(galonData.stock || 0);
    if (galonOutQty > currentStock) return alert(`Stok galon tidak mencukupi. (Sisa: ${currentStock})`);

    setLoading(true);
    try {
      const newStock = currentStock - galonOutQty;
      const realActorName = await getActorName(); // <--- AMBIL NAMA ASLI SAAT KLIK SUBMIT

      await supabase.from('kitchen_inventory').update({ stock: newStock }).eq('id', galonData.id);

      const { error } = await supabase.from('kitchen_transactions').insert([{
        item_id: galonData.id,
        item_name: galonData.name,
        action: 'Pakai',
        qty: galonOutQty,
        actor_name: realActorName, // <--- MASUKKAN NAMA ASLI DI SINI
        notes: `Tujuan: ${galonLocation}`,
        status: 'Selesai'
      }]);
      
      if (error) throw error;
      
      alert(`Berhasil! ${galonOutQty} Galon dikirim ke ${galonLocation}.`);
      setGalonOutQty(1); setGalonLocation(''); 
      fetchInventory(); 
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
    const currentStock = parseFloat(selectedItem.stock || 0);

    if (kitchenOutQty > currentStock) return alert(`Stok ${selectedItem.name} hanya tersisa ${currentStock} ${selectedItem.unit}!`);

    setLoading(true);
    try {
      const newTotalQty = currentStock - kitchenOutQty;
      const realActorName = await getActorName(); // <--- AMBIL NAMA ASLI SAAT KLIK SUBMIT

      const { error: invErr } = await supabase.from('kitchen_inventory').update({ stock: newTotalQty }).eq('id', selectedItemId);
      if (invErr) throw invErr;

      const { error: trxErr } = await supabase.from('kitchen_transactions').insert([{
        item_id: selectedItemId, 
        item_name: selectedItem.name,
        action: 'Pakai', 
        qty: kitchenOutQty, 
        actor_name: realActorName, // <--- MASUKKAN NAMA ASLI DI SINI
        notes: `Tujuan: ${kitchenLocation}`,
        status: 'Selesai'
      }]);
      if (trxErr) throw trxErr;

      alert(`Berhasil! ${selectedItem.name} telah diambil.`);
      setKitchenOutQty(1); setKitchenLocation(''); setSelectedItemId(''); 
      fetchInventory(); 
    } catch (error) { alert("Gagal mencatat: " + error.message); } 
    finally { setLoading(false); }
  };

  const activeItem = kitchenItems.find(i => i.id === selectedItemId);
  const displayGalonStock = galonData ? parseFloat(galonData.stock || 0) : 0;

  return (
    <PramubaktiLayout title="Layanan Operasional">
      
      {/* MENU TAB SWITCHER */}
      <div className="flex bg-slate-100 p-1.5 rounded-2xl mb-8 shadow-inner max-w-2xl mx-auto">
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
        <div className="animate-fade-in max-w-2xl mx-auto">
          <div className="bg-cyan-600 p-8 rounded-[2rem] shadow-lg shadow-cyan-600/30 relative overflow-hidden text-white mb-6">
            <div className="absolute top-[-20%] right-[-5%] text-[120px] opacity-20">🧊</div>
            <div className="flex justify-between items-start z-10 relative">
               <p className="text-xs font-extrabold text-cyan-200 uppercase tracking-widest mb-2">Sisa Galon Gudang Dapur</p>
               <button onClick={fetchInventory} className="text-[10px] bg-cyan-500/50 hover:bg-cyan-500 px-3 py-1.5 rounded-lg font-bold transition">↻ Refresh</button>
            </div>
            <div className="flex items-end gap-3 z-10 relative mt-2">
              <span className="text-7xl font-black">{displayGalonStock}</span><span className="text-xl font-bold text-cyan-200 mb-2">Galon</span>
            </div>
          </div>

          <div className="bg-white p-6 md:p-8 rounded-[2rem] shadow-sm border border-slate-100">
            <form onSubmit={handleTakeGalon} className="space-y-6">
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-3">Jumlah (Galon)</label>
                <div className="flex items-center gap-4">
                  <button type="button" onClick={() => setGalonOutQty(Math.max(1, galonOutQty - 1))} className="w-14 h-14 rounded-2xl bg-slate-100 font-black text-2xl hover:bg-slate-200 active:scale-95 transition">-</button>
                  <input 
                    type="number" min="1" required 
                    value={galonOutQty === 0 ? '' : galonOutQty} 
                    onChange={(e) => setGalonOutQty(parseInt(e.target.value) || 0)}
                    onBlur={() => { if(galonOutQty < 1) setGalonOutQty(1) }}
                    className="flex-1 px-5 py-4 bg-cyan-50 border border-cyan-100 rounded-2xl text-center font-black text-3xl text-cyan-700 outline-none focus:ring-2 focus:ring-cyan-400 transition" 
                  />
                  <button type="button" onClick={() => setGalonOutQty(galonOutQty + 1)} className="w-14 h-14 rounded-2xl bg-slate-100 font-black text-2xl hover:bg-slate-200 active:scale-95 transition">+</button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Lokasi / Ruangan</label>
                <input type="text" required value={galonLocation} onChange={(e) => setGalonLocation(e.target.value)} className="w-full px-5 py-4 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:ring-cyan-500 outline-none font-bold text-slate-700" placeholder="Cth: Kelas 7A / Ruang Guru" />
              </div>
              <button type="submit" disabled={loading || displayGalonStock <= 0} className="w-full py-5 bg-cyan-500 hover:bg-cyan-600 disabled:bg-slate-300 text-white rounded-2xl font-black text-lg shadow-xl shadow-cyan-500/30 active:scale-95 transition-all mt-4">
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
        <div className="animate-fade-in max-w-2xl mx-auto">
          <div className="bg-orange-50 p-6 md:p-8 rounded-[2rem] shadow-sm border border-orange-100">
            
            <div className="mb-6 flex justify-between items-center">
              <div className="flex items-center gap-3">
                <span className="text-3xl">☕</span>
                <div>
                  <h3 className="font-bold text-orange-900 text-lg">Inventaris Dapur</h3>
                  <p className="text-xs font-medium text-orange-700">Ambil Gula, Kopi, dll.</p>
                </div>
              </div>
              <button onClick={fetchInventory} className="text-[10px] bg-orange-200 hover:bg-orange-300 text-orange-800 px-3 py-1.5 rounded-lg font-bold transition">↻ Refresh Data</button>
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
                    <option key={item.id} value={item.id}>{item.name} (Sisa: {parseFloat(item.stock)} {item.unit})</option>
                  ))}
                </select>
              </div>

              {activeItem && (
                <div className="bg-white p-4 rounded-xl border border-slate-100 flex items-center justify-between shadow-sm animate-fade-in">
                  <span className="text-xs font-bold text-slate-400">Stok Maksimal:</span>
                  <span className="text-lg font-black text-orange-600">{parseFloat(activeItem.stock)} <span className="text-sm font-bold">{activeItem.unit}</span></span>
                </div>
              )}

              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-3">Jumlah Diambil</label>
                <div className="flex items-center gap-4">
                  <button type="button" onClick={() => setKitchenOutQty(Math.max(0.1, kitchenOutQty - (activeItem?.unit === 'Kg' || activeItem?.unit === 'Liter' ? 0.5 : 1)))} className="w-14 h-14 rounded-2xl bg-white border border-slate-200 font-black text-2xl hover:bg-slate-50 active:scale-95 transition">-</button>
                  
                  <div className="flex-1 flex items-center bg-orange-100 border border-orange-200 rounded-2xl overflow-hidden focus-within:ring-2 focus-within:ring-orange-400 transition">
                    <input 
                      type="number" min="0.1" step="any" required 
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