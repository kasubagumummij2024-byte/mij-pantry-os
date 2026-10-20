import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import WakasisLayout from '../components/WakasisLayout';

export default function WakasisHistory() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const [filterDate, setFilterDate] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const [editModal, setEditModal] = useState({ isOpen: false, data: null });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // 1. Ambil identitas Satdik (Unit) dari profil Wakasis
      const { data: profile } = await supabase
        .from('profiles')
        .select('satdik_id')
        .eq('id', user.id)
        .single();
        
      const satdikId = profile?.satdik_id;
      if (!satdikId) {
        setLoading(false);
        return;
      }

      // 2. Tarik pesanan berdasarkan satdik_id, BUKAN user_id
      let query = supabase
        .from('orders')
        .select('*')
        .order('order_date', { ascending: false });

      // 3. Trik Virtual Merge (samakan dengan logika di Dashboard)
      if (satdikId === 'KB & RA' || satdikId === 'PAUD') {
        query = query.in('satdik_id', ['Kelompok Bermain', 'Raudhatul Athfal']);
      } else {
        query = query.ilike('satdik_id', satdikId);
      }

      const { data, error } = await query;

      if (error) throw error;
      setOrders(data || []);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id, className, date) => {
    const isConfirm = window.confirm(`Apakah Anda yakin ingin MENGHAPUS pesanan kelas ${className} untuk tanggal ${date}?\n\nTindakan ini tidak dapat dibatalkan.`);
    if (!isConfirm) return;

    try {
      const { error } = await supabase.from('orders').delete().eq('id', id);
      if (error) throw error;
      
      alert("Pesanan berhasil dihapus.");
      fetchHistory(); 
    } catch (error) {
      alert("Gagal menghapus pesanan: " + error.message);
    }
  };

  const handleUpdateOrder = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { error } = await supabase
        .from('orders')
        .update({
          total_netto: editModal.data.total_netto,
          serve_type: editModal.data.serve_type,
          special_request: editModal.data.special_request
        })
        .eq('id', editModal.data.id);

      if (error) throw error;

      alert("Data pesanan berhasil diperbarui!");
      setEditModal({ isOpen: false, data: null });
      fetchHistory(); 
    } catch (error) {
      alert("Gagal memperbarui pesanan: " + error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredOrders = orders.filter(o => {
    const matchDate = filterDate ? o.order_date === filterDate : true;
    const matchClass = filterClass ? (o.class_name || '').toLowerCase().includes(filterClass.toLowerCase()) : true;
    return matchDate && matchClass;
  });

  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage) || 1;
  const currentData = filteredOrders.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const formatTanggalIndo = (tgl) => {
    if (!tgl) return '';
    const dateObj = new Date(tgl + 'T00:00:00'); 
    return dateObj.toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  };

  // 🌟 HELPER: Cek batas waktu pengajuan (Minimal untuk Besok)
  const canRequestCancel = (orderDateStr) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const orderDate = new Date(orderDateStr + 'T00:00:00');
    return orderDate > today; // Hari H tidak bisa diajukan
  };

  // 🌟 FUNGSI: Eksekusi Pengajuan Libur (Soft Cancel)
  const handleRequestCancel = async (o) => {
    // Cegah double klik jika sudah diajukan
    if (o.special_request && o.special_request.includes('🚨 REQUEST LIBUR')) {
      return alert("Pengajuan libur sudah terkirim. Silakan tunggu konfirmasi/mediasi dari Dapur Pusat.");
    }

    const reason = window.prompt(`PENGAJUAN LIBUR KATERING\n\nKelas: ${o.class_name}\nTanggal: ${formatTanggalIndo(o.order_date)}\n\nMasukkan alasan (Contoh: Pembagian Raport, Study Tour):`);
    
    if (reason === null) return; 
    if (reason.trim() === '') return alert("Alasan libur wajib diisi!");

    const isConfirm = window.confirm(`PENTING!\n\nKarena Data PO Katering kemungkinan sudah dikirim ke Vendor pekan lalu, sistem TIDAK AKAN langsung menghapus tagihan/porsi Anda.\n\nSistem akan mengirimkan "🚨 REQUEST LIBUR" ke Dapur Pusat agar mereka bisa bernegosiasi dengan Vendor.\n\nLanjutkan pengajuan?`);
    if (!isConfirm) return;

    setLoading(true);
    try {
      const { error: cancelErr } = await supabase
        .from('orders')
        .update({
          // ⚠️ KITA HANYA MENGUBAH CATATAN, PORSI TETAP UTUH DEMI KEAMANAN BAST!
          special_request: `🚨 REQUEST LIBUR: ${reason} (Menunggu ACC Dapur)`
        })
        .eq('id', o.id);

      if (cancelErr) throw cancelErr;
      
      alert("✅ Pengajuan Libur berhasil dikirim! Mohon infokan juga di Grup WA agar Koordinator Dapur bisa segera menelepon Vendor.");
      fetchHistory(); 
    } catch (error) {
      alert("Gagal mengirim pengajuan: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <WakasisLayout title="Riwayat Pesanan">
      <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 relative">
        
        <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-xl font-bold text-slate-800 tracking-tight">Log Pesanan Katering Rinci</h3>
            <p className="text-xs text-slate-500 font-medium mt-1">Pesanan dapat diedit atau dihapus selama statusnya masih "Menunggu".</p>
          </div>
          <button onClick={fetchHistory} className="text-blue-600 font-bold text-sm hover:underline">↻ Refresh Data</button>
        </div>

        <div className="flex flex-wrap gap-4 mb-6 bg-slate-50 p-6 rounded-3xl border border-slate-100">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Cari Tanggal</label>
            <input type="date" value={filterDate} onChange={(e) => {setFilterDate(e.target.value); setCurrentPage(1);}} className="w-full px-4 py-2.5 bg-white rounded-xl border border-slate-200 text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-blue-500 transition" />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Cari Kelas</label>
            <input type="text" placeholder="Contoh: 10-A" value={filterClass} onChange={(e) => {setFilterClass(e.target.value); setCurrentPage(1);}} className="w-full px-4 py-2.5 bg-white rounded-xl border border-slate-200 text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-blue-500 transition" />
          </div>
          <div className="flex items-end">
            <button onClick={() => {setFilterDate(''); setFilterClass(''); setCurrentPage(1);}} className="px-5 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-sm rounded-xl transition">↻ Reset Filter</button>
          </div>
        </div>

        <div className="overflow-x-auto min-h-[400px]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b tracking-widest">Tgl Katering</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b tracking-widest">Nama Kelas</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b tracking-widest">Porsi & Catatan Aktif</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b tracking-widest">Status Dapur</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b tracking-widest text-right">Menu Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="5" className="text-center p-8 text-slate-400 font-medium">Memuat data riwayat...</td></tr>
              ) : currentData.length === 0 ? (
                <tr><td colSpan="5" className="text-center p-8 text-slate-400 font-medium">Data tidak ditemukan.</td></tr>
              ) : (
                currentData.map((o) => {
                  const isEditable = !o.status || o.status === 'Menunggu';
                  const isHoliday = o.total_netto === 0;
                  // 🌟 VARIABEL BARU: Bisa diajukan libur asalkan belum hari H
                  const isCancelable = !isHoliday && canRequestCancel(o.order_date);

                  return (
                    <tr key={o.id} className="hover:bg-slate-50 transition-colors border-b border-slate-50 last:border-0 group">
                      <td className="p-4 font-black text-slate-700 text-sm align-top">{formatTanggalIndo(o.order_date)}</td>
                      <td className="p-4 font-bold text-indigo-600 align-top">{o.class_name || 'Tanpa Kelas'}</td>
                      
                      <td className="p-4 align-top">
                        <div className="flex items-center gap-3 mb-2">
                          <span className="font-black text-slate-800 text-xl">{isHoliday ? '🏖️ Libur' : o.total_netto}</span>
                          <span className="font-bold text-slate-500 text-sm">({isHoliday ? '-' : o.serve_type})</span>
                        </div>
                        
                        {/* --- 🌟 RENDER CATATAN KHUSUS & KOMPENSASI PJJ --- */}
                        {o.serve_type === 'Snack Box Kompensasi' ? (
                          <div className="mt-2 bg-purple-50 border border-purple-200 p-3 rounded-xl w-max max-w-xs shadow-sm">
                            <span className="text-[10px] font-black text-purple-600 bg-purple-100 px-2 py-1 rounded w-fit uppercase tracking-wider block mb-1">
                              🎁 Kompensasi PJJ
                            </span>
                            <span className="text-[11px] font-bold text-slate-700 block mt-1">Tgl Asal PJJ: {formatTanggalIndo(o.pjj_date)}</span>
                            <span className="text-[11px] text-slate-600 italic block mt-1 leading-tight">"{o.kompensasi_reason}"</span>
                          </div>
                        ) : (
                          o.special_request && (
                            <span className="text-[10px] font-bold text-rose-500 bg-rose-50 px-2.5 py-1 rounded border border-rose-100 block w-max mb-3 mt-2">
                              📝 {o.special_request}
                            </span>
                          )
                        )}
                        {/* ---------------------------------------------- */}

                        {/* --- JEJAK AUDIT REVISI DAPUR (ALERT WAKASIS) --- */}
                        {o.is_edited_by_pantry && (
                          <div className="mt-2 p-3 bg-amber-50 border border-amber-200 rounded-xl">
                            <p className="text-[10px] font-black text-amber-800 uppercase tracking-widest mb-1 flex items-center gap-1">
                              <span>⚠️</span> Disesuaikan Sepihak Oleh Dapur Pusat
                            </p>
                            <p className="text-xs text-amber-900 leading-relaxed font-medium">
                              <span className="font-bold">Alasan Revisi:</span> "{o.edit_reason}"
                            </p>
                            <p className="text-[10px] text-amber-700 mt-2 font-bold border-t border-amber-200/50 pt-2">
                              Data Asli Anda: {o.original_netto} Porsi | Catatan Asli: {o.original_request || 'Tidak ada'}
                            </p>
                          </div>
                        )}
                        {/* ----------------------------------------------- */}
                      </td>

                      <td className="p-4 align-top">
                        <span className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 ${isEditable ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
                          {isEditable ? '⏳ Menunggu' : '✅ Diproses'}
                        </span>
                      </td>
                      <td className="p-4 text-right align-top">
                        <div className="flex flex-col items-end gap-2">
                          
                          {/* --- Menu Edit/Delete (Hanya aktif jika form pekanan belum dikunci Dapur) --- */}
                          {isEditable ? (
                            <div className="flex justify-end items-center gap-2 opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity">
                              <button onClick={() => setEditModal({ isOpen: true, data: o })} className="w-8 h-8 flex items-center justify-center bg-blue-50 hover:bg-blue-600 text-blue-600 hover:text-white rounded-lg transition shadow-sm" title="Edit Pesanan">✏️</button>
                              <button onClick={() => handleDelete(o.id, o.class_name, o.order_date)} className="w-8 h-8 flex items-center justify-center bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white rounded-lg transition shadow-sm" title="Hapus Pesanan">🗑️</button>
                            </div>
                          ) : (
                            !isCancelable && <span className="text-xs font-bold text-slate-300">Terkunci 🔒</span>
                          )}

                          {/* --- 🌟 TOMBOL PENGAJUAN LIBUR MENDADAK --- */}
                          {isCancelable && (
                            <button 
                              onClick={() => handleRequestCancel(o)}
                              className="px-3 py-1.5 bg-rose-50 hover:bg-rose-500 text-rose-600 hover:text-white font-bold text-[10px] uppercase tracking-wider rounded-lg border border-rose-200 transition-all shadow-sm flex items-center gap-1"
                            >
                              ✋ Ajukan Libur
                            </button>
                          )}

                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex justify-between items-center mt-6 pt-4 border-t border-slate-100">
            <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 font-bold text-sm rounded-xl transition">← Sebelumnnya</button>
            <span className="text-sm font-bold text-slate-500">Halaman {currentPage} dari {totalPages}</span>
            <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 font-bold text-sm rounded-xl transition">Selanjutnya →</button>
          </div>
        )}
      </div>

      {/* --- MODAL EDIT PESANAN --- */}
      {editModal.isOpen && editModal.data && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white rounded-[2rem] w-full max-w-sm overflow-hidden shadow-2xl border border-white/20">
            
            <div className="p-6 bg-blue-600 text-white">
              <h3 className="text-xl font-black uppercase tracking-widest flex justify-between items-center">
                ✏️ Edit Pesanan
                <button onClick={() => setEditModal({isOpen: false, data: null})} className="text-blue-200 hover:text-white transition">✕</button>
              </h3>
              <p className="text-sm font-medium mt-1">Kelas: <span className="font-bold bg-white/20 px-2 py-0.5 rounded">{editModal.data.class_name}</span> | Tgl: {formatTanggalIndo(editModal.data.order_date)}</p>
            </div>

            <form onSubmit={handleUpdateOrder} className="p-8 space-y-5">
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Total Porsi Bersih</label>
                <input 
                  type="number" min="0" required
                  value={editModal.data.total_netto} 
                  onChange={(e) => setEditModal({ ...editModal, data: { ...editModal.data, total_netto: parseInt(e.target.value) || 0 } })}
                  className="w-full text-center text-4xl font-black px-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-4 focus:ring-blue-500/20 text-slate-800 transition" 
                />
                <p className="text-[10px] text-slate-400 mt-2 font-bold text-center">Isi angka 0 jika kelas ini Libur.</p>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Tipe Penyajian</label>
                <select 
                  value={editModal.data.serve_type} 
                  onChange={(e) => setEditModal({ ...editModal, data: { ...editModal.data, serve_type: e.target.value } })}
                  disabled={editModal.data.total_netto === 0}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 transition disabled:opacity-50"
                >
                  <option value="Kotak">Kotak (Box)</option>
                  <option value="Prasmanan">Prasmanan</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Catatan Khusus</label>
                <input 
                  type="text" 
                  value={editModal.data.special_request || ''} 
                  onChange={(e) => setEditModal({ ...editModal, data: { ...editModal.data, special_request: e.target.value } })}
                  placeholder={editModal.data.total_netto === 0 ? "Otomatis dianggap Libur" : "Contoh: Menu Ayam"}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-sm text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 transition"
                />
              </div>

              <div className="flex gap-3 pt-4 border-t border-slate-100 mt-6">
                <button type="button" onClick={() => setEditModal({isOpen: false, data: null})} className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-sm rounded-xl transition">Batal</button>
                <button type="submit" disabled={submitting} className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl shadow-md shadow-blue-500/30 transition active:scale-95">
                  {submitting ? "Menyimpan..." : "💾 Simpan Edit"}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

    </WakasisLayout>
  );
}