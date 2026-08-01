import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import PantryLayout from '../components/PantryLayout';

export default function PantryDashboard() {
  const [totalMasuk, setTotalMasuk] = useState(0);
  const [isDailyLocked, setIsDailyLocked] = useState(false);
  const [isWeeklyLocked, setIsWeeklyLocked] = useState(false);
  const [loading, setLoading] = useState(true);

  // State untuk Antrean Pekan Depan (Diubah strukturnya menjadi Grouping per Tanggal)
  const [upcomingQueue, setUpcomingQueue] = useState([]);
  const [modalData, setModalData] = useState({ isOpen: false, title: '', classes: [] });

  const today = new Date().toLocaleDateString('en-CA');

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      // 1. Total Masuk HARI INI
      const { data: ordersData } = await supabase.from('orders').select('total_netto').eq('order_date', today);
      const totalSiswa = (ordersData || []).reduce((sum, order) => sum + (order.total_netto || 0), 0);

      const { data: extrasData } = await supabase.from('daily_extras').select('*').eq('record_date', today).maybeSingle();
      const totalEkstra = extrasData ? (extrasData.pegawai_hadir + extrasData.tamu + extrasData.pekerja_lepas) : 0;

      setTotalMasuk(totalSiswa + totalEkstra);

      // 2. Status Gembok
      const { data: lockData } = await supabase.from('order_locks').select('*').limit(1).maybeSingle();
      if (lockData) {
        setIsDailyLocked(lockData.is_daily_locked || false);
        setIsWeeklyLocked(lockData.is_weekly_locked || false);
      }

      // 3. Tarik Antrean PEKAN DEPAN
      const todayDate = new Date();
      const diffToMonday = todayDate.getDay() === 0 ? -6 : 1 - todayDate.getDay();
      
      const nextMonday = new Date(todayDate);
      nextMonday.setDate(todayDate.getDate() + diffToMonday + 7);
      
      const nextSaturday = new Date(nextMonday);
      nextSaturday.setDate(nextMonday.getDate() + 5);
      
      const formatDate = (d) => {
        let m = '' + (d.getMonth() + 1), day = '' + d.getDate(), y = d.getFullYear();
        if (m.length < 2) m = '0' + m;
        if (day.length < 2) day = '0' + day;
        return [y, m, day].join('-');
      };

      const { data: futureOrders } = await supabase
        .from('orders')
        .select('*')
        .gte('order_date', formatDate(nextMonday))
        .lte('order_date', formatDate(nextSaturday))
        .order('order_date', { ascending: true })
        .order('satdik_id', { ascending: true });

      if (futureOrders) {
        // --- LOGIKA BARU: Grouping Utama per Tanggal, lalu per Satdik ---
        const groupedByDate = {};
        
        futureOrders.forEach(o => {
          const d = o.order_date;
          const s = o.satdik_id;
          const netto = o.total_netto || 0;
          
          // PERBAIKAN: Gunakan .includes agar kebal terhadap spasi ekstra dari database
          const serveType = (o.serve_type || '').toLowerCase();
          const isBox = serveType.includes('box') || serveType.includes('kotak');

          // Jika tanggal belum ada, buat wadahnya
          if (!groupedByDate[d]) {
            groupedByDate[d] = {
              date: d,
              totalBoxDay: 0,
              totalPrasmananDay: 0,
              satdiks: {}
            };
          }

          // Jika satdik di dalam tanggal tersebut belum ada, buat wadahnya
          if (!groupedByDate[d].satdiks[s]) {
            groupedByDate[d].satdiks[s] = {
              satdik_id: s,
              box: 0,
              prasmanan: 0,
              classes: []
            };
          }

          // Kalkulasi Porsi
          if (isBox) {
            groupedByDate[d].totalBoxDay += netto;
            groupedByDate[d].satdiks[s].box += netto;
          } else {
            groupedByDate[d].totalPrasmananDay += netto;
            groupedByDate[d].satdiks[s].prasmanan += netto;
          }
          
          // Simpan data asli untuk Modal
          groupedByDate[d].satdiks[s].classes.push(o);
        });

        // Convert Object menjadi Array yang diurutkan berdasar tanggal
        const resultQueue = Object.values(groupedByDate).sort((a, b) => new Date(a.date) - new Date(b.date));
        setUpcomingQueue(resultQueue);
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
      const { data: existing } = await supabase.from('order_locks').select('id').limit(1).maybeSingle();
      
      if (existing) {
        await supabase.from('order_locks').update(fieldToUpdate).eq('id', existing.id);
      } else {
        await supabase.from('order_locks').insert([{ ...fieldToUpdate, record_date: today }]);
      }
      fetchDashboardData(); 
    } catch (error) {
      alert("Gagal mengubah status gembok: " + error.message);
    }
  };

  const formatTanggalIndo = (tgl) => {
    if (!tgl) return '';
    const dateObj = new Date(tgl + 'T00:00:00'); 
    return dateObj.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  };

  const openDetailModal = (dateStr, satdikItem) => {
    setModalData({
      isOpen: true,
      title: `${satdikItem.satdik_id} (${formatTanggalIndo(dateStr)})`,
      classes: satdikItem.classes
    });
  };

  return (
    <PantryLayout title="Dapur Utama (Dashboard)">
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-slate-800">Selamat Bertugas, Tim Pantry! 🍳</h2>
        <p className="text-slate-500 text-sm">Semua ringkasan pesanan dari unit akan otomatis masuk ke sini.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        {/* KOTAK HARI INI */}
        <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 flex items-center gap-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-orange-50 rounded-full blur-2xl -z-10 transform translate-x-1/3 -translate-y-1/3"></div>
          <div className="w-16 h-16 bg-orange-100 text-orange-600 flex items-center justify-center rounded-2xl text-2xl shadow-inner">🍲</div>
          <div>
            <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Total Eksekusi Hari Ini</p>
            <p className="text-4xl font-black text-slate-800 tracking-tight">{loading ? '...' : totalMasuk}</p>
          </div>
        </div>
        
        {/* PUSAT KENDALI GEMBOK */}
        <div className="md:col-span-2 bg-slate-900 p-8 rounded-[2rem] shadow-lg relative overflow-hidden">
          <div className="absolute top-0 right-0 w-48 h-48 bg-white/5 rounded-full blur-3xl transform translate-x-1/4 -translate-y-1/4"></div>
          <h3 className="text-white font-bold text-lg mb-2 flex items-center gap-2">🔐 Pusat Kendali Pesanan</h3>
          <p className="text-slate-400 text-xs mb-6">Tutup form pesanan agar tidak ada perubahan data siluman saat jadwal rekapitulasi.</p>
          
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1 bg-white/10 p-4 rounded-2xl flex justify-between items-center border border-white/10 backdrop-blur-sm">
              <div>
                <p className="text-white font-bold text-sm">Harian (Kepegawaian)</p>
                <p className={`text-[10px] font-black tracking-widest uppercase mt-1 ${isDailyLocked ? 'text-rose-400' : 'text-emerald-400'}`}>
                  STATUS: {isDailyLocked ? 'DITUTUP' : 'TERBUKA'}
                </p>
              </div>
              <button onClick={() => handleToggleLock('daily')} className={`px-4 py-2 rounded-xl font-bold text-xs transition shadow-sm ${isDailyLocked ? 'bg-slate-700 hover:bg-slate-600 text-white' : 'bg-rose-500 text-white hover:bg-rose-600 shadow-rose-500/30 active:scale-95'}`}>
                {isDailyLocked ? 'Buka Form' : 'Kunci Form'}
              </button>
            </div>

            <div className="flex-1 bg-white/10 p-4 rounded-2xl flex justify-between items-center border border-white/10 backdrop-blur-sm">
              <div>
                <p className="text-white font-bold text-sm">Pekanan (Wakasis)</p>
                <p className={`text-[10px] font-black tracking-widest uppercase mt-1 ${isWeeklyLocked ? 'text-rose-400' : 'text-emerald-400'}`}>
                  STATUS: {isWeeklyLocked ? 'DITUTUP' : 'TERBUKA'}
                </p>
              </div>
              <button onClick={() => handleToggleLock('weekly')} className={`px-4 py-2 rounded-xl font-bold text-xs transition shadow-sm ${isWeeklyLocked ? 'bg-slate-700 hover:bg-slate-600 text-white' : 'bg-rose-500 text-white hover:bg-rose-600 shadow-rose-500/30 active:scale-95'}`}>
                {isWeeklyLocked ? 'Buka Form' : 'Kunci Form'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* --- SEKSI BARU: ANTREAN PEKAN DEPAN (GROUP BY DATE) --- */}
      <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 animate-fade-in mt-8">
        <div className="flex justify-between items-center mb-8 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-xl font-bold text-slate-800 tracking-tight">Kalkulasi Produksi Harian (Pekan Depan)</h3>
            <p className="text-xs text-slate-500 font-medium mt-1">Rincian beban kerja dapur per hari dari seluruh unit untuk persiapan belanja bahan.</p>
          </div>
          <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center text-xl shadow-inner">📅</div>
        </div>

        <div className="space-y-8">
          {loading ? (
            <p className="text-center text-slate-400 text-sm font-medium py-8">Memindai kalender pekan depan...</p>
          ) : upcomingQueue.length === 0 ? (
            <div className="bg-slate-50 border border-slate-100 rounded-3xl p-12 text-center">
              <span className="text-5xl">🌱</span>
              <p className="text-slate-500 text-sm font-bold mt-4">Belum ada pesanan yang masuk untuk pekan depan.</p>
            </div>
          ) : (
            upcomingQueue.map((dayData, idx) => {
              const fullDateStr = formatTanggalIndo(dayData.date);
              const dayName = fullDateStr.split(',')[0];
              const dateOnly = fullDateStr.split(',')[1]?.trim();

              return (
                <div key={idx} className="bg-slate-50 rounded-[2rem] border border-slate-100 overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                  
                  {/* Header Tanggal */}
                  <div className="bg-white px-6 py-5 border-b border-slate-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-indigo-600 text-white rounded-2xl flex items-center justify-center font-black text-xl shadow-md shadow-indigo-600/30">
                        {new Date(dayData.date).getDate()}
                      </div>
                      <div>
                        <h4 className="text-base font-black text-slate-800 uppercase tracking-wide">{dayName}</h4>
                        <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">{dateOnly}</p>
                      </div>
                    </div>
                    
                    {/* Total Harian */}
                    <div className="flex gap-3 w-full md:w-auto">
                      <div className="flex-1 md:flex-none bg-amber-50 border border-amber-100 px-5 py-2.5 rounded-xl flex items-center gap-3 shadow-sm">
                        <span className="text-2xl">📦</span>
                        <div>
                          <p className="text-[9px] font-extrabold text-amber-500 uppercase tracking-widest">Total Box</p>
                          <p className="text-xl font-black text-amber-700 leading-none">{dayData.totalBoxDay}</p>
                        </div>
                      </div>
                      <div className="flex-1 md:flex-none bg-rose-50 border border-rose-100 px-5 py-2.5 rounded-xl flex items-center gap-3 shadow-sm">
                        <span className="text-2xl">🍲</span>
                        <div>
                          <p className="text-[9px] font-extrabold text-rose-500 uppercase tracking-widest">Total Prasmanan</p>
                          <p className="text-xl font-black text-rose-700 leading-none">{dayData.totalPrasmananDay}</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Rincian Satdik Harian */}
                  <div className="p-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {Object.values(dayData.satdiks).map((satdik, sIdx) => (
                        <div key={sIdx} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between group hover:border-indigo-400 transition-colors">
                          <div className="mb-4">
                            <h5 className="font-black text-slate-700 text-sm uppercase tracking-wide">{satdik.satdik_id}</h5>
                            <p className="text-[10px] font-bold text-slate-400 mt-0.5">{satdik.classes.length} Kelas Mengajukan</p>
                          </div>
                          
                          <div className="flex justify-between items-end mt-auto pt-3 border-t border-slate-100">
                            <div className="flex gap-2">
                              {satdik.box > 0 && <span className="text-[10px] font-bold bg-amber-50 text-amber-700 px-2.5 py-1 rounded-lg border border-amber-100 shadow-sm">B: {satdik.box}</span>}
                              {satdik.prasmanan > 0 && <span className="text-[10px] font-bold bg-rose-50 text-rose-700 px-2.5 py-1 rounded-lg border border-rose-100 shadow-sm">P: {satdik.prasmanan}</span>}
                            </div>
                            <button 
                              onClick={() => openDetailModal(dayData.date, satdik)}
                              className="w-8 h-8 flex items-center justify-center bg-slate-50 hover:bg-indigo-50 text-slate-400 hover:text-indigo-600 rounded-lg transition-colors border border-slate-100"
                              title="Lihat Detail Kelas"
                            >
                              👁️
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* --- MODAL DETAIL KELAS --- */}
      {modalData.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white rounded-[2rem] w-full max-w-2xl overflow-hidden shadow-2xl border border-white/20 flex flex-col max-h-[85vh]">
            <div className="p-6 md:p-8 border-b border-slate-100 flex justify-between items-center shrink-0">
              <div>
                <h3 className="text-xl font-black text-slate-800 tracking-tight">Rincian Kelas</h3>
                <p className="text-xs font-bold text-indigo-600 mt-1 uppercase tracking-wider">{modalData.title}</p>
              </div>
              <button onClick={() => setModalData({ isOpen: false, title: '', classes: [] })} className="w-10 h-10 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-full flex items-center justify-center font-bold transition">✕</button>
            </div>

            <div className="p-6 md:p-8 overflow-y-auto flex-1 bg-slate-50/50">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {modalData.classes.map((cls) => {
                  const isBox = cls.serve_type?.toLowerCase() === 'box' || cls.serve_type?.toLowerCase() === 'kotak';
                  const netto = cls.total_netto || 0;
                  const libur = Math.max(0, (cls.total_students || 0) - netto);

                  return (
                    <div key={cls.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm relative">
                      <div className="flex justify-between items-start mb-3">
                        <p className="font-black text-slate-800 text-lg">{cls.class_name || 'Umum'}</p>
                        <span className={`px-2 py-1 text-[9px] font-black tracking-widest rounded-lg border ${isBox ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-rose-50 text-rose-600 border-rose-200'}`}>
                          {isBox ? '📦 BOX' : '🍲 PRASMANAN'}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-500 mb-2">Porsi Bersih: <span className="text-xl font-black text-indigo-600 ml-1">{netto}</span></p>
                      
                      {libur > 0 && <p className="text-xs font-bold text-rose-600 bg-rose-50 px-2.5 py-1 rounded-lg inline-block mb-2 border border-rose-100">🚫 Anak Libur: {libur}</p>}
                      
                      {cls.special_request && cls.special_request !== 'Menu Standar' && (
                        <p className="text-xs font-medium text-amber-800 bg-amber-50 p-2.5 rounded-lg border border-amber-200 mt-2 leading-relaxed">
                          <span className="font-bold">⚠️ Catatan:</span> {cls.special_request}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-6 bg-white border-t border-slate-100 shrink-0">
              <button onClick={() => setModalData({ isOpen: false, title: '', classes: [] })} className="w-full py-3.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-sm shadow-md transition">Tutup Detail</button>
            </div>
          </div>
        </div>
      )}

    </PantryLayout>
  );
}
