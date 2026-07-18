import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import WakasisLayout from '../components/WakasisLayout';

export default function WakasisDashboard() {
  const [totalStudents, setTotalStudents] = useState('-');
  const [orderStatus, setOrderStatus] = useState('Memeriksa...');

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      // 1. Ambil sesi user saat ini
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // 2. Cek user ini adalah Wakasis dari Satdik mana
      const { data: profile } = await supabase
        .from('profiles')
        .select('satdik_id')
        .eq('id', user.id)
        .single();
        
      const satdikId = profile?.satdik_id;

      if (satdikId) {
        // --- LOGIKA 1: Hitung total siswa AKTIF dan IKUT KATERING ---
        const { count: studentCount, error: studentError } = await supabase
          .from('students')
          .select('*', { count: 'exact', head: true })
          .eq('satdik_id', satdikId)
          .eq('is_catering_active', true)
          .eq('academic_status', 'Aktif');

        if (!studentError) {
          setTotalStudents(studentCount || 0);
        }

        // --- LOGIKA 2: Cek status pesanan pekan ini (Menarik tanggal Senin terdekat) ---
        // Cari Senin depan
        const today = new Date();
        const day = today.getDay();
        const diffToMonday = day === 0 ? -6 : 1 - day;
        const currentMonday = new Date(today);
        currentMonday.setDate(today.getDate() + diffToMonday);
        
        const nextMonday = new Date(currentMonday);
        nextMonday.setDate(currentMonday.getDate() + 7);
        
        // Format tanggal ke YYYY-MM-DD
        let month = '' + (nextMonday.getMonth() + 1);
        let dateDay = '' + nextMonday.getDate();
        const year = nextMonday.getFullYear();
        if (month.length < 2) month = '0' + month;
        if (dateDay.length < 2) dateDay = '0' + dateDay;
        const nextMondayStr = [year, month, dateDay].join('-');

        // Cek apakah sudah ada pesanan (order_date >= senin depan)
        const { count: orderCount, error: orderError } = await supabase
          .from('orders')
          .select('*', { count: 'exact', head: true })
          .eq('satdik_id', satdikId)
          .gte('order_date', nextMondayStr);

        if (!orderError) {
          if (orderCount > 0) {
            setOrderStatus('Telah Diajukan ✅');
          } else {
            setOrderStatus('Belum Dibuat ⚠️');
          }
        }
      }
    } catch (error) {
      console.error("Gagal memuat data dashboard:", error);
      setTotalStudents('Error');
      setOrderStatus('Error');
    }
  };

  return (
    <WakasisLayout title="Beranda Unit">
      
      {/* Kotak Sambutan Premium */}
      <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 mb-8 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-indigo-100 to-purple-100 rounded-full blur-3xl -z-10 opacity-60 transform translate-x-1/3 -translate-y-1/3"></div>
        
        <h3 className="text-2xl font-bold text-slate-800 mb-3 tracking-tight">Halo, Selamat Bekerja! 👋</h3>
        <p className="text-slate-500 leading-relaxed max-w-2xl text-sm font-medium">
          Ini adalah portal khusus untuk <strong>Wakil Kepala Sekolah Bidang Kesiswaan</strong>. Di sini Anda dapat mengirimkan laporan jumlah siswa yang akan makan, serta jadwal libur/kegiatan khusus (seperti puasa sunnah) untuk pekan depan.
        </p>
      </div>

      {/* Kartu Informasi */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        <div className="bg-white p-6 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 flex items-center gap-6 group hover:-translate-y-1 transition-transform duration-300">
          <div className="w-16 h-16 rounded-[1.25rem] bg-indigo-50 text-indigo-600 flex items-center justify-center text-2xl group-hover:bg-indigo-600 group-hover:text-white transition-colors duration-300 shadow-inner">📝</div>
          <div>
            <h4 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1">Pesanan Pekan Depan</h4>
            <span className={`text-xl font-bold tracking-tight ${orderStatus.includes('Telah') ? 'text-emerald-600' : 'text-slate-800'}`}>
              {orderStatus}
            </span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 flex items-center gap-6 group hover:-translate-y-1 transition-transform duration-300">
          <div className="w-16 h-16 rounded-[1.25rem] bg-emerald-50 text-emerald-600 flex items-center justify-center text-2xl group-hover:bg-emerald-600 group-hover:text-white transition-colors duration-300 shadow-inner">🎓</div>
          <div>
            <h4 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1">Total Peserta Katering</h4>
            <span className="text-3xl font-black text-slate-800 tracking-tight">
              {totalStudents} <span className="text-base font-bold text-slate-400 ml-1">Anak</span>
            </span>
          </div>
        </div>

      </div>

    </WakasisLayout>
  );
}