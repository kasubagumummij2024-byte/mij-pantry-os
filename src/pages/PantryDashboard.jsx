import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import PantryLayout from '../components/PantryLayout';

export default function PantryDashboard() {
  const [totalPortions, setTotalPortions] = useState(0);
  const [waitingOrders, setWaitingOrders] = useState(0);
  
  // State untuk Gembok Pesanan
  const [locks, setLocks] = useState({ is_daily_locked: false, is_weekly_locked: false });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
    fetchLocks();
  }, []);

  const fetchDashboardData = async () => {
    try {
      const { data } = await supabase.from('orders').select('total_netto').eq('status', 'Menunggu');
      if (data) {
        const total = data.reduce((sum, order) => sum + (order.total_netto || 0), 0);
        setTotalPortions(total);
        setWaitingOrders(data.length);
      }
    } catch (error) { console.error(error); }
  };

  const fetchLocks = async () => {
    setLoading(true);
    try {
      const { data } = await supabase.from('order_locks').select('*').eq('id', 1).single();
      if (data) setLocks(data);
    } catch (error) { console.error(error); } finally { setLoading(false); }
  };

  const toggleLock = async (type) => {
    const isDaily = type === 'daily';
    const currentStatus = isDaily ? locks.is_daily_locked : locks.is_weekly_locked;
    const newStatus = !currentStatus;
    const confirmMsg = newStatus 
      ? `KUNCI PESANAN ${isDaily ? 'HARIAN' : 'PEKANAN'}?\n\nWakasis/Kepegawaian tidak akan bisa menginput data baru sampai Anda membukanya kembali.` 
      : `Buka kembali Pesanan ${isDaily ? 'Harian' : 'Pekanan'}?`;
      
    if (!window.confirm(confirmMsg)) return;

    try {
      const updateData = isDaily 
        ? { is_daily_locked: newStatus, daily_lock_date: new Date().toLocaleDateString('en-CA') }
        : { is_weekly_locked: newStatus, weekly_lock_date: new Date().toLocaleDateString('en-CA') };

      const { error } = await supabase.from('order_locks').update(updateData).eq('id', 1);
      if (error) throw error;
      
      setLocks(prev => ({ ...prev, ...updateData }));
    } catch (error) {
      alert("Gagal mengubah status: " + error.message);
    }
  };

  return (
    <PantryLayout title="Dapur Utama (Dashboard)">
      
      <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 mb-8 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-orange-100 to-amber-100 rounded-full blur-3xl -z-10 opacity-60 transform translate-x-1/3 -translate-y-1/3"></div>
        <h3 className="text-2xl font-bold text-slate-800 mb-3 tracking-tight">Selamat Bertugas, Tim Pantry! 🍳</h3>
        <p className="text-slate-500 leading-relaxed max-w-2xl text-sm font-medium">Semua pesanan dari unit akan otomatis masuk ke sini.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        
        {/* Info Porsi Masuk */}
        <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 flex items-center gap-6">
          <div className="w-16 h-16 rounded-2xl bg-orange-50 text-orange-500 flex items-center justify-center text-3xl">🍲</div>
          <div>
            <h4 className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Total Porsi Masuk</h4>
            <span className="text-4xl font-black text-slate-800">{totalPortions}</span>
          </div>
        </div>

        {/* Panel Kendali Gembok (Fitur Baru) */}
        <div className="lg:col-span-2 bg-slate-800 p-8 rounded-[2rem] shadow-lg border border-slate-700 flex flex-col justify-center">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h4 className="text-white font-bold text-lg flex items-center gap-2"><span>🔐</span> Pusat Kendali Pesanan</h4>
              <p className="text-xs text-slate-400 mt-1">Tutup form pesanan agar tidak ada data siluman yang masuk.</p>
            </div>
            {loading && <span className="text-slate-400 text-xs">Memuat status...</span>}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Tombol Harian */}
            <div className={`p-4 rounded-2xl flex items-center justify-between border ${locks.is_daily_locked ? 'bg-rose-500/20 border-rose-500/50' : 'bg-slate-700 border-slate-600'}`}>
              <div>
                <p className="text-xs font-bold text-white mb-1">Pesanan Harian (Kepegawaian)</p>
                <p className={`text-[10px] font-extrabold uppercase tracking-widest ${locks.is_daily_locked ? 'text-rose-400' : 'text-emerald-400'}`}>
                  Status: {locks.is_daily_locked ? 'Terkunci' : 'Terbuka'}
                </p>
              </div>
              <button onClick={() => toggleLock('daily')} className={`px-4 py-2 rounded-xl text-xs font-bold shadow-md transition ${locks.is_daily_locked ? 'bg-white text-rose-600 hover:bg-slate-200' : 'bg-rose-500 text-white hover:bg-rose-600'}`}>
                {locks.is_daily_locked ? 'Buka Kunci' : 'Kunci Form'}
              </button>
            </div>

            {/* Tombol Pekanan */}
            <div className={`p-4 rounded-2xl flex items-center justify-between border ${locks.is_weekly_locked ? 'bg-rose-500/20 border-rose-500/50' : 'bg-slate-700 border-slate-600'}`}>
              <div>
                <p className="text-xs font-bold text-white mb-1">Pesanan Pekanan (Wakasis)</p>
                <p className={`text-[10px] font-extrabold uppercase tracking-widest ${locks.is_weekly_locked ? 'text-rose-400' : 'text-emerald-400'}`}>
                  Status: {locks.is_weekly_locked ? 'Terkunci' : 'Terbuka'}
                </p>
              </div>
              <button onClick={() => toggleLock('weekly')} className={`px-4 py-2 rounded-xl text-xs font-bold shadow-md transition ${locks.is_weekly_locked ? 'bg-white text-rose-600 hover:bg-slate-200' : 'bg-rose-500 text-white hover:bg-rose-600'}`}>
                {locks.is_weekly_locked ? 'Buka Kunci' : 'Kunci Form'}
              </button>
            </div>
          </div>
          
        </div>

      </div>
    </PantryLayout>
  );
}