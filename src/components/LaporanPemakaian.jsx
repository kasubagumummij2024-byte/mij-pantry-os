import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import * as XLSX from 'xlsx';

export default function LaporanPemakaian() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    // Set rentang 7 hari terakhir secara otomatis
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - 7);
    
    setEndDate(end.toISOString().split('T')[0]);
    setStartDate(start.toISOString().split('T')[0]);
  }, []);

  useEffect(() => {
    if (startDate && endDate) fetchLogs();
  }, [startDate, endDate]);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('kitchen_usage_logs')
        .select('*, kitchen_inventory(name)')
        .gte('created_at', `${startDate}T00:00:00.000Z`)
        .lte('created_at', `${endDate}T23:59:59.999Z`)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setLogs(data || []);
    } catch (error) {
      alert("Gagal menarik data pemakaian: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const formatWaktu = (iso) => {
    const d = new Date(iso);
    return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const handleDownload = () => {
    if (logs.length === 0) return alert("Data kosong!");
    
    const dataExcel = logs.map((log, i) => ({
      "No": i + 1,
      "Waktu Keluar": formatWaktu(log.created_at),
      "Nama Pramubakti": log.user_name,
      "Layanan": log.usage_type,
      "Nama Item": log.kitchen_inventory?.name || 'Item Dihapus',
      "Jumlah Keluar": log.quantity,
      "Tujuan / Keperluan": log.purpose
    }));

    const ws = XLSX.utils.json_to_sheet(dataExcel);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Pemakaian");
    
    // Bikin kolom Excel agak lebar biar rapi
    ws['!cols'] = [{wch: 5}, {wch: 20}, {wch: 25}, {wch: 20}, {wch: 30}, {wch: 15}, {wch: 40}];
    XLSX.writeFile(wb, `Laporan_Logistik_${startDate}_sd_${endDate}.xlsx`);
  };

  return (
    <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 animate-fade-in mt-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 border-b border-slate-100 pb-4 gap-4">
        <div>
          <h3 className="text-xl font-bold text-slate-800 tracking-tight">CCTV Pemakaian Aset (Pramubakti)</h3>
          <p className="text-xs text-slate-500 font-medium mt-1">Pantau riwayat barang keluar berdasarkan aktivitas layanan operasional.</p>
        </div>
        <div className="flex items-center gap-3 bg-slate-50 p-2 rounded-2xl border border-slate-100">
          <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="bg-transparent text-sm font-bold text-slate-700 outline-none px-2" />
          <span className="text-slate-300 font-bold">-</span>
          <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="bg-transparent text-sm font-bold text-slate-700 outline-none px-2" />
          <button onClick={handleDownload} className="ml-2 px-4 py-2 bg-[#25D366] hover:bg-[#1DA851] text-white font-bold text-xs rounded-xl shadow-md transition active:scale-95 flex items-center gap-2">
            📥 Export Excel
          </button>
        </div>
      </div>

      <div className="overflow-x-auto min-h-[300px]">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr>
              <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Waktu Keluar</th>
              <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Pramubakti</th>
              <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Nama Barang & Layanan</th>
              <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-center">Jumlah</th>
              <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Keperluan / Tujuan</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="5" className="text-center p-8 text-slate-400 font-medium text-sm">Menarik rekaman CCTV...</td></tr>
            ) : logs.length === 0 ? (
              <tr><td colSpan="5" className="text-center p-8 text-slate-400 font-medium text-sm">Aman. Tidak ada barang keluar pada tanggal ini.</td></tr>
            ) : (
              logs.map(log => (
                <tr key={log.id} className="hover:bg-slate-50/50 transition-colors border-b border-slate-50 group">
                  <td className="p-4 text-xs font-bold text-slate-500">{formatWaktu(log.created_at)}</td>
                  <td className="p-4 text-sm font-black text-slate-800">{log.user_name}</td>
                  <td className="p-4">
                    <p className="font-bold text-indigo-700 text-sm">{log.kitchen_inventory?.name || 'Tanpa Nama'}</p>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">{log.usage_type}</p>
                  </td>
                  <td className="p-4 text-center text-lg font-black text-rose-600">-{log.quantity}</td>
                  <td className="p-4 text-sm font-medium text-slate-600">{log.purpose}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}