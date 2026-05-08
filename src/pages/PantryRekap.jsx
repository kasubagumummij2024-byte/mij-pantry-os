import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import PantryLayout from '../components/PantryLayout';
import * as XLSX from 'xlsx';

export default function PantryRekap() {
  const [activeTab, setActiveTab] = useState('harian');
  const [orders, setOrders] = useState([]);
  const [extraData, setExtraData] = useState({ pegawai_hadir: 0, pegawai_izin: 0, tamu: 0, pekerja_lepas: 0 });
  const [loading, setLoading] = useState(true);

  // --- STATE FILTER & PAGINATION ---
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
      const { data: ordersData, error: ordersError } = await supabase
        .from('orders')
        .select('*')
        .order('order_date', { ascending: false });
      
      if (ordersError) throw ordersError;
      setOrders(ordersData || []);

      const { data: extraRecord } = await supabase
        .from('daily_extras')
        .select('*')
        .eq('record_date', today)
        .maybeSingle(); 
        
      if (extraRecord) {
        setExtraData(extraRecord);
      } else {
        setExtraData({ pegawai_hadir: 0, pegawai_izin: 0, tamu: 0, pekerja_lepas: 0 });
      }
    } catch (error) {
      console.error("Gagal memuat data:", error.message);
    } finally {
      setLoading(false);
    }
  };

  // --- FUNGSI UPDATE STATUS (JABAT TANGAN DENGAN WAKASIS) ---
  const handleConfirmOrder = async (id) => {
    try {
      const { error } = await supabase.from('orders').update({ status: 'Diproses' }).eq('id', id);
      if (error) throw error;
      fetchData(); // Refresh data agar tombol berubah jadi badge
    } catch (error) {
      alert("Gagal mengonfirmasi pesanan: " + error.message);
    }
  };

  // --- FUNGSI SAKTI: KONFIRMASI MASSAL ---
  const handleConfirmAllFiltered = async () => {
    // Cari id yang statusnya masih 'Menunggu' dari data yang TAMPIL di layar saat ini
    const pendingIds = currentData.filter(o => o.status === 'Menunggu' || !o.status).map(o => o.id);
    
    if (pendingIds.length === 0) return alert("Semua pesanan di halaman ini sudah dikonfirmasi!");

    const isConfirm = window.confirm(`Anda akan mengonfirmasi ${pendingIds.length} pesanan sekaligus. Lanjutkan?`);
    if (!isConfirm) return;

    setLoading(true);
    try {
      // Update massal pakai .in('id', array_of_ids)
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

  // --- LOGIKA FILTERING ---
  const filteredOrders = orders.filter(o => {
    const matchDate = filterDate ? o.order_date === filterDate : true;
    const matchSatdik = filterSatdik ? (o.satdik_id || '').toLowerCase().includes(filterSatdik.toLowerCase()) : true;
    const matchClass = filterClass ? (o.class_name || '').toLowerCase().includes(filterClass.toLowerCase()) : true;
    return matchDate && matchSatdik && matchClass;
  });

  // --- LOGIKA PAGINATION ---
  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage) || 1;
  const currentData = filteredOrders.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const handleExportExcel = () => {
    if (orders.length === 0) return alert("Tidak ada data untuk diekspor.");
    const excelData = orders.map((o, index) => ({
      'No': index + 1, 'Tanggal': o.order_date, 'Unit': o.satdik_id, 'Kelas': o.class_name || '-',
      'Total Porsi': o.total_netto, 'Penyajian': o.serve_type, 
      'Catatan Khusus': o.special_request || '-', // <--- TAMBAHKAN INI
      'Status': o.status
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(excelData), "Laporan_Katering");
    XLSX.writeFile(wb, `Rekap_MIJ_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const tabClass = (name) => `px-6 py-3 rounded-2xl font-bold text-sm transition-all duration-300 ${activeTab === name ? "bg-orange-500 text-white shadow-md shadow-orange-500/30" : "bg-white text-slate-500 hover:bg-orange-50 border border-slate-100"}`;

  const wakasisTodayTotal = orders.filter(o => o.order_date === today).reduce((sum, o) => sum + (o.total_netto || 0), 0);

  // Bonus: Fungsi Format Tanggal Indo agar tampilan tabel lebih mudah dibaca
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

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <div className="bg-indigo-50 p-6 rounded-2xl border border-indigo-100">
              <p className="text-xs font-extrabold text-indigo-400 uppercase tracking-widest mb-1">Pesanan Siswa</p>
              <p className="text-4xl font-black text-indigo-700">{wakasisTodayTotal} <span className="text-sm">Porsi</span></p>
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
              {wakasisTodayTotal + extraData.pegawai_hadir + extraData.tamu + extraData.pekerja_lepas} 
              <span className="text-lg text-slate-400 ml-2">Porsi Bersih</span>
            </span>
          </div>
        </div>
      )}

      {activeTab === 'pekanan' && (
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 animate-fade-in">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4 border-b border-slate-100 pb-4">
            <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2"><span>📅</span> Proyeksi Pesanan Pekanan</h3>
            <button 
              onClick={handleConfirmAllFiltered} 
              className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm rounded-xl shadow-md shadow-emerald-500/30 transition-all flex items-center gap-2 active:scale-95"
            >
              ✅ Konfirmasi Semua (Hal. Ini)
            </button>
          </div>
          
          {/* BARIS FILTER */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6 bg-slate-50 p-6 rounded-3xl border border-slate-100">
            <div>
              <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Filter Tanggal</label>
              <input type="date" value={filterDate} onChange={(e) => {setFilterDate(e.target.value); setCurrentPage(1);}} className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-orange-500/20" />
            </div>
            <div>
              <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Filter Unit (Satdik)</label>
              <input type="text" placeholder="Cari MI, MTs, MA..." value={filterSatdik} onChange={(e) => {setFilterSatdik(e.target.value); setCurrentPage(1);}} className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-orange-500/20" />
            </div>
            <div>
              <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Filter Kelas</label>
              <input type="text" placeholder="Cari 10-A, 7-B..." value={filterClass} onChange={(e) => {setFilterClass(e.target.value); setCurrentPage(1);}} className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-orange-500/20" />
            </div>
            <div className="md:col-span-3 flex justify-end">
                <button onClick={() => {setFilterDate(''); setFilterSatdik(''); setFilterClass(''); setCurrentPage(1);}} className="text-xs font-bold text-slate-400 hover:text-orange-500 transition">↻ Reset Filter</button>
            </div>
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
                  currentData.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="p-4 font-black text-slate-700 text-sm">{formatTanggalIndo(o.order_date)}</td>
                      <td className="p-4">
                        <p className="font-bold text-slate-700 text-sm">{o.satdik_id}</p>
                        <p className="text-xs font-black text-indigo-600 uppercase">{o.class_name || 'Total Unit'}</p>
                      </td>
                      <td className="p-4">
                        {o.serve_type?.toLowerCase() === 'prasmanan' ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 text-rose-600 font-bold rounded-xl text-xs border border-rose-100 shadow-sm">
                            <span className="text-base">🍲</span> {o.total_netto} Porsi Prasmanan
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-600 font-bold rounded-xl text-xs border border-amber-100 shadow-sm">
                            <span className="text-base">📦</span> {o.total_netto} Porsi Box
                          </span>
                        )}
                        
                        {/* --- TAMBAHKAN BLOK INI --- */}
                        {o.special_request && o.special_request !== 'Menu Standar' && (
                          <p className="mt-2 text-[11px] font-bold text-rose-500 bg-rose-50 px-2 py-1 rounded-md inline-block border border-rose-100">
                            ⚠️ {o.special_request}
                          </p>
                        )}
                        {/* --------------------------- */}
                      </td>
                      <td className="p-4 text-right">
                        {/* Jika statusnya masih Menunggu, munculkan tombol. Jika sudah, munculkan Badge. */}
                        {!o.status || o.status === 'Menunggu' ? (
                          <button 
                            onClick={() => handleConfirmOrder(o.id)}
                            className="px-4 py-2 bg-white border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-600 text-slate-600 font-bold text-xs rounded-lg transition-all shadow-sm"
                          >
                            Proses ➡️
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-100 text-emerald-700 font-bold rounded-lg text-[10px] uppercase tracking-wider">
                            ✅ {o.status}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* NAVIGASI PAGINATION */}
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
           <button onClick={handleExportExcel} className="bg-emerald-500 hover:bg-emerald-600 text-white px-8 py-4 rounded-2xl font-black shadow-lg shadow-emerald-500/30 transition-all active:scale-95">⬇️ Download Rekap (.xlsx)</button>
        </div>
      )}
    </PantryLayout>
  );
}