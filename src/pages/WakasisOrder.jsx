import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { extractGradeLevel, getServeType } from '../lib/dataUtils';
import WakasisLayout from '../components/WakasisLayout';
import { useProfile } from '../hooks/useProfile'; // Sesuaikan path-nya jika perlu

export default function WakasisOrder() {
  const { profile } = useProfile(); // Ambil data profile dari hook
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

  const [batchTarget, setBatchTarget] = useState('');
  const [batchAction, setBatchAction] = useState('libur');
  const [batchValue, setBatchValue] = useState('');

  const getNextWeekRange = () => {
    const today = new Date();
    const day = today.getDay(); 
    
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const currentMonday = new Date(today);
    currentMonday.setDate(today.getDate() + diffToMonday);
    
    const nextMonday = new Date(currentMonday);
    nextMonday.setDate(currentMonday.getDate() + 7);
    
    const nextSaturday = new Date(nextMonday);
    nextSaturday.setDate(nextMonday.getDate() + 5);
    
    const formatDate = (d) => {
      let month = '' + (d.getMonth() + 1);
      let day = '' + d.getDate();
      const year = d.getFullYear();
      if (month.length < 2) month = '0' + month;
      if (day.length < 2) day = '0' + day;
      return [year, month, day].join('-');
    };

    return { minDate: formatDate(nextMonday), maxDate: formatDate(nextSaturday) };
  };

  const { minDate, maxDate } = getNextWeekRange();

  const formatTanggalIndo = (tgl) => {
    if (!tgl) return '';
    const dateObj = new Date(tgl + 'T00:00:00'); 
    return dateObj.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  useEffect(() => {
    loadInitialData();
    checkLockStatus();
  }, []);
  
  const checkLockStatus = async () => {
    const { data } = await supabase.from('order_locks').select('is_weekly_locked').limit(1).maybeSingle();
    if (data) setIsLocked(data.is_weekly_locked);
  };

  const getDefaultServeType = (satdik, className) => {
    // Memanggil otak utama di dataUtils.js
    return getServeType(satdik, className);
  };

  // --- FUNGSI BARU: PENENTU JAM PENGIRIMAN OTOMATIS ---
  const getDefaultMenuRequest = (satdik, className) => {
    const sName = (satdik || '').toLowerCase();
    const cName = (className || '').trim();

    // 1. KB & RA (Selalu 07.00)
    if (sName.includes('kelompok bermain') || sName.includes('raudhatul athfal')) {
      return "Kirim Jam 07.00 WIB";
    } 
    // 2. MI (Pemisah Kelas Rendah & Tinggi)
    else if (sName.includes('madrasah ibtidaiyah')) {
      // Regex ^[123] mendeteksi awalan 1, 2, atau 3
      if (/^[123]/.test(cName)) {
        return "Kirim Jam 07.00 WIB";
      } 
      // Regex ^[456] mendeteksi awalan 4, 5, atau 6
      else if (/^[456]/.test(cName)) {
        return "Kirim Jam 09.00 WIB";
      }
    } 
    // 3. MTs & MA (Selalu 09.00)
    else if (sName.includes('tsanawiyah') || sName.includes('aliyah')) {
      return "Kirim Jam 09.00 WIB";
    }
    return "";
  };
  // ---------------------------------------------------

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

      // ==== REVISI TOTAL: PENGAMBILAN DATA BERDASARKAN VIRTUAL MERGE ====
      let query = supabase.from('students')
        .select('name, class_name, satdik_id') // 🌟 Wajib tarik satdik_id asli siswa
        .eq('is_catering_active', true)    // Hanya yang ikut katering
        .eq('academic_status', 'Aktif');    // Hanya yang masih berstatus siswa aktif

      // Jika profil Wakasis adalah gabungan (KB & RA / PAUD), tarik kedua unit sekaligus!
      const sLower = currentSatdik.toLowerCase();
      if (sLower === 'kb & ra' || sLower === 'paud' || sLower.includes('kb & ra')) {
        query = query.in('satdik_id', ['Kelompok Bermain', 'Raudhatul Athfal']);
      } else if (currentSatdik) {
        query = query.ilike('satdik_id', currentSatdik);
      }
      
      const { data: students, error } = await query;
      if (error) throw error;
      // =================================================================

      setAllStudents(students || []);

      const classCounts = {};
      const classSatdikMap = {}; // Penampung satdik asli per kelas

      students.forEach(s => {
        const cName = s.class_name || 'Tanpa Kelas';
        classCounts[cName] = (classCounts[cName] || 0) + 1;
        if (s.satdik_id) classSatdikMap[cName] = s.satdik_id;
      });

      const initialOrders = Object.keys(classCounts).sort().map(cName => {
        const actualSatdik = classSatdikMap[cName] || currentSatdik;
        
        return {
          className: cName,
          actualSatdik: actualSatdik, // 🌟 Simpan satdik asli
          totalStudents: classCounts[cName],
          absentFasting: 0,
          serveType: getDefaultServeType(actualSatdik, cName),
          menuRequest: getDefaultMenuRequest(actualSatdik, cName) // Fitur Jam Otomatis tetap aktif!
        };
      });

      setClassOrders(initialOrders);
    } catch (error) {
      alert("Gagal memuat data kelas: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  // --- FUNGSI BARU: CEK & LOAD DATA EXISTING ---
  const handleDateChange = async (e) => {
    const selectedDate = e.target.value;
    setOrderDate(selectedDate);
    
    if (!selectedDate) {
      resetFormToDefault();
      return;
    }

    setLoading(true);
    try {
      // 🌟 REVISI VIRTUAL MERGE: Cek pesanan berdasarkan satdik asli
      let orderQuery = supabase
        .from('orders')
        .select('*')
        .eq('order_date', selectedDate);

      const sLower = satdikName.toLowerCase();
      if (sLower === 'kb & ra' || sLower === 'paud' || sLower.includes('kb & ra')) {
        orderQuery = orderQuery.in('satdik_id', ['Kelompok Bermain', 'Raudhatul Athfal']);
      } else {
        orderQuery = orderQuery.ilike('satdik_id', satdikName);
      }

      const { data: existingOrders, error } = await orderQuery;

      if (error) throw error;

      if (existingOrders && existingOrders.length > 0) {
        // Jika sudah ada, beri peringatan
        const isEdit = window.confirm(`⚠️ Peringatan!\n\nAnda sudah pernah mengirim pesanan untuk tanggal ${formatTanggalIndo(selectedDate)}.\n\nApakah Anda ingin memuat ulang data tersebut untuk DIEDIT?`);
        
        if (isEdit) {
          // Timpa data form dengan data dari database
          const updatedClassOrders = classOrders.map(cls => {
            const existing = existingOrders.find(o => o.class_name === cls.className);
            if (existing) {
              return {
                ...cls,
                absentFasting: cls.totalStudents - (existing.total_netto || 0),
                serveType: existing.serve_type || getDefaultServeType(cls.actualSatdik, cls.className),
                menuRequest: existing.special_request === 'Libur' ? '' : (existing.special_request || '') 
              };
            }
            return {
              ...cls, 
              absentFasting: 0, 
              serveType: getDefaultServeType(cls.actualSatdik, cls.className), 
              menuRequest: getDefaultMenuRequest(cls.actualSatdik, cls.className) 
            };
          });
          setClassOrders(updatedClassOrders);
        } else {
          // Jika batal edit, kosongkan tanggal
          setOrderDate('');
          resetFormToDefault();
        }
      } else {
        // Jika tanggal kosong (belum pernah pesan), pastikan form bersih
        resetFormToDefault();
      }
    } catch (error) {
      console.error("Gagal mengecek pesanan existing:", error);
    } finally {
      setLoading(false);
    }
  };

  // Fungsi resetFormToDefault juga diubah
  const resetFormToDefault = () => {
    const resetOrders = classOrders.map(o => ({
      ...o, 
      absentFasting: 0, 
      serveType: getDefaultServeType(satdikName, o.className), 
      // --- REVISI: Kembalikan ke default jam ---
      menuRequest: getDefaultMenuRequest(satdikName, o.className) 
    }));
    setClassOrders(resetOrders);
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

  const executeBatch = () => {
    if ((batchAction === 'penyajian' || batchAction === 'catatan') && batchValue === '') {
      const confirmEmpty = window.confirm("Anda membiarkan isian kosong. Ini akan mengosongkan/mereset data. Lanjutkan?");
      if (!confirmEmpty) return;
    }

    const newOrders = [...classOrders];
    let appliedCount = 0;

    newOrders.forEach((row, i) => {
      let isMatch = false;
      if (batchTarget === '') {
        isMatch = true;
      } else {
        const isExact = row.className === batchTarget;
        
        // REVISI BARU: Cek kecocokan tingkat menggunakan fungsi sapu jagat
        const isTingkatMatch = extractTingkat(row.className) === batchTarget;
        
        if (isExact || isTingkatMatch) isMatch = true;
      }
      
      if (isMatch) {
        appliedCount++;
        if (batchAction === 'libur') {
          newOrders[i].absentFasting = row.totalStudents;
          newOrders[i].menuRequest = 'Libur';
        } else if (batchAction === 'batal_libur') {
          newOrders[i].absentFasting = 0;
          newOrders[i].menuRequest = '';
        } else if (batchAction === 'penyajian') {
          if (batchValue) newOrders[i].serveType = batchValue;
        } else if (batchAction === 'catatan') {
          newOrders[i].menuRequest = batchValue;
        }
      }
    });

    setClassOrders(newOrders);
    alert(`Sukses! Perubahan berhasil diterapkan ke ${appliedCount} kelas.`);
  };

  // 🧠 FUNGSI SAPU JAGAT: Ekstrak Tingkat/Angkatan dari Segala Format Kelas
  const extractTingkat = (className) => {
    const name = String(className || '').trim();
    
    // 1. Jika diawali angka (Cth: "1A", "10B" -> jadi "1", "10")
    const digitMatch = name.match(/^(\d+)/);
    if (digitMatch) return digitMatch[1];
    
    // 2. Jika huruf langsung nempel angka (Cth: "A1", "B6", "A6" -> jadi "A", "B")
    const letterDigitMatch = name.match(/^([a-zA-Z]+)(?=\d)/);
    if (letterDigitMatch) return letterDigitMatch[1];
    
    // 3. Jika menggunakan separator strip (Cth: "X-A", "XI-B" -> jadi "X", "XI")
    if (name.includes('-')) return name.split('-')[0].trim();
    
    // 4. Jika menggunakan spasi (Cth: "BB 1", "TK A" -> jadi "BB", "TK")
    return name.split(' ')[0];
  };

  // --- REVISI: Menggunakan fungsi sapu jagat untuk Dropdown Angkatan ---
  const uniquePrefixes = Array.from(new Set(classOrders.map(c => extractTingkat(c.className))));

  const calculateGrandTotal = () => {
    return classOrders.reduce((sum, row) => sum + Math.max(0, row.totalStudents - row.absentFasting), 0);
  };

  const handleSubmit = async () => {
    // 1. Validasi
    if (!profile) return alert("Data profil belum dimuat.");
    if (!orderDate) return alert("Pilih tanggal pesanan (Untuk Tanggal / Hari) terlebih dahulu!");
    
    setSubmitting(true);
    try {
      // 2. Kumpulkan daftar satdik unik yang ada di layar saat ini (Misal: ['Kelompok Bermain', 'Raudhatul Athfal'])
      const satdikAsliList = [...new Set(classOrders.map(row => row.actualSatdik))];

      // 3. Format data sesuai tabel 'orders' di Supabase
      const payloadData = classOrders.map(row => ({
        satdik_id: row.actualSatdik, // 🌟 KUNCI SUKSES: Gunakan nama Satdik asli, bukan 'KB & RA'
        class_name: row.className,
        order_date: orderDate,
        total_students: row.totalStudents,
        total_netto: Math.max(0, row.totalStudents - row.absentFasting),
        serve_type: row.serveType,
        status: 'Menunggu', // Default status pesanan baru
        special_request: row.menuRequest
      }));

      // 4. HAPUS pesanan lama di tanggal tersebut HANYA untuk satdik yang bersangkutan (Mencegah Double Order)
      await supabase.from('orders')
        .delete()
        .in('satdik_id', satdikAsliList)
        .eq('order_date', orderDate);

      // 5. INSERT pesanan yang baru/diupdate
      const { error } = await supabase.from('orders').insert(payloadData);

      if (error) throw error;
      alert("Pesanan berhasil diperbarui dan dikirim ke Dapur!");
    } catch (err) {
      console.error("Gagal update:", err.message);
      alert("Error: " + err.message);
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
        
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-8 gap-6 border-b border-slate-100 pb-8">
          <div>
            <h3 className="text-2xl font-bold text-slate-800 tracking-tight">Formulir Pesanan Harian</h3>
            <p className="text-sm text-slate-500 font-medium mt-1">Data kelas ditarik otomatis dari database Master Siswa.</p>
          </div>
          
          <div className="bg-indigo-50 p-4 rounded-2xl border border-indigo-100 w-full lg:w-auto relative overflow-hidden">
             <div className="absolute top-0 right-0 w-16 h-16 bg-indigo-200 rounded-full blur-2xl opacity-50"></div>
             <label className="block text-[10px] font-extrabold text-indigo-400 uppercase tracking-widest mb-2 z-10 relative">Untuk Tanggal / Hari (Pekan Depan)</label>
             <input 
               type="date" required 
               min={minDate} 
               max={maxDate}
               value={orderDate}
               onChange={handleDateChange} // <--- MENGGUNAKAN FUNGSI BARU DI SINI
               className="w-full bg-white px-3 py-2 rounded-xl border border-indigo-200 focus:ring-2 focus:ring-indigo-400 outline-none font-bold text-indigo-700 text-base cursor-pointer z-10 relative shadow-sm" 
             />
             <p className="text-[10px] text-indigo-500/80 font-bold mt-2 z-10 relative leading-tight">
               Sistem dibatasi khusus tgl {formatTanggalIndo(minDate)} s/d {formatTanggalIndo(maxDate)}.
             </p>
          </div>
        </div>

        <div className="mb-8 p-6 bg-slate-50 rounded-[2rem] border border-slate-100 flex flex-col lg:flex-row gap-4 items-end shadow-sm">
          <div className="flex-1 w-full">
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">1. Pilih Target Kelas</label>
            <select value={batchTarget} onChange={e => setBatchTarget(e.target.value)} className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-indigo-500 transition">
              <option value="">✅ Semua Kelas di Unit Ini</option>
              <optgroup label="Berdasarkan Tingkat/Angkatan:">
                {uniquePrefixes.map(prefix => (
                  <option key={prefix} value={prefix}>Semua Kelas {prefix}</option>
                ))}
              </optgroup>
              <optgroup label="Kelas Spesifik:">
                {classOrders.map(c => (
                  <option key={c.className} value={c.className}>Hanya {c.className}</option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className="flex-1 w-full">
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">2. Pilih Aksi Masal</label>
            <select value={batchAction} onChange={e => {setBatchAction(e.target.value); setBatchValue('');}} className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-indigo-500 transition">
              <option value="libur">🏖️ Set Libur (Nol Porsi)</option>
              <option value="batal_libur">🏫 Batal Libur (Masuk Full)</option>
              <option value="penyajian">🍱 Ubah Tipe Penyajian</option>
              <option value="catatan">📝 Ubah Catatan / Instruksi Khusus</option>
            </select>
          </div>

          {(batchAction === 'penyajian' || batchAction === 'catatan') && (
            <div className="flex-1 w-full animate-fade-in">
              <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">
                {batchAction === 'penyajian' ? 'Pilih Tipe' : 'Ketik Catatan'}
              </label>
              {batchAction === 'penyajian' ? (
                <select value={batchValue} onChange={e => setBatchValue(e.target.value)} className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-indigo-500 transition">
                  <option value="">-- Kosongkan/Reset --</option>
                  <option value="Kotak">Kotak (Box)</option>
                  <option value="Prasmanan">Prasmanan</option>
                </select>
              ) : (
                <input type="text" value={batchValue} onChange={e => setBatchValue(e.target.value)} placeholder="Contoh: Menu Nasi Kuning" className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-indigo-500 transition" />
              )}
            </div>
          )}

          <div className="w-full lg:w-auto">
             <button type="button" onClick={executeBatch} className="w-full lg:w-auto px-8 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl shadow-lg shadow-indigo-600/30 transition-all active:scale-95 whitespace-nowrap">
               Terapkan Cepat ⚡
             </button>
          </div>
        </div>

        <div className="overflow-x-auto flex-1 mb-8">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Nama Kelas</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-center">Total Siswa<br/>(Dari DB)</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-center">Tdk Makan<br/>(Sakit/Libur)</th>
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
                  const isHoliday = netto === 0;

                  return (
                    <tr key={index} className={`group transition-colors ${isHoliday ? 'bg-rose-50/40 hover:bg-rose-50/70' : 'hover:bg-slate-50/50'}`}>
                      <td className="p-4 border-b border-slate-50 group-last:border-0">
                        <span className={`px-3 py-1.5 rounded-lg text-sm font-black uppercase tracking-wider ${isHoliday ? 'bg-rose-100 text-rose-700' : 'bg-indigo-100 text-indigo-700'}`}>
                          {row.className}
                        </span>
                      </td>
                      
                      <td className="p-4 text-center border-b border-slate-50 group-last:border-0">
                        <button 
                          type="button"
                          onClick={() => openStudentModal(row.className)}
                          className={`inline-flex items-center justify-center gap-2 w-full px-3 py-2 rounded-xl transition-all shadow-sm active:scale-95 group/btn ${isHoliday ? 'bg-rose-50 text-rose-600 border border-rose-100' : 'bg-indigo-50 hover:bg-indigo-100 border border-indigo-100 hover:border-indigo-300 text-indigo-700'}`}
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
                          className={`w-20 px-3 py-2 border-none rounded-xl text-center focus:ring-2 outline-none font-bold ${isHoliday ? 'bg-white text-rose-700 ring-2 ring-rose-300' : 'bg-rose-50 focus:ring-rose-500 text-rose-700'}`}
                        />
                      </td>

                      <td className="p-4 text-center border-b border-slate-50 group-last:border-0">
                        <span className={`text-xl font-black ${isHoliday ? 'text-rose-600' : 'text-slate-800'}`}>{netto}</span>
                      </td>

                      <td className="p-4 border-b border-slate-50 group-last:border-0">
                        <select 
                          value={row.serveType}
                          onChange={(e) => handleRowChange(index, 'serveType', e.target.value)}
                          disabled={isHoliday}
                          className="w-full px-3 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-slate-700 text-sm disabled:opacity-50"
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
                          className={`w-full min-w-[280px] px-3 py-2 border-none rounded-xl focus:ring-2 outline-none font-bold text-sm ${isHoliday ? 'bg-white text-rose-700 focus:ring-rose-400 placeholder:text-rose-300' : 'bg-slate-50 text-slate-700 focus:ring-indigo-500 placeholder:text-slate-400'}`}
                          placeholder={isHoliday ? "Isi alasan libur (Opsional)" : "Contoh: Kirim jam 08.00 ke Monas / Nasi Kuning"}
                        />
                        <datalist id="menu-options">
                          <option value="Libur Nasional" />
                          <option value="Study Tour" />
                          <option value="Nasi Kuning" />
                        </datalist>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-auto pt-6 border-t border-slate-100 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-xl shadow-lg ${calculateGrandTotal() === 0 ? 'bg-rose-500 shadow-rose-500/30' : 'bg-indigo-600 shadow-indigo-600/30'} text-white`}>
              {calculateGrandTotal() === 0 ? '🏖️' : '🍲'}
            </div>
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
                className={`px-8 py-4 text-white rounded-2xl font-bold shadow-lg transition flex items-center gap-2 ${calculateGrandTotal() === 0 ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/30' : 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/30'} disabled:bg-slate-300`}
              >
                {submitting ? "Menyimpan Data..." : "💾 Simpan & Ajukan Pesanan"}
              </button>
            </div>
          )}
        </div>

      </div>

      {studentModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white rounded-[2rem] w-full max-w-md overflow-hidden shadow-2xl flex flex-col max-h-[85vh] border border-white/20">
            <div className="p-6 bg-indigo-600 text-white flex justify-between items-center shrink-0">
              <div>
                <h3 className="text-xl font-black uppercase tracking-widest">Daftar Siswa</h3>
                <p className="text-sm font-medium opacity-90 mt-1">
                  Kelas <span className="font-bold bg-white/20 px-2 py-0.5 rounded">{studentModal.className}</span> ({studentModal.students.length} Orang)
                </p>
              </div>
              <button onClick={closeStudentModal} className="w-8 h-8 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/30 text-white transition">✕</button>
            </div>

            <div className="p-6 flex-1 overflow-y-auto bg-slate-50/50">
              <input type="text" placeholder="🔍 Cari nama siswa..." value={studentSearch} onChange={e => {setStudentSearch(e.target.value); setStudentPage(1);}} className="w-full px-5 py-3 mb-4 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm transition" />
              <div className="space-y-2">
                {currentModalStudents.length === 0 ? (
                  <p className="text-center p-6 text-slate-400 font-medium text-sm border-2 border-dashed border-slate-200 rounded-xl">Siswa tidak ditemukan.</p>
                ) : (
                  currentModalStudents.map((s, idx) => (
                    <div key={idx} className="p-4 bg-white border border-slate-100 rounded-xl flex items-center gap-4 hover:border-indigo-200 transition shadow-sm group">
                      <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-500 flex items-center justify-center font-black text-xs shrink-0 group-hover:bg-indigo-500 group-hover:text-white transition">{(studentPage - 1) * studentsPerPage + idx + 1}</div>
                      <p className="font-bold text-slate-700">{s.name || <span className="text-slate-400 italic">Tanpa Nama</span>}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {totalStudentPages > 1 && (
              <div className="p-4 bg-white border-t border-slate-100 flex justify-between items-center shrink-0">
                <button onClick={() => setStudentPage(p => Math.max(1, p - 1))} disabled={studentPage === 1} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-600 font-bold text-xs rounded-xl transition">← Prev</button>
                <span className="text-xs font-bold text-slate-400">Hal {studentPage} / {totalStudentPages}</span>
                <button onClick={() => setStudentPage(p => Math.min(totalStudentPages, p + 1))} disabled={studentPage === totalStudentPages} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-600 font-bold text-xs rounded-xl transition">Next →</button>
              </div>
            )}

            <div className="p-4 bg-slate-50 border-t border-slate-100 shrink-0">
              <button onClick={closeStudentModal} className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-sm shadow-md transition">Tutup Pengecekan</button>
            </div>
          </div>
        </div>
      )}

    </WakasisLayout>
  );
}