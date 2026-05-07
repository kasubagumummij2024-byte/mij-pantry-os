import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import PantryLayout from '../components/PantryLayout';
import * as XLSX from 'xlsx';

export default function PantryRekap() {
  const [activeTab, setActiveTab] = useState('harian');
  const [orders, setOrders] = useState([]);
  const [extraData, setExtraData] = useState({ pegawai_hadir: 0, pegawai_izin: 0, tamu: 0, pekerja_lepas: 0 });
  const [loading, setLoading] = useState(true);

  // Ambil tanggal hari ini format YYYY-MM-DD
  const today = new Date().toLocaleDateString('en-CA'); 

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      // 1. Tarik pesanan Wakasis
      const { data: ordersData, error: ordersError } = await supabase
        .from('orders')
        .select('*')
        .order('order_date', { ascending: true });
      
      if (ordersError) throw ordersError;
      setOrders(ordersData || []);

      // 2. Tarik data ekstra (Pegawai & Tamu) KHUSUS HARI INI
      const { data: extraRecord } = await supabase
        .from('daily_extras')
        .select('*')
        .eq('record_date', today)
        .single();
        
      if (extraRecord) {
        setExtraData(extraRecord);
      }
    } catch (error) {
      alert("Gagal memuat data: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleExportExcel = () => {
    if (orders.length === 0) return alert("Tidak ada data untuk diekspor.");
    const excelData = orders.map((o, index) => ({
      'No': index + 1, 'Tanggal': o.order_date, 'Unit': o.satdik_id,
      'Total Porsi': o.total_netto, 'Penyajian': o.serve_type, 'Status': o.status
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(excelData), "Laporan_Katering");
    XLSX.writeFile(wb, `Rekap_MIJ_${new Date().toLocaleString('default', { month: 'long', year: 'numeric' })}.xlsx`);
  };

  const tabClass = (name) => `px-6 py-3 rounded-2xl font-bold text-sm transition-all duration-300 ${activeTab === name ? "bg-orange-500 text-white shadow-md shadow-orange-500/30" : "bg-white text-slate-500 hover:bg-orange-50 border border-slate-100"}`;

  // Hitung total Wakasis KHUSUS HARI INI
  const wakasisTodayTotal = orders.filter(o => o.order_date === today).reduce((sum, o) => sum + o.total_netto, 0);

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
            <h3 className="text-xl font-bold text-slate-800">Dapur Eksekusi: <span className="text-orange-500">{today}</span></h3>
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
              <p className="text-xs text-emerald-600 mt-2">Izin: {extraData.pegawai_izin} orang</p>
            </div>
            <div className="bg-amber-50 p-6 rounded-2xl border border-amber-100">
              <p className="text-xs font-extrabold text-amber-500 uppercase tracking-widest mb-1">Tamu & Pekerja</p>
              <p className="text-4xl font-black text-amber-700">{extraData.tamu + extraData.pekerja_lepas} <span className="text-sm">Porsi</span></p>
              <p className="text-xs text-amber-600 mt-2">Tamu: {extraData.tamu} | Pekerja: {extraData.pekerja_lepas}</p>
            </div>
          </div>

          <div className="bg-slate-800 p-6 rounded-2xl flex justify-between items-center shadow-lg">
            <span className="text-slate-300 font-bold uppercase tracking-widest text-sm">Grand Total Masak Hari Ini:</span>
            <span className="text-4xl font-black text-white">
              {wakasisTodayTotal + extraData.pegawai_hadir + extraData.tamu + extraData.pekerja_lepas} 
              <span className="text-lg text-slate-400 ml-2">Porsi Bersih</span>
            </span>
          </div>

          {/* NOTIFIKASI REQUEST SNACK/RAPAT */}
          {extraData.snack_request && (
            <div className="mt-6 bg-amber-50 border border-amber-200 p-6 rounded-2xl flex gap-4 items-start shadow-sm">
              <div className="text-3xl">☕</div>
              <div>
                <h4 className="text-xs font-extrabold text-amber-600 uppercase tracking-widest mb-1">Instruksi Khusus (Rapat / Tamu)</h4>
                <p className="text-amber-900 font-medium text-sm whitespace-pre-wrap">{extraData.snack_request}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab Pekanan & Bulanan Tetap Sama */}
      {activeTab === 'pekanan' && (
        <div className="bg-white p-8 rounded-[2rem] border border-white/60 animate-fade-in">
          <h3 className="text-xl font-bold text-slate-800 mb-6 border-b pb-4">Proyeksi Pesanan Pekanan (Seluruh Tanggal)</h3>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b">Tanggal</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b">Unit</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b">Porsi</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-b">
                  <td className="p-4 font-black">{o.order_date}</td>
                  <td className="p-4">{o.satdik_id}</td>
                  <td className="p-4 font-bold text-orange-600">{o.total_netto}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      
      {activeTab === 'bulanan' && (
        <div className="bg-white p-8 rounded-[2rem] text-center py-16 animate-fade-in border border-white/60">
           <h3 className="text-2xl font-bold mb-4">Export Arsip Keuangan</h3>
           <button onClick={handleExportExcel} className="bg-emerald-500 text-white px-8 py-4 rounded-2xl font-bold shadow-lg shadow-emerald-500/30">⬇️ Download Excel</button>
        </div>
      )}
    </PantryLayout>
  );
}