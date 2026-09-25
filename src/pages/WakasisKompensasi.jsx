import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import WakasisLayout from '../components/WakasisLayout';

export default function WakasisKompensasi() {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [satdikName, setSatdikName] = useState('');
  
  const [kompDistDate, setKompDistDate] = useState('');
  const [kompPjjDate, setKompPjjDate] = useState('');
  const [kompReason, setKompReason] = useState('');
  
  const [classOrders, setClassOrders] = useState([]);
  const [selectedClasses, setSelectedClasses] = useState([]);

  // Logika Kalender Ketat: Distribusi (Pekan Ini H-1 Jam 12), PJJ (Pekan Lalu)
  const getKompensasiRanges = () => {
    const today = new Date();
    const currentHour = today.getHours();
    const day = today.getDay(); 
    const diffToMonday = day === 0 ? -6 : 1 - day;
    
    // Batas Pekan Ini (Senin - Jumat)
    const thisMonday = new Date(today);
    thisMonday.setDate(today.getDate() + diffToMonday);
    const thisFriday = new Date(thisMonday);
    thisFriday.setDate(thisMonday.getDate() + 4);
    
    // Batas Pekan Lalu (Senin - Jumat)
    const lastMonday = new Date(thisMonday);
    lastMonday.setDate(thisMonday.getDate() - 7);
    const lastFriday = new Date(lastMonday);
    lastFriday.setDate(lastMonday.getDate() + 4);

    // LOGIKA H-1 SEBELUM JAM 12.00
    let minAllowed = new Date(today);
    minAllowed.setDate(today.getDate() + 1); // Default H-1 (Besok)
    
    if (currentHour >= 12) {
      minAllowed.setDate(minAllowed.getDate() + 1); // Jika lewat jam 12, geser ke Lusa (H-2)
    }

    // Jika minAllowed melewati hari Jumat pekan ini, form otomatis ditutup
    const isClosedForThisWeek = minAllowed > thisFriday;

    const formatDate = (d) => {
      let month = '' + (d.getMonth() + 1);
      let day = '' + d.getDate();
      const year = d.getFullYear();
      if (month.length < 2) month = '0' + month;
      if (day.length < 2) day = '0' + day;
      return [year, month, day].join('-');
    };

    return { 
      minDistDate: formatDate(minAllowed > thisMonday ? minAllowed : thisMonday), 
      maxDistDate: formatDate(thisFriday),
      minPjjDate: formatDate(lastMonday), 
      maxPjjDate: formatDate(lastFriday),
      isClosedForThisWeek
    };
  };

  const { minDistDate, maxDistDate, minPjjDate, maxPjjDate, isClosedForThisWeek } = getKompensasiRanges();

  useEffect(() => {
    loadClasses();
  }, []);

  const loadClasses = async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      let currentSatdik = '';
      if (user) {
        const { data: profile } = await supabase.from('profiles').select('satdik_id').eq('id', user.id).single();
        currentSatdik = profile?.satdik_id || '';
        setSatdikName(currentSatdik || 'Semua Unit');
      }

      let query = supabase.from('students')
        .select('class_name, satdik_id')
        .eq('is_catering_active', true)
        .eq('academic_status', 'Aktif');

      const sLower = currentSatdik.toLowerCase();
      if (sLower === 'kb & ra' || sLower === 'paud' || sLower.includes('kb & ra')) {
        query = query.in('satdik_id', ['Kelompok Bermain', 'Raudhatul Athfal']);
      } else if (currentSatdik) {
        query = query.ilike('satdik_id', currentSatdik);
      }
      
      const { data: students, error } = await query;
      if (error) throw error;

      const classCounts = {};
      const classSatdikMap = {}; 
      students.forEach(s => {
        const cName = s.class_name || 'Tanpa Kelas';
        classCounts[cName] = (classCounts[cName] || 0) + 1;
        if (s.satdik_id) classSatdikMap[cName] = s.satdik_id;
      });

      const classes = Object.keys(classCounts).sort().map(cName => ({
        className: cName,
        actualSatdik: classSatdikMap[cName] || currentSatdik,
        totalStudents: classCounts[cName]
      }));

      setClassOrders(classes);
    } catch (error) {
      alert("Gagal memuat data kelas: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const toggleClass = (className) => {
    setSelectedClasses(prev => prev.includes(className) ? prev.filter(c => c !== className) : [...prev, className]);
  };

  const selectAllClasses = () => {
    if (selectedClasses.length === classOrders.length) setSelectedClasses([]); 
    else setSelectedClasses(classOrders.map(c => c.className));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!kompDistDate) return alert("Pilih Tanggal Distribusi!");
    if (!kompPjjDate) return alert("Pilih Tanggal PJJ Asal!");
    if (!kompReason.trim()) return alert("Alasan / Dasar Hukum wajib diisi!");
    if (selectedClasses.length === 0) return alert("Pilih minimal satu kelas!");

    setSubmitting(true);
    try {
      // --- 🌟 LOGIKA PENCEGAHAN DOUBLE CLAIM (ANTI-BOCOR) ---
      const { data: existingKompensasi, error: checkErr } = await supabase
        .from('orders')
        .select('class_name, order_date, status')
        .eq('serve_type', 'Snack Box Kompensasi')
        .eq('pjj_date', kompPjjDate)
        .in('class_name', selectedClasses);

      if (checkErr) throw checkErr;

      // Jika ada kelas yang sudah diklaim di tanggal PJJ yang sama
      if (existingKompensasi && existingKompensasi.length > 0) {
        let alertMessages = existingKompensasi.map(k => {
          // Cek status, apakah sudah di-QC (Diproses) atau belum (Menunggu)
          const statusInfo = k.status === 'Menunggu' 
            ? `Sudah diajukan, akan dibagikan tgl ${k.order_date} (Belum di-QC)` 
            : `Sudah disetujui Dapur Pusat untuk tgl ${k.order_date}`;
          return `- Kelas ${k.class_name}: ${statusInfo}`;
        }).join('\n');

        alert(`⚠️ KLAIM DITOLAK: TERDETEKSI DUPLIKASI!\n\nSebagian kelas yang Anda pilih sudah pernah diklaim kompensasinya untuk tanggal PJJ tersebut:\n\n${alertMessages}\n\nSilakan hapus centang pada kelas-kelas tersebut untuk melanjutkan klaim.`);
        setSubmitting(false);
        return; // Hentikan eksekusi, jangan simpan ke database!
      }
      // --------------------------------------------------------

      const payloadData = selectedClasses.map(cName => {
        const classData = classOrders.find(c => c.className === cName);
        return {
          satdik_id: classData.actualSatdik,
          class_name: classData.className,
          order_date: kompDistDate,
          total_students: classData.totalStudents,
          total_netto: classData.totalStudents, 
          serve_type: 'Snack Box Kompensasi',
          status: 'Menunggu',
          pjj_date: kompPjjDate, 
          kompensasi_reason: kompReason,
          special_request: `[FORCE MAJEURE] Kompensasi PJJ. Alasan: ${kompReason}` 
        };
      });

      const { error } = await supabase.from('orders').insert(payloadData);
      if (error) throw error;

      alert(`✅ Sukses! Klaim kompensasi untuk ${payloadData.length} kelas berhasil diajukan ke Dapur Pusat.`);
      setKompDistDate(''); setKompPjjDate(''); setKompReason(''); setSelectedClasses([]);
    } catch (err) {
      alert("Gagal klaim: " + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <WakasisLayout title="Klaim Kompensasi PJJ">
      <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60">
        <div className="mb-8 border-b border-slate-100 pb-8 flex items-center gap-4">
          <span className="text-5xl">🚨</span>
          <div>
            <h3 className="text-2xl font-black text-slate-800 tracking-tight uppercase">Formulir Force Majeure (PJJ)</h3>
            <p className="text-sm text-rose-500 font-bold mt-1">Klaim Snack Box khusus untuk kelas yang menjalani PJJ pekan lalu.</p>
          </div>
        </div>

        {/* TIMPA BLOK LOADING DAN FORM DENGAN KODE INI */}
        {loading ? (
          <p className="font-bold text-slate-400">Memuat data kelas...</p>
        ) : isClosedForThisWeek ? (
          <div className="bg-slate-50 border-2 border-dashed border-slate-200 p-10 rounded-3xl text-center">
            <span className="text-6xl mb-4 block">⏳</span>
            <h3 className="text-2xl font-black text-slate-800 mb-2">Batas Waktu Pekan Ini Telah Habis</h3>
            <p className="text-slate-500 font-medium max-w-lg mx-auto">
              Berdasarkan SOP (H-1 sebelum pukul 12:00 WIB), pengajuan pesanan kompensasi untuk pekan ini sudah ditutup. 
              Sistem akan kembali membuka pesanan pada pekan berikutnya.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-purple-50 p-6 rounded-2xl border border-purple-100">
                <label className="block text-xs font-extrabold text-purple-600 uppercase tracking-widest mb-3">1. Tgl Distribusi (Kapan Dibagikan?)</label>
                <input type="date" required min={minDistDate} max={maxDistDate} value={kompDistDate} onChange={(e) => setKompDistDate(e.target.value)} className="w-full bg-white px-4 py-3 rounded-xl border border-purple-200 focus:ring-2 focus:ring-purple-500 outline-none font-bold text-slate-700 text-sm shadow-sm" />
                <p className="text-[10px] font-bold text-purple-400 mt-2">Pilihan dikunci: Senin - Jumat (PEKAN INI)</p>
              </div>

              <div className="bg-rose-50 p-6 rounded-2xl border border-rose-100">
                <label className="block text-xs font-extrabold text-rose-600 uppercase tracking-widest mb-3">2. Tgl Asal (Kapan PJJ Terjadi?)</label>
                <input type="date" required min={minPjjDate} max={maxPjjDate} value={kompPjjDate} onChange={(e) => setKompPjjDate(e.target.value)} className="w-full bg-white px-4 py-3 rounded-xl border border-rose-200 focus:ring-2 focus:ring-rose-500 outline-none font-bold text-slate-700 text-sm shadow-sm" />
                <p className="text-[10px] font-bold text-rose-400 mt-2">Pilihan dikunci: Senin - Jumat (PEKAN LALU)</p>
              </div>
            </div>

            <div className="bg-amber-50 p-6 rounded-2xl border border-amber-100">
              <label className="block text-xs font-extrabold text-amber-600 uppercase tracking-widest mb-3">3. Dasar Hukum / Catatan (Wajib)</label>
              <input type="text" required placeholder="Contoh: Instruksi Kepala Madrasah - Penggunaan kelas untuk Ujian Nasional" value={kompReason} onChange={(e) => setKompReason(e.target.value)} className="w-full bg-white px-4 py-3 rounded-xl border border-amber-200 focus:ring-2 focus:ring-amber-500 outline-none font-bold text-slate-700 text-sm shadow-sm" />
            </div>

            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
              <div className="flex justify-between items-center mb-4 border-b border-slate-200 pb-4">
                <label className="block text-xs font-extrabold text-slate-500 uppercase tracking-widest">4. Pilih Kelas Penerima Kompensasi</label>
                <button type="button" onClick={selectAllClasses} className="text-xs font-bold text-indigo-600 hover:underline px-4 py-2 bg-indigo-50 rounded-lg">
                  {selectedClasses.length === classOrders.length ? 'Batal Pilih Semua' : 'Centang Semua Kelas'}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {classOrders.map((c, idx) => {
                  const isSelected = selectedClasses.includes(c.className);
                  return (
                    <button key={idx} type="button" onClick={() => toggleClass(c.className)} className={`flex items-center gap-3 p-3 rounded-xl border font-bold text-sm transition-all text-left ${isSelected ? 'bg-purple-600 border-purple-600 text-white shadow-md' : 'bg-white border-slate-200 text-slate-600 hover:border-purple-300'}`}>
                      <div className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-all ${isSelected ? 'bg-white/20 border-white/20' : 'bg-white border-slate-300'}`}>
                        {isSelected && <span className="text-white text-xs">✓</span>}
                      </div>
                      {c.className} ({c.totalStudents})
                    </button>
                  );
                })}
              </div>
            </div>

            <button type="submit" disabled={submitting} className="w-full py-5 bg-rose-600 hover:bg-rose-700 text-white rounded-2xl font-black shadow-lg shadow-rose-600/30 transition active:scale-95 disabled:opacity-50 text-lg uppercase tracking-widest flex justify-center items-center gap-2">
              {submitting ? 'Mengirim Data...' : '🚨 Eksekusi Klaim Kompensasi'}
            </button>
          </form>
        )}
      </div>
    </WakasisLayout>
  );
}