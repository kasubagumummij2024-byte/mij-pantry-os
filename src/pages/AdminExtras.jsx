import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import AdminLayout from '../components/AdminLayout';

export default function AdminExtras() {
  const [recordDate, setRecordDate] = useState('');
  const [isLocked, setIsLocked] = useState(false); // STATE BARU: Untuk menyimpan status gembok
  const [formData, setFormData] = useState({
    tamu: 0,
    pekerja_lepas: 0,
    snack_request: ''
  });
  const [loading, setLoading] = useState(false);

  // Jika tanggal berubah, cek apakah sudah ada data di database dan cek status gembok
  useEffect(() => {
    if (recordDate) {
      fetchExistingData();
      checkLockStatus(); // Cek gembok tiap kali ganti tanggal
    } else {
      setIsLocked(false);
    }
  }, [recordDate]);

  // FUNGSI BARU: Mengecek status gembok harian dari Dapur Pusat
  const checkLockStatus = async () => {
    const { data } = await supabase.from('order_locks').select('is_daily_locked').limit(1).maybeSingle();
    if (data) setIsLocked(data.is_daily_locked);
  };

  const fetchExistingData = async () => {
    const { data } = await supabase
      .from('daily_extras')
      .select('*')
      .eq('record_date', recordDate)
      .single();
      
    if (data) {
      setFormData({
        tamu: data.tamu || 0,
        pekerja_lepas: data.pekerja_lepas || 0,
        snack_request: data.snack_request || ''
      });
    } else {
      setFormData({ tamu: 0, pekerja_lepas: 0, snack_request: '' });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!recordDate) return alert("Pilih tanggal terlebih dahulu!");
    
    setLoading(true);
    try {
      // --- 🚨 SATPAM PENJAGA PINTU TERAKHIR (REAL-TIME CHECK) ---
      const { data: lockCheck } = await supabase.from('order_locks').select('is_daily_locked').limit(1).maybeSingle();
      if (lockCheck && lockCheck.is_daily_locked) {
        setIsLocked(true); // Langsung ubah tampilan UI jadi tergembok
        setLoading(false);
        return alert("⛔ MAAF! Dapur Pusat baru saja menutup form harian. Data Tamu & Pekerja gagal disimpan.");
      }
      // ----------------------------------------------------------

      const { error } = await supabase
        .from('daily_extras')
        .upsert({ 
          record_date: recordDate, 
          tamu: formData.tamu,
          pekerja_lepas: formData.pekerja_lepas,
          snack_request: formData.snack_request
        }, { onConflict: 'record_date' });

      if (error) throw error;
      
      alert(`Berhasil! Data Tamu & Request Rapat untuk tanggal ${recordDate} telah dikirim ke Dapur.`);
      
      setRecordDate(''); 
      setFormData({ tamu: 0, pekerja_lepas: 0, snack_request: '' }); 

    } catch (error) {
      alert("Gagal menyimpan: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminLayout title="Data Tamu & Acara">
      <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 max-w-3xl">
        
        <div className="mb-8 border-b border-slate-100 pb-6">
          <h3 className="text-xl font-bold text-slate-800 tracking-tight">Formulir Kebutuhan Ekstra Dapur</h3>
          <p className="text-sm text-slate-500 font-medium mt-1">Input jumlah tamu, pekerja, dan request konsumsi rapat pimpinan di sini.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Pilih Tanggal Acara / Kehadiran</label>
            <input 
              type="date" required 
              value={recordDate}
              onChange={(e) => setRecordDate(e.target.value)}
              className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none transition font-bold text-slate-700 text-sm" 
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Jumlah Tamu / VIP (Porsi Makan)</label>
              <input 
                type="number" min="0" 
                value={formData.tamu || ''}
                onChange={(e) => setFormData({...formData, tamu: parseInt(e.target.value) || 0})}
                className="w-full px-5 py-4 bg-blue-50/50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none transition font-bold text-blue-700 text-lg" 
                placeholder="0"
              />
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Pekerja Lepas / Tukang (Porsi Makan)</label>
              <input 
                type="number" min="0" 
                value={formData.pekerja_lepas || ''}
                onChange={(e) => setFormData({...formData, pekerja_lepas: parseInt(e.target.value) || 0})}
                className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none transition font-bold text-slate-700 text-lg" 
                placeholder="0"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Request Kopi, Teh, & Snack Rapat</label>
            <textarea 
              rows="4"
              value={formData.snack_request}
              onChange={(e) => setFormData({...formData, snack_request: e.target.value})}
              className="w-full px-5 py-4 bg-amber-50/50 border-none rounded-2xl focus:ring-2 focus:ring-amber-500 outline-none transition font-medium text-amber-800 text-sm resize-none" 
              placeholder="Contoh: Rapat Yayasan Jam 10.00. Siapkan 5 Kopi Hitam, 5 Teh Manis, dan Snack Box isi lemper & pastel. Atau: Snack random bebas dari Dapur."
            ></textarea>
          </div>

          {/* --- TOMBOL & VISUAL GEMBOK --- */}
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
                className="w-full py-4 bg-slate-800 hover:bg-slate-700 disabled:bg-slate-300 text-white rounded-2xl transition font-bold text-sm shadow-md"
              >
                {loading ? "Menyimpan Data..." : "Kirim Instruksi ke Dapur Pusat"}
              </button>
            )}
          </div>
          {/* ------------------------------ */}
          
        </form>

      </div>
    </AdminLayout>
  );
}