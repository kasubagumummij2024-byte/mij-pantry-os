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

  // === STATE VVIP (DASBOR EKSEKUSI DAPUR) ===
  const [hasVvipAccess, setHasVvipAccess] = useState(false);
  
  // === STATE SISWA KATERING (UNIT) ===
  const [hasSiswaAccess, setHasSiswaAccess] = useState(false);
  const [userSatdik, setUserSatdik] = useState('');
  const [siswaData, setSiswaData] = useState({});
  const [vvipData, setVvipData] = useState({
    orders: [],
    hrdNotes: '',
    extraNotes: null
  });

  useEffect(() => {
    fetchUser();
    fetchInventory();
  }, [activeTab]);

  // Mengambil profil user & mendeteksi Hak Akses Pramubakti Unit / Pantry
  const fetchUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase.from('profiles').select('full_name, role, satdik_id').eq('id', user.id).single();
      if (profile?.full_name) setPramubaktiName(profile.full_name);
      
      const role = profile?.role;
      const satdik = profile?.satdik_id || '';
      const satdikLower = satdik.toLowerCase();
      
      // 1. Cek VVIP (Khusus Pantry)
      const isVvip = role === 'pramubakti' && satdikLower === 'pantry';
      setHasVvipAccess(isVvip);
      
      // 2. Cek Akses Daftar Siswa (Mendukung unit tunggal ATAU unit gabungan KB & RA / PAUD)
      const schoolUnits = [
        'kelompok bermain', 
        'raudhatul athfal', 
        'madrasah ibtidaiyah', 
        'madrasah tsanawiyah', 
        'madrasah aliyah', 
        'kb & ra', 
        'paud'
      ];
      
      const isMatchedUnit = schoolUnits.some(unit => satdikLower.includes(unit));
      const isSiswaAccess = role === 'pramubakti' && isMatchedUnit;
      
      setHasSiswaAccess(isSiswaAccess);
      setUserSatdik(satdik);
      
      // Eksekusi penarikan data sesuai hak akses
      if (isVvip) fetchVvipData();
      if (isSiswaAccess) fetchSiswaData(satdik);
    }
  };

  // Fungsi Khusus Menarik Data Siswa per Unit (Dengan Virtual Merge KB & RA)
  const fetchSiswaData = async (satdikName) => {
    try {
      let query = supabase
        .from('students')
        .select('id, name, class_name, satdik_id')
        .eq('is_catering_active', true) // Hanya yang ikut katering
        .order('class_name', { ascending: true }) // Urutkan kelas dulu
        .order('name', { ascending: true }); // Baru urutkan nama abjad

      // 🌟 TRIK VIRTUAL MERGE: Jika unit gabungan, tarik KB dan RA sekaligus
      const sLower = (satdikName || '').toLowerCase();
      if (sLower === 'kb & ra' || sLower === 'paud' || sLower.includes('kb & ra')) {
        query = query.in('satdik_id', ['Kelompok Bermain', 'Raudhatul Athfal']);
      } else {
        query = query.eq('satdik_id', satdikName);
      }

      const { data, error } = await query;
      if (error) throw error;
      
      // Kelompokkan data siswa berdasarkan nama kelasnya
      const grouped = (data || []).reduce((acc, student) => {
        const kls = student.class_name || 'Tanpa Kelas';
        if (!acc[kls]) acc[kls] = [];
        acc[kls].push(student);
        return acc;
      }, {});
      
      setSiswaData(grouped);
    } catch (err) {
      console.error("Gagal menarik data siswa:", err);
    }
  };

  // Fungsi khusus menarik rekap HARI INI untuk Dasbor VVIP
  const fetchVvipData = async () => {
    const today = new Date().toLocaleDateString('en-CA');

    try {
      // 🌟 REVISI MUTLAK: Gunakan select('*') agar kolom porsi_masak DIJAMIN ikut tertarik!
      const { data: orderData } = await supabase
        .from('orders')
        .select('*') 
        .eq('order_date', today);

      const { data: dailyData } = await supabase
        .from('daily_extras')
        .select('*') // Sekalian gunakan bintang di sini agar sangat aman
        .eq('record_date', today)
        .maybeSingle();

      setVvipData({
        orders: orderData || [],
        dailyExtras: dailyData || null
      });

    } catch (error) {
      console.error("Gagal menarik data VVIP:", error);
    }
  };

  // --- FUNGSI TARIK DATA (DIPERKUAT & KEBAL NON-AKTIF UNTUK GALON) ---
  const fetchInventory = async () => {
    try {
      // 🌟 PERUBAHAN: Tarik semua data tanpa filter is_active di query awal
      const { data } = await supabase.from('kitchen_inventory').select('*');
      
      if (data) {
        // 1. Pisahkan Data Galon (KEBAL: Tetap ditarik meski is_active false)
        const galon = data.find(i => {
          const n = (i.name || '').toLowerCase();
          return n.includes('galon') || n.includes('air mineral');
        });
        setGalonData(galon || null);

        // 2. Pisahkan Data Dapur (SYARAT KETAT: Wajib Aktif, Habis Pakai, Bukan Galon, Stok > 0)
        const others = data.filter(i => {
          const n = (i.name || '').toLowerCase();
          return i.is_active === true && // Filter aktif dipindah ke sini
                 !(n.includes('galon') || n.includes('air mineral')) && 
                 i.item_type === 'Habis Pakai' && 
                 parseFloat(i.stock) > 0;
        }).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        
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
      <div className={`flex bg-slate-100 p-1.5 rounded-2xl mb-8 shadow-inner mx-auto ${hasVvipAccess || hasSiswaAccess ? 'max-w-4xl' : 'max-w-2xl'}`}>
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
        
        {/* TAB VVIP KHUSUS PRAMUBAKTI PANTRY */}
        {hasVvipAccess && (
          <button 
            onClick={() => setActiveTab('vvip')}
            className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all ${activeTab === 'vvip' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/30' : 'text-slate-500 hover:text-slate-700'}`}
          >
            📊 Dasbor Eksekusi
          </button>
        )}

        {/* TAB SISWA KHUSUS PRAMUBAKTI UNIT SEKOLAH */}
        {hasSiswaAccess && (
          <button 
            onClick={() => setActiveTab('siswa')}
            className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all ${activeTab === 'siswa' ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/30' : 'text-slate-500 hover:text-slate-700'}`}
          >
            📋 Siswa Katering
          </button>
        )}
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

      {/* =========================================
          KONTEN TAB 3: DASBOR EKSEKUSI (VVIP)
          ========================================= */}
      {activeTab === 'vvip' && hasVvipAccess && (
        // REVISI TOTAL: Trik Breakout! Memaksa lebar 98% dari layar monitor (menembus batas Layout)
        <div className="animate-fade-in relative left-1/2 -translate-x-1/2 w-[96vw] xl:w-[98vw] pb-12">
          
          <div className="bg-indigo-50 border border-indigo-100 p-6 md:p-8 rounded-[2rem] shadow-sm w-full">
            <h2 className="text-xl font-black text-indigo-900 flex items-center gap-2 mb-1">
              <span>🎯</span> Ringkasan Operasional Hari Ini
            </h2>
            <p className="text-sm font-medium text-indigo-600 mb-8">Tanggal: {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>

            {/* --- GRID 3 KOLOM SEJAJAR --- */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 xl:gap-8 items-start w-full">
                             
                {/* KOLOM 1: BEBAN MASAK DAPUR */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 h-full flex flex-col">
                  <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-4 border-b border-slate-100 pb-3 flex items-center gap-2">
                    <span>🍳</span> 1. Beban Masak Dapur
                  </h3>
                  
                  <div className="flex flex-col gap-3 flex-1">
                    {['Kelompok Bermain', 'Raudhatul Athfal', 'Madrasah Ibtidaiyah', 'Madrasah Tsanawiyah', 'Madrasah Aliyah', 'KEPEGAWAIAN'].map(satdik => {
                      const unitOrders = vvipData.orders.filter(o => o.satdik_id === satdik);
                      if (unitOrders.length === 0) return null;

                      // --- LOGIKA BARU: KELOMPOKKAN DATA BERDASARKAN TIPE PENYAJIAN ---
                      const groupedOrders = unitOrders.reduce((acc, o) => {
                        let type = o.serve_type || 'Belum Ditentukan';
                        if (type === 'Kotak (Box)') type = 'Box'; // Penyederhanaan Teks
                        
                        if (!acc[type]) acc[type] = [];
                        acc[type].push(o);
                        return acc;
                      }, {});
                      // ----------------------------------------------------------------

                      return (
                        <div key={satdik} className="flex flex-col p-3.5 rounded-xl bg-slate-50 border border-slate-100 hover:border-indigo-200 transition duration-300">
                          
                          {/* HEADER: NAMA SATDIK */}
                          <span className="text-sm font-bold text-slate-700 leading-tight mb-2 pb-2 border-b border-slate-200/60">
                            {satdik === 'KEPEGAWAIAN' ? 'HRD/Pegawai' : satdik}
                          </span>
                          
                          {/* RINCIAN: LOOPING BERDASARKAN TIPE PENYAJIAN YANG ADA */}
                          <div className="flex flex-col gap-2.5">
                            {Object.entries(groupedOrders).map(([type, orders]) => {
                              // Hitung total hanya untuk tipe penyajian ini (Misal: Box saja, atau Prasmanan saja)
                              const totalAsli = orders.reduce((sum, o) => sum + (Number(o.total_netto) || 0), 0);
                              const totalEfisiensi = orders.reduce((sum, o) => {
                                const nilaiMasak = (o.porsi_masak !== null && o.porsi_masak !== undefined) 
                                                  ? Number(o.porsi_masak) 
                                                  : Number(o.total_netto || 0);
                                return sum + nilaiMasak;
                              }, 0);
                              
                              const isEfisiensi = totalAsli !== totalEfisiensi || satdik === 'Kelompok Bermain' || satdik === 'Raudhatul Athfal';

                              return (
                                <div key={type} className="flex justify-between items-center">
                                  {/* LABEL TIPE */}
                                  <span className="text-[10px] font-extrabold text-indigo-500 uppercase tracking-wider flex items-center gap-1.5">
                                    <span>🍽️</span> {type}
                                  </span>
                                  
                                  {/* ANGKA PORSI UNTUK TIPE INI */}
                                  <div className="text-right flex items-center gap-2">
                                    <span className={`text-xl font-black leading-none ${isEfisiensi ? 'text-amber-600' : 'text-slate-800'}`}>
                                      {totalAsli} <span className="text-[9px] font-bold opacity-70">Porsi</span>
                                    </span>
                                    
                                    {isEfisiensi && (
                                      <div className="bg-amber-100 px-1.5 py-0.5 rounded text-[9px] font-black text-amber-700 shadow-sm border border-amber-200">
                                        Vendor: {totalEfisiensi}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                        </div>
                      )
                    })}

                  {vvipData.orders.length === 0 && (
                    <p className="text-sm font-medium text-slate-400 italic">Belum ada data porsi hari ini.</p>
                  )}
                </div>

                {vvipData.orders.length === 0 && (
                  <p className="text-sm font-medium text-slate-400 italic">Belum ada data porsi hari ini.</p>
                )}
              </div>

              {/* KOLOM 2: CATATAN HRD */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 h-full flex flex-col">
                <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-4 border-b border-slate-100 pb-3 flex items-center gap-2">
                  <span>👔</span> 2. Porsi Ditahan (HRD)
                </h3>
                
                <div className="bg-rose-50 p-5 rounded-xl border border-rose-100 overflow-y-auto max-h-[60vh] flex-1 scrollbar-thin scrollbar-thumb-rose-200 scrollbar-track-transparent">
                  <p className="text-sm font-bold text-rose-600 whitespace-pre-wrap leading-relaxed">
                    {vvipData.dailyExtras?.pegawai_izin_notes || 'Tidak ada catatan izin terinput hari ini.'}
                  </p>
                </div>
              </div>

              {/* KOLOM 3: TAMU & ACARA */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 h-full flex flex-col">
                <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-4 border-b border-slate-100 pb-3 flex items-center gap-2">
                  <span>🤝</span> 3. Ekstra: Tamu & Rapat
                </h3>
                
                {vvipData.dailyExtras ? (
                  <div className="space-y-4 flex-1 flex flex-col">
                    <div className="flex gap-3">
                      <div className="flex-1 bg-cyan-50 border border-cyan-100 p-4 rounded-xl">
                        <p className="text-[10px] font-extrabold text-cyan-600 uppercase mb-1 tracking-wider">Tamu VIP</p>
                        <p className="text-3xl font-black text-cyan-800">{vvipData.dailyExtras.tamu || 0} <span className="text-xs font-bold">Orang</span></p>
                      </div>
                      <div className="flex-1 bg-emerald-50 border border-emerald-100 p-4 rounded-xl">
                        <p className="text-[10px] font-extrabold text-emerald-600 uppercase mb-1 tracking-wider">Pekerja</p>
                        <p className="text-3xl font-black text-emerald-800">{vvipData.dailyExtras.pekerja_lepas || 0} <span className="text-xs font-bold">Orang</span></p>
                      </div>
                    </div>
                    
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 overflow-y-auto max-h-[45vh] flex-1 scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
                      <p className="text-[10px] font-extrabold text-slate-400 uppercase mb-2 tracking-widest">Request Khusus (Snack/Kopi):</p>
                      <p className="text-sm font-bold text-slate-700 whitespace-pre-wrap leading-relaxed">{vvipData.dailyExtras.snack_request || '-'}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm font-medium text-slate-400 italic">Tidak ada agenda ekstra terdaftar hari ini.</p>
                )}
              </div>

            </div>
          </div>
        </div>
      )}

      {/* =========================================
          KONTEN TAB 4: DAFTAR SISWA KATERING
          ========================================= */}
      {activeTab === 'siswa' && hasSiswaAccess && (
        <div className="animate-fade-in w-full max-w-5xl mx-auto space-y-6 pb-12 px-2">
          
          <div className="bg-emerald-50 border border-emerald-100 p-6 md:p-8 rounded-[2rem] shadow-sm">
            <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-4 mb-8">
              <div>
                <h2 className="text-xl font-black text-emerald-900 flex items-center gap-2 mb-1">
                  <span>📋</span> Daftar Siswa Ikut Katering
                </h2>
                <p className="text-sm font-medium text-emerald-600">Unit: {userSatdik}</p>
              </div>
              <div className="text-left md:text-right bg-white px-4 py-2 md:bg-transparent md:p-0 rounded-xl border border-emerald-100 md:border-none shadow-sm md:shadow-none">
                <p className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest mb-1">Total Aktif Hari Ini</p>
                <p className="text-3xl font-black text-emerald-700">{Object.values(siswaData).flat().length} <span className="text-sm">Anak</span></p>
              </div>
            </div>

            {Object.keys(siswaData).length === 0 ? (
              <div className="bg-white p-8 rounded-2xl text-center border border-slate-100 shadow-sm">
                <p className="text-slate-500 font-medium">Belum ada data siswa katering aktif untuk unit ini.</p>
              </div>
            ) : (
              /* GRID MENU LIPAT (ACCORDION) PER KELAS */
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
                {Object.keys(siswaData).map((className) => (
                  <details key={className} className="group bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden [&_summary::-webkit-details-marker]:hidden">
                    <summary className="p-4 cursor-pointer font-bold text-slate-700 flex justify-between items-center hover:bg-slate-50 transition-colors select-none">
                      <span className="flex items-center gap-2">
                        <span className="text-emerald-500">🏷️</span> Kelas {className}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="bg-emerald-100 text-emerald-700 py-1 px-2.5 rounded-lg text-xs font-black">{siswaData[className].length} Anak</span>
                        {/* Panah akan berputar otomatis saat di-klik (Tailwind magic) */}
                        <span className="text-slate-400 group-open:-rotate-180 transition-transform duration-300">▼</span>
                      </div>
                    </summary>
                    
                    {/* DAFTAR NAMA SISWA */}
                    <div className="p-4 border-t border-slate-50 bg-slate-50/50 max-h-64 overflow-y-auto scrollbar-thin scrollbar-thumb-emerald-200 scrollbar-track-transparent">
                      <ul className="space-y-2.5">
                        {siswaData[className].map((student, idx) => (
                          <li key={student.id} className="text-xs font-bold text-slate-600 flex items-start gap-2 border-b border-slate-100/50 pb-2.5 last:border-0 last:pb-0">
                            <span className="text-slate-400 font-black w-5 shrink-0">{idx + 1}.</span>
                            <span className="leading-relaxed">{student.name}</span>
                          </li>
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

    </PramubaktiLayout>
  );
}