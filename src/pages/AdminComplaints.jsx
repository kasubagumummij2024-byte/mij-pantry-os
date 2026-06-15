import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import AdminLayout from '../components/AdminLayout';
import * as XLSX from 'xlsx'; // <--- IMPORT LIBRARY EXCEL

export default function AdminComplaints() {
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchComplaints();
  }, []);

  const fetchComplaints = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('complaints')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error(error);
    } else {
      setComplaints(data || []);
    }
    setLoading(false);
  };

  const updateStatus = async (id, newStatus) => {
    try {
      const { error } = await supabase.from('complaints').update({ status: newStatus }).eq('id', id);
      if (error) throw error;
      fetchComplaints();
    } catch (err) {
      alert("Gagal update status: " + err.message);
    }
  };

  // --- FUNGSI EXPORT EXCEL ---
  const handleExportExcel = () => {
    if (complaints.length === 0) return alert("Tidak ada data komplain untuk diekspor.");

    // Format data agar rapi saat dibaca di Excel
    const excelData = complaints.map((c, index) => ({
      'No': index + 1,
      'Tanggal Laporan': new Date(c.created_at).toLocaleString('id-ID'),
      'Pelapor': c.submitter_name,
      'Unit (Satdik)': c.satdik_id,
      'Deskripsi Komplain': c.description,
      'Status Tindak Lanjut': c.status,
      'Link Bukti Foto': c.photo_url // Link foto agar admin bisa klik langsung dari Excel
    }));

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(excelData), "Rekap_Komplain");
    XLSX.writeFile(wb, `Laporan_Komplain_MIJ_${new Date().toISOString().split('T')[0]}.xlsx`);
  };
  // ---------------------------

  return (
    <AdminLayout title="Pusat Resolusi Komplain">
      <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
        
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 border-b border-slate-100 pb-4 gap-4">
          <div>
            <h3 className="text-xl font-bold text-slate-800 tracking-tight">Monitoring Komplain Unit</h3>
            <p className="text-xs text-slate-500 font-medium mt-1">Daftar laporan kendala makanan dari Wakasis dan Unit.</p>
          </div>
          <div className="flex items-center gap-3">
            {/* --- TOMBOL EXPORT BARU --- */}
            <button 
              onClick={handleExportExcel} disabled={loading || complaints.length === 0}
              className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm rounded-xl shadow-md shadow-emerald-500/30 transition-all active:scale-95"
            >
              ⬇️ Export Excel
            </button>
            <button 
              onClick={fetchComplaints} 
              className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-sm rounded-xl transition-all"
            >
              ↻ Refresh
            </button>
          </div>
        </div>

        <div className="space-y-4">
          {loading ? (
            <p className="text-center p-12 text-slate-400 font-medium">Memuat data...</p>
          ) : complaints.length === 0 ? (
            <div className="text-center p-12 bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
              <span className="text-4xl mb-3 block">🎉</span>
              <p className="text-slate-500 font-bold">Hebat! Tidak ada komplain yang masuk.</p>
            </div>
          ) : (
            complaints.map((c) => (
              <div key={c.id} className="p-6 border border-slate-100 bg-slate-50 hover:bg-white rounded-2xl flex flex-col md:flex-row items-start gap-6 transition shadow-sm hover:shadow-md">
                
                {/* FOTO BUKTI (BISA DI-KLIK) */}
                <a href={c.photo_url} target="_blank" rel="noreferrer" className="shrink-0 block hover:opacity-80 transition cursor-zoom-in">
                  <img src={c.photo_url} alt="Bukti Komplain" className="w-32 h-32 object-cover rounded-xl border border-slate-200 shadow-sm" />
                </a>

                <div className="flex-1 w-full">
                  <div className="flex justify-between items-start mb-3 border-b border-slate-200 pb-3">
                    <div>
                      <p className="font-bold text-slate-800">{c.submitter_name}</p>
                      <p className="text-[11px] font-extrabold text-blue-600 uppercase tracking-widest">{c.satdik_id} • {new Date(c.created_at).toLocaleString('id-ID')}</p>
                    </div>
                    <select 
                      value={c.status}
                      onChange={(e) => updateStatus(c.id, e.target.value)}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg border-2 outline-none cursor-pointer ${
                        c.status === 'Selesai' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 
                        c.status === 'Diproses' ? 'bg-amber-50 border-amber-200 text-amber-700' : 
                        'bg-slate-100 border-slate-200 text-slate-600'
                      }`}
                    >
                      <option value="Menunggu">Menunggu</option>
                      <option value="Diproses">Diproses</option>
                      <option value="Selesai">Selesai</option>
                    </select>
                  </div>
                  <p className="text-sm font-medium text-slate-700 leading-relaxed">"{c.description}"</p>
                </div>

              </div>
            ))
          )}
        </div>

      </div>
    </AdminLayout>
  );
}