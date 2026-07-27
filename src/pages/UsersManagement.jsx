import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import AdminLayout from '../components/AdminLayout';
import * as XLSX from 'xlsx';

export default function UsersManagement() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [filterSatdik, setFilterSatdik] = useState('');
  
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalData, setTotalData] = useState(0); // <--- STATE BARU UNTUK TOTAL DATA
  const itemsPerPage = 10; 

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editData, setEditData] = useState({ id: '', nip: '', full_name: '', role: '', satdik_id: '' });
  const [resetModal, setResetModal] = useState({ isOpen: false, userId: '', userName: '' });
  const [newPassword, setNewPassword] = useState('');
  const [isResetting, setIsResetting] = useState(false);

  useEffect(() => {
    fetchUsers();
  }, [page, searchQuery, filterRole, filterSatdik]); 

  const fetchUsers = async () => {
    setLoading(true);
    const from = (page - 1) * itemsPerPage;
    const to = from + itemsPerPage - 1;

    let query = supabase.from('profiles').select('*', { count: 'exact' });

    if (searchQuery) {
      query = query.or(`full_name.ilike.%${searchQuery}%,nip.ilike.%${searchQuery}%`);
    }
    if (filterRole) {
      query = query.eq('role', filterRole);
    }
    if (filterSatdik) {
      query = query.ilike('satdik_id', `%${filterSatdik}%`);
    }

    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) alert("Gagal mengambil data.");
    else {
      setUsers(data);
      setTotalPages(Math.ceil(count / itemsPerPage));
      setTotalData(count || 0); // <--- MENYIMPAN TOTAL DATA KE STATE
    }
    setLoading(false);
  };

  const handleResetPassword = async () => {
    if (newPassword.length < 6) return alert('Password minimal 6 karakter!');
    
    setIsResetting(true);
    try {
      // Memanggil ruang rahasia (Edge Function) yang baru saja kita buat
      const { data, error } = await supabase.functions.invoke('reset-admin-password', {
        body: { userId: resetModal.userId, newPassword: newPassword }
      });

      if (error) throw error;
      if (data.error) throw new Error(data.error); // Tangkap error dari backend

      alert(`Password untuk ${resetModal.userName} berhasil direset!`);
      setResetModal({ isOpen: false, userId: '', userName: '' });
      setNewPassword('');
    } catch (error) {
      alert('Gagal mereset password: ' + error.message);
    } finally {
      setIsResetting(false);
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setFilterRole('');
    setFilterSatdik('');
    setPage(1);
  };

  const handleDownloadTemplate = () => {
    const templateData = [
      { NIP: '20121201134', Nama: 'Agus Wahyudi', Role: 'admin', Satdik: 'Pusat' },
      { NIP: '20201101365', Nama: 'Faizal Danny', Role: 'satdik', Satdik: 'MTs' }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(templateData), "Template_Pegawai");
    XLSX.writeFile(wb, "Template_Upload_Pegawai.xlsx");
  };

  const handleEditClick = (user) => {
    setEditData(user);
    setIsEditModalOpen(true);
  };

  const handleUpdateUser = async (e) => {
    e.preventDefault();
    const { error } = await supabase.from('profiles').update({
      full_name: editData.full_name, role: editData.role, satdik_id: editData.satdik_id
    }).eq('id', editData.id);

    if (error) alert("Gagal memperbarui data.");
    else { 
      try {
        const { data: { user } } = await supabase.auth.getUser();
        await supabase.from('audit_logs').insert([{ admin_name: user?.email || 'Admin', action_type: 'UBAH', target_table: 'USER / PEGAWAI', description: `Mengubah akses/data pegawai: ${editData.full_name}` }]);
      } catch (err) { console.error("Audit gagal:", err); }
      setIsEditModalOpen(false); fetchUsers(); 
    }
  };

  return (
    <AdminLayout title="Database Pegawai">
      <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60">
        
        <div className="flex flex-col md:flex-row justify-between items-center mb-6 gap-4">
          <div className="flex items-center gap-3 bg-slate-50 p-2 rounded-2xl border border-slate-100 w-full md:w-auto">
             <button onClick={handleDownloadTemplate} className="px-4 py-2 bg-white text-slate-700 font-semibold text-sm rounded-xl shadow-sm hover:shadow transition">↓ Template Excel</button>
             <p className="text-xs text-slate-500 font-medium px-2">Info role (admin/satdik/pantry/logistik)</p>
          </div>

          <div className="flex w-full md:w-auto">
            <button onClick={() => alert("Pembuatan Akun massal diproses di sisi Backend Khusus!")} className="flex-1 md:flex-none bg-slate-800 text-white px-6 py-2.5 rounded-xl hover:bg-slate-700 transition font-bold text-sm shadow-sm">
              ↑ Import Excel (Sistem Auth)
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-4 mb-6 bg-slate-50 p-4 rounded-2xl border border-slate-100">
          <input 
            type="text" 
            placeholder="🔍 Cari NIP atau Nama..." 
            value={searchQuery}
            onChange={(e) => {setSearchQuery(e.target.value); setPage(1);}}
            className="flex-1 px-5 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-purple-500 transition shadow-sm"
          />
          <select 
            value={filterRole} 
            onChange={(e) => {setFilterRole(e.target.value); setPage(1);}}
            className="px-5 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-purple-500 transition shadow-sm"
          >
            <option value="">Semua Role</option>
            <option value="admin">Admin</option>
            <option value="satdik">Wakasis</option>
            <option value="pantry">Pantry</option>
            <option value="logistik">Logistik</option>
            <option value="kepegawaian">Kepegawaian</option>
            <option value="pramubakti">Pramubakti</option>
          </select>
          <input 
            type="text" 
            placeholder="Filter Satdik (Cth: MI)" 
            value={filterSatdik}
            onChange={(e) => {setFilterSatdik(e.target.value); setPage(1);}}
            className="w-full lg:w-48 px-5 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-purple-500 transition shadow-sm"
          />
          {(searchQuery || filterRole || filterSatdik) && (
            <button onClick={resetFilters} className="px-4 py-3 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-xl font-bold text-sm transition">
              ↻ Reset
            </button>
          )}
        </div>

        <div className="overflow-x-auto min-h-[400px]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">NIP (Kunci Login)</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Nama Pegawai</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Role Sistem</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Satdik</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-right">Menu</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="5" className="text-center p-8 text-slate-400 font-medium text-sm">Mencari & memuat database...</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan="5" className="text-center p-8 text-slate-400 font-medium text-sm">Data pegawai tidak ditemukan sesuai filter.</td></tr>
              ) : (
                users.map((user) => (
                  <tr key={user.id} className="group hover:bg-slate-50/50 transition-colors">
                    <td className="p-4 text-sm font-bold text-slate-700 border-b border-slate-50 group-last:border-0">{user.nip}</td>
                    <td className="p-4 text-sm font-medium text-slate-600 border-b border-slate-50 group-last:border-0">{user.full_name}</td>
                    <td className="p-4 border-b border-slate-50 group-last:border-0"><span className="bg-purple-50 text-purple-700 px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider">{user.role}</span></td>
                    <td className="p-4 text-sm font-bold text-slate-600 border-b border-slate-50 group-last:border-0">{user.satdik_id || '-'}</td>
                    <td className="p-4 text-right border-b border-slate-50 group-last:border-0"><button onClick={() => handleEditClick(user)} className="text-slate-400 hover:text-blue-600 font-bold text-sm bg-white hover:bg-blue-50 px-3 py-1.5 rounded-lg transition">Edit</button></td>
                    {/* KOLOM AKSI (Bungkus tombol di dalam tag <td>) */}
                    <td className="p-4 border-b border-slate-50">
                      <button 
                        onClick={() => setResetModal({ 
                          isOpen: true, 
                          userId: user.id,   // <-- Ganti 'row' menjadi variabel map Kawan (misal: user.id)
                          userName: user.name // <-- Ganti 'row' menjadi variabel map Kawan (misal: user.name)
                        })}
                        className="p-2 bg-rose-50 text-rose-600 rounded-lg hover:bg-rose-100 transition"
                        title="Reset Password"
                      >
                        🔑
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* --- PAGINATION & INFO TOTAL DATA (DIPERBARUI) --- */}
        <div className="flex flex-col sm:flex-row justify-between items-center mt-6 pt-4 border-t border-slate-100 gap-4">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Total: <span className="text-purple-600 text-sm font-black">{totalData}</span> Pegawai <span className="mx-2 hidden sm:inline">|</span><br className="sm:hidden" /> Halaman {page} / {totalPages || 1}
          </span>
          <div className="flex gap-2">
            <button disabled={page === 1} onClick={() => setPage(page - 1)} className="px-4 py-2 bg-slate-50 text-slate-600 rounded-xl text-sm font-bold disabled:opacity-50 hover:bg-slate-100 transition">← Prev</button>
            <button disabled={page === totalPages || totalPages === 0} onClick={() => setPage(page + 1)} className="px-4 py-2 bg-slate-50 text-slate-600 rounded-xl text-sm font-bold disabled:opacity-50 hover:bg-slate-100 transition">Next →</button>
          </div>
        </div>
      </div>

      {(isEditModalOpen) && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-md border border-white">
            <div className="p-8">
              <h3 className="text-2xl font-bold text-slate-800 mb-6 tracking-tight">Setelan Pegawai</h3>
              <form onSubmit={handleUpdateUser} className="space-y-4">
                <div><label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">NIP (Kunci Login)</label><input type="text" readOnly value={editData.nip} className="w-full px-4 py-3 bg-slate-100 border-none rounded-xl text-slate-400 cursor-not-allowed font-bold text-sm outline-none" /></div>
                <div><label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Nama Lengkap</label><input type="text" required value={editData.full_name} onChange={(e) => setEditData({...editData, full_name: e.target.value})} className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition font-medium text-slate-700 text-sm" /></div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Role / Akses</label>
                    <select value={editData.role} onChange={(e) => setEditData({...editData, role: e.target.value})} className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition font-bold text-slate-700 text-sm appearance-none">
                      <option value="admin">Admin</option>
                      <option value="satdik">Wakasis</option>
                      <option value="pantry">Pantry</option>
                      <option value="logistik">Logistik</option>
                      <option value="kepegawaian">Kepegawaian</option>
                      <option value="pramubakti">Pramubakti</option>
                    </select>
                  </div>
                  <div><label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Unit Kerja</label><input type="text" value={editData.satdik_id || ''} onChange={(e) => setEditData({...editData, satdik_id: e.target.value})} className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition font-medium text-slate-700 text-sm uppercase" /></div>
                </div>
                <div className="flex gap-3 pt-6 mt-2">
                  <button type="button" onClick={() => setIsEditModalOpen(false)} className="flex-1 py-3 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition font-bold text-sm">Batal</button>
                  <button type="submit" className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl transition font-bold text-sm shadow-sm">Simpan</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL RESET PASSWORD */}
      {resetModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white rounded-[2rem] w-full max-w-sm overflow-hidden shadow-2xl flex flex-col border border-white/20 p-6">
            <div className="mb-6 text-center">
              <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center text-3xl mx-auto mb-4 shadow-inner">
                🔑
              </div>
              <h3 className="text-xl font-black text-slate-800">Reset Password</h3>
              <p className="text-sm font-medium text-slate-500 mt-2">
                Setel ulang sandi untuk <span className="font-bold text-slate-700">{resetModal.userName}</span>
              </p>
            </div>

            <div className="mb-6">
              <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">
                Password Baru (Min. 6 Karakter)
              </label>
              <input 
                type="text" 
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Contoh: 123456 atau NIP"
                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-rose-500 transition"
              />
            </div>

            <div className="flex gap-3 mt-auto">
              <button 
                onClick={() => setResetModal({ isOpen: false, userId: '', userName: '' })}
                className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-bold text-sm transition"
              >
                Batal
              </button>
              <button 
                onClick={handleResetPassword}
                disabled={isResetting}
                className="flex-1 py-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-sm shadow-lg shadow-rose-600/30 transition disabled:opacity-50"
              >
                {isResetting ? 'Memproses...' : 'Kunci Reset'}
              </button>
            </div>
          </div>
        </div>
      )}
      
    </AdminLayout>
  );
}