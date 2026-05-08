import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import AdminLayout from '../components/AdminLayout';

export default function AdminAuditLog() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  // --- STATE FILTER & PAGINATION ---
  const [filterAction, setFilterAction] = useState('');
  const [filterTable, setFilterTable] = useState('');
  const [searchQuery, setSearchQuery] = useState(''); 
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  useEffect(() => {
    fetchLogs();
  }, []);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      // 1. Tarik data log murni dari brankas
      const { data: logData, error: logError } = await supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false });

      if (logError) throw logError;

      // 2. Tarik data dari tabel pengguna untuk menerjemahkan Nama (Asumsi nama tabel adalah 'profiles' atau 'pegawai')
      // Catatan: Jika nama tabel master data pegawai Anda bukan 'profiles', silakan ubah kata 'profiles' di bawah ini.
      const { data: profilesData } = await supabase.from('profiles').select('*');

      // 3. Buat Kamus Terjemahan (Dictionary) { "NIP/Email" : "Nama Asli" }
      const nameMap = {};
      if (profilesData) {
        profilesData.forEach(p => {
          const emailKey = p.email || `${p.nip}@pantry.mij.id`;
          // Mengakomodir berbagai kemungkinan penamaan kolom di database Anda
          const realName = p.nama || p.name || p.full_name || p.nama_lengkap || 'Tanpa Nama';
          
          nameMap[emailKey] = realName;
          if (p.nip) nameMap[p.nip] = realName; // Jaga-jaga jika login pakai NIP saja
        });
      }

      // 4. Suntikkan "Nama Lengkap" ke dalam masing-masing baris log
      const enrichedLogs = (logData || []).map(log => {
        const extractedNip = (log.admin_name || '').split('@')[0]; // Ambil angka NIP-nya saja
        return {
          ...log,
          nip_only: extractedNip,
          real_name: nameMap[log.admin_name] || nameMap[extractedNip] || 'Nama Tidak Ditemukan'
        };
      });

      setLogs(enrichedLogs);
    } catch (error) {
      alert("Gagal memuat log audit: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  // --- FUNGSI FORMAT TANGGAL & WAKTU (INDO) ---
  const formatDateTime = (isoString) => {
    if (!isoString) return '-';
    const dateObj = new Date(isoString);
    const date = dateObj.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
    const time = dateObj.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).replace(/\./g, ':');
    return `${date} • ${time}`;
  };

  // --- FUNGSI WARNA BADGE AKSI ---
  const getActionBadge = (action) => {
    const act = (action || '').toUpperCase();
    if (act === 'TAMBAH') return <span className="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest">TAMBAH</span>;
    if (act === 'UBAH') return <span className="bg-amber-100 text-amber-700 px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest">UBAH</span>;
    if (act === 'HAPUS') return <span className="bg-rose-100 text-rose-700 px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest">HAPUS</span>;
    return <span className="bg-slate-100 text-slate-700 px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest">{act}</span>;
  };

  // --- LOGIKA FILTERING ---
  const filteredLogs = logs.filter(log => {
    const matchAction = filterAction ? (log.action_type || '').toUpperCase() === filterAction.toUpperCase() : true;
    const matchTable = filterTable ? (log.target_table || '').toUpperCase().includes(filterTable.toUpperCase()) : true;
    
    // Pencarian bebas sekarang bisa mencari berdasarkan NAMA ASLI juga!
    const searchLower = searchQuery.toLowerCase();
    const matchSearch = searchQuery 
      ? (log.admin_name || '').toLowerCase().includes(searchLower) || 
        (log.real_name || '').toLowerCase().includes(searchLower) || 
        (log.description || '').toLowerCase().includes(searchLower)
      : true;

    return matchAction && matchTable && matchSearch;
  });

  // --- LOGIKA PAGINATION ---
  const totalPages = Math.ceil(filteredLogs.length / itemsPerPage) || 1;
  const currentData = filteredLogs.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const uniqueTables = [...new Set(logs.map(log => log.target_table).filter(Boolean))].sort();

  return (
    <AdminLayout title="Audit Log Master Data">
      <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60">
        
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4 border-b border-slate-100 pb-6">
          <div>
            <h3 className="text-2xl font-bold text-slate-800 tracking-tight">Rekam Jejak Sistem</h3>
            <p className="text-sm text-slate-500 font-medium mt-1">Pantau seluruh aktivitas penambahan, perubahan, dan penghapusan data.</p>
          </div>
          <button onClick={fetchLogs} className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-xl transition-all flex items-center gap-2">
            ↻ Refresh Data
          </button>
        </div>

        {/* --- BARIS FILTER --- */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6 bg-slate-50 p-6 rounded-3xl border border-slate-100">
          <div>
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Filter Aksi</label>
            <select value={filterAction} onChange={(e) => {setFilterAction(e.target.value); setCurrentPage(1);}} className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-blue-500/20 appearance-none">
              <option value="">Semua Aksi</option>
              <option value="TAMBAH">Tambah Data</option>
              <option value="UBAH">Ubah Data</option>
              <option value="HAPUS">Hapus Data</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Filter Target Tabel</label>
            <select value={filterTable} onChange={(e) => {setFilterTable(e.target.value); setCurrentPage(1);}} className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-blue-500/20 appearance-none">
              <option value="">Semua Tabel</option>
              {uniqueTables.map(tbl => <option key={tbl} value={tbl}>{tbl}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Pencarian Kata Kunci</label>
            <input type="text" placeholder="Cari nama, email, atau detail..." value={searchQuery} onChange={(e) => {setSearchQuery(e.target.value); setCurrentPage(1);}} className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-blue-500/20" />
          </div>
          <div className="md:col-span-3 flex justify-end">
              <button onClick={() => {setFilterAction(''); setFilterTable(''); setSearchQuery(''); setCurrentPage(1);}} className="text-xs font-bold text-slate-400 hover:text-blue-500 transition">↻ Reset Filter</button>
          </div>
        </div>

        {/* --- TABEL AUDIT LOG (DENGAN KOLOM NAMA) --- */}
        <div className="overflow-x-auto min-h-[500px]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Waktu (WIB)</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Pelaku (Admin)</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Nama Lengkap</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-center">Aksi</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Area Sistem</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Detail Perubahan</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" className="text-center p-12 text-slate-400 font-medium text-sm">Menarik data log dari brankas...</td></tr>
              ) : currentData.length === 0 ? (
                <tr><td colSpan="6" className="text-center p-12 text-slate-400 font-medium text-sm">Tidak ada rekam jejak yang sesuai dengan filter.</td></tr>
              ) : (
                currentData.map((log) => (
                  <tr key={log.id} className="group hover:bg-slate-50/50 transition-colors border-b border-slate-50 last:border-0">
                    <td className="p-4 text-xs font-bold text-slate-500 whitespace-nowrap">
                      {formatDateTime(log.created_at)}
                    </td>
                    <td className="p-4 font-semibold text-slate-700 text-xs">
                      {log.nip_only}
                    </td>
                    <td className="p-4 font-black text-indigo-600 text-sm">
                      {log.real_name}
                    </td>
                    <td className="p-4 text-center">
                      {getActionBadge(log.action_type)}
                    </td>
                    <td className="p-4 text-xs font-black text-slate-600 uppercase tracking-wide">
                      {log.target_table}
                    </td>
                    <td className="p-4 text-sm text-slate-600 font-medium leading-relaxed">
                      {log.description}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* --- NAVIGASI PAGINATION --- */}
        {totalPages > 1 && (
          <div className="flex justify-between items-center mt-8 pt-6 border-t border-slate-100">
            <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-30 text-slate-700 font-bold text-sm rounded-xl transition">← Sebelumnnya</button>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Halaman</span>
              <span className="w-8 h-8 flex items-center justify-center bg-slate-800 text-white rounded-lg font-black text-sm shadow-md">{currentPage}</span>
              <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">dari {totalPages}</span>
            </div>
            <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-30 text-slate-700 font-bold text-sm rounded-xl transition">Berikutnya →</button>
          </div>
        )}

      </div>
    </AdminLayout>
  );
}