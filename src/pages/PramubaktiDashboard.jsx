import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import PramubaktiLayout from '../components/PramubaktiLayout';

// 🌟 FUNGSI FORMAT PROPER CASE
const toProperCase = (str) => {
  if (!str) return '';
  return str
    .toLowerCase()
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

export default function PramubaktiDashboard() {
  const [activeTab, setActiveTab] = useState('galon'); 
  const [loading, setLoading] = useState(false);
  const [pramubaktiName, setPramubaktiName] = useState('Pramubakti'); 

  // === STATE GALON ===
  const [galonData, setGalonData] = useState(null); 
  const [galonOutQty, setGalonOutQty] = useState(1);
  const [galonLocation, setGalonLocation] = useState('');

  // === STATE DAPUR (HABIS PAKAI) ===
  const [kitchenItems, setKitchenItems] = useState([]);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [kitchenOutQty, setKitchenOutQty] = useState(1);
  const [kitchenLocation, setKitchenLocation] = useState('');

  // === STATE ASET PEMINJAMAN & PENCARIAN ===
  const [assetItems, setAssetItems] = useState([]);
  const [loans, setLoans] = useState([]);
  const [loanSearchQuery, setLoanSearchQuery] = useState(''); 
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [borrowQty, setBorrowQty] = useState(1);
  const [borrowLocation, setBorrowLocation] = useState('');
  const [returnModal, setReturnModal] = useState({ isOpen: false, loanId: null, item: null, expectedQty: 0, returnedQty: '', notes: '' });

  // === STATE HAK AKSES ===
  const [hasVvipAccess, setHasVvipAccess] = useState(false);
  const [hasSiswaAccess, setHasSiswaAccess] = useState(false);
  const [userSatdik, setUserSatdik] = useState('');
  const [siswaData, setSiswaData] = useState({});
  
  const [vvipData, setVvipData] = useState({
    orders: [],
    upcomingExtras: [], 
    dailyExtras: null   
  });

  useEffect(() => {
    fetchUser();
    fetchInventory();
    fetchLoans();
  }, [activeTab]);

  const fetchUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase.from('profiles').select('full_name, role, satdik_id').eq('id', user.id).single();
      if (profile?.full_name) setPramubaktiName(profile.full_name);
      
      const role = (profile?.role || '').toLowerCase();
      const satdik = (profile?.satdik_id || '').toLowerCase();
      
      const isPantry = role === 'pantry' || satdik.includes('pantry');
      setHasVvipAccess(isPantry);
      
      const schoolUnits = ['kelompok bermain', 'raudhatul athfal', 'madrasah ibtidaiyah', 'madrasah tsanawiyah', 'madrasah aliyah', 'kb & ra', 'paud'];
      const isMatchedUnit = schoolUnits.some(unit => satdik.includes(unit));
      const isSiswaAccess = role === 'pramubakti' && isMatchedUnit;
      
      setHasSiswaAccess(isSiswaAccess);
      setUserSatdik(profile?.satdik_id || '');
      
      if (isPantry) fetchVvipData();
      if (isSiswaAccess) fetchSiswaData(profile?.satdik_id || '');
    }
  };

  const fetchSiswaData = async (satdikName) => {
    try {
      let query = supabase.from('students').select('id, name, class_name, satdik_id').eq('is_catering_active', true).order('class_name', { ascending: true }).order('name', { ascending: true });
      const sLower = (satdikName || '').toLowerCase();
      if (sLower === 'kb & ra' || sLower === 'paud' || sLower.includes('kb & ra')) {
        query = query.in('satdik_id', ['Kelompok Bermain', 'Raudhatul Athfal']);
      } else {
        query = query.eq('satdik_id', satdikName);
      }
      const { data, error } = await query;
      if (error) throw error;
      
      const grouped = (data || []).reduce((acc, student) => {
        const kls = student.class_name || 'Tanpa Kelas';
        if (!acc[kls]) acc[kls] = [];
        acc[kls].push(student);
        return acc;
      }, {});
      setSiswaData(grouped);
    } catch (err) { console.error("Gagal menarik data siswa:", err); }
  };

  const fetchVvipData = async () => {
    const today = new Date().toLocaleDateString('en-CA');
    try {
      const { data: orderData } = await supabase.from('orders').select('*').eq('order_date', today);
      
      const { data: dailyDataList, error: dailyErr } = await supabase
        .from('daily_extras')
        .select('*')
        .gte('record_date', today)
        .order('record_date', { ascending: true });

      if (dailyErr) throw dailyErr;

      const todayRecord = dailyDataList?.find(d => d.record_date === today) || null;

      setVvipData({ 
        orders: orderData || [], 
        upcomingExtras: dailyDataList || [], 
        dailyExtras: todayRecord 
      });
    } catch (error) { 
      console.error("Gagal menarik data VVIP & Ekstra:", error); 
    }
  };

  const fetchInventory = async () => {
    try {
      const { data } = await supabase.from('kitchen_inventory').select('*');
      if (data) {
        const galon = data.find(i => {
          const n = (i.name || '').toLowerCase();
          return n.includes('galon') || n.includes('air mineral');
        });
        setGalonData(galon || null);

        const others = data.filter(i => {
          const n = (i.name || '').toLowerCase();
          return i.is_active === true && !(n.includes('galon') || n.includes('air mineral')) && i.item_type === 'Habis Pakai' && parseFloat(i.stock) > 0;
        }).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        setKitchenItems(others);

        const assets = data.filter(i => i.is_active === true && i.item_type === 'Aset Peminjaman').sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        setAssetItems(assets);
      }
    } catch (error) { console.error(error); }
  };

  const fetchLoans = async () => {
    const { data } = await supabase.from('kitchen_transactions').select('*').eq('action', 'Pinjam').eq('status', 'Dipinjam').order('created_at', { ascending: false });
    setLoans(data || []);
  };

  const getActorName = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return 'Pramubakti';
      const { data: profile } = await supabase.from('profiles').select('full_name, name, nama').eq('id', user.id).single();
      return profile?.full_name || profile?.name || profile?.nama || 'Pramubakti';
    } catch (err) { return 'Pramubakti'; }
  };

  const handleTakeGalon = async (e) => {
    e.preventDefault();
    if (!galonData) return alert("Master Galon belum terdaftar di Dapur Pusat!");
    const currentStock = parseFloat(galonData.stock || 0);
    if (galonOutQty > currentStock) return alert(`Stok galon tidak mencukupi. (Sisa: ${currentStock})`);

    setLoading(true);
    try {
      const realActorName = await getActorName();
      await supabase.from('kitchen_inventory').update({ stock: currentStock - galonOutQty }).eq('id', galonData.id);
      await supabase.from('kitchen_transactions').insert([{
        item_id: galonData.id, item_name: galonData.name, action: 'Pakai', qty: galonOutQty, actor_name: realActorName, notes: `Tujuan: ${galonLocation}`, status: 'Selesai'
      }]);
      alert(`Berhasil! ${galonOutQty} Galon dikirim ke ${galonLocation}.`);
      setGalonOutQty(1); setGalonLocation(''); fetchInventory(); 
    } catch (error) { alert("Gagal mencatat: " + error.message); } 
    finally { setLoading(false); }
  };

  const handleTakeKitchen = async (e) => {
    e.preventDefault();
    const selectedItem = kitchenItems.find(item => item.id === selectedItemId);
    const currentStock = parseFloat(selectedItem.stock || 0);
    if (kitchenOutQty > currentStock) return alert(`Stok ${selectedItem.name} hanya tersisa ${currentStock} ${selectedItem.unit}!`);

    setLoading(true);
    try {
      const realActorName = await getActorName();
      await supabase.from('kitchen_inventory').update({ stock: currentStock - kitchenOutQty }).eq('id', selectedItemId);
      await supabase.from('kitchen_transactions').insert([{
        item_id: selectedItemId, item_name: selectedItem.name, action: 'Pakai', qty: kitchenOutQty, actor_name: realActorName, notes: `Tujuan: ${kitchenLocation}`, status: 'Selesai'
      }]);
      alert(`Berhasil! ${selectedItem.name} telah diambil.`);
      setKitchenOutQty(1); setKitchenLocation(''); setSelectedItemId(''); fetchInventory(); 
    } catch (error) { alert("Gagal mencatat: " + error.message); } 
    finally { setLoading(false); }
  };

  const handleBorrowAsset = async (e) => {
    e.preventDefault();
    const selectedItem = assetItems.find(item => item.id === selectedAssetId);
    const currentStock = parseFloat(selectedItem.stock || 0);
    if (borrowQty > currentStock) return alert(`Stok ${selectedItem.name} hanya tersisa ${currentStock} ${selectedItem.unit}!`);

    setLoading(true);
    try {
      const realActorName = await getActorName();
      const cleanedItemName = toProperCase(selectedItem.name); 
      await supabase.from('kitchen_inventory').update({ stock: currentStock - borrowQty }).eq('id', selectedAssetId);
      await supabase.from('kitchen_transactions').insert([{
        item_id: selectedAssetId, item_name: cleanedItemName, action: 'Pinjam', qty: borrowQty, actor_name: realActorName, notes: `Tujuan/Acara: ${borrowLocation}`, status: 'Dipinjam'
      }]);
      alert(`Berhasil! ${selectedItem.name} telah dipinjam.`);
      setBorrowQty(1); setBorrowLocation(''); setSelectedAssetId(''); fetchInventory(); fetchLoans();
    } catch (error) { alert("Gagal mencatat: " + error.message); } 
    finally { setLoading(false); }
  };

  const submitReturn = async (e) => {
    e.preventDefault();
    const retQty = parseFloat(returnModal.returnedQty);
    if (retQty < 0) return alert("Jumlah tidak boleh minus!");

    try {
      const currentStock = parseFloat(returnModal.item?.stock || 0);
      await supabase.from('kitchen_inventory').update({ stock: currentStock + retQty }).eq('id', returnModal.item.id);
      await supabase.from('kitchen_transactions').update({
        status: 'Selesai', returned_qty: retQty, notes: returnModal.notes || (retQty < returnModal.expectedQty ? `Kurang/Rusak ${returnModal.expectedQty - retQty}` : 'Lengkap')
      }).eq('id', returnModal.loanId);

      alert("✅ Pengembalian berhasil dicatat!");
      setReturnModal({ isOpen: false, loanId: null, item: null, expectedQty: 0, returnedQty: '', notes: '' });
      fetchInventory(); fetchLoans();
    } catch(err) { alert("⛔ Gagal mencatat pengembalian: " + err.message); }
  };

  const filteredLoans = loans.filter(loan => {
    const q = loanSearchQuery.toLowerCase();
    const itemName = (loan.item_name || '').toLowerCase();
    const actorName = (loan.actor_name || '').toLowerCase();
    const notes = (loan.notes || '').toLowerCase();
    return itemName.includes(q) || actorName.includes(q) || notes.includes(q);
  });

  const activeItem = kitchenItems.find(i => i.id === selectedItemId);
  const activeAsset = assetItems.find(i => i.id === selectedAssetId);
  const displayGalonStock = galonData ? parseFloat(galonData.stock || 0) : 0;

  return (
    <PramubaktiLayout title="Layanan Operasional">
      
      <div className={`flex flex-wrap gap-2 bg-slate-100 p-2 rounded-2xl mb-8 shadow-inner mx-auto ${hasVvipAccess || hasSiswaAccess ? 'max-w-5xl' : 'max-w-2xl'}`}>
        <button onClick={() => setActiveTab('galon')} className={`flex-1 min-w-[140px] py-3 rounded-xl font-bold text-sm transition-all ${activeTab === 'galon' ? 'bg-white text-cyan-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>💧 Ambil Galon</button>
        <button onClick={() => setActiveTab('dapur')} className={`flex-1 min-w-[140px] py-3 rounded-xl font-bold text-sm transition-all ${activeTab === 'dapur' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>☕ Ambil Dapur</button>
        
        {hasVvipAccess && (
          <button onClick={() => setActiveTab('vvip')} className={`flex-1 min-w-[140px] py-3 rounded-xl font-bold text-sm transition-all ${activeTab === 'vvip' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/30' : 'text-slate-500 hover:text-slate-700'}`}>
            📊 Dasbor Eksekusi
          </button>
        )}

        {hasVvipAccess && (
          <button onClick={() => setActiveTab('aset')} className={`flex-1 min-w-[140px] py-3 rounded-xl font-bold text-sm transition-all flex justify-center items-center gap-2 ${activeTab === 'aset' ? 'bg-rose-600 text-white shadow-md shadow-rose-500/30' : 'text-slate-500 hover:text-slate-700'}`}>
            📦 Peminjaman Aset
            {loans.length > 0 && <span className="bg-white text-rose-600 px-2 py-0.5 rounded-full text-[10px] font-black">{loans.length}</span>}
          </button>
        )}

        {hasSiswaAccess && (
          <button onClick={() => setActiveTab('siswa')} className={`flex-1 min-w-[140px] py-3 rounded-xl font-bold text-sm transition-all ${activeTab === 'siswa' ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/30' : 'text-slate-500 hover:text-slate-700'}`}>📋 Siswa Katering</button>
        )}
      </div>

      {activeTab === 'galon' && (
        <div className="animate-fade-in max-w-2xl mx-auto">
          {/* ... [KODE GALON TETAP SAMA] ... */}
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
                  <input type="number" min="1" required value={galonOutQty === 0 ? '' : galonOutQty} onChange={(e) => setGalonOutQty(parseInt(e.target.value) || 0)} onBlur={() => { if(galonOutQty < 1) setGalonOutQty(1) }} className="flex-1 px-5 py-4 bg-cyan-50 border border-cyan-100 rounded-2xl text-center font-black text-3xl text-cyan-700 outline-none focus:ring-2 focus:ring-cyan-400 transition" />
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

      {activeTab === 'dapur' && (
        <div className="animate-fade-in max-w-2xl mx-auto">
          {/* ... [KODE DAPUR TETAP SAMA] ... */}
          <div className="bg-orange-50 p-6 md:p-8 rounded-[2rem] shadow-sm border border-orange-100">
            <div className="mb-6 flex justify-between items-center">
              <div className="flex items-center gap-3"><span className="text-3xl">☕</span><div><h3 className="font-bold text-orange-900 text-lg">Inventaris Dapur</h3><p className="text-xs font-medium text-orange-700">Ambil Gula, Kopi, dll.</p></div></div>
              <button onClick={fetchInventory} className="text-[10px] bg-orange-200 hover:bg-orange-300 text-orange-800 px-3 py-1.5 rounded-lg font-bold transition">↻ Refresh Data</button>
            </div>

            <form onSubmit={handleTakeKitchen} className="space-y-6">
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Pilih Barang</label>
                <select value={selectedItemId} onChange={(e) => setSelectedItemId(e.target.value)} className="w-full px-5 py-4 bg-white border border-slate-200 rounded-2xl outline-none font-bold text-slate-700 appearance-none shadow-sm focus:ring-2 focus:ring-orange-400">
                  <option value="">-- Pilih Bahan --</option>
                  {kitchenItems.map(item => <option key={item.id} value={item.id}>{item.name} (Sisa: {parseFloat(item.stock)} {item.unit})</option>)}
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
                    <input type="number" min="0.1" step="any" required value={kitchenOutQty === 0 ? '' : kitchenOutQty} onChange={(e) => setKitchenOutQty(parseFloat(e.target.value) || 0)} onBlur={() => { if(kitchenOutQty <= 0) setKitchenOutQty(1) }} className="w-full px-5 py-4 bg-transparent text-center font-black text-3xl text-orange-700 outline-none" />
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

      {activeTab === 'aset' && hasVvipAccess && (
        <div className="animate-fade-in relative left-1/2 -translate-x-1/2 w-[96vw] xl:w-[98vw] pb-12">
          {/* ... [KODE ASET TETAP SAMA] ... */}
          <div className="bg-white border border-slate-100 p-6 md:p-8 rounded-[2rem] shadow-sm w-full">
            <div className="mb-8">
              <h2 className="text-xl font-black text-rose-900 flex items-center gap-2 mb-1">
                <span>📦</span> Manajemen Peminjaman Aset & Alat Dapur
              </h2>
              <p className="text-sm font-medium text-rose-600">Catat peminjaman barang dan pantau status pengembalian secara real-time.</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 xl:gap-8 items-start w-full">
              <div className="bg-rose-50 p-6 md:p-8 rounded-2xl shadow-sm border border-rose-100 h-full flex flex-col">
                <div className="mb-6 flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">🍽️</span>
                    <div>
                      <h3 className="font-bold text-rose-900 text-lg">Pinjam Aset / Alat</h3>
                      <p className="text-xs font-medium text-rose-700">Gelas, Sendok, Termos, dll.</p>
                    </div>
                  </div>
                  <button onClick={fetchInventory} className="text-[10px] bg-rose-200 hover:bg-rose-300 text-rose-800 px-3 py-1.5 rounded-lg font-bold transition">↻ Refresh Data</button>
                </div>

                <form onSubmit={handleBorrowAsset} className="space-y-6 flex-1 flex flex-col justify-between">
                  <div className="space-y-6">
                    <div>
                      <label className="block text-xs font-extrabold text-rose-400 uppercase tracking-widest mb-2">Pilih Aset</label>
                      <select value={selectedAssetId} onChange={(e) => setSelectedAssetId(e.target.value)} className="w-full px-5 py-4 bg-white border border-rose-200 rounded-2xl outline-none font-bold text-slate-700 appearance-none shadow-sm focus:ring-2 focus:ring-rose-400">
                        <option value="">-- Pilih Aset --</option>
                        {assetItems.map(item => <option key={item.id} value={item.id}>{item.name} (Tersedia: {parseFloat(item.stock)} {item.unit})</option>)}
                      </select>
                    </div>

                    {activeAsset && (
                      <div className="bg-white p-4 rounded-xl border border-rose-100 flex items-center justify-between shadow-sm animate-fade-in">
                        <span className="text-xs font-bold text-rose-400">Tersedia di Dapur:</span>
                        <span className="text-lg font-black text-rose-600">{parseFloat(activeAsset.stock)} <span className="text-sm font-bold">{activeAsset.unit}</span></span>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-extrabold text-rose-400 uppercase tracking-widest mb-3">Jumlah Dipinjam</label>
                      <div className="flex items-center gap-4">
                        <button type="button" onClick={() => setBorrowQty(Math.max(1, borrowQty - 1))} className="w-14 h-14 rounded-2xl bg-white border border-rose-200 font-black text-2xl hover:bg-slate-50 active:scale-95 transition text-rose-600">-</button>
                        <div className="flex-1 flex items-center bg-rose-100 border border-rose-200 rounded-2xl overflow-hidden focus-within:ring-2 focus-within:ring-rose-400 transition">
                          <input type="number" min="1" required value={borrowQty === 0 ? '' : borrowQty} onChange={(e) => setBorrowQty(parseInt(e.target.value) || 0)} onBlur={() => { if(borrowQty <= 0) setBorrowQty(1) }} className="w-full px-5 py-4 bg-transparent text-center font-black text-3xl text-rose-700 outline-none" />
                          <span className="pr-5 font-bold text-rose-600 uppercase text-xs">{activeAsset?.unit || '-'}</span>
                        </div>
                        <button type="button" onClick={() => setBorrowQty(borrowQty + 1)} className="w-14 h-14 rounded-2xl bg-white border border-rose-200 font-black text-2xl hover:bg-slate-50 active:scale-95 transition text-rose-600">+</button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-extrabold text-rose-400 uppercase tracking-widest mb-2">Tujuan / Acara</label>
                      <input type="text" required value={borrowLocation} onChange={(e) => setBorrowLocation(e.target.value)} className="w-full px-5 py-4 bg-white border border-rose-200 rounded-2xl focus:ring-2 focus:ring-rose-500 outline-none font-bold text-slate-700 shadow-sm" placeholder="Cth: Rapat Yayasan / Buka Puasa" />
                    </div>
                  </div>

                  <button type="submit" disabled={loading || !selectedAssetId} className="w-full py-5 bg-rose-500 hover:bg-rose-600 disabled:bg-rose-300 text-white rounded-2xl font-black text-lg shadow-xl shadow-rose-500/30 active:scale-95 transition-all mt-6">
                    {loading ? "Menyimpan..." : "📤 Catat Peminjaman"}
                  </button>
                </form>
              </div>

              <div className="bg-slate-50 p-6 md:p-8 rounded-2xl shadow-sm border border-slate-200 flex flex-col h-full min-h-[500px]">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
                  <h3 className="text-xl font-bold text-slate-800">Status Peminjaman Aktif</h3>
                  <button onClick={fetchLoans} className="text-xs bg-white hover:bg-slate-100 px-3 py-1.5 rounded-lg font-bold text-slate-600 border border-slate-200 transition">↻ Segarkan Data</button>
                </div>

                <div className="mb-4">
                  <input 
                    type="text" 
                    value={loanSearchQuery} 
                    onChange={(e) => setLoanSearchQuery(e.target.value)} 
                    placeholder="🔍 Cari nama barang, peminjam, atau acara..." 
                    className="w-full px-4 py-3.5 bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-slate-400 text-xs font-bold text-slate-700 shadow-sm"
                  />
                </div>
                
                {filteredLoans.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8 border-2 border-dashed border-slate-200 rounded-2xl bg-white">
                    <span className="text-6xl mb-4 block animate-bounce">✨</span>
                    <p className="font-bold text-center">
                      {loans.length === 0 ? "Luar biasa! Semua aset dapur saat ini aman di tempatnya." : "Tidak ada peminjaman yang cocok dengan pencarian."}
                    </p>
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto pr-2 space-y-4 max-h-[520px] scrollbar-thin scrollbar-thumb-slate-300 scrollbar-track-transparent">
                    {filteredLoans.map(loan => (
                      <div key={loan.id} className="bg-white border border-slate-200 p-5 rounded-2xl flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between group hover:border-rose-300 transition-colors shadow-sm">
                        <div>
                          <p className="font-black text-lg text-slate-800">{toProperCase(loan.item_name)}</p>
                          <p className="text-xs font-bold text-rose-500 mt-1">Acara: {loan.notes?.replace('Tujuan/Acara: ', '') || '-'}</p>
                          <p className="text-[10px] font-extrabold text-slate-400 mt-2 uppercase tracking-widest">
                            Diambil: {new Date(loan.created_at).toLocaleString('id-ID', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })} oleh {loan.actor_name}
                          </p>
                        </div>
                        
                        <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end border-t sm:border-t-0 border-slate-100 pt-3 sm:pt-0">
                          <div className="text-center sm:text-right">
                            <p className="text-3xl font-black text-rose-600 leading-none">{parseFloat(loan.qty)}</p>
                            <p className="text-[10px] font-bold text-slate-400 uppercase mt-1">Pinjam</p>
                          </div>
                          <button onClick={() => setReturnModal({ isOpen: true, loanId: loan.id, item: assetItems.find(i => i.id === loan.item_id), expectedQty: parseFloat(loan.qty), returnedQty: parseFloat(loan.qty), notes: '' })} className="px-5 py-3 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl shadow-md transition active:scale-95 whitespace-nowrap">
                            Kembalikan
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>
          </div>
        </div>
      )}

      {activeTab === 'vvip' && hasVvipAccess && (
        <div className="animate-fade-in relative left-1/2 -translate-x-1/2 w-[96vw] xl:w-[98vw] pb-12">
          <div className="bg-indigo-50 border border-indigo-100 p-6 md:p-8 rounded-[2rem] shadow-sm w-full">
            <h2 className="text-xl font-black text-indigo-900 flex items-center gap-2 mb-1"><span>🎯</span> Ringkasan Operasional Hari Ini</h2>
            <p className="text-sm font-medium text-indigo-600 mb-8">Tanggal: {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 xl:gap-8 items-start w-full">
              
              {/* 🌟 KOTAK 1: BEBAN MASAK (TAMPILAN BARU DENGAN FITUR INTIP KELAS) 🌟 */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 h-full flex flex-col">
                <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-4 border-b border-slate-100 pb-3 flex items-center gap-2"><span>🍳</span> 1. Beban Masak & Distribusi Dapur</h3>
                <div className="flex flex-col gap-3 flex-1 overflow-y-auto max-h-[60vh] pr-1 scrollbar-thin scrollbar-thumb-slate-200">
                  {['Kelompok Bermain', 'Raudhatul Athfal', 'Madrasah Ibtidaiyah', 'Madrasah Tsanawiyah', 'Madrasah Aliyah', 'KEPEGAWAIAN'].map(satdik => {
                    const unitOrders = vvipData.orders.filter(o => o.satdik_id === satdik).sort((a, b) => (a.class_name || '').localeCompare(b.class_name || ''));
                    if (unitOrders.length === 0) return null;

                    let totalBox = 0;
                    let totalPrasmanan = 0;
                    let totalVendorEfisiensi = 0;
                    let hasEfisiensi = false;

                    unitOrders.forEach(o => {
                      const isBox = (o.serve_type || '').toLowerCase().includes('box') || (o.serve_type || '').toLowerCase().includes('kotak');
                      const qtyAsli = Number(o.total_netto) || 0;
                      const qtyMasak = Number(o.porsi_masak !== null && o.porsi_masak !== undefined ? o.porsi_masak : o.total_netto || 0);

                      if (isBox) totalBox += qtyAsli;
                      else totalPrasmanan += qtyAsli;
                      totalVendorEfisiensi += qtyMasak;

                      if (qtyAsli !== qtyMasak) hasEfisiensi = true;
                    });
                    
                    hasEfisiensi = hasEfisiensi || (satdik === 'Kelompok Bermain' || satdik === 'Raudhatul Athfal');

                    return (
                      // 🌟 PERBAIKAN 1: Tambahkan 'shrink-0' agar akordeon MENOLAK digencet/dibuat gepeng oleh sistem
                      <details key={satdik} className="group shrink-0 bg-white rounded-2xl border border-slate-200 overflow-hidden [&_summary::-webkit-details-marker]:hidden shadow-sm hover:shadow-md transition-all duration-300">
                        <summary className="p-4 cursor-pointer bg-gradient-to-r from-slate-50 to-white hover:from-indigo-50/50 hover:to-white transition-all flex flex-col gap-3 select-none">
                          
                          <div className="flex justify-between items-center">
                            <span className="font-black text-slate-800 text-sm tracking-wide">{satdik === 'KEPEGAWAIAN' ? 'HRD/Pegawai' : satdik}</span>
                            <div className="flex items-center gap-2">
                               <span className="text-slate-400 group-open:rotate-180 transition-transform duration-300 bg-slate-100 rounded-full p-1 w-6 h-6 flex items-center justify-center text-xs">▼</span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {totalPrasmanan > 0 && <span className="bg-indigo-50 border border-indigo-100 text-indigo-600 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-sm"><span>🍲</span> P: {totalPrasmanan}</span>}
                            {totalBox > 0 && <span className="bg-orange-50 border border-orange-100 text-orange-600 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-sm"><span>📦</span> B: {totalBox}</span>}
                            {hasEfisiensi && <span className="bg-amber-100 border border-amber-200 text-amber-700 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ml-auto shadow-sm">Vendor: {totalVendorEfisiensi}</span>}
                          </div>
                          
                        </summary>

                        <div className="p-4 border-t border-slate-100 bg-slate-50/50">
                          <p className="text-[9px] font-extrabold text-slate-400 uppercase tracking-widest mb-3 pl-1">Rincian Pembagian per Kelas</p>
                          
                          {/* 🌟 PERBAIKAN 2: Hapus batas tinggi maksimal. Biarkan ia memanjang alami dan ikuti scroll luar */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {unitOrders.map(o => {
                              const isBox = (o.serve_type || '').toLowerCase().includes('box') || (o.serve_type || '').toLowerCase().includes('kotak');
                              const porsi = Number(o.total_netto) || 0;
                              const porsiMasak = Number(o.porsi_masak !== null && o.porsi_masak !== undefined ? o.porsi_masak : porsi);

                              return (
                                <div key={o.id} className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex justify-between items-center hover:border-indigo-300 transition-colors">
                                  <div>
                                    <p className="text-xs font-bold text-slate-700">{o.class_name || 'Total Unit'}</p>
                                    <p className="text-[9px] font-bold text-slate-400 mt-0.5">{isBox ? '📦 Box' : '🍲 Prasmanan'}</p>
                                  </div>
                                  <div className="text-right flex flex-col items-end">
                                    <span className="text-lg font-black text-slate-800 leading-none">{porsi}</span>
                                    {porsiMasak !== porsi && <span className="text-[8px] font-bold text-amber-500 mt-1 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-100">Efisiensi: {porsiMasak}</span>}
                                  </div>
                                </div>
                              )
                            })}
                          </div>

                        </div>
                      </details>
                    )
                  })}
                  {vvipData.orders.length === 0 && <p className="text-sm font-medium text-slate-400 italic">Belum ada data porsi hari ini.</p>}
                </div>
              </div>

              {/* KOTAK 2: HRD NOTES */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 h-full flex flex-col">
                <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-4 border-b border-slate-100 pb-3 flex items-center gap-2"><span>👔</span> 2. Porsi Ditahan (HRD)</h3>
                <div className="bg-rose-50 p-5 rounded-xl border border-rose-100 overflow-y-auto max-h-[60vh] flex-1 scrollbar-thin scrollbar-thumb-rose-200 scrollbar-track-transparent">
                  <p className="text-sm font-bold text-rose-600 whitespace-pre-wrap leading-relaxed">{vvipData.dailyExtras?.pegawai_izin_notes || 'Tidak ada catatan izin terinput hari ini.'}</p>
                </div>
              </div>

              {/* KOTAK 3: AGENDA EKSTRA */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 h-full flex flex-col lg:col-span-2">
                <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-4 border-b border-slate-100 pb-3 flex items-center gap-2">
                  <span>🤝</span> 3. Jadwal & Request Ekstra (Tamu, Rapat, Logistik)
                </h3>
                
                {vvipData.upcomingExtras && vvipData.upcomingExtras.length > 0 ? (
                  <div className="space-y-4 flex-1 overflow-y-auto max-h-[500px] pr-2">
                    {vvipData.upcomingExtras.map((extra, idx) => {
                      const isToday = extra.record_date === new Date().toLocaleDateString('en-CA');
                      return (
                        <div key={extra.id || idx} className={`p-4 rounded-2xl border transition-all ${isToday ? 'bg-cyan-50/70 border-cyan-200 shadow-sm' : 'bg-slate-50 border-slate-200'}`}>
                          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-3 pb-2 border-b border-slate-200/60">
                            <div className="flex items-center gap-2">
                              <span className={`px-2.5 py-1 rounded-lg text-xs font-black ${isToday ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-white'}`}>
                                {isToday ? '🔥 HARI INI' : `📅 Tgl: ${extra.record_date}`}
                              </span>
                            </div>
                            <div className="flex gap-4 text-xs font-black">
                              <span className="text-cyan-700">Tamu VIP: {extra.tamu || 0} Orang</span>
                              <span className="text-emerald-700">Pekerja: {extra.pekerja_lepas || 0} Orang</span>
                            </div>
                          </div>

                          <div>
                            <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mb-1">Instruksi / Request Khusus (Snack, Kopi, Alat):</p>
                            <p className="text-sm font-bold text-slate-700 whitespace-pre-wrap leading-relaxed bg-white p-3 rounded-xl border border-slate-100 shadow-inner">
                              {extra.snack_request || 'Tidak ada instruksi khusus.'}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm font-medium text-slate-400 italic py-8 text-center">Belum ada agenda ekstra atau rapat terjadwal untuk hari ini dan hari-hari ke depan.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'siswa' && hasSiswaAccess && (
        <div className="animate-fade-in w-full max-w-5xl mx-auto space-y-6 pb-12 px-2">
          {/* ... [KODE DAFTAR SISWA TETAP SAMA] ... */}
          <div className="bg-emerald-50 border border-emerald-100 p-6 md:p-8 rounded-[2rem] shadow-sm">
            <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-4 mb-8">
              <div>
                <h2 className="text-xl font-black text-emerald-900 flex items-center gap-2 mb-1"><span>📋</span> Daftar Siswa Ikut Katering</h2>
                <p className="text-sm font-medium text-emerald-600">Unit: {userSatdik}</p>
              </div>
              <div className="text-left md:text-right bg-white px-4 py-2 md:bg-transparent md:p-0 rounded-xl border border-emerald-100 md:border-none shadow-sm md:shadow-none">
                <p className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest mb-1">Total Aktif Hari Ini</p>
                <p className="text-3xl font-black text-emerald-700">{Object.values(siswaData).flat().length} <span className="text-sm">Anak</span></p>
              </div>
            </div>

            {Object.keys(siswaData).length === 0 ? (
              <div className="bg-white p-8 rounded-2xl text-center border border-slate-100 shadow-sm"><p className="text-slate-500 font-medium">Belum ada data siswa katering aktif untuk unit ini.</p></div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
                {Object.keys(siswaData).map((className) => (
                  <details key={className} className="group bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden [&_summary::-webkit-details-marker]:hidden">
                    <summary className="p-4 cursor-pointer font-bold text-slate-700 flex justify-between items-center hover:bg-slate-50 transition-colors select-none">
                      <span className="flex items-center gap-2"><span className="text-emerald-500">🏷️</span> Kelas {className}</span>
                      <div className="flex items-center gap-3"><span className="bg-emerald-100 text-emerald-700 py-1 px-2.5 rounded-lg text-xs font-black">{siswaData[className].length} Anak</span><span className="text-slate-400 group-open:-rotate-180 transition-transform duration-300">▼</span></div>
                    </summary>
                    <div className="p-4 border-t border-slate-50 bg-slate-50/50 max-h-64 overflow-y-auto scrollbar-thin scrollbar-thumb-emerald-200 scrollbar-track-transparent">
                      <ul className="space-y-2.5">
                        {siswaData[className].map((student, idx) => (
                          <li key={student.id} className="text-xs font-bold text-slate-600 flex items-start gap-2 border-b border-slate-100/50 pb-2.5 last:border-0 last:pb-0"><span className="text-slate-400 font-black w-5 shrink-0">{idx + 1}.</span><span className="leading-relaxed">{student.name}</span></li>
                        ))}
                      </ul>
                    </div>
                  </details>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {returnModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          {/* ... [KODE MODAL PENGEMBALIAN TETAP SAMA] ... */}
          <div className="bg-white rounded-[2rem] w-full max-w-md overflow-hidden shadow-2xl border border-white/20">
            <div className="p-6 bg-slate-800 text-white">
              <h3 className="text-xl font-black uppercase tracking-widest">Terima Pengembalian</h3>
              <p className="text-sm font-medium text-slate-300 mt-1">Target Kembali: {returnModal.expectedQty} {returnModal.item?.unit}</p>
            </div>
            <form onSubmit={submitReturn} className="p-8 space-y-5">
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Fisik yang Dikembalikan</label>
                <input type="number" step="any" min="0" max={returnModal.expectedQty} required value={returnModal.returnedQty} onChange={e => setReturnModal({...returnModal, returnedQty: e.target.value})} className="w-full text-center text-5xl font-black p-4 bg-slate-50 border border-slate-200 outline-none focus:ring-4 focus:ring-slate-500/20 text-slate-800 rounded-2xl transition" />
                {parseFloat(returnModal.returnedQty) < returnModal.expectedQty && <p className="text-xs text-rose-500 font-bold mt-3 text-center bg-rose-50 p-2 rounded-lg border border-rose-100">⚠ Selisih kurang {returnModal.expectedQty - parseFloat(returnModal.returnedQty)} {returnModal.item?.unit}!</p>}
              </div>
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Catatan Kerusakan (Opsional)</label>
                <input type="text" value={returnModal.notes} onChange={e => setReturnModal({...returnModal, notes: e.target.value})} placeholder="Contoh: Pecah 1 gelas" className="w-full p-4 bg-white border border-slate-200 outline-none focus:ring-2 focus:ring-slate-500 rounded-xl font-medium text-sm text-slate-600 transition shadow-sm" />
              </div>
              <div className="flex gap-3 pt-4 border-t border-slate-100 mt-6">
                <button type="button" onClick={() => setReturnModal({isOpen: false, loanId: null, item: null, expectedQty: 0, returnedQty: '', notes: ''})} className="flex-1 py-4 bg-slate-100 hover:bg-slate-200 text-slate-500 font-bold text-sm rounded-xl transition">Batal</button>
                <button type="submit" className="flex-1 py-4 bg-slate-800 hover:bg-slate-900 text-white font-bold text-sm rounded-xl shadow-md transition active:scale-95">Simpan Pengembalian</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </PramubaktiLayout>
  );
}