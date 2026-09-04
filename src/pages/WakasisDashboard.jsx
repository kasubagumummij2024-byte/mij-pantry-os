import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import WakasisLayout from '../components/WakasisLayout';
import * as XLSX from 'xlsx';

export default function WakasisDashboard() {
  const [totalStudents, setTotalStudents] = useState('-');
  const [orderStatus, setOrderStatus] = useState('Memeriksa...');
  const [weekRange, setWeekRange] = useState('');
  const [loading, setLoading] = useState(true);
  
  // State untuk rincian harian pesanan
  const [dailyBreakdown, setDailyBreakdown] = useState([]);
  const [summaryTotals, setSummaryTotals] = useState({ normal: 0, bersih: 0, libur: 0 });

  // State Analisis Partisipasi & Detail Siswa Per Kelas
  const [satdikName, setSatdikName] = useState('');
  const [stats, setStats] = useState({ total: 0, ikut: 0, tidakIkut: 0, belumKonfirmasi: 0 });
  const [classBreakdown, setClassBreakdown] = useState({ ikut: {}, tidakIkut: {}, belumKonfirmasi: {} });
  
  // ... [State yang sudah ada sebelumnya]
  const [detailModal, setDetailModal] = useState({ isOpen: false, title: '', students: [], colorClass: '' });

  // 🌟 PERBAIKAN: Eksekusi sensor hari sebelum memuat data dashboard
  useEffect(() => {
    autoUnlockOnMonday();
    fetchDashboardData();
  }, []);

  // 🌟 FITUR BARU: Sensor Otomatis Buka Akses Orderan
  const autoUnlockOnMonday = async () => {
    try {
      const currentDay = new Date().getDay();
      
      // Deteksi: Apakah hari ini Senin (1) atau Selasa (2)?
      if (currentDay === 1 || currentDay === 2) {
        // Tembak update ke database secara otomatis di latar belakang
        await supabase
          .from('system_settings')
          .update({ value: 'false' }) 
          .eq('key', 'form_locked'); 
      }
    } catch (error) {
      console.error("Sensor auto-unlock gagal berjalan:", error);
    }
  };

  const fetchDashboardData = async () => {
  // ... [Sisa kode fetchDashboardData Kawan ke bawah tetap sama persis]
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase.from('profiles').select('satdik_id').eq('id', user.id).single();
      const satdikId = profile?.satdik_id;
      setSatdikName(satdikId || '');

      if (satdikId) {
        // 1. Tarik Log Pendaftaran untuk Cek Konfirmasi
        const { data: regData } = await supabase.rpc('get_catering_registrations_log');
        const submittedNis = new Set();
        if (regData) {
          regData.forEach(log => {
            if (log.nis) submittedNis.add(String(log.nis).trim().toLowerCase());
          });
        }

        // 2. Tarik Siswa Aktif khusus Satdik Wakasis ini
        let studentQuery = supabase
          .from('students')
          // 🌟 WAJIB: Tambahkan satdik_id agar sistem mengenali identitas asli anak
          .select('nis, name, class_name, is_catering_active, academic_status, satdik_id') 
          .eq('academic_status', 'Aktif')
          .order('class_name', { ascending: true })
          .order('name', { ascending: true });

        // Trik Virtual Merge
        if (satdikId === 'KB & RA' || satdikId === 'PAUD') {
          studentQuery = studentQuery.in('satdik_id', ['Kelompok Bermain', 'Raudhatul Athfal']);
        } else {
          studentQuery = studentQuery.ilike('satdik_id', satdikId);
        }

        const { data: studentsData } = await studentQuery;

        const totalAktif = studentsData?.length || 0;
        setTotalStudents(totalAktif);

        let ikut = 0, tidakIkut = 0, belumKonfirmasi = 0;
        
        // Wadah menyimpan objek siswa mentah dikelompokkan berdasarkan kategori & kelas
        const breakdown = { ikut: {}, tidakIkut: {}, belumKonfirmasi: {} };

        const addStudentToBreakdown = (category, className, studentObj) => {
          const cName = className || 'Umum';
          if (!breakdown[category][cName]) breakdown[category][cName] = [];
          breakdown[category][cName].push(studentObj);
        };

        if (studentsData) {
          studentsData.forEach(s => {
            // 🌟 KUNCI SUKSES: Gunakan satdik_id dari Masing-Masing Siswa, bukan dari profil Wakasis!
            const studentSatdikLow = String(s.satdik_id || '').trim().toLowerCase();
            const kelas = String(s.class_name || '').trim();
            const kelasUpper = kelas.toUpperCase();
            const sNis = String(s.nis || '').trim().toLowerCase();

            let isMandatory = false;
            // Gunakan identitas asli siswa untuk menentukan wajib katering
            if (studentSatdikLow.includes('kelompok bermain') || studentSatdikLow.includes('raudhatul athfal')) {
              isMandatory = true;
            } else if (studentSatdikLow.includes('madrasah ibtidaiyah')) {
              const match = kelasUpper.match(/\d+/);
              if (match && parseInt(match[0], 10) >= 1 && parseInt(match[0], 10) <= 3) {
                isMandatory = true;
              }
            }

            if (isMandatory) {
              if (s.is_catering_active === true) {
                ikut++; addStudentToBreakdown('ikut', kelas, s);
              } else {
                tidakIkut++; addStudentToBreakdown('tidakIkut', kelas, s);
              }
            } else {
              if (s.is_catering_active === true) {
                ikut++; addStudentToBreakdown('ikut', kelas, s);
              } else {
                const hasSubmitted = submittedNis.has(sNis);
                if (hasSubmitted) {
                  tidakIkut++; addStudentToBreakdown('tidakIkut', kelas, s);
                } else {
                  belumKonfirmasi++; addStudentToBreakdown('belumKonfirmasi', kelas, s);
                }
              }
            }
          });
        }

        setStats({ total: totalAktif, ikut, tidakIkut, belumKonfirmasi });
        setClassBreakdown(breakdown);

        // 3. Hitung rentang pekan depan (Senin s.d Sabtu)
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

        // 4. Tarik data pesanan pekan depan
        let orderQuery = supabase
          .from('orders')
          .select('*')
          .gte('order_date', formatDate(nextMonday))
          .lte('order_date', formatDate(nextSaturday))
          .order('order_date', { ascending: true });

        // Trik Virtual Merge
        if (satdikId === 'KB & RA' || satdikId === 'PAUD') {
          orderQuery = orderQuery.in('satdik_id', ['Kelompok Bermain', 'Raudhatul Athfal']);
        } else {
          orderQuery = orderQuery.ilike('satdik_id', satdikId);
        }

        const { data: orders } = await orderQuery;

        if (orders && orders.length > 0) {
          setOrderStatus('Telah Diajukan ✅');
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
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadUnitStudents = async () => {
    try {
      setLoading(true);
      
      let dlQuery = supabase
        .from('students')
        .select('*')
        .order('class_name', { ascending: true });

      // Trik Virtual Merge untuk Excel
      if (satdikName === 'KB & RA' || satdikName === 'PAUD') {
        dlQuery = dlQuery.in('satdik_id', ['Kelompok Bermain', 'Raudhatul Athfal']);
      } else {
        dlQuery = dlQuery.ilike('satdik_id', satdikName);
      }

      const { data: students, error } = await dlQuery;

      if (error) throw error;
      if (!students || students.length === 0) return alert("Tidak ada data siswa di unit ini.");

      const excelRows = students.map((s, idx) => ({
        'No': idx + 1,
        'NIS': s.nis || '-',
        'Nama Siswa': s.name || '',
        'Kelas': s.class_name || '',
        'Status Katering': s.is_catering_active ? 'IKUT (AKTIF)' : 'TIDAK IKUT',
        'Status Akademik': s.academic_status || 'Aktif'
      }));

      const worksheet = XLSX.utils.json_to_sheet(excelRows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Data_Siswa_Unit");

      XLSX.writeFile(workbook, `Data_Siswa_${satdikName.replace(/\s+/g, '_')}_${new Date().getFullYear()}.xlsx`);
    } catch (err) {
      alert("Gagal mengunduh data: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const formatTanggalLengkap = (tgl) => {
    if (!tgl) return '';
    const dateObj = new Date(tgl + 'T00:00:00'); 
    return dateObj.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  };

  return (
    <WakasisLayout title="Beranda Unit">
      
      {/* Kotak Sambutan & Tombol Download */}
      <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 mb-8 relative overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-indigo-100 to-purple-100 rounded-full blur-3xl -z-10 opacity-60 transform translate-x-1/3 -translate-y-1/3"></div>
        <div>
          <h3 className="text-2xl font-bold text-slate-800 mb-3 tracking-tight">Halo, Selamat Bekerja! 👋</h3>
          <p className="text-slate-500 leading-relaxed max-w-2xl text-sm font-medium">
            Portal <strong>Wakil Kepala Sekolah Bidang Kesiswaan ({satdikName})</strong>. Pantau rincian pengajuan dan status keikutsertaan katering unit Anda di sini.
          </p>
        </div>
        <button 
          onClick={handleDownloadUnitStudents} 
          disabled={loading}
          className="px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-600/20 transition active:scale-95 whitespace-nowrap flex items-center gap-2"
        >
          <span>📥 Download Data Siswa Unit</span>
        </button>
      </div>

      {/* --- KARTU STATUS PENGAJUAN & RINGKASAN PEKAN DEPAN --- */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        <div className="bg-white p-6 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 flex flex-col justify-center gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-2xl shadow-inner">🎓</div>
            <div>
              <h4 className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">JUMLAH SISWA AKTIF</h4>
              <span className="text-3xl font-black text-slate-800 tracking-tight">{totalStudents} <span className="text-sm font-bold text-slate-400 ml-1">Siswa</span></span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 bg-white p-6 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-2xl shadow-inner">📝</div>
              <div>
                <h4 className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Status Pengajuan Pekan Depan</h4>
                <span className={`text-xl font-bold tracking-tight ${orderStatus.includes('Telah') ? 'text-emerald-600' : 'text-amber-500'}`}>{orderStatus}</span>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Periode</p>
              <p className="text-sm font-black text-slate-700 bg-slate-50 px-3 py-1 rounded-lg border border-slate-200">{weekRange || 'Memuat...'}</p>
            </div>
          </div>

          {orderStatus.includes('Telah') ? (
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 text-center">
                <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Normal</p>
                <p className="text-xl font-black text-slate-700">{summaryTotals.normal}</p>
              </div>
              <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-100 text-center">
                <p className="text-[10px] font-extrabold text-emerald-600 uppercase tracking-widest mb-1">Bersih</p>
                <p className="text-xl font-black text-emerald-700">{summaryTotals.bersih}</p>
              </div>
              <div className="bg-rose-50 p-4 rounded-2xl border border-rose-100 text-center">
                <p className="text-[10px] font-extrabold text-rose-500 uppercase tracking-widest mb-1">Libur</p>
                <p className="text-xl font-black text-rose-600">{summaryTotals.libur}</p>
              </div>
            </div>
          ) : (
            <div className="bg-amber-50 border border-amber-100 p-4 rounded-2xl text-center">
              <p className="text-amber-800 font-bold text-xs">Belum ada pengajuan untuk pekan depan.</p>
            </div>
          )}
        </div>
      </div>

      {/* --- RINCIAN HARIAN PEKAN DEPAN --- */}
      {orderStatus.includes('Telah') && dailyBreakdown.length > 0 && (
        <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 animate-fade-in mb-8">
          <div className="border-b border-slate-100 pb-4 mb-6">
            <h3 className="text-xl font-bold text-slate-800 tracking-tight">Rincian Pengajuan Berdasarkan Tanggal</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {dailyBreakdown.map((dayItem, idx) => (
              <div key={idx} className="bg-slate-50 p-6 rounded-2xl border border-slate-200/70 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-xs font-black text-indigo-600 bg-indigo-50 px-3 py-1 rounded-lg border border-indigo-100 uppercase tracking-wider">{formatTanggalLengkap(dayItem.date).split(',')[0]}</span>
                    <span className="text-xs font-bold text-slate-400">{formatTanggalLengkap(dayItem.date).split(',')[1]}</span>
                  </div>
                  <div className="space-y-2 mt-4">
                    <div className="flex justify-between text-xs font-bold text-slate-600 bg-white p-2.5 rounded-xl border border-slate-100">
                      <span>Normal:</span><span className="text-slate-800 font-black">{dayItem.normal}</span>
                    </div>
                    <div className="flex justify-between text-xs font-bold text-emerald-700 bg-emerald-50/60 p-2.5 rounded-xl border border-emerald-100">
                      <span>Bersih:</span><span className="font-black">{dayItem.bersih}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* --- MODAL DETAIL DAFTAR NAMA SISWA (POPUP) --- */}
      {detailModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-[60] p-4 animate-fade-in">
          <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-lg border border-white overflow-hidden flex flex-col max-h-[80vh]">
            
            <div className={`p-6 border-b flex justify-between items-center shrink-0 ${detailModal.colorClass.split(' ')[1]}`}>
              <div>
                <h3 className={`text-base font-black uppercase tracking-wide ${detailModal.colorClass.split(' ')[0]}`}>{detailModal.title}</h3>
                <p className="text-xs font-bold text-slate-500 mt-0.5">Total: {detailModal.students.length} Siswa</p>
              </div>
              <button onClick={() => setDetailModal({ isOpen: false, title: '', students: [], colorClass: '' })} className={`w-8 h-8 rounded-full flex items-center justify-center font-bold transition hover:bg-white/50 ${detailModal.colorClass.split(' ')[0]}`}>✕</button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1 bg-slate-50/50 space-y-2">
              {detailModal.students.map((s, idx) => (
                <div key={s.nis || idx} className="flex justify-between items-center bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm">
                  <div>
                    <p className="font-black text-slate-800 text-sm">{s.name}</p>
                    <p className="text-[10px] font-bold text-slate-400">NIS: {s.nis || '-'}</p>
                  </div>
                  <span className="px-2.5 py-1 bg-slate-100 text-slate-600 rounded-lg text-[10px] font-black uppercase">
                    {s.class_name}
                  </span>
                </div>
              ))}
            </div>

            <div className="p-4 bg-white border-t border-slate-100 text-center shrink-0">
              <button onClick={() => setDetailModal({ isOpen: false, title: '', students: [], colorClass: '' })} className="px-6 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs transition">Tutup</button>
            </div>

          </div>
        </div>
      )}

      {/* --- WIDGET ANALISIS PARTISIPASI KATERING (DENGAN IKON MATA & DETAIL NAMA) --- */}
      <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 mb-8 animate-fade-in">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 border-b border-slate-100 pb-4 gap-4">
          <div>
            <h3 className="text-xl font-bold text-slate-800 tracking-tight">Analisis Partisipasi Katering ({satdikName})</h3>
            <p className="text-xs text-slate-500 font-medium mt-1">Sebaran status keikutsertaan seluruh siswa aktif di unit Anda.</p>
          </div>
          <div className="flex items-center gap-2 bg-slate-50 px-4 py-2 rounded-2xl border border-slate-200">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Total Siswa Aktif:</span>
            <span className="text-base font-black text-slate-800">{totalStudents} Anak</span>
          </div>
        </div>

        {/* 3 KARTU ANALISIS */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6 items-start">
          
          {/* KARTU IKUT */}
          <div className="bg-emerald-50 p-5 rounded-2xl border border-emerald-100 flex flex-col">
            <div className="flex items-center justify-between mb-4 border-b border-emerald-200/50 pb-4">
              <div>
                <p className="text-[10px] font-extrabold text-emerald-600 uppercase tracking-widest mb-1">Ikut Katering</p>
                <p className="text-3xl font-black text-emerald-700">{stats.ikut} <span className="text-xs font-bold opacity-75">Siswa</span></p>
              </div>
              <div className="w-12 h-12 shrink-0 bg-white text-emerald-600 rounded-xl flex items-center justify-center font-bold text-xl shadow-sm">✅</div>
            </div>
            <div className="space-y-2 mt-auto max-h-48 overflow-y-auto pr-1">
              {Object.entries(classBreakdown.ikut).map(([clsName, studentsList]) => (
                <div key={clsName} className="flex justify-between items-center text-xs bg-white/80 px-3 py-2 rounded-lg border border-emerald-100">
                  <span className="font-bold text-emerald-800 uppercase">Kelas {clsName}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-emerald-600 bg-white px-2 py-0.5 rounded shadow-sm">{studentsList.length} Anak</span>
                    <button 
                      onClick={() => setDetailModal({ 
                        isOpen: true, 
                        title: `Ikut Katering - Kelas ${clsName}`, 
                        students: studentsList, 
                        colorClass: 'text-emerald-700 bg-emerald-50 border-emerald-200' 
                      })} 
                      className="w-7 h-7 flex items-center justify-center bg-emerald-100 hover:bg-emerald-200 text-emerald-700 rounded-md transition border border-emerald-200 shadow-sm"
                      title="Lihat Daftar Nama"
                    >
                      👁️
                    </button>
                  </div>
                </div>
              ))}
              {Object.keys(classBreakdown.ikut).length === 0 && <p className="text-[10px] text-emerald-600/70 font-bold italic text-center py-2">Belum ada data</p>}
            </div>
          </div>

          {/* KARTU TIDAK IKUT */}
          <div className="bg-rose-50 p-5 rounded-2xl border border-rose-100 flex flex-col">
            <div className="flex items-center justify-between mb-4 border-b border-rose-200/50 pb-4">
              <div>
                <p className="text-[10px] font-extrabold text-rose-500 uppercase tracking-widest mb-1">Tidak Ikut (Konfirmasi)</p>
                <p className="text-3xl font-black text-rose-600">{stats.tidakIkut} <span className="text-xs font-bold opacity-75">Siswa</span></p>
              </div>
              <div className="w-12 h-12 shrink-0 bg-white text-rose-500 rounded-xl flex items-center justify-center font-bold text-xl shadow-sm">❌</div>
            </div>
            <div className="space-y-2 mt-auto max-h-48 overflow-y-auto pr-1">
              {Object.entries(classBreakdown.tidakIkut).map(([clsName, studentsList]) => (
                <div key={clsName} className="flex justify-between items-center text-xs bg-white/80 px-3 py-2 rounded-lg border border-rose-100">
                  <span className="font-bold text-rose-800 uppercase">Kelas {clsName}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-rose-600 bg-white px-2 py-0.5 rounded shadow-sm">{studentsList.length} Anak</span>
                    <button 
                      onClick={() => setDetailModal({ 
                        isOpen: true, 
                        title: `Tidak Ikut - Kelas ${clsName}`, 
                        students: studentsList, 
                        colorClass: 'text-rose-700 bg-rose-50 border-rose-200' 
                      })} 
                      className="w-7 h-7 flex items-center justify-center bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-md transition border border-rose-200 shadow-sm"
                      title="Lihat Daftar Nama"
                    >
                      👁️
                    </button>
                  </div>
                </div>
              ))}
              {Object.keys(classBreakdown.tidakIkut).length === 0 && <p className="text-[10px] text-rose-600/70 font-bold italic text-center py-2">Tidak ada data</p>}
            </div>
          </div>

          {/* KARTU BELUM KONFIRMASI */}
          <div className="bg-amber-50 p-5 rounded-2xl border border-amber-100 flex flex-col">
            <div className="flex items-center justify-between mb-4 border-b border-amber-200/50 pb-4">
              <div>
                <p className="text-[10px] font-extrabold text-amber-600 uppercase tracking-widest mb-1">Belum Konfirmasi</p>
                <p className="text-3xl font-black text-amber-700">{stats.belumKonfirmasi} <span className="text-xs font-bold opacity-75">Siswa</span></p>
              </div>
              <div className="w-12 h-12 shrink-0 bg-white text-amber-600 rounded-xl flex items-center justify-center font-bold text-xl shadow-sm">⏳</div>
            </div>
            <div className="space-y-2 mt-auto max-h-48 overflow-y-auto pr-1">
              {Object.entries(classBreakdown.belumKonfirmasi).map(([clsName, studentsList]) => (
                <div key={clsName} className="flex justify-between items-center text-xs bg-white/80 px-3 py-2 rounded-lg border border-amber-100">
                  <span className="font-bold text-amber-800 uppercase">Kelas {clsName}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-amber-600 bg-white px-2 py-0.5 rounded shadow-sm">{studentsList.length} Anak</span>
                    <button 
                      onClick={() => setDetailModal({ 
                        isOpen: true, 
                        title: `Belum Konfirmasi - Kelas ${clsName}`, 
                        students: studentsList, 
                        colorClass: 'text-amber-700 bg-amber-50 border-amber-200' 
                      })} 
                      className="w-7 h-7 flex items-center justify-center bg-amber-100 hover:bg-amber-200 text-amber-700 rounded-md transition border border-amber-200 shadow-sm"
                      title="Lihat Daftar Nama"
                    >
                      👁️
                    </button>
                  </div>
                </div>
              ))}
              {Object.keys(classBreakdown.belumKonfirmasi).length === 0 && <p className="text-[10px] text-amber-600/70 font-bold italic text-center py-2">Semua sudah konfirmasi</p>}
            </div>
          </div>

        </div>

        {/* Rasio Progress Bar & Legenda Persentase */}
        <div>
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-extrabold text-slate-400 uppercase tracking-widest">Rasio Keterisian Data & Partisipasi</span>
            <span className="text-xs font-bold text-slate-600">
              {stats.total > 0 ? Math.round(((stats.ikut + stats.tidakIkut) / stats.total) * 100) : 0}% Terkonfirmasi
            </span>
          </div>
          
          <div className="w-full h-4 bg-slate-100 rounded-full overflow-hidden flex shadow-inner">
            <div style={{ width: `${stats.total > 0 ? (stats.ikut / stats.total) * 100 : 0}%` }} className="bg-emerald-500 h-full transition-all duration-500"></div>
            <div style={{ width: `${stats.total > 0 ? (stats.tidakIkut / stats.total) * 100 : 0}%` }} className="bg-rose-500 h-full transition-all duration-500"></div>
            <div style={{ width: `${stats.total > 0 ? (stats.belumKonfirmasi / stats.total) * 100 : 0}%` }} className="bg-amber-400 h-full transition-all duration-500"></div>
          </div>

          <div className="flex flex-wrap items-center gap-6 mt-4 text-xs font-bold text-slate-500">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block"></span>
              <span>Ikut Katering ({stats.total > 0 ? ((stats.ikut / stats.total) * 100).toFixed(1) : 0}%)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-rose-500 inline-block"></span>
              <span>Tidak Ikut ({stats.total > 0 ? ((stats.tidakIkut / stats.total) * 100).toFixed(1) : 0}%)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-amber-400 inline-block"></span>
              <span>Belum Konfirmasi ({stats.total > 0 ? ((stats.belumKonfirmasi / stats.total) * 100).toFixed(1) : 0}%)</span>
            </div>
          </div>
        </div>
      </div>

    </WakasisLayout>
  );
}