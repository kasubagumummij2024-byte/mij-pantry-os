import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import KepegawaianLayout from '../components/KepegawaianLayout';

export default function KepegawaianDashboard() {
  const [recordDate, setRecordDate] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  const [formData, setFormData] = useState({
    pegawai_hadir: 0,
    pegawai_izin: 0,
    pegawai_izin_notes: '' // <--- STATE BARU UNTUK CATATAN IZIN
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (recordDate) fetchExistingData();
    checkLockStatus(); 
  }, [recordDate]);

  const checkLockStatus = async () => {
    const { data } = await supabase.from('order_locks').select('is_daily_locked').limit(1).maybeSingle();
    if (data) setIsLocked(data.is_daily_locked);
  };

  const fetchExistingData = async () => {
    const { data } = await supabase
      .from('daily_extras')
      .select('pegawai_hadir, pegawai_izin, pegawai_izin_notes') // <--- TARIK KOLOM BARU
      .eq('record_date', recordDate)
      .single();
      
    if (data) {
      setFormData({
        pegawai_hadir: data.pegawai_hadir || 0,
        pegawai_izin: data.pegawai_izin || 0,
        pegawai_izin_notes: data.pegawai_izin_notes || '' // <--- SET KOLOM BARU
      });
    } else {
      setFormData({ pegawai_hadir: 0, pegawai_izin: 0, pegawai_izin_notes: '' });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!recordDate) return alert("Pilih tanggal terlebih dahulu!");
    
    setLoading(true);
    try {
      const { data: lockCheck } = await supabase.from('order_locks').select('is_daily_locked').limit(1).maybeSingle();
      if (lockCheck && lockCheck.is_daily_locked) {
        setIsLocked(true);
        setLoading(false);
        return alert("⛔ MAAF! Dapur Pusat baru saja menutup form pesanan staf untuk hari ini. Data gagal disimpan.");
      }

      const { error } = await supabase
        .from('daily_extras')
        .upsert({ 
          record_date: recordDate, 
          pegawai_hadir: formData.pegawai_hadir,
          pegawai_izin: formData.pegawai_izin,
          pegawai_izin_notes: formData.pegawai_izin_notes // <--- SIMPAN CATATAN KE DATABASE
        }, { onConflict: 'record_date' });

      if (error) throw error;
      
      alert(`Berhasil! Data kehadiran pegawai tanggal ${recordDate} telah diupdate ke Dapur Pusat.`);
      
      setRecordDate('');
      setFormData({ pegawai_hadir: 0, pegawai_izin: 0, pegawai_izin_notes: '' });
      
    } catch (error) {
      alert("Gagal menyimpan: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KepegawaianLayout title="Update Kehadiran Harian">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        <div className="lg:col-span-2">
          <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60">
            <h3 className="text-xl font-bold text-slate-800 mb-6 tracking-tight">Laporan Sinkronisasi Konsumsi Staf</h3>
            
            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Tanggal Kehadiran</label>
                <input 
                  type="date" required 
                  value={recordDate}
                  onChange={(e) => setRecordDate(e.target.value)}
                  className="w-full px-5 py-4 bg-teal-50/50 border-none rounded-2xl focus:ring-2 focus:ring-teal-500 outline-none transition font-bold text-teal-800 text-sm" 
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Pegawai Hadir / Makan</label>
                  <input 
                    type="number" min="0" required
                    value={formData.pegawai_hadir || ''}
                    onChange={(e) => setFormData({...formData, pegawai_hadir: parseInt(e.target.value) || 0})}
                    className="w-full px-5 py-4 bg-white border-2 border-teal-100 rounded-2xl focus:ring-2 focus:ring-teal-500 outline-none transition font-black text-teal-600 text-2xl text-center" 
                    placeholder="0"
                  />
                  <p className="text-[10px] text-slate-400 mt-2 font-bold">*Jumlah riil yang butuh porsi katering.</p>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Pegawai Izin / Cuti</label>
                  <input 
                    type="number" min="0" 
                    value={formData.pegawai_izin || ''}
                    onChange={(e) => setFormData({...formData, pegawai_izin: parseInt(e.target.value) || 0})}
                    className="w-full px-5 py-4 bg-rose-50 border-none rounded-2xl focus:ring-2 focus:ring-rose-500 outline-none transition font-bold text-rose-600 text-2xl text-center" 
                    placeholder="0"
                  />
                  <p className="text-[10px] text-slate-400 mt-2 font-bold">*Potongan porsi agar tidak terbuang mubazir.</p>
                </div>
              </div>

              {/* --- TAMBAHAN: KOLOM CATATAN IZIN/CUTI --- */}
              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100">
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Catatan Staf Izin / Cuti (Opsional)</label>
                <textarea 
                  rows="2"
                  value={formData.pegawai_izin_notes}
                  onChange={(e) => setFormData({...formData, pegawai_izin_notes: e.target.value})}
                  className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-rose-500 outline-none transition font-medium text-slate-700 text-sm resize-none shadow-sm" 
                  placeholder="Contoh: 1 Guru MI (Sakit), 1 Satpam (Cuti)"
                ></textarea>
                <p className="text-[10px] text-slate-400 mt-2 font-bold">Catatan ini akan dilihat oleh Pantry sebagai info porsi cadangan.</p>
              </div>
              {/* ----------------------------------------- */}

              <div className="pt-4 border-t border-slate-100">
                {isLocked ? (
                  <div className="bg-rose-50 p-4 rounded-xl border border-rose-200 text-center">
                    <span className="text-2xl mb-2 block">🔐</span>
                    <p className="text-sm font-bold text-rose-600 uppercase tracking-wide">Formulir Harian Ditutup</p>
                    <p className="text-xs text-rose-500 font-medium mt-1">Dapur Pusat sedang memproses pesanan hari ini. Hubungi Koordinator Pantry untuk membuka akses.</p>
                  </div>
                ) : (
                  <button 
                    type="submit" disabled={loading}
                    className="w-full py-4 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 text-white rounded-2xl transition font-bold text-sm shadow-lg shadow-teal-600/30"
                  >
                    {loading ? "Menyimpan Data..." : "Sinkronkan Jumlah ke Dapur Pusat"}
                  </button>
                )}
              </div>
            </form>

          </div>
        </div>

        <div className="lg:col-span-1">
          <div className="bg-slate-800 p-8 rounded-[2rem] shadow-lg border border-slate-700 relative overflow-hidden h-full">
            <div className="absolute top-0 right-0 w-32 h-32 bg-teal-500 rounded-full blur-3xl -z-10 opacity-30"></div>
            
            <h3 className="text-xl font-bold text-white mb-4 tracking-tight z-10 flex items-center gap-2">
              <span>💡</span> Info Penting
            </h3>
            
            <p className="text-slate-300 text-sm leading-relaxed mb-6 font-medium z-10 relative">
              Setiap kali Anda memperbarui angka kehadiran di sini, sistem di <strong className="text-teal-400">Dapur Pusat (Pantry)</strong> akan secara otomatis menyesuaikan Grand Total masak harian.
            </p>

            <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-700">
              <p className="text-xs text-slate-400 font-bold mb-1">Total Porsi Pegawai Saat Ini (Preview):</p>
              <div className="flex items-end gap-2">
                <span className="text-5xl font-black text-teal-400">{formData.pegawai_hadir}</span>
                <span className="text-sm font-bold text-slate-500 mb-1">Porsi</span>
              </div>
            </div>
          </div>
        </div>

      </div>
    </KepegawaianLayout>
  );
}