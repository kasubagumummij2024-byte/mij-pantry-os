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
  
  // --- STATE BARU UNTUK RADAR PARTISIPASI ---
  const [masterClasses, setMasterClasses] = useState({});
  const [studentModal, setStudentModal] = useState({ isOpen: false, classData: null });

  const today = new Date().toLocaleDateString('en-CA');

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      // 1. Total Masuk & Partisipasi HARI INI
      const { data: ordersData } = await supabase.from('orders').select('*').eq('order_date', today);
      const totalSiswa = (ordersData || []).reduce((sum, order) => sum + (order.total_netto || 0), 0);

      // 4. Tarik Master Data Siswa (Patokan Induk Dapur)
      const { data: studentsData } = await supabase
        .from('students')
        .select('*')
        .eq('academic_status', 'Aktif'); // Hanya ambil siswa yang masih aktif sekolah

      const masterGroup = {};
      
      // Kelompokkan siswa berdasarkan Satdik lalu Kelas
      (studentsData || []).forEach(student => {
        const satdik = student.satdik_id || 'Tanpa Unit';
        const className = student.class_name || 'Umum';

        if (!masterGroup[satdik]) masterGroup[satdik] = {};
        if (!masterGroup[satdik][className]) {
          masterGroup[satdik][className] = {
            satdik_id: satdik,
            class_name: className,
            total_students: 0,
            active_catering: 0,
            student_list: [] // Wadah untuk menyimpan data asli tiap siswa
          };
        }

        // Kalkulasi jumlah
        masterGroup[satdik][className].total_students += 1;
        if (student.is_catering_active) {
          masterGroup[satdik][className].active_catering += 1;
        }
        
        // Masukkan data siswa ke dalam kelasnya
        masterGroup[satdik][className].student_list.push(student);
      });

      // Ubah format object menjadi array agar bisa di-map di layar, dan urutkan nama kelas sesuai abjad
      const finalMasterClasses = {};
      Object.keys(masterGroup).forEach(satdik => {
        finalMasterClasses[satdik] = Object.values(masterGroup[satdik]).sort((a, b) => a.class_name.localeCompare(b.class_name));
      });

      setMasterClasses(finalMasterClasses);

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

      {/* --- DATABASE INDUK SISWA AKTIF (MASTER DATA) --- */}
      <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 mb-8 animate-fade-in">
        <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-xl font-bold text-slate-800 tracking-tight flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
              Database Partisipan Katering (Master Data)
              
              {/* Grand Total Keseluruhan Satdik */}
              {Object.keys(masterClasses).length > 0 && (
                <span className="w-fit bg-indigo-50 text-indigo-700 text-xs font-black px-3 py-1.5 rounded-lg border border-indigo-200 shadow-sm flex items-center gap-2">
                  <span>📊</span> Grand Total: {
                    Object.values(masterClasses).reduce((total, classesArr) => {
                      return total + classesArr.reduce((sum, cls) => sum + (cls.active_catering || 0), 0);
                    }, 0)
                  } Siswa Aktif
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500 font-medium mt-2">Patokan jumlah keseluruhan siswa terdaftar dari setiap unit untuk referensi audit pesanan harian.</p>
          </div>
          <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-purple-600 text-white rounded-xl flex items-center justify-center text-xl shadow-md shrink-0">
            🗃️
          </div>
        </div>

        {Object.keys(masterClasses).length === 0 ? (
          <div className="text-center py-12 bg-slate-50 rounded-3xl border border-slate-100">
            <span className="text-4xl mb-3 block">📭</span>
            <p className="text-slate-500 text-sm font-bold">Data Induk Siswa belum tersedia di database.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Object.entries(masterClasses).map(([satdik, classes], index) => {
              // Palet warna
              const themeColors = [
                { bg: 'bg-blue-50', border: 'border-blue-200', text: 'text-blue-700', btnHover: 'hover:bg-blue-500 hover:border-blue-500 hover:text-white', icon: 'bg-blue-100 text-blue-600' },
                { bg: 'bg-rose-50', border: 'border-rose-200', text: 'text-rose-700', btnHover: 'hover:bg-rose-500 hover:border-rose-500 hover:text-white', icon: 'bg-rose-100 text-rose-600' },
                { bg: 'bg-purple-50', border: 'border-purple-200', text: 'text-purple-700', btnHover: 'hover:bg-purple-500 hover:border-purple-500 hover:text-white', icon: 'bg-purple-100 text-purple-600' },
                { bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700', btnHover: 'hover:bg-amber-500 hover:border-amber-500 hover:text-white', icon: 'bg-amber-100 text-amber-600' },
                { bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-700', btnHover: 'hover:bg-emerald-500 hover:border-emerald-500 hover:text-white', icon: 'bg-emerald-100 text-emerald-600' },
                { bg: 'bg-cyan-50', border: 'border-cyan-200', text: 'text-cyan-700', btnHover: 'hover:bg-cyan-500 hover:border-cyan-500 hover:text-white', icon: 'bg-cyan-100 text-cyan-600' },
              ];
              const theme = themeColors[index % themeColors.length];

              // Kalkulasi Total per Satdik
              const totalSatdik = classes.reduce((sum, cls) => sum + (cls.active_catering || 0), 0);
              
              // Kalkulasi Khusus Madrasah Ibtidaiyah
              let isMI = satdik.toLowerCase().includes('ibtidaiyah');
              let totalRendah = 0;
              let totalTinggi = 0;

              if (isMI) {
                classes.forEach(cls => {
                  const kelasStr = cls.class_name ? cls.class_name.toString() : '';
                  const angkaKelas = parseInt(kelasStr.match(/\d+/)?.[0] || '0');
                  
                  if (angkaKelas >= 1 && angkaKelas <= 3) totalRendah += (cls.active_catering || 0);
                  if (angkaKelas >= 4 && angkaKelas <= 6) totalTinggi += (cls.active_catering || 0);
                });
              }

              return (
                <div key={satdik} className={`rounded-3xl p-5 shadow-sm transition border ${theme.border} ${theme.bg}`}>
                  
                  {/* Bagian Header Satdik */}
                  <div className="flex justify-between items-start mb-4 pb-3 border-b border-black/5">
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-black ${theme.icon} shrink-0`}>
                        {satdik.charAt(0)}
                      </div>
                      <h4 className={`font-black text-sm uppercase tracking-wider ${theme.text} leading-tight`}>{satdik}</h4>
                    </div>
                    
                    <div className="flex flex-col items-end gap-1 shrink-0 ml-2">
                      <span className={`text-[10px] font-black px-2.5 py-1 rounded-md shadow-sm border border-white/40 ${theme.icon}`}>
                        Total: {totalSatdik}
                      </span>
                      
                      {/* Split Khusus MI */}
                      {isMI && (
                        <div className="flex flex-col items-end gap-1 mt-1">
                          <span className="text-[9px] font-bold bg-white/70 text-slate-700 px-2 py-0.5 rounded shadow-sm border border-white">
                            Rendah (1-3): <span className="font-black text-slate-800">{totalRendah}</span>
                          </span>
                          <span className="text-[9px] font-bold bg-white/70 text-slate-700 px-2 py-0.5 rounded shadow-sm border border-white">
                            Tinggi (4-6): <span className="font-black text-slate-800">{totalTinggi}</span>
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                  
                  {/* Bagian Daftar Kelas */}
                  <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
                    {classes.map(cls => (
                      <div key={cls.class_name} className="flex justify-between items-center bg-white/80 backdrop-blur-sm p-3 rounded-2xl border border-white shadow-sm group transition-all hover:shadow-md">
                        <div>
                          <p className="text-xs font-bold text-slate-800">Kelas {cls.class_name}</p>
                          <p className="text-[10px] font-extrabold text-slate-400 mt-0.5">{cls.active_catering} dari {cls.total_students} Ikut Katering</p>
                        </div>
                        <button 
                          onClick={() => setStudentModal({ isOpen: true, classData: cls, theme: theme })}
                          className={`w-9 h-9 flex items-center justify-center bg-white text-slate-400 rounded-xl border border-slate-200 transition-all shadow-sm ${theme.btnHover}`}
                          title="Lihat Daftar Nama Siswa"
                        >
                          👁️
                        </button>
                      </div>
                    ))}
                  </div>

                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* --- MODAL DAFTAR NAMA SISWA INDUK (REAL DATABASE) --- */}
      {studentModal.isOpen && studentModal.classData && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white rounded-[2rem] w-full max-w-lg overflow-hidden shadow-2xl border border-white/20 flex flex-col max-h-[85vh]">
            
            <div className={`p-6 ${studentModal.theme?.bg || 'bg-slate-100'} border-b ${studentModal.theme?.border || 'border-slate-200'} flex justify-between items-center shrink-0`}>
              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shadow-sm bg-white ${studentModal.theme?.text}`}>
                  🎓
                </div>
                <div>
                  <h3 className={`text-xl font-black tracking-widest uppercase ${studentModal.theme?.text}`}>Buku Induk Kelas</h3>
                  <p className="text-xs font-bold text-slate-500 mt-1">{studentModal.classData.satdik_id} - Kelas {studentModal.classData.class_name}</p>
                </div>
              </div>
              <button onClick={() => setStudentModal({ isOpen: false, classData: null })} className="w-10 h-10 bg-white hover:bg-slate-200 text-slate-500 rounded-full flex items-center justify-center font-bold transition shadow-sm">✕</button>
            </div>

            <div className="p-6 bg-slate-50 flex-1 overflow-y-auto flex flex-col gap-4">
              
              {/* Statistik Kelas */}
              <div className="flex justify-between items-center bg-white p-4 rounded-2xl border border-slate-100 shadow-sm">
                <div className="text-center flex-1 border-r border-slate-100">
                  <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Kapasitas</p>
                  <p className="text-xl font-black text-slate-700">{studentModal.classData.total_students}</p>
                </div>
                <div className="text-center flex-1 border-r border-slate-100">
                  <p className="text-[10px] font-extrabold text-emerald-500 uppercase tracking-widest mb-1">Ikut Katering</p>
                  <p className="text-xl font-black text-emerald-600">{studentModal.classData.active_catering}</p>
                </div>
                <div className="text-center flex-1">
                  <p className="text-[10px] font-extrabold text-rose-500 uppercase tracking-widest mb-1">Tidak Ikut</p>
                  <p className="text-xl font-black text-rose-600">{studentModal.classData.total_students - studentModal.classData.active_catering}</p>
                </div>
              </div>

              {/* Daftar Nama Siswa Aktual */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm flex-1 flex flex-col">
                <div className="bg-slate-100 px-5 py-3 border-b border-slate-200 flex justify-between items-center">
                  <span className="text-[11px] font-black text-slate-600 uppercase tracking-widest">Nama Lengkap Siswa</span>
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Status Katering</span>
                </div>
                
                <div className="divide-y divide-slate-100 overflow-y-auto max-h-64">
                  {studentModal.classData.student_list
                    .sort((a, b) => a.name.localeCompare(b.name)) // Mengurutkan nama sesuai abjad
                    .map((siswa, idx) => (
                      <div key={siswa.id} className="px-5 py-3 flex items-center justify-between hover:bg-slate-50 transition">
                        <div className="flex items-center gap-4">
                          <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${studentModal.theme?.icon || 'bg-slate-100 text-slate-500'}`}>
                            {idx + 1}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-700">{siswa.name}</p>
                            <p className="text-[9px] font-extrabold text-slate-400 mt-0.5 uppercase tracking-widest">NIS: {siswa.nis || '-'}</p>
                          </div>
                        </div>
                        {siswa.is_catering_active ? (
                          <span className="text-[9px] font-bold bg-emerald-50 text-emerald-600 px-2.5 py-1 rounded-md border border-emerald-100 shrink-0">✅ AKTIF</span>
                        ) : (
                          <span className="text-[9px] font-bold bg-slate-50 text-slate-400 px-2.5 py-1 rounded-md border border-slate-100 shrink-0">TIDAK</span>
                        )}
                      </div>
                  ))}
                </div>
              </div>

            </div>

            <div className="p-5 bg-white border-t border-slate-100 shrink-0">
              <button onClick={() => setStudentModal({ isOpen: false, classData: null })} className="w-full py-3.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-sm transition shadow-md shadow-slate-800/20 active:scale-95">
                Tutup Buku Induk
              </button>
            </div>
          </div>
        </div>
      )}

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
