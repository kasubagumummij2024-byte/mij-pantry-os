import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import WakasisLayout from '../components/WakasisLayout';

export default function WakasisDashboard() {
  const [totalStudents, setTotalStudents] = useState('-');
  const [orderStatus, setOrderStatus] = useState('Memeriksa...');
  const [weekRange, setWeekRange] = useState('');
  
  // State untuk rincian harian (per tanggal)
  const [dailyBreakdown, setDailyBreakdown] = useState([]);
  const [summaryTotals, setSummaryTotals] = useState({ normal: 0, bersih: 0, libur: 0 });

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase.from('profiles').select('satdik_id').eq('id', user.id).single();
      const satdikId = profile?.satdik_id;

      if (satdikId) {
        // 1. Hitung total siswa AKTIF dan IKUT KATERING
        const { count: studentCount } = await supabase
          .from('students')
          .select('*', { count: 'exact', head: true })
          .eq('satdik_id', satdikId)
          .eq('is_catering_active', true)
          .eq('academic_status', 'Aktif');

        setTotalStudents(studentCount || 0);

        // 2. Hitung rentang pekan depan (Senin s.d Sabtu)
        const today = new Date();
        const day = today.getDay();
        const diffToMonday = day === 0 ? -6 : 1 - day;
        
        const nextMonday = new Date(today);
        nextMonday.setDate(today.getDate() + diffToMonday + 7);
        
        const nextSaturday = new Date(nextMonday);
        nextSaturday.setDate(nextMonday.getDate() + 5);
        
        const formatDate = (d) => {
          let m = '' + (d.getMonth() + 1), day = '' + d.getDate(), y = d.getFullYear();
          if (m.length < 2) m = '0' + m;
          if (day.length < 2) day = '0' + day;
          return [y, m, day].join('-');
        };

        const formatIndoShort = (d) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
        setWeekRange(`${formatIndoShort(nextMonday)} s.d ${formatIndoShort(nextSaturday)}`);

        // 3. Tarik data pesanan pekan depan
        const { data: orders } = await supabase
          .from('orders')
          .select('*')
          .eq('satdik_id', satdikId)
          .gte('order_date', formatDate(nextMonday))
          .lte('order_date', formatDate(nextSaturday))
          .order('order_date', { ascending: true });

        if (orders && orders.length > 0) {
          setOrderStatus('Telah Diajukan ✅');

          // --- LOGIKA GROUPING PER TANGGAL ---
          const groupedDays = {};
          let tNormal = 0, tBersih = 0, tLibur = 0;

          orders.forEach(o => {
            const dt = o.order_date;
            if (!groupedDays[dt]) {
              groupedDays[dt] = { date: dt, normal: 0, bersih: 0, libur: 0, classes: [] };
            }
            const normal = o.total_students || o.total_netto || 0;
            const bersih = o.total_netto || 0;
            const libur = Math.max(0, normal - bersih);

            groupedDays[dt].normal += normal;
            groupedDays[dt].bersih += bersih;
            groupedDays[dt].libur += libur;
            groupedDays[dt].classes.push(o);

            tNormal += normal;
            tBersih += bersih;
            tLibur += libur;
          });

          setDailyBreakdown(Object.values(groupedDays));
          setSummaryTotals({ normal: tNormal, bersih: tBersih, libur: tLibur });
        } else {
          setOrderStatus('Belum Dibuat ⚠️');
          setDailyBreakdown([]);
        }
      }
    } catch (error) {
      console.error("Gagal memuat data dashboard:", error);
      setTotalStudents('Error');
      setOrderStatus('Error');
    }
  };

  const formatTanggalLengkap = (tgl) => {
    if (!tgl) return '';
    const dateObj = new Date(tgl + 'T00:00:00'); 
    return dateObj.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  };

  return (
    <WakasisLayout title="Beranda Unit">
      
      {/* Kotak Sambutan */}
      <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 mb-8 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-indigo-100 to-purple-100 rounded-full blur-3xl -z-10 opacity-60 transform translate-x-1/3 -translate-y-1/3"></div>
        <h3 className="text-2xl font-bold text-slate-800 mb-3 tracking-tight">Halo, Selamat Bekerja! 👋</h3>
        <p className="text-slate-500 leading-relaxed max-w-2xl text-sm font-medium">
          Ini adalah portal khusus untuk <strong>Wakil Kepala Sekolah Bidang Kesiswaan</strong>. Di sini Anda dapat memantau rincian pengajuan katering satuan pendidikan Anda untuk sepekan ke depan.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        
        {/* KARTU 1: TOTAL PESERTA */}
        <div className="bg-white p-6 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 flex flex-col justify-center gap-4 group hover:-translate-y-1 transition-transform duration-300">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-2xl group-hover:bg-indigo-600 group-hover:text-white transition-colors duration-300 shadow-inner">🎓</div>
            <div>
              <h4 className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Total Peserta Katering</h4>
              <span className="text-3xl font-black text-slate-800 tracking-tight">
                {totalStudents} <span className="text-sm font-bold text-slate-400 ml-1">Siswa Aktif</span>
              </span>
            </div>
          </div>
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
            <p className="text-[10px] font-bold text-slate-500 leading-relaxed">
              Total anak di unit Anda yang status kateringnya aktif di Master Data Siswa.
            </p>
          </div>
        </div>

        {/* KARTU 2: RINGKASAN PEKAN DEPAN */}
        <div className="lg:col-span-2 bg-white p-6 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 group hover:-translate-y-1 transition-transform duration-300 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-2xl group-hover:bg-emerald-600 group-hover:text-white transition-colors duration-300 shadow-inner">📝</div>
              <div>
                <h4 className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Status Pengajuan Pekan Depan</h4>
                <span className={`text-xl font-bold tracking-tight ${orderStatus.includes('Telah') ? 'text-emerald-600' : 'text-amber-500'}`}>
                  {orderStatus}
                </span>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Periode Tanggal</p>
              <p className="text-sm font-black text-slate-700 bg-slate-50 px-3 py-1 rounded-lg border border-slate-200">{weekRange || 'Memuat...'}</p>
            </div>
          </div>

          {orderStatus.includes('Telah') ? (
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 text-center">
                <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Total Porsi (Normal)</p>
                <p className="text-xl font-black text-slate-700">{summaryTotals.normal}</p>
              </div>
              <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-100 text-center">
                <p className="text-[10px] font-extrabold text-emerald-600 uppercase tracking-widest mb-1">Masuk (Porsi Bersih)</p>
                <p className="text-xl font-black text-emerald-700">{summaryTotals.bersih}</p>
              </div>
              <div className="bg-rose-50 p-4 rounded-2xl border border-rose-100 text-center">
                <p className="text-[10px] font-extrabold text-rose-500 uppercase tracking-widest mb-1">Tidak Makan (Libur)</p>
                <p className="text-xl font-black text-rose-600">{summaryTotals.libur}</p>
              </div>
            </div>
          ) : (
            <div className="bg-amber-50 border border-amber-100 p-4 rounded-2xl text-center flex-1 flex flex-col justify-center">
              <p className="text-amber-800 font-bold text-sm">Anda belum mengajukan data katering untuk pekan depan.</p>
              <p className="text-amber-600 font-medium text-xs mt-1">Silakan buka menu "Pesanan Pekanan" untuk mulai mengisi data.</p>
            </div>
          )}
        </div>

      </div>

      {/* --- SEKSI BARU: RINCIAN HARIAN PEKAN DEPAN --- */}
      {orderStatus.includes('Telah') && dailyBreakdown.length > 0 && (
        <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 animate-fade-in">
          <div className="border-b border-slate-100 pb-4 mb-6">
            <h3 className="text-xl font-bold text-slate-800 tracking-tight">Rincian Pengajuan Berdasarkan Tanggal</h3>
            <p className="text-xs text-slate-500 font-medium mt-1">Breakdown jumlah porsi makan siswa setiap hari kerja di pekan depan.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {dailyBreakdown.map((dayItem, idx) => (
              <div key={idx} className="bg-slate-50 p-6 rounded-2xl border border-slate-200/70 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-xs font-black text-indigo-600 bg-indigo-50 px-3 py-1 rounded-lg border border-indigo-100 uppercase tracking-wider">
                      {formatTanggalLengkap(dayItem.date).split(',')[0]}
                    </span>
                    <span className="text-xs font-bold text-slate-400">
                      {formatTanggalLengkap(dayItem.date).split(',')[1]}
                    </span>
                  </div>

                  <div className="space-y-2 mt-4">
                    <div className="flex justify-between text-xs font-bold text-slate-600 bg-white p-2.5 rounded-xl border border-slate-100">
                      <span>Total Normal:</span>
                      <span className="text-slate-800 font-black">{dayItem.normal} Siswa</span>
                    </div>
                    <div className="flex justify-between text-xs font-bold text-emerald-700 bg-emerald-50/60 p-2.5 rounded-xl border border-emerald-100">
                      <span>Porsi Bersih Masuk:</span>
                      <span className="font-black">{dayItem.bersih} Porsi</span>
                    </div>
                    {dayItem.libur > 0 && (
                      <div className="flex justify-between text-xs font-bold text-rose-600 bg-rose-50/60 p-2.5 rounded-xl border border-rose-100">
                        <span>Anak Libur / Absen:</span>
                        <span className="font-black">{dayItem.libur} Anak</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200/60 text-right">
                  <span className="text-[10px] font-bold text-slate-400">
                    {dayItem.classes.length} Kelas Terdaftar
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

    </WakasisLayout>
  );
}