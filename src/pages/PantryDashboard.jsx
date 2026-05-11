import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import PantryLayout from '../components/PantryLayout';

export default function PantryDashboard() {
  const [totalMasuk, setTotalMasuk] = useState(0);
  const [isDailyLocked, setIsDailyLocked] = useState(false);
  const [isWeeklyLocked, setIsWeeklyLocked] = useState(false);
  const [loading, setLoading] = useState(true);

  // Ambil tanggal hari ini (YYYY-MM-DD)
  const today = new Date().toLocaleDateString('en-CA');

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      // 1. Ambil Total Siswa Hari ini
      const { data: ordersData } = await supabase.from('orders').select('total_netto').eq('order_date', today);
      const totalSiswa = (ordersData || []).reduce((sum, order) => sum + (order.total_netto || 0), 0);

      // 2. Ambil Total Pegawai & Tamu Hari ini
      const { data: extrasData } = await supabase.from('daily_extras').select('*').eq('record_date', today).maybeSingle();
      const totalEkstra = extrasData ? (extrasData.pegawai_hadir + extrasData.tamu + extrasData.pekerja_lepas) : 0;

      setTotalMasuk(totalSiswa + totalEkstra);

      // 3. Ambil Status Gembok
      const { data: lockData } = await supabase.from('order_locks').select('*').limit(1).maybeSingle();
      if (lockData) {
        setIsDailyLocked(lockData.is_daily_locked || false);
        setIsWeeklyLocked(lockData.is_weekly_locked || false);
      }
    } catch (error) {
      console.error("Error fetching dashboard:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleLock = async (type) => {
    try {
      const fieldToUpdate = type === 'daily' ? { is_daily_locked: !isDailyLocked, daily_lock_date: today } : { is_weekly_locked: !isWeeklyLocked };
      
      // Update gembok (Asumsi baris pertama sudah ada, jika belum kita insert)
      const { data: existing } = await supabase.from('order_locks').select('id').limit(1).maybeSingle();
      
      if (existing) {
        await supabase.from('order_locks').update(fieldToUpdate).eq('id', existing.id);
      } else {
        await supabase.from('order_locks').insert([{ ...fieldToUpdate, record_date: today }]);
      }
      
      fetchDashboardData(); // Refresh UI
    } catch (error) {
      alert("Gagal mengubah status gembok: " + error.message);
    }
  };

  return (
    <PantryLayout title="Dapur Utama (Dashboard)">
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-slate-800">Selamat Bertugas, Tim Pantry! 🍳</h2>
        <p className="text-slate-500 text-sm">Semua pesanan dari unit akan otomatis masuk ke sini.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 flex items-center gap-6">
          <div className="w-16 h-16 bg-orange-100 text-orange-600 flex items-center justify-center rounded-2xl text-2xl">🍲</div>
          <div>
            <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Total Porsi Masuk Hari Ini</p>
            <p className="text-4xl font-black text-slate-800">{loading ? '...' : totalMasuk}</p>
          </div>
        </div>
        
        {/* PUSAT KENDALI GEMBOK */}
        <div className="md:col-span-2 bg-slate-900 p-8 rounded-[2rem] shadow-lg relative overflow-hidden">
          <h3 className="text-white font-bold text-lg mb-2 flex items-center gap-2">🔐 Pusat Kendali Pesanan</h3>
          <p className="text-slate-400 text-xs mb-6">Tutup form pesanan agar tidak ada data siluman yang masuk saat proses masak.</p>
          
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1 bg-white/10 p-4 rounded-2xl flex justify-between items-center border border-white/10">
              <div>
                <p className="text-white font-bold text-sm">Pesanan Harian (Kepegawaian)</p>
                <p className={`text-[10px] font-black tracking-widest uppercase mt-1 ${isDailyLocked ? 'text-rose-400' : 'text-emerald-400'}`}>
                  STATUS: {isDailyLocked ? 'DITUTUP' : 'TERBUKA'}
                </p>
              </div>
              <button onClick={() => handleToggleLock('daily')} className={`px-4 py-2 rounded-xl font-bold text-xs transition ${isDailyLocked ? 'bg-slate-700 text-white' : 'bg-rose-500 text-white hover:bg-rose-600'}`}>
                {isDailyLocked ? 'Buka Form' : 'Kunci Form'}
              </button>
            </div>

            <div className="flex-1 bg-white/10 p-4 rounded-2xl flex justify-between items-center border border-white/10">
              <div>
                <p className="text-white font-bold text-sm">Pesanan Pekanan (Wakasis)</p>
                <p className={`text-[10px] font-black tracking-widest uppercase mt-1 ${isWeeklyLocked ? 'text-rose-400' : 'text-emerald-400'}`}>
                  STATUS: {isWeeklyLocked ? 'DITUTUP' : 'TERBUKA'}
                </p>
              </div>
              <button onClick={() => handleToggleLock('weekly')} className={`px-4 py-2 rounded-xl font-bold text-xs transition ${isWeeklyLocked ? 'bg-slate-700 text-white' : 'bg-rose-500 text-white hover:bg-rose-600'}`}>
                {isWeeklyLocked ? 'Buka Form' : 'Kunci Form'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </PantryLayout>
  );
}