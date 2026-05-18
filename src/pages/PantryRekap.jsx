import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import PantryLayout from '../components/PantryLayout';
import * as XLSX from 'xlsx';

export default function PantryRekap() {
  const [activeTab, setActiveTab] = useState('harian');
  const [orders, setOrders] = useState([]);
  const [extraData, setExtraData] = useState({ pegawai_hadir: 0, pegawai_izin: 0, tamu: 0, pekerja_lepas: 0, snack_request: '', pegawai_izin_notes: '' });
  
  const [kbRaPct, setKbRaPct] = useState(80);
  
  // --- STATE BARU: Menyimpan status gembok pekanan ---
  const [isWeeklyLocked, setIsWeeklyLocked] = useState(false);
  
  const [loading, setLoading] = useState(true);

  const [filterDate, setFilterDate] = useState('');
  const [filterSatdik, setFilterSatdik] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const today = new Date().toLocaleDateString('en-CA'); 

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      // 1. Tarik Data Pengaturan Persentase & Status Gembok
      const { data: lockData } = await supabase.from('order_locks').select('*').limit(1).maybeSingle();
      if (lockData) {
        if (lockData.kb_ra_percentage !== undefined) setKbRaPct(lockData.kb_ra_percentage);
        
        // --- BACA STATUS GEMBOK PEKANAN ---
        setIsWeeklyLocked(lockData.is_weekly_locked);
      }

      // 2. Tarik Data Pesanan Katering
      const { data: ordersData, error: ordersError } = await supabase
        .from('orders')
        .select('*')
        .order('order_date', { ascending: false });
      
      if (ordersError) throw ordersError;
      setOrders(ordersData || []);

      // 3. Tarik Data Ekstra Harian
      const { data: extraRecord } = await supabase
        .from('daily_extras')
        .select('*')
        .eq('record_date', today)
        .maybeSingle(); 
        
      if (extraRecord) {
        setExtraData(extraRecord);
      } else {
        setExtraData({ pegawai_hadir: 0, pegawai_izin: 0, tamu: 0, pekerja_lepas: 0, snack_request: '', pegawai_izin_notes: '' });
      }
    } catch (error) {
      console.error("Gagal memuat data:", error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePct = async (val) => {
    let newVal = parseInt(val) || 0;
    if (newVal < 0) newVal = 0;
    if (newVal > 100) newVal = 100;
    
    setKbRaPct(newVal);
    await supabase.from('order_locks').update({ kb_ra_percentage: newVal }).not('id', 'is', null);
  };

  const getPorsiMasak = (o) => {
    const isKBorRA = o.satdik_id === 'Kelompok Bermain' || o.satdik_id === 'Raudhatul Athfal';
    const isPrasmanan = o.serve_type?.toLowerCase() === 'prasmanan';
    
    if (isKBorRA && isPrasmanan) {
      return Math.ceil((o.total_netto || 0) * (kbRaPct / 100));
    }
    return o.total_netto || 0;
  };

  const handleConfirmOrder = async (id) => {
    // Pengamanan ganda di sisi fungsi
    if (!isWeeklyLocked) return alert("Kunci form pesanan pekanan terlebih dahulu di Dashboard Dapur Utama!");

    try {
      const { error } = await supabase.from('orders').update({ status: 'Diproses' }).eq('id', id);
      if (error) throw error;
      fetchData(); 
    } catch (error) {
      alert("Gagal mengonfirmasi pesanan: " + error.message);
    }
  };

  const handleConfirmAllFiltered = async () => {
    // Pengamanan ganda di sisi fungsi
    if (!isWeeklyLocked) return alert("Kunci form pesanan pekanan terlebih dahulu di Dashboard Dapur Utama!");

    const pendingIds = currentData.filter(o => o.status === 'Menunggu' || !o.status).map(o => o.id);
    if (pendingIds.length === 0) return alert("Semua pesanan di halaman ini sudah dikonfirmasi!");

    const isConfirm = window.confirm(`Anda akan mengonfirmasi ${pendingIds.length} pesanan sekaligus. Lanjutkan?`);
    if (!isConfirm) return;

    setLoading(true);
    try {
      const { error } = await supabase.from('orders').update({ status: 'Diproses' }).in('id', pendingIds);
      if (error) throw error;
      alert("Berhasil mengonfirmasi pesanan masal!");
      fetchData();
    } catch (error) {
      alert("Gagal konfirmasi massal: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const filteredOrders = orders.filter(o => {
    const matchDate = filterDate ? o.order_date === filterDate : true;
    const matchSatdik = filterSatdik ? (o.satdik_id || '').toLowerCase().includes(filterSatdik.toLowerCase()) : true;
    const matchClass = filterClass ? (o.class_name || '').toLowerCase().includes(filterClass.toLowerCase()) : true;
    return matchDate && matchSatdik && matchClass;
  });

  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage) || 1;
  const currentData = filteredOrders.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const handleExportExcel = () => {
    if (orders.length === 0) return alert("Tidak ada data untuk diekspor.");
    const excelData = orders.map((o, index) => ({
      'No': index + 1, 'Tanggal': o.order_date, 'Unit': o.satdik_id, 'Kelas': o.class_name || '-',
      'Porsi Asli (Siswa)': o.total_netto, 
      'Porsi Masak (Dapur)': getPorsiMasak(o), 
      'Penyajian': o.serve_type, 
      'Catatan Khusus': o.special_request || '-', 
      'Status': o.status
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(excelData), "Laporan_Katering");
    XLSX.writeFile(wb, `Rekap_MIJ_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const tabClass = (name) => `px-6 py-3 rounded-2xl font-bold text-sm transition-all duration-300 ${activeTab === name ? "bg-orange-500 text-white shadow-md shadow-orange-500/30" : "bg-white text-slate-500 hover:bg-orange-50 border border-slate-100"}`;

  const todayOrders = orders.filter(o => o.order_date === today);
  const wakasisTodayAsli = todayOrders.reduce((sum, o) => sum + (o.total_netto || 0), 0);
  const wakasisTodayMasak = todayOrders.reduce((sum, o) => sum + getPorsiMasak(o), 0);
  
  const wakasisPrasmanan = todayOrders
    .filter(o => o.serve_type?.toLowerCase() === 'prasmanan')
    .reduce((sum, o) => sum + getPorsiMasak(o), 0);

  const wakasisBox = todayOrders
    .filter(o => o.serve_type?.toLowerCase() !== 'prasmanan')
    .reduce((sum, o) => sum + getPorsiMasak(o), 0);

  const formatTanggalIndo = (tgl) => {
    if (!tgl) return '';
    const dateObj = new Date(tgl + 'T00:00:00'); 
    return dateObj.toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  };

  return (
    <PantryLayout title="Rekapitulasi Produksi & Distribusi">
      <div className="flex flex-wrap gap-3 mb-8">
        <button onClick={() => setActiveTab('harian')} className={tabClass('harian')}>⚡ Eksekusi Hari Ini</button>
        <button onClick={() => setActiveTab('pekanan')} className={tabClass('pekanan')}>📅 Proyeksi Pekanan</button>
        <button onClick={() => setActiveTab('bulanan')} className={tabClass('bulanan')}>📁 Ekspor Bulanan</button>
      </div>

      {activeTab === 'harian' && (
        <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 animate-fade-in">
          
          <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-4">
            <h3 className="text-xl font-bold text-slate-800">Dapur Eksekusi: <span className="text-orange-500">{formatTanggalIndo(today)}</span></h3>
            <button onClick={fetchData} className="text-orange-600 font-bold text-sm hover:underline">↻ Refresh Real-time</button>
          </div>

          <div className="bg-orange-50 p-6 rounded-3xl border border-orange-100 mb-8 flex flex-col md:flex-row items-center justify-between gap-6">
            <div>
              <h4 className="font-black text-orange-800 text-lg flex items-center gap-2"><span>⚙️</span> Efisiensi Porsi Anak (KB & RA)</h4>
              <p className="text-sm font-medium text-orange-600 mt-1">Khusus penyajian Prasmanan, porsi masak akan dikurangi untuk menghindari *food waste*.</p>
            </div>
            <div className="flex items-center gap-3 bg-white p-2 rounded-2xl shadow-sm border border-orange-200">
              <input 
                type="range" min="30" max="100" step="5" 
                value={kbRaPct} onChange={(e) => handleUpdatePct(e.target.value)}
                className="w-32 md:w-48 accent-orange-500"
              />
              <input 
                type="number" value={kbRaPct} onChange={(e) => handleUpdatePct(e.target.value)}
                className="w-16 text-center font-black text-xl text-orange-700 outline-none"
              />
              <span className="font-bold text-orange-400 pr-2">%</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <div className="bg-indigo-50 p-6 rounded-2xl border border-indigo-100 relative overflow-hidden flex flex-col justify-between">
              <div>
                <p className="text-xs font-extrabold text-indigo-400 uppercase tracking-widest mb-1">Porsi Masak Siswa</p>
                <div className="flex items-end gap-2 mb-2">
                  <p className="text-4xl font-black text-indigo-700">{wakasisTodayMasak}</p>
                  <p className="text-sm font-bold text-indigo-500 mb-1">Total Porsi</p>
                </div>
                
                <div className="flex flex-wrap gap-2 mt-3">
                  <span className="text-[11px] font-bold text-indigo-700 bg-white/80 border border-indigo-200 px-2.5 py-1 rounded-lg shadow-sm">
                    🍲 Prasmanan: {wakasisPrasmanan}
                  </span>
                  <span className="text-[11px] font-bold text-indigo-700 bg-white/80 border border-indigo-200 px-2.5 py-1 rounded-lg shadow-sm">
                    📦 Box: {wakasisBox}
                  </span>
                </div>
              </div>
              
              {wakasisTodayAsli > wakasisTodayMasak && (
                <p className="text-[10px] font-bold text-indigo-500 bg-indigo-100/70 px-2.5 py-1.5 rounded-lg mt-4 inline-block border border-indigo-200/50">
                  *Hemat {wakasisTodayAsli - wakasisTodayMasak} Porsi dari Pesanan Asli ({wakasisTodayAsli})
                </p>
              )}
            </div>
            
            <div className="bg-emerald-50 p-6 rounded-2xl border border-emerald-100">
              <p className="text-xs font-extrabold text-emerald-500 uppercase tracking-widest mb-1">Staf (Kepegawaian)</p>
              <p className="text-4xl font-black text-emerald-700">{extraData.pegawai_hadir} <span className="text-sm">Porsi</span></p>
            </div>
            <div className="bg-amber-50 p-6 rounded-2xl border border-amber-100">
              <p className="text-xs font-extrabold text-amber-500 uppercase tracking-widest mb-1">Tamu & Pekerja</p>
              <p className="text-4xl font-black text-amber-700">{extraData.tamu + extraData.pekerja_lepas} <span className="text-sm">Porsi</span></p>
            </div>
          </div>

          <div className="bg-slate-800 p-6 rounded-2xl flex justify-between items-center shadow-lg">
            <span className="text-slate-300 font-bold uppercase tracking-widest text-sm">Grand Total Masak Hari Ini:</span>
            <span className="text-4xl font-black text-white">
              {wakasisTodayMasak + extraData.pegawai_hadir + extraData.tamu + extraData.pekerja_lepas} 
              <span className="text-lg text-slate-400 ml-2">Porsi Bersih</span>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
            {extraData.snack_request && (
              <div className="bg-amber-50 p-6 rounded-2xl border border-amber-200 shadow-sm flex items-start gap-4">
                <span className="text-3xl">☕</span>
                <div className="flex-1">
                  <p className="text-[10px] font-extrabold text-amber-500 uppercase tracking-widest mb-1">Request Spesial (Tamu & Rapat)</p>
                  <p className="text-amber-900 font-medium whitespace-pre-wrap text-sm leading-relaxed">{extraData.snack_request}</p>
                </div>
              </div>
            )}

            {extraData.pegawai_izin_notes && (
              <div className="bg-rose-50 p-6 rounded-2xl border border-rose-200 shadow-sm flex items-start gap-4">
                <span className="text-3xl">📋</span>
                <div className="flex-1">
                  <p className="text-[10px] font-extrabold text-rose-500 uppercase tracking-widest mb-1">Catatan Staf Izin / Cuti (Ditahan)</p>
                  <p className="text-rose-900 font-medium whitespace-pre-wrap text-sm leading-relaxed">{extraData.pegawai_izin_notes}</p>
                </div>
              </div>
            )}
          </div>

        </div>
      )}

      {activeTab === 'pekanan' && (
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 animate-fade-in">
          
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4 border-b border-slate-100 pb-4">
            <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2"><span>📅</span> Proyeksi Pesanan Pekanan</h3>
            <button 
              onClick={handleConfirmAllFiltered} 
              disabled={!isWeeklyLocked} // --- TOMBOL MATI JIKA GEMBOK TERBUKA ---
              className={`px-5 py-2.5 font-bold text-sm rounded-xl shadow-md transition-all flex items-center gap-2 ${!isWeeklyLocked ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none' : 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-emerald-500/30 active:scale-95'}`}
            >
              {isWeeklyLocked ? "✅ Konfirmasi Semua (Hal. Ini)" : "🔒 Kunci Form Untuk Konfirmasi"}
            </button>
          </div>

          {/* --- BANNER PERINGATAN JIKA GEMBOK MASIH TERBUKA --- */}
          {!isWeeklyLocked && !loading && (
            <div className="mb-6 bg-amber-50 border border-amber-200 p-4 rounded-2xl flex items-center gap-4 shadow-sm animate-pulse">
              <span className="text-3xl">⚠️</span>
              <div>
                <h4 className="font-bold text-amber-800 text-sm">Formulir Pesanan Masih Terbuka!</h4>
                <p className="text-xs font-medium text-amber-700 mt-0.5">Anda belum bisa memproses pesanan. Silakan "Kunci Form Pesanan Pekanan" terlebih dahulu di Dashboard Dapur Utama agar data tidak berubah saat diproses.</p>
              </div>
            </div>
          )}
          {/* -------------------------------------------------- */}
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6 bg-slate-50 p-6 rounded-3xl border border-slate-100">
            <div><label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Filter Tanggal</label><input type="date" value={filterDate} onChange={(e) => {setFilterDate(e.target.value); setCurrentPage(1);}} className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-orange-500/20" /></div>
            <div><label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Filter Unit (Satdik)</label><input type="text" placeholder="Cari MI, MTs, MA..." value={filterSatdik} onChange={(e) => {setFilterSatdik(e.target.value); setCurrentPage(1);}} className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-orange-500/20" /></div>
            <div><label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Filter Kelas</label><input type="text" placeholder="Cari 10-A, 7-B..." value={filterClass} onChange={(e) => {setFilterClass(e.target.value); setCurrentPage(1);}} className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-orange-500/20" /></div>
            <div className="md:col-span-3 flex justify-end"><button onClick={() => {setFilterDate(''); setFilterSatdik(''); setFilterClass(''); setCurrentPage(1);}} className="text-xs font-bold text-slate-400 hover:text-orange-500 transition">↻ Reset Filter</button></div>
          </div>

          <div className="overflow-x-auto min-h-[400px]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr>
                  <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b border-slate-100 tracking-widest">Tanggal</th>
                  <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b border-slate-100 tracking-widest">Unit & Kelas</th>
                  <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b border-slate-100 tracking-widest">Rincian Porsi</th>
                  <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b border-slate-100 tracking-widest text-right">Status & Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {currentData.length === 0 ? (
                  <tr><td colSpan="4" className="p-12 text-center text-slate-400 font-medium">Data tidak ditemukan sesuai filter.</td></tr>
                ) : (
                  currentData.map((o) => {
                    const porsiMasak = getPorsiMasak(o);
                    const isDiscounted = porsiMasak < (o.total_netto || 0);

                    return (
                      <tr key={o.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="p-4 font-black text-slate-700 text-sm">{formatTanggalIndo(o.order_date)}</td>
                        <td className="p-4">
                          <p className="font-bold text-slate-700 text-sm">{o.satdik_id}</p>
                          <p className="text-xs font-black text-indigo-600 uppercase">{o.class_name || 'Total Unit'}</p>
                        </td>
                        <td className="p-4">
                          {o.serve_type?.toLowerCase() === 'prasmanan' ? (
                            <div className="flex flex-col items-start gap-1">
                              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 text-rose-600 font-bold rounded-xl text-xs border border-rose-100 shadow-sm">
                                <span className="text-base">🍲</span> {porsiMasak} Porsi Masak
                              </span>
                              {isDiscounted && (
                                <span className="text-[10px] font-bold text-slate-400 ml-1">(Data Asli: {o.total_netto} Anak)</span>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-600 font-bold rounded-xl text-xs border border-amber-100 shadow-sm">
                              <span className="text-base">📦</span> {o.total_netto} Porsi Box
                            </span>
                          )}
                          
                          {o.special_request && o.special_request !== 'Menu Standar' && (
                            <p className="mt-2 text-[11px] font-bold text-rose-500 bg-rose-50 px-2 py-1 rounded-md inline-block border border-rose-100">
                              ⚠️ {o.special_request}
                            </p>
                          )}
                        </td>
                        <td className="p-4 text-right">
                          {!o.status || o.status === 'Menunggu' ? (
                            // --- TOMBOL PROSES MATI JIKA GEMBOK TERBUKA ---
                            <button 
                              onClick={() => handleConfirmOrder(o.id)} 
                              disabled={!isWeeklyLocked}
                              className={`px-4 py-2 font-bold text-xs rounded-lg transition-all shadow-sm ${!isWeeklyLocked ? 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed' : 'bg-white border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-600 text-slate-600'}`}
                            >
                              Proses ➡️
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-100 text-emerald-700 font-bold rounded-lg text-[10px] uppercase tracking-wider">✅ {o.status}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex justify-between items-center mt-8 pt-6 border-t border-slate-100">
              <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-30 text-slate-700 font-bold text-sm rounded-xl transition">← Sebelumnnya</button>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Halaman</span>
                <span className="w-8 h-8 flex items-center justify-center bg-orange-500 text-white rounded-lg font-black text-sm">{currentPage}</span>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">dari {totalPages}</span>
              </div>
              <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-30 text-slate-700 font-bold text-sm rounded-xl transition">Berikutnya →</button>
            </div>
          )}
        </div>
      )}
      
      {activeTab === 'bulanan' && (
        <div className="bg-white p-8 rounded-[2rem] text-center py-16 animate-fade-in shadow-sm border border-slate-100">
           <h3 className="text-2xl font-bold mb-4 text-slate-800">Export Arsip Keuangan</h3>
           <p className="text-slate-500 mb-6 font-medium text-sm">Laporan Excel kini dilengkapi kolom perbandingan antara "Porsi Asli Siswa" dan "Porsi Masak Dapur".</p>
           <button onClick={handleExportExcel} className="bg-emerald-500 hover:bg-emerald-600 text-white px-8 py-4 rounded-2xl font-black shadow-lg shadow-emerald-500/30 transition-all active:scale-95">⬇️ Download Rekap (.xlsx)</button>
        </div>
      )}
    </PantryLayout>
  );
}