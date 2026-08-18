import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import * as XLSX from 'xlsx';

export default function LaporanPemakaian() {
  const [logs, setLogs] = useState([]);
  const [inventoryList, setInventoryList] = useState([]);
  const [loading, setLoading] = useState(false);
  
  // State Filter & Pencarian
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedItemFilter, setSelectedItemFilter] = useState('');
  const [searchKeyword, setSearchKeyword] = useState('');

  // 🌟 STATE PAGINATION
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;

  useEffect(() => {
    const formatLocal = (d) => {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    };

    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - 30); // Default 30 hari terakhir agar data lebih luas
    
    setEndDate(formatLocal(end));
    setStartDate(formatLocal(start));
    fetchInventoryMaster();
  }, []);

  useEffect(() => {
    if (startDate && endDate) {
      fetchLogs();
      setCurrentPage(1); // Reset ke halaman 1 setiap tanggal berubah
    }
  }, [startDate, endDate]);

  const fetchInventoryMaster = async () => {
    const { data } = await supabase.from('kitchen_inventory').select('id, name').order('name');
    if (data) setInventoryList(data);
  };

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('kitchen_transactions')
        .select('*, kitchen_inventory(name)')
        .gte('created_at', `${startDate}T00:00:00`) 
        .lte('created_at', `${endDate}T23:59:59`)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setLogs(data || []);
    } catch (error) {
      alert("Gagal menarik data transaksi: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  // 1. Filter Data berdasarkan Dropdown Item & Search Bar bebas
  const filteredLogs = logs.filter(log => {
    const itemName = (log.kitchen_inventory?.name || log.item_name || '').toLowerCase();
    const actorName = (log.actor_name || '').toLowerCase();
    const notes = (log.notes || '').toLowerCase();
    const actionType = (log.action || log.type || '').toLowerCase();

    const matchItemDropdown = selectedItemFilter ? log.item_id === selectedItemFilter : true;

    const keyword = searchKeyword.toLowerCase();
    const matchSearch = keyword === '' || 
      itemName.includes(keyword) || 
      actorName.includes(keyword) || 
      notes.includes(keyword) ||
      actionType.includes(keyword);

    return matchItemDropdown && matchSearch;
  });

  // 🌟 2. LOGIKA PAGINATION: Potong hasil filter sesuai halaman aktif
  const totalPages = Math.ceil(filteredLogs.length / ITEMS_PER_PAGE) || 1;
  const paginatedLogs = filteredLogs.slice(
    (currentPage - 1) * ITEMS_PER_PAGE, 
    currentPage * ITEMS_PER_PAGE
  );

  // Reset pagination jika kata kunci/filter berubah
  useEffect(() => {
    setCurrentPage(1);
  }, [searchKeyword, selectedItemFilter]);

  const formatWaktu = (iso) => {
    const d = new Date(iso);
    return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const handleDownload = () => {
    if (filteredLogs.length === 0) return alert("Tidak ada data yang sesuai untuk diekspor!");
    
    // Pastikan ekspor tetap memakai semua data hasil filter, bukan cuma data halaman 1
    const dataExcel = filteredLogs.map((log, i) => {
      const isMasuk = log.action === 'Pasok' || log.type === 'IN' || log.action === 'Terima' || log.action === 'TERIMA';
      return {
        "No": i + 1,
        "Waktu Transaksi": formatWaktu(log.created_at),
        "Jenis Arus": isMasuk ? "BARANG MASUK (PURCHASE)" : "BARANG KELUAR (PEMAKAIAN)",
        "Nama Petugas / Aktor": log.actor_name || '-',
        "Aksi / Layanan": log.action || log.type || '-',
        "Nama Item Barang": log.kitchen_inventory?.name || log.item_name || 'Item Terhapus',
        "Jumlah": isMasuk ? `+${log.qty}` : `-${log.qty}`,
        "Keterangan / Tujuan": log.notes || '-'
      };
    });

    const ws = XLSX.utils.json_to_sheet(dataExcel);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Log_Transaksi_Logistik");
    
    ws['!cols'] = [{wch: 5}, {wch: 22}, {wch: 28}, {wch: 25}, {wch: 18}, {wch: 30}, {wch: 15}, {wch: 40}];
    XLSX.writeFile(wb, `Audit_Logistik_${startDate}_sd_${endDate}.xlsx`);
  };

  return (
    <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 animate-fade-in mt-8">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-8 border-b border-slate-100 pb-6 gap-4">
        <div>
          <h3 className="text-xl font-bold text-slate-800 tracking-tight">CCTV & Audit Transaksi Logistik</h3>
          <p className="text-xs text-slate-500 font-medium mt-1">Pantau riwayat barang keluar (pemakaian) dan barang masuk (pengadaan/pasok).</p>
        </div>
        
        {/* TOMBOL EXPORT EXCEL */}
        <button onClick={handleDownload} className="px-5 py-3 bg-[#25D366] hover:bg-[#1DA851] text-white font-bold text-xs rounded-xl shadow-md transition active:scale-95 flex items-center gap-2">
          📥 Export Excel Lengkap
        </button>
      </div>

      {/* FILTER & SEARCH BAR PANEL */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6 bg-slate-50 p-5 rounded-3xl border border-slate-100">
        <div>
          <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Filter Berdasarkan Barang</label>
          <select 
            value={selectedItemFilter} 
            onChange={(e) => setSelectedItemFilter(e.target.value)}
            className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-slate-400 transition"
          >
            <option value="">-- Semua Jenis Barang --</option>
            {inventoryList.map(item => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Pencarian Bebas (User / Barang)</label>
          <input 
            type="text" 
            placeholder="Cari nama user, tujuan, atau barang..." 
            value={searchKeyword} 
            onChange={(e) => setSearchKeyword(e.target.value)}
            className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-slate-400 transition"
          />
        </div>

        <div>
          <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Rentang Tanggal</label>
          <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200">
            <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="bg-transparent text-xs font-bold text-slate-700 outline-none w-full" />
            <span className="text-slate-300 font-bold">-</span>
            <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="bg-transparent text-xs font-bold text-slate-700 outline-none w-full" />
          </div>
        </div>
      </div>

      {/* TABEL HASIL AUDIT */}
      <div className="overflow-x-auto min-h-[300px]">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr>
              <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Waktu Transaksi</th>
              <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Petugas / Aktor</th>
              <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Nama Barang & Aksi</th>
              <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-center">Jumlah</th>
              <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Keterangan / Tujuan</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="5" className="text-center p-8 text-slate-400 font-medium text-sm">Menarik data transaksi logistik...</td></tr>
            ) : paginatedLogs.length === 0 ? (
              <tr><td colSpan="5" className="text-center p-8 text-slate-400 font-medium text-sm">Tidak ada catatan transaksi yang sesuai dengan filter.</td></tr>
            ) : (
              // 🌟 3. RENDER DATA YANG SUDAH DI-SLICE (paginatedLogs)
              paginatedLogs.map(log => {
                const isMasuk = log.action === 'Pasok' || log.type === 'IN';
                return (
                  <tr key={log.id} className="hover:bg-slate-50/50 transition-colors border-b border-slate-50 group">
                    <td className="p-4 text-xs font-bold text-slate-500">{formatWaktu(log.created_at)}</td>
                    <td className="p-4 text-sm font-black text-slate-800">{log.actor_name || '-'}</td>
                    <td className="p-4">
                      <p className="font-bold text-indigo-700 text-sm">{log.kitchen_inventory?.name || log.item_name || 'Item Terhapus'}</p>
                      <span className={`inline-block mt-0.5 text-[9px] font-extrabold px-2 py-0.5 rounded uppercase tracking-wider ${isMasuk ? 'bg-emerald-100 text-emerald-700' : 'bg-indigo-50 text-indigo-600'}`}>
                        {log.action || log.type || 'Transaksi'}
                      </span>
                    </td>
                    <td className={`p-4 text-center text-lg font-black ${isMasuk ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {isMasuk ? `+${log.qty || 0}` : `-${log.qty || 0}`}
                    </td>
                    <td className="p-4 text-sm font-medium text-slate-600">{log.notes || '-'}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 🌟 4. KONTROL TOMBOL PAGINATION */}
      {totalPages > 1 && (
        <div className="flex justify-between items-center mt-6 pt-4 border-t border-slate-100 px-2">
          <span className="text-xs font-bold text-slate-400">
            Halaman {currentPage} dari {totalPages}
          </span>
          <div className="flex gap-2">
            <button 
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-4 py-2 bg-slate-50 border border-slate-200 text-slate-600 rounded-xl font-bold text-xs hover:bg-slate-100 disabled:opacity-50 transition"
            >
              ◀ Prev
            </button>
            <button 
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-4 py-2 bg-slate-50 border border-slate-200 text-slate-600 rounded-xl font-bold text-xs hover:bg-slate-100 disabled:opacity-50 transition"
            >
              Next ▶
            </button>
          </div>
        </div>
      )}

    </div>
  );
}