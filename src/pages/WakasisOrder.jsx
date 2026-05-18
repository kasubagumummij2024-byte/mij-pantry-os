import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import WakasisLayout from '../components/WakasisLayout';

export default function WakasisOrder() {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [orderDate, setOrderDate] = useState('');
  const [satdikName, setSatdikName] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  
  const [classOrders, setClassOrders] = useState([]);
  const [allStudents, setAllStudents] = useState([]); 

  const [studentModal, setStudentModal] = useState({ isOpen: false, className: '', students: [] });
  const [studentSearch, setStudentSearch] = useState('');
  const [studentPage, setStudentPage] = useState(1);
  const studentsPerPage = 8; 

  // --- FUNGSI KALKULATOR WAKTU (PEKAN DEPAN SAJA) ---
  const getNextWeekRange = () => {
    const today = new Date();
    const day = today.getDay(); // 0 = Minggu, 1 = Senin, dst
    
    // Cari jarak ke hari Senin minggu INI
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const currentMonday = new Date(today);
    currentMonday.setDate(today.getDate() + diffToMonday);
    
    // Senin Pekan Depan (+7 hari dari Senin ini)
    const nextMonday = new Date(currentMonday);
    nextMonday.setDate(currentMonday.getDate() + 7);
    
    // Sabtu Pekan Depan (+5 hari dari Senin pekan depan)
    const nextSaturday = new Date(nextMonday);
    nextSaturday.setDate(nextMonday.getDate() + 5);
    
    // Format ke YYYY-MM-DD untuk input HTML
    const formatDate = (d) => {
      let month = '' + (d.getMonth() + 1);
      let day = '' + d.getDate();
      const year = d.getFullYear();
      if (month.length < 2) month = '0' + month;
      if (day.length < 2) day = '0' + day;
      return [year, month, day].join('-');
    };

    return {
      minDate: formatDate(nextMonday),
      maxDate: formatDate(nextSaturday)
    };
  };

  const { minDate, maxDate } = getNextWeekRange();

  // Helper format tanggal Indo untuk UI
  const formatTanggalIndo = (tgl) => {
    if (!tgl) return '';
    const dateObj = new Date(tgl + 'T00:00:00'); 
    return dateObj.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  };
  // ---------------------------------------------------

  useEffect(() => {
    loadInitialData();
    checkLockStatus();
  }, []);
  
  const checkLockStatus = async () => {
    const { data } = await supabase.from('order_locks').select('is_weekly_locked').limit(1).maybeSingle();
    if (data) setIsLocked(data.is_weekly_locked);
  };

  const getDefaultServeType = (satdik, className) => {
    if (satdik === 'Kelompok Bermain' || satdik === 'Raudhatul Athfal') return 'Prasmanan';
    if (className.startsWith('MI 1') || className.startsWith('MI 2') || className.startsWith('MI 3') || className.startsWith('KB') || className.startsWith('RA')) {
      return 'Prasmanan';
    }
    return 'Kotak'; 
  };

  const loadInitialData = async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      let currentSatdik = '';
      
      if (user) {
        const { data: profile } = await supabase.from('profiles').select('satdik_id').eq('id', user.id).single();
        currentSatdik = profile?.satdik_id || '';
        setSatdikName(currentSatdik || 'Semua Unit');
      }

      let query = supabase.from('students').select('name, class_name');
      if (currentSatdik) query = query.eq('satdik_id', currentSatdik);
      
      const { data: students, error } = await query;
      if (error) throw error;

      setAllStudents(students || []);

      const classCounts = {};
      students.forEach(s => {
        const cName = s.class_name || 'Tanpa Kelas';
        classCounts[cName] = (classCounts[cName] || 0) + 1;
      });

      const initialOrders = Object.keys(classCounts).sort().map(cName => ({
        className: cName,
        totalStudents: classCounts[cName],
        absentFasting: 0,
        serveType: getDefaultServeType(currentSatdik, cName),
        menuRequest: '' 
      }));

      setClassOrders(initialOrders);
    } catch (error) {
      alert("Gagal memuat data kelas: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const openStudentModal = (className) => {
    const studentsInClass = allStudents.filter(s => (s.class_name || 'Tanpa Kelas') === className);
    studentsInClass.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    setStudentModal({ isOpen: true, className, students: studentsInClass });
    setStudentSearch('');
    setStudentPage(1);
  };

  const closeStudentModal = () => {
    setStudentModal({ isOpen: false, className: '', students: [] });
  };

  const handleRowChange = (index, field, value) => {
    const newOrders = [...classOrders];
    newOrders[index][field] = value;
    setClassOrders(newOrders);
  };

  const handleBatchApply = (field, value) => {
    if (value === 'IGNORE') return;
    const finalValue = value === 'CLEAR' ? '' : value;
    const newOrders = classOrders.map(order => ({...order, [field]: finalValue}));
    setClassOrders(newOrders);
  };

  const calculateGrandTotal = () => {
    return classOrders.reduce((sum, row) => sum + Math.max(0, row.totalStudents - row.absentFasting), 0);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!orderDate) return alert("Pilih tanggal pesanan terlebih dahulu!");
    
    // Validasi Pagar Tanggal Tambahan di Sisi Sistem (Keamanan Ganda)
    if (orderDate < minDate || orderDate > maxDate) {
      return alert(`⛔ Tanggal tidak valid! Anda hanya diizinkan membuat pesanan untuk Pekan Depan (${formatTanggalIndo(minDate)} s/d ${formatTanggalIndo(maxDate)}).`);
    }

    setSubmitting(true);
    
    try {
      const { data: lockCheck } = await supabase.from('order_locks').select('is_weekly_locked').limit(1).maybeSingle();
      if (lockCheck && lockCheck.is_weekly_locked) {
        setIsLocked(true); 
        setSubmitting(false);
        return alert("⛔ MAAF! Dapur Pusat baru saja menutup akses pesanan. Data Anda tidak dapat dikirim.");
      }

      const { data: { user } } = await supabase.auth.getUser();
      const validOrders = classOrders.filter(row => Math.max(0, row.totalStudents - row.absentFasting) > 0);
      
      if (validOrders.length === 0) {
        setSubmitting(false);
        return alert("Tidak ada porsi yang dipesan. Silakan cek angka Anda.");
      }

      const payloads = validOrders.map(row => ({
        order_date: orderDate,
        satdik_id: satdikName,
        class_name: row.className,
        total_netto: Math.max(0, row.totalStudents - row.absentFasting),
        serve_type: row.serveType,
        special_request: row.menuRequest, 
        status: 'Menunggu',
        user_id: user.id
      }));

      const { error } = await supabase.from('orders').insert(payloads);
      if (error) throw error;

      alert(`Berhasil! Rincian pesanan untuk tanggal ${orderDate} telah dikirim ke Dapur Pusat.`);
      
      const resetOrders = classOrders.map(o => ({
        ...o, absentFasting: 0, serveType: getDefaultServeType(satdikName, o.className), menuRequest: ''
      }));
      setClassOrders(resetOrders);
      setOrderDate('');
      
    } catch (error) {
      alert("Gagal mengirim pesanan: " + error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredModalStudents = studentModal.students.filter(s => 
    (s.name || '').toLowerCase().includes(studentSearch.toLowerCase())
  );
  const totalStudentPages = Math.ceil(filteredModalStudents.length / studentsPerPage) || 1;
  const currentModalStudents = filteredModalStudents.slice((studentPage - 1) * studentsPerPage, studentPage * studentsPerPage);

  return (
    <WakasisLayout title="Pesanan Katering Dinamis">
      <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 flex flex-col">
        
        {/* HEADER */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-8 gap-6 border-b border-slate-100 pb-8">
          <div>
            <h3 className="text-2xl font-bold text-slate-800 tracking-tight">Formulir Pesanan Harian</h3>
            <p className="text-sm text-slate-500 font-medium mt-1">Data kelas ditarik otomatis dari database Master Siswa.</p>
          </div>
          
          <div className="bg-indigo-50 p-4 rounded-2xl border border-indigo-100 w-full lg:w-auto relative overflow-hidden">
             <div className="absolute top-0 right-0 w-16 h-16 bg-indigo-200 rounded-full blur-2xl opacity-50"></div>
             <label className="block text-[10px] font-extrabold text-indigo-400 uppercase tracking-widest mb-2 z-10 relative">Untuk Tanggal / Hari (Pekan Depan)</label>
             
             {/* --- PEMASANGAN PAGAR KALENDER --- */}
             <input 
               type="date" required 
               min={minDate} 
               max={maxDate}
               value={orderDate}
               onChange={(e) => setOrderDate(e.target.value)}
               className="w-full bg-white px-3 py-2 rounded-xl border border-indigo-200 focus:ring-2 focus:ring-indigo-400 outline-none font-bold text-indigo-700 text-base cursor-pointer z-10 relative shadow-sm" 
             />
             {/* --------------------------------- */}
             
             <p className="text-[10px] text-indigo-500/80 font-bold mt-2 z-10 relative leading-tight">
               Sistem dibatasi khusus tgl {formatTanggalIndo(minDate)} s/d {formatTanggalIndo(maxDate)}.
             </p>
          </div>
        </div>

        {/* ALAT BANTU (BATCH APPLY) */}
        <div className="flex flex-wrap items-center gap-4 mb-6 p-4 bg-slate-50 rounded-2xl border border-slate-100">
          <span className="text-xs font-extrabold text-slate-400 uppercase tracking-widest">Terapkan ke Semua Kelas:</span>
          
          <select 
            onChange={(e) => { handleBatchApply('serveType', e.target.value); e.target.value = 'IGNORE'; }}
            className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none"
          >
            <option value="IGNORE">-- Ubah Penyajian --</option>
            <option value="Kotak">Semua Kotak</option>
            <option value="Prasmanan">Semua Prasmanan</option>
          </select>

          <select 
            onChange={(e) => { handleBatchApply('menuRequest', e.target.value); e.target.value = 'IGNORE'; }}
            className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none"
          >
            <option value="IGNORE">-- Ubah Menu / Catatan --</option>
            <option value="CLEAR">Kosongkan Semua Catatan</option>
            <option value="Nasi Kebuli">Semua Nasi Kebuli</option>
            <option value="Nasi Kuning">Semua Nasi Kuning</option>
          </select>
        </div>

        {/* TABEL MATRIX DINAMIS */}
        <div className="overflow-x-auto flex-1 mb-8">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Nama Kelas</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-center">Total Siswa<br/>(Dari DB)</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-center">Tdk Makan<br/>(Sakit/Puasa)</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-center">Porsi<br/>Bersih</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Tipe Penyajian</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Catatan / Instruksi Khusus</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" className="text-center p-8 text-slate-400 font-medium text-sm">Mensinkronkan data kelas...</td></tr>
              ) : classOrders.length === 0 ? (
                <tr><td colSpan="6" className="text-center p-8 text-slate-400 font-medium text-sm">Tidak ada data kelas untuk Unit {satdikName}. Hubungi Admin.</td></tr>
              ) : (
                classOrders.map((row, index) => {
                  const netto = Math.max(0, row.totalStudents - row.absentFasting);
                  return (
                    <tr key={index} className="group hover:bg-slate-50/50 transition-colors">
                      <td className="p-4 border-b border-slate-50 group-last:border-0">
                        <span className="bg-indigo-100 text-indigo-700 px-3 py-1.5 rounded-lg text-sm font-black uppercase tracking-wider">{row.className}</span>
                      </td>
                      
                      <td className="p-4 text-center border-b border-slate-50 group-last:border-0">
                        <button 
                          type="button"
                          onClick={() => openStudentModal(row.className)}
                          className="inline-flex items-center justify-center gap-2 w-full px-3 py-2 bg-indigo-50 hover:bg-indigo-100 border border-indigo-100 hover:border-indigo-300 text-indigo-700 rounded-xl transition-all shadow-sm active:scale-95 group/btn"
                          title="Klik untuk intip daftar nama siswa"
                        >
                          <span className="text-lg font-black">{row.totalStudents}</span>
                          <span className="text-sm opacity-50 group-hover/btn:opacity-100 transition-opacity">👁️</span>
                        </button>
                      </td>
                      
                      <td className="p-4 text-center border-b border-slate-50 group-last:border-0">
                        <input 
                          type="number" min="0" max={row.totalStudents}
                          value={row.absentFasting || ''}
                          onChange={(e) => handleRowChange(index, 'absentFasting', parseInt(e.target.value) || 0)}
                          className="w-20 px-3 py-2 bg-rose-50 border-none rounded-xl text-center focus:ring-2 focus:ring-rose-500 outline-none font-bold text-rose-700"
                        />
                      </td>

                      <td className="p-4 text-center border-b border-slate-50 group-last:border-0">
                        <span className="text-xl font-black text-slate-800">{netto}</span>
                      </td>

                      <td className="p-4 border-b border-slate-50 group-last:border-0">
                        <select 
                          value={row.serveType}
                          onChange={(e) => handleRowChange(index, 'serveType', e.target.value)}
                          className="w-full px-3 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-slate-700 text-sm"
                        >
                          <option value="Kotak">Kotak (Box)</option>
                          <option value="Prasmanan">Prasmanan</option>
                        </select>
                      </td>

                      <td className="p-4 border-b border-slate-50 group-last:border-0">
                        <input 
                          type="text" list="menu-options"
                          value={row.menuRequest}
                          onChange={(e) => handleRowChange(index, 'menuRequest', e.target.value)}
                          className="w-full min-w-[280px] px-3 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-slate-700 text-sm placeholder:text-xs placeholder:font-medium placeholder:text-slate-400"
                          placeholder="Contoh: Kirim jam 08.00 ke Monas / Nasi Kuning"
                        />
                        <datalist id="menu-options">
                          <option value="Nasi Kebuli" />
                          <option value="Nasi Kuning" />
                          <option value="Menu Alergi Telur" />
                        </datalist>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* FOOTER */}
        <div className="mt-auto pt-6 border-t border-slate-100 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600 flex items-center justify-center text-white text-xl shadow-lg shadow-indigo-600/30">🍲</div>
            <div>
              <p className="text-xs font-extrabold text-slate-400 uppercase tracking-widest">Grand Total Hari Ini</p>
              <p className="text-3xl font-black text-slate-800 tracking-tight">{calculateGrandTotal()} <span className="text-lg font-bold text-slate-400">Porsi Bersih</span></p>
            </div>
          </div>

          {isLocked ? (
            <div className="mt-8 bg-rose-50 p-6 rounded-2xl border border-rose-200 text-center shadow-sm max-w-xl mx-auto flex-1">
              <span className="text-3xl mb-2 block">🔐</span>
              <p className="text-sm font-bold text-rose-600 uppercase tracking-widest">Akses Pesanan Ditutup</p>
              <p className="text-xs text-rose-500 font-medium mt-2">Dapur Pusat sudah merekap pesanan. Anda tidak dapat melakukan perubahan data. Silakan hubungi Koordinator Pantry.</p>
            </div>
          ) : (
            <div className="mt-8 flex justify-end flex-1">
              <button 
                onClick={handleSubmit} disabled={submitting}
                className="px-8 py-4 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-2xl font-bold shadow-lg shadow-blue-600/30 transition flex items-center gap-2"
              >
                {submitting ? "Menyimpan Data..." : "💾 Simpan & Ajukan Pesanan"}
              </button>
            </div>
          )}
        </div>

      </div>

      {/* --- MODAL INTIP DAFTAR SISWA --- */}
      {studentModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white rounded-[2rem] w-full max-w-md overflow-hidden shadow-2xl flex flex-col max-h-[85vh] border border-white/20">
            
            {/* Header Modal */}
            <div className="p-6 bg-indigo-600 text-white flex justify-between items-center shrink-0">
              <div>
                <h3 className="text-xl font-black uppercase tracking-widest">Daftar Siswa</h3>
                <p className="text-sm font-medium opacity-90 mt-1">
                  Kelas <span className="font-bold bg-white/20 px-2 py-0.5 rounded">{studentModal.className}</span> ({studentModal.students.length} Orang)
                </p>
              </div>
              <button onClick={closeStudentModal} className="w-8 h-8 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/30 text-white transition">
                ✕
              </button>
            </div>

            <div className="p-6 flex-1 overflow-y-auto bg-slate-50/50">
              {/* Fitur Search */}
              <input 
                type="text" 
                placeholder="🔍 Cari nama siswa..." 
                value={studentSearch} 
                onChange={e => {setStudentSearch(e.target.value); setStudentPage(1);}} 
                className="w-full px-5 py-3 mb-4 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm transition" 
              />
              
              {/* List Nama Siswa */}
              <div className="space-y-2">
                {currentModalStudents.length === 0 ? (
                  <p className="text-center p-6 text-slate-400 font-medium text-sm border-2 border-dashed border-slate-200 rounded-xl">Siswa tidak ditemukan.</p>
                ) : (
                  currentModalStudents.map((s, idx) => (
                    <div key={idx} className="p-4 bg-white border border-slate-100 rounded-xl flex items-center gap-4 hover:border-indigo-200 transition shadow-sm group">
                      <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-500 flex items-center justify-center font-black text-xs shrink-0 group-hover:bg-indigo-500 group-hover:text-white transition">
                        {(studentPage - 1) * studentsPerPage + idx + 1}
                      </div>
                      <p className="font-bold text-slate-700">{s.name || <span className="text-slate-400 italic">Tanpa Nama</span>}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Fitur Pagination Pop-up */}
            {totalStudentPages > 1 && (
              <div className="p-4 bg-white border-t border-slate-100 flex justify-between items-center shrink-0">
                <button 
                  onClick={() => setStudentPage(p => Math.max(1, p - 1))} 
                  disabled={studentPage === 1} 
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-600 font-bold text-xs rounded-xl transition"
                >
                  ← Prev
                </button>
                <span className="text-xs font-bold text-slate-400">Hal {studentPage} / {totalStudentPages}</span>
                <button 
                  onClick={() => setStudentPage(p => Math.min(totalStudentPages, p + 1))} 
                  disabled={studentPage === totalStudentPages} 
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-600 font-bold text-xs rounded-xl transition"
                >
                  Next →
                </button>
              </div>
            )}

            {/* Tombol Tutup Bawah */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 shrink-0">
              <button onClick={closeStudentModal} className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-sm shadow-md transition">
                Tutup Pengecekan
              </button>
            </div>
            
          </div>
        </div>
      )}

    </WakasisLayout>
  );
}