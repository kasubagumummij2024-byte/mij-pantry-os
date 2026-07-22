import { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import AdminLayout from '../components/AdminLayout';
import * as XLSX from 'xlsx'; 

export default function StudentsManagement() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null); 
  const mutateInputRef = useRef(null); 
  
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSatdik, setFilterSatdik] = useState('');
  const [filterClass, setFilterClass] = useState('');

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalData, setTotalData] = useState(0); 
  const itemsPerPage = 10; 

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editData, setEditData] = useState({ id: '', nis: '', name: '', satdik_id: '', class_name: '', is_catering_active: true, academic_status: 'Aktif' });

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newData, setNewData] = useState({ nis: '', name: '', satdik_id: '', class_name: '', is_catering_active: true, academic_status: 'Aktif' });

  // --- STATE BARU: GRAFIK STATISTIK (Ini state kawan yang sudah ada, JANGAN DIHAPUS) ---
  const [stats, setStats] = useState({
    total: 0, ikut: 0, tidakIkut: 0, belumKonfirmasi: 0
  });

  // 👇 TAMBAHKAN DUA BARIS KODE INI TEPAT DI BAWAH STATE DI ATAS 👇
  const [breakdownStats, setBreakdownStats] = useState({ ikut: {}, tidakIkut: {}, belumKonfirmasi: {} });
  const [detailModal, setDetailModal] = useState({ isOpen: false, title: '', classes: {}, colorClass: '' });

  // 👇 GANTIKAN SELURUH FUNGSI fetchGlobalStats LAMA DENGAN INI 👇
  const fetchGlobalStats = async () => {
    try {
      const { data: studentsData, error: studentError } = await supabase
        .from('students')
        .select('id, nis, satdik_id, class_name, is_catering_active')
        .eq('academic_status', 'Aktif');

      if (studentError) throw studentError;

      const { data: regData, error: regError } = await supabase.rpc('get_catering_registrations_log');
      if (regError) throw regError;

      const submittedNis = new Set();
      if (regData) {
        regData.forEach(log => {
          if (log.nis) submittedNis.add(String(log.nis).trim().toLowerCase());
        });
      }

      let ikut = 0, tidakIkut = 0, belumKonfirmasi = 0;
      
      // Struktur wadah baru untuk rincian per satdik & kelas
      const breakdown = { ikut: {}, tidakIkut: {}, belumKonfirmasi: {} };
      
      const addToBreakdown = (category, satdikName, className) => {
        const sName = satdikName || 'Lainnya';
        const cName = className || 'Umum';
        if (!breakdown[category][sName]) breakdown[category][sName] = {};
        if (!breakdown[category][sName][cName]) breakdown[category][sName][cName] = 0;
        breakdown[category][sName][cName]++;
      };

      studentsData.forEach(s => {
        const satdik = String(s.satdik_id || '').trim();
        const satdikLow = satdik.toLowerCase();
        const kelas = String(s.class_name || '').trim();
        const kelasUpper = kelas.toUpperCase();
        const sNis = String(s.nis || '').trim().toLowerCase();
        
        let isMandatory = false;
        
        if (satdikLow === 'kelompok bermain' || satdikLow === 'raudhatul athfal') {
          isMandatory = true;
        } else if (satdikLow === 'madrasah ibtidaiyah') {
          const match = kelasUpper.match(/\d+/);
          if (match && parseInt(match[0], 10) >= 1 && parseInt(match[0], 10) <= 3) {
            isMandatory = true;
          }
        }

        if (isMandatory) {
          if (s.is_catering_active === true) {
            ikut++; addToBreakdown('ikut', satdik, kelas);
          } else {
            tidakIkut++; addToBreakdown('tidakIkut', satdik, kelas);
          }
        } else {
          if (s.is_catering_active === true) {
            ikut++; addToBreakdown('ikut', satdik, kelas);
          } else {
            const hasSubmittedForm = submittedNis.has(sNis);
            if (hasSubmittedForm) {
              tidakIkut++; addToBreakdown('tidakIkut', satdik, kelas);
            } else {
              belumKonfirmasi++; addToBreakdown('belumKonfirmasi', satdik, kelas);
            }
          }
        }
      });

      setStats({ total: studentsData.length, ikut, tidakIkut, belumKonfirmasi });
      setBreakdownStats(breakdown); // Simpan rincian ke dalam state
    } catch (err) {
      console.error("Gagal menarik data statistik:", err);
    }
  };

  useEffect(() => {
    fetchStudents();
  }, [page, searchQuery, filterSatdik, filterClass]); 

  const fetchStudents = async () => {
    setLoading(true);
    const from = (page - 1) * itemsPerPage;
    const to = from + itemsPerPage - 1;

    let query = supabase.from('students').select('*', { count: 'exact' });

    if (searchQuery) {
      query = query.or(`name.ilike.%${searchQuery}%,nis.ilike.%${searchQuery}%`);
    }
    if (filterSatdik) {
      query = query.ilike('satdik_id', `%${filterSatdik}%`);
    }
    if (filterClass) {
      query = query.ilike('class_name', `%${filterClass}%`);
    }

    const { data, error, count } = await query
      .order('class_name', { ascending: true })
      .range(from, to);

    if (error) alert("Gagal mengambil data: " + error.message);
    else {
      setStudents(data);
      setTotalPages(Math.ceil(count / itemsPerPage));
      setTotalData(count || 0); 
    }
    setLoading(false);
    
    // Panggil fungsi statistik di sini agar grafik OTOMATIS UPDATE 
    // setiap kali tabel memuat data baru (termasuk saat tambah/edit/hapus)
    fetchGlobalStats(); 
  };

  const resetFilters = () => {
    setSearchQuery('');
    setFilterSatdik('');
    setFilterClass('');
    setPage(1);
  };

  const handleDownloadTemplate = () => {
    const link = document.createElement('a');
    link.href = '/Template_Upload_Siswa.xlsx'; 
    link.setAttribute('download', 'Template_Upload_Siswa.xlsx'); 
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportForMutation = async () => {
    setLoading(true);
    try {
      const { data: allStudents, error } = await supabase
        .from('students')
        .select('*')
        .order('satdik_id', { ascending: true })
        .order('class_name', { ascending: true });

      if (error) throw error;
      if (!allStudents || allStudents.length === 0) return alert("Tidak ada data siswa.");

      const excelRows = allStudents.map((s) => ({
        'ID_SISTEM_JANGAN_DIUBAH': s.id, 
        'Unit_Satdik': s.satdik_id || '',
        'Kelas_Saat_Ini': s.class_name || '',
        'Nama_Siswa': s.name || '',
        'Ikut_Katering_Tahun_Depan': s.is_catering_active ? 'YA' : 'TIDAK',
        'Status_Akademik': s.academic_status || 'Aktif' 
      }));

      const worksheet = XLSX.utils.json_to_sheet(excelRows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Master_Siswa");

      const max_width = excelRows.reduce((w, r) => Math.max(w, r.Nama_Siswa.length), 15);
      worksheet['!cols'] = [{ wch: 36 }, { wch: 20 }, { wch: 15 }, { wch: max_width }, { wch: 25 }, { wch: 18 }];

      XLSX.writeFile(workbook, `File_Mutasi_Siswa_MIJ_${new Date().getFullYear()}.xlsx`);
    } catch (error) {
      alert("Gagal mengunduh file mutasi: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleImportMutation = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    setUploading(true);

    reader.onload = async (evt) => {
      try {
        const bstr = evt.target.result;
        const workbook = XLSX.read(bstr, { type: 'binary' });
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];
        const jsonRows = XLSX.utils.sheet_to_json(worksheet);

        if (jsonRows.length === 0) throw new Error("File Excel kosong.");

        const isConfirm = window.confirm(`Sistem mendeteksi ${jsonRows.length} data mutasi di Excel.\n\nApakah Anda yakin ingin memproses mutasi massal ini? Ini akan memperbarui kelas dan status katering seluruh siswa yang ada di file.`);
        if (!isConfirm) {
          setUploading(false);
          e.target.value = ''; 
          return;
        }

        const payloads = jsonRows.map((row) => {
          if (!row.ID_SISTEM_JANGAN_DIUBAH) {
            throw new Error("Gagal: Ditemukan baris tanpa ID Sistem. Jangan hapus atau mengubah kolom ID_SISTEM di Excel!");
          }
          const kateringYA = String(row.Ikut_Katering_Tahun_Depan).toUpperCase() === 'YA';
          return {
            id: row.ID_SISTEM_JANGAN_DIUBAH,
            satdik_id: row.Unit_Satdik,
            class_name: row.Kelas_Saat_Ini,
            name: row.Nama_Siswa,
            is_catering_active: kateringYA,
            academic_status: row.Status_Akademik || 'Aktif',
            updated_at: new Date()
          };
        });

        const { error } = await supabase.from('students').upsert(payloads, { onConflict: 'id' });
        if (error) throw error;

        try {
          const { data: { user } } = await supabase.auth.getUser();
          await supabase.from('audit_logs').insert([{
            admin_name: user?.email || 'Admin', action_type: 'UBAH', target_table: 'SISWA',
            description: `Melakukan Mutasi Massal/Transisi Tahun Ajaran untuk ${payloads.length} siswa.`
          }]);
        } catch (err) { console.error("Audit mutasi gagal:", err); }

        alert(`🎉 SUKSES! Berhasil memperbarui data mutasi massal untuk ${payloads.length} siswa.`);
        fetchStudents(); 
      } catch (error) {
        alert("⛔ GAGAL SINKRONISASI:\n" + error.message);
      } finally {
        setUploading(false);
        if (mutateInputRef.current) mutateInputRef.current.value = ""; 
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleDownloadLogPendaftaran = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('get_catering_registrations_log');

      if (error) throw error;
      if (!data || data.length === 0) return alert("Belum ada data pendaftaran.");

      const excelData = data.map((log, index) => ({
        'No': index + 1,
        'Waktu': new Date(log.created_at).toLocaleString('id-ID'),
        'Email': log.parent_email,
        'NIS': log.nis || '-',
        'Nama Siswa': log.student_name || 'Data Terhapus',
        'Unit': `${log.satdik_id || '-'} (${log.registered_class})`,
        'Status': log.is_catering_active ? '✅ IKUT' : '🛑 TIDAK',
        'Tahun': log.academic_year
      }));

      const worksheet = XLSX.utils.json_to_sheet(excelData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Log_Pendaftaran");
      XLSX.writeFile(workbook, "Log_Pendaftaran_Katering.xlsx");
      
    } catch (error) {
      alert("Gagal ambil log: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLuluskanMassal = async () => {
    const confirm1 = window.confirm("⚠️ PERINGATAN KERAS!\n\nAnda akan mengubah status SELURUH siswa yang saat ini 'Aktif' menjadi 'Lulus'.\nLangkah ini HANYA dilakukan SEKALI di akhir tahun ajaran (Juni) sebelum mengunggah Excel data kelas yang baru.\n\nApakah Anda yakin ingin melanjutkan?");
    if (!confirm1) return;

    const confirm2 = window.prompt("Ketik kata 'LULUS' (huruf besar) untuk mengeksekusi perintah ini:");
    if (confirm2 !== 'LULUS') {
      return alert("Eksekusi dibatalkan karena kata kunci tidak sesuai.");
    }

    setLoading(true);
    try {
      const { error } = await supabase
        .from('students')
        .update({ academic_status: 'Lulus' })
        .eq('academic_status', 'Aktif');

      if (error) throw error;

      try {
        const { data: { user } } = await supabase.auth.getUser();
        await supabase.from('audit_logs').insert([{
          admin_name: user?.email || 'Admin', action_type: 'UBAH', target_table: 'SISWA',
          description: `Reset Akhir Tahun: Meluluskan seluruh siswa aktif secara massal persiapan tahun baru.`
        }]);
      } catch (err) { console.error("Audit mutasi gagal:", err); }

      alert("🎉 RESET BERHASIL!\n\nSeluruh siswa kini berstatus 'Lulus'. Silakan unggah Excel data siswa tahun ajaran baru untuk mengaktifkan kembali siswa yang naik kelas.");
      fetchStudents(); 
    } catch (error) {
      alert("⛔ Gagal memproses data massal: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const reader = new FileReader();

    reader.onload = async (evt) => {
      try {
        const wb = XLSX.read(evt.target.result, { type: 'binary' });
        const rawData = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' }); 
        if (rawData.length === 0) return alert("File Excel kosong atau tidak bisa dibaca!");
        
        const cleanData = rawData.map(row => {
          const newRow = {};
          for (let key in row) newRow[key.trim().toLowerCase()] = String(row[key]).trim();
          return newRow;
        });

        const determineCateringStatus = (satdikRaw, kelasRaw) => {
          const satdik = String(satdikRaw || '').toLowerCase().trim();
          const kelas = String(kelasRaw || '').toUpperCase().trim();

          if (satdik === 'kelompok bermain' || satdik === 'raudhatul athfal') {
              return true;
          }

          if (satdik === 'madrasah ibtidaiyah') {
              const match = kelas.match(/\d+/);
              if (match) {
                  const kelasAngka = parseInt(match[0], 10);
                  if (kelasAngka >= 1 && kelasAngka <= 3) {
                      return true; 
                  }
              }
          }
          return false;
        };

        const formattedData = cleanData
          .filter(row => row.nama || row.nama_lengkap || row.name || row.name) 
          .map(row => {
            const satdikVal = row.satdik || '';
            const kelasVal = row.kelas || '';
            
            return {
              nis: row.nis || '', 
              name: row.nama || row.nama_lengkap || row.name || row.name || '',
              satdik_id: satdikVal,
              class_name: kelasVal,
              is_catering_active: determineCateringStatus(satdikVal, kelasVal), 
              academic_status: 'Aktif'
            };
          });

        if (formattedData.length === 0) return alert("Tidak ada data valid! Pastikan judul kolom di Excel adalah: nis, nama, satdik, kelas.");

        const { error } = await supabase.from('students').insert(formattedData);
        if (error) throw error; 
        
        try {
          const { data: { user } } = await supabase.auth.getUser();
          await supabase.from('audit_logs').insert([{
            admin_name: user?.email || 'Admin', action_type: 'TAMBAH', target_table: 'SISWA',
            description: `Upload massal: Menambahkan ${formattedData.length} siswa baru dengan penyesuaian otomatis katering.`
          }]);
        } catch (err) { console.error("Audit gagal:", err); }

        alert(`Sukses! ${formattedData.length} data siswa baru berhasil diunggah.`);
        fetchStudents(); 
      } catch (error) {
        if (error.code === '23505') alert("Gagal: Ada NIS ganda!");
        else alert(`Gagal menyimpan data: ${error.message}`);
      } finally {
        setUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = ""; 
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleEditClick = (student) => { 
    setEditData({
      ...student,
      is_catering_active: student.is_catering_active !== false,
      academic_status: student.academic_status || 'Aktif'
    }); 
    setIsEditModalOpen(true); 
  };

  const handleUpdateStudent = async (e) => {
    e.preventDefault();
    const { error } = await supabase.from('students').update({
      nis: editData.nis, 
      name: editData.name, 
      satdik_id: editData.satdik_id, 
      class_name: editData.class_name,
      is_catering_active: editData.is_catering_active,
      academic_status: editData.academic_status
    }).eq('id', editData.id);

    if (error) alert("Gagal: " + error.message);
    else { 
      try {
        const { data: { user } } = await supabase.auth.getUser();
        await supabase.from('audit_logs').insert([{ admin_name: user?.email || 'Admin', action_type: 'UBAH', target_table: 'SISWA', description: `Mengubah data siswa: ${editData.name}` }]);
      } catch (err) { console.error("Audit gagal:", err); }
      setIsEditModalOpen(false); 
      fetchStudents(); 
    }
  };

  const handleAddStudent = async (e) => {
    e.preventDefault();
    const { error } = await supabase.from('students').insert([{
      ...newData,
      is_catering_active: String(newData.is_catering_active) === 'true',
      academic_status: newData.academic_status || 'Aktif'
    }]);
    
    if (error) alert("Gagal: " + error.message);
    else {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        await supabase.from('audit_logs').insert([{ admin_name: user?.email || 'Admin', action_type: 'TAMBAH', target_table: 'SISWA', description: `Menambahkan siswa baru: ${newData.name}` }]);
      } catch (err) { console.error("Audit gagal:", err); }
      setIsAddModalOpen(false); 
      setNewData({ nis: '', name: '', satdik_id: '', class_name: '', is_catering_active: true, academic_status: 'Aktif' }); 
      fetchStudents(); 
    }
  };

  return (
    <AdminLayout title="Database Master Siswa">
      <div className="space-y-6">

        {/* --- PANEL MUTASI TAHUNAN --- */}
        <div className="bg-amber-50 p-6 rounded-[2rem] border border-amber-200 flex flex-col lg:flex-row gap-6 items-center justify-between shadow-sm">
          <div>
            <h3 className="text-lg font-black text-amber-900 flex items-center gap-2"><span>🔄</span> Modul Transisi Tahun Ajaran Baru</h3>
            <p className="text-xs text-amber-800 font-medium mt-1 leading-relaxed">Gunakan fitur ini secara berurutan di akhir tahun ajaran (Juni/Juli).</p>
          </div>
          <div className="flex flex-wrap w-full lg:w-auto gap-3 shrink-0">
            <button onClick={handleLuluskanMassal} disabled={loading || uploading} className="flex-1 lg:flex-none px-5 py-3 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-sm transition whitespace-nowrap active:scale-95">
              1. 🎓 Luluskan Semua Siswa Aktif
            </button>
            <button onClick={handleExportForMutation} disabled={loading || uploading} className="flex-1 lg:flex-none px-5 py-3 bg-white hover:bg-amber-100 text-amber-700 border border-amber-300 font-bold text-xs rounded-xl shadow-sm transition whitespace-nowrap active:scale-95">
              2. 📥 Download File Mutasi
            </button>
            <label className={`flex-1 lg:flex-none inline-flex items-center justify-center px-5 py-3 rounded-xl font-bold text-xs shadow-md transition cursor-pointer ${uploading ? 'bg-amber-300 text-amber-600' : 'bg-amber-600 hover:bg-amber-700 text-white active:scale-95 whitespace-nowrap'}`}>
              <span>3. 📤 Upload Hasil Excel Baru</span>
              <input type="file" accept=".xlsx, .xls" ref={mutateInputRef} onChange={handleImportMutation} disabled={loading || uploading} className="hidden" />
            </label>
          </div>
        </div>

        {/* --- WIDGET GRAFIK ANALISIS PARTISIPASI KATERING --- */}
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 mb-8 animate-fade-in">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 border-b border-slate-100 pb-4 gap-4">
            <div>
              <h3 className="text-xl font-bold text-slate-800 tracking-tight">Analisis Partisipasi Katering Siswa</h3>
              <p className="text-xs text-slate-500 font-medium mt-1">Sebaran status keikutsertaan seluruh siswa aktif secara real-time.</p>
            </div>
            <div className="flex items-center gap-2 bg-slate-50 px-4 py-2 rounded-2xl border border-slate-200">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Total Siswa Aktif:</span>
              <span className="text-base font-black text-slate-800">{stats.total} Anak</span>
            </div>
          </div>

          {/* 👇 GANTIKAN SELURUH BLOK "Kartu Ringkasan Mini" DENGAN INI 👇 */}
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
            <div className="space-y-2 mt-auto">
              {Object.entries(breakdownStats.ikut).map(([satdik, classes]) => {
                const total = Object.values(classes).reduce((a, b) => a + b, 0);
                return (
                  <div key={satdik} className="flex justify-between items-center text-xs bg-white/60 px-3 py-2 rounded-lg border border-emerald-100">
                    <span className="font-bold text-emerald-800 uppercase line-clamp-1">{satdik}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-black text-emerald-600 bg-white px-2 py-0.5 rounded shadow-sm">{total}</span>
                      <button onClick={() => setDetailModal({ isOpen: true, title: `Ikut Katering - ${satdik}`, classes, colorClass: 'text-emerald-700 bg-emerald-50 border-emerald-200' })} className="w-7 h-7 flex items-center justify-center bg-emerald-100 hover:bg-emerald-200 text-emerald-700 rounded-md transition border border-emerald-200 shadow-sm" title="Lihat Detail Kelas">👁️</button>
                    </div>
                  </div>
                );
              })}
              {Object.keys(breakdownStats.ikut).length === 0 && <p className="text-[10px] text-emerald-600/70 font-bold italic text-center py-2">Belum ada data</p>}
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
            <div className="space-y-2 mt-auto">
              {Object.entries(breakdownStats.tidakIkut).map(([satdik, classes]) => {
                const total = Object.values(classes).reduce((a, b) => a + b, 0);
                return (
                  <div key={satdik} className="flex justify-between items-center text-xs bg-white/60 px-3 py-2 rounded-lg border border-rose-100">
                    <span className="font-bold text-rose-800 uppercase line-clamp-1">{satdik}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-black text-rose-600 bg-white px-2 py-0.5 rounded shadow-sm">{total}</span>
                      <button onClick={() => setDetailModal({ isOpen: true, title: `Tidak Ikut - ${satdik}`, classes, colorClass: 'text-rose-700 bg-rose-50 border-rose-200' })} className="w-7 h-7 flex items-center justify-center bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-md transition border border-rose-200 shadow-sm" title="Lihat Detail Kelas">👁️</button>
                    </div>
                  </div>
                );
              })}
              {Object.keys(breakdownStats.tidakIkut).length === 0 && <p className="text-[10px] text-rose-600/70 font-bold italic text-center py-2">Tidak ada data</p>}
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
            <div className="space-y-2 mt-auto">
              {Object.entries(breakdownStats.belumKonfirmasi).map(([satdik, classes]) => {
                const total = Object.values(classes).reduce((a, b) => a + b, 0);
                return (
                  <div key={satdik} className="flex justify-between items-center text-xs bg-white/60 px-3 py-2 rounded-lg border border-amber-100">
                    <span className="font-bold text-amber-800 uppercase line-clamp-1">{satdik}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-black text-amber-600 bg-white px-2 py-0.5 rounded shadow-sm">{total}</span>
                      <button onClick={() => setDetailModal({ isOpen: true, title: `Belum Konfirmasi - ${satdik}`, classes, colorClass: 'text-amber-700 bg-amber-50 border-amber-200' })} className="w-7 h-7 flex items-center justify-center bg-amber-100 hover:bg-amber-200 text-amber-700 rounded-md transition border border-amber-200 shadow-sm" title="Lihat Detail Kelas">👁️</button>
                    </div>
                  </div>
                );
              })}
              {Object.keys(breakdownStats.belumKonfirmasi).length === 0 && <p className="text-[10px] text-amber-600/70 font-bold italic text-center py-2">Semua sudah konfirmasi</p>}
            </div>
          </div>

        </div>

          {/* Grafik Progress Bar Menyeluruh */}
          <div>
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-extrabold text-slate-400 uppercase tracking-widest">Rasio Keterisian Data & Partisipasi</span>
              <span className="text-xs font-bold text-slate-600">
                {stats.total > 0 ? Math.round(((stats.ikut + stats.tidakIkut) / stats.total) * 100) : 0}% Terkonfirmasi
              </span>
            </div>

            {/* Batang Progress Multi-warna */}
            <div className="w-full h-4 bg-slate-100 rounded-full overflow-hidden flex shadow-inner">
              <div 
                style={{ width: `${stats.total > 0 ? (stats.ikut / stats.total) * 100 : 0}%` }} 
                className="bg-emerald-500 h-full transition-all duration-500" 
                title={`Ikut: ${stats.ikut} siswa`}
              ></div>
              <div 
                style={{ width: `${stats.total > 0 ? (stats.tidakIkut / stats.total) * 100 : 0}%` }} 
                className="bg-rose-500 h-full transition-all duration-500" 
                title={`Tidak Ikut: ${stats.tidakIkut} siswa`}
              ></div>
              <div 
                style={{ width: `${stats.total > 0 ? (stats.belumKonfirmasi / stats.total) * 100 : 0}%` }} 
                className="bg-amber-400 h-full transition-all duration-500" 
                title={`Belum Konfirmasi: ${stats.belumKonfirmasi} siswa`}
              ></div>
            </div>

            {/* Legenda Grafik */}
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

        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 relative">
          
          <div className="flex flex-col md:flex-row justify-between items-center mb-6 gap-4 border-b border-slate-100 pb-6">
            <div className="flex flex-col">
              <h3 className="text-xl font-bold text-slate-800 tracking-tight">Manajemen Harian Siswa</h3>
              <div className="flex items-center gap-3 mt-2">
                <button onClick={handleDownloadTemplate} className="text-xs font-bold text-blue-600 hover:underline">↓ Unduh Template Input Siswa Baru</button>
              </div>
            </div>

            <div className="flex gap-3 w-full md:w-auto">
              <input type="file" accept=".xlsx, .xls" ref={fileInputRef} onChange={handleFileUpload} className="hidden" />
              <button 
                onClick={handleDownloadLogPendaftaran} 
                disabled={loading} 
                className="px-5 py-3 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl shadow-sm transition whitespace-nowrap active:scale-95"
              >
                🕵️‍♂️ Download Bukti Pendaftaran (Log Email)
              </button>
              <button onClick={() => fileInputRef.current.click()} disabled={uploading} className="flex-1 md:flex-none bg-slate-100 text-slate-700 border border-slate-200 px-5 py-2.5 rounded-xl hover:bg-slate-200 transition font-bold text-sm shadow-sm">
                {uploading ? "Sedang Mengunggah..." : "↑ Import Siswa Baru"}
              </button>
              <button onClick={() => setIsAddModalOpen(true)} className="flex-1 md:flex-none bg-blue-600 text-white px-5 py-2.5 rounded-xl hover:bg-blue-700 transition font-bold text-sm shadow-sm">
                + Tambah Manual
              </button>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row gap-4 mb-6 bg-slate-50 p-4 rounded-2xl border border-slate-100">
            <input 
              type="text" placeholder="🔍 Cari NIS atau Nama..." 
              value={searchQuery} onChange={(e) => {setSearchQuery(e.target.value); setPage(1);}}
              className="flex-1 px-5 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 transition shadow-sm"
            />
            <select 
              value={filterSatdik} onChange={(e) => {setFilterSatdik(e.target.value); setPage(1);}}
              className="px-5 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 transition shadow-sm"
            >
              <option value="">Semua Unit (Satdik)</option>
              <option value="Kelompok Bermain">Kelompok Bermain (KB)</option>
              <option value="Raudhatul Athfal">Raudhatul Athfal (RA)</option>
              <option value="Madrasah Ibtidaiyah">Madrasah Ibtidaiyah (MI)</option>
              <option value="Madrasah Tsanawiyah">Madrasah Tsanawiyah (MTs)</option>
              <option value="Madrasah Aliyah">Madrasah Aliyah (MA)</option>
            </select>
            <input 
              type="text" placeholder="Filter Kelas (Cth: 10A)" 
              value={filterClass} onChange={(e) => {setFilterClass(e.target.value); setPage(1);}}
              className="w-full lg:w-48 px-5 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 transition shadow-sm"
            />
            {(searchQuery || filterSatdik || filterClass) && (
              <button onClick={resetFilters} className="px-4 py-3 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-xl font-bold text-sm transition">↻ Reset</button>
            )}
          </div>

          <div className="overflow-x-auto min-h-[400px]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr>
                  <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">NIS</th>
                  <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Nama Siswa</th>
                  <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Unit & Kelas</th>
                  <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-center">Status</th>
                  <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan="5" className="text-center p-8 text-slate-400 font-medium text-sm">Mencari & memuat database...</td></tr>
                ) : students.length === 0 ? (
                  <tr><td colSpan="5" className="text-center p-8 text-slate-400 font-medium text-sm">Data siswa tidak ditemukan sesuai filter.</td></tr>
                ) : (
                  students.map((student) => (
                    <tr key={student.id} className="group hover:bg-slate-50/50 transition-colors">
                      <td className="p-4 text-sm font-bold text-slate-700 border-b border-slate-50 group-last:border-0">{student.nis}</td>
                      <td className="p-4 text-sm font-medium text-slate-800 border-b border-slate-50 group-last:border-0">{student.name}</td>
                      <td className="p-4 border-b border-slate-50 group-last:border-0">
                        <div className="flex gap-2">
                          <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider">{student.satdik_id}</span>
                          <span className="bg-blue-50 text-blue-600 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider">{student.class_name}</span>
                        </div>
                      </td>
                      <td className="p-4 text-center border-b border-slate-50 group-last:border-0">
                        <div className="flex flex-col gap-1 items-center justify-center">
                          {student.is_catering_active && student.academic_status === 'Aktif' 
                            ? <span className="bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded text-[9px] font-bold uppercase">🍲 Katering Aktif</span>
                            : <span className="bg-rose-100 text-rose-700 px-2 py-0.5 rounded text-[9px] font-bold uppercase">🛑 Katering Stop</span>
                          }
                          {student.academic_status === 'Lulus' && <span className="bg-amber-100 text-amber-700 px-2 py-0.5 rounded text-[9px] font-bold uppercase">🎓 Lulus</span>}
                        </div>
                      </td>
                      <td className="p-4 text-right border-b border-slate-50 group-last:border-0">
                        <button onClick={() => handleEditClick(student)} className="text-slate-400 hover:text-blue-600 font-bold text-sm bg-white hover:bg-blue-50 px-3 py-1.5 rounded-lg transition border border-transparent hover:border-blue-100 shadow-sm opacity-100 lg:opacity-0 group-hover:opacity-100">Edit</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row justify-between items-center mt-6 pt-4 border-t border-slate-100 gap-4">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Total: <span className="text-blue-600 text-sm font-black">{totalData}</span> Siswa <span className="mx-2 hidden sm:inline">|</span><br className="sm:hidden" /> Halaman {page} / {totalPages || 1}
            </span>
            <div className="flex gap-2">
              <button disabled={page === 1} onClick={() => setPage(page - 1)} className="px-4 py-2 bg-slate-50 text-slate-600 rounded-xl text-sm font-bold disabled:opacity-50 hover:bg-slate-100 transition">← Prev</button>
              <button disabled={page === totalPages || totalPages === 0} onClick={() => setPage(page + 1)} className="px-4 py-2 bg-slate-50 text-slate-600 rounded-xl text-sm font-bold disabled:opacity-50 hover:bg-slate-100 transition">Next →</button>
            </div>
          </div>
        </div>

        {/* --- MODAL TAMBAH & EDIT --- */}
        {(isAddModalOpen || isEditModalOpen) && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
            <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-md border border-white">
              <div className="p-8">
                <h3 className="text-2xl font-bold text-slate-800 mb-6 tracking-tight">{isAddModalOpen ? "Tambah Siswa Baru" : "Edit Data Siswa"}</h3>
                <form onSubmit={isAddModalOpen ? handleAddStudent : handleUpdateStudent} className="space-y-4">
                  {['nis', 'name', 'satdik_id', 'class_name'].map((field) => {
                    const state = isAddModalOpen ? newData : editData;
                    const setState = isAddModalOpen ? setNewData : setEditData;
                    const labels = { nis: 'NIS', name: 'Nama Lengkap', satdik_id: 'Satdik (Unit)', class_name: 'Kelas' };
                    return (
                      <div key={field}>
                        <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">{labels[field]}</label>
                        <input type="text" required value={state[field] || ''} onChange={(e) => setState({...state, [field]: e.target.value})} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition font-bold text-slate-700 text-sm" />
                      </div>
                    );
                  })}
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Ikut Katering?</label>
                      <select 
                        value={isAddModalOpen ? newData.is_catering_active : editData.is_catering_active} 
                        onChange={(e) => {
                          const val = e.target.value === 'true';
                          isAddModalOpen ? setNewData({...newData, is_catering_active: val}) : setEditData({...editData, is_catering_active: val});
                        }} 
                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-sm outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="true">✅ Ya</option>
                        <option value="false">🛑 Tidak</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Status Siswa</label>
                      <select 
                        value={isAddModalOpen ? newData.academic_status : editData.academic_status} 
                        onChange={(e) => {
                          const val = e.target.value;
                          isAddModalOpen ? setNewData({...newData, academic_status: val}) : setEditData({...editData, academic_status: val});
                        }} 
                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-sm outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="Aktif">Aktif</option>
                        <option value="Lulus">Lulus</option>
                        <option value="Pindah">Pindah</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex gap-3 pt-6 mt-2 border-t border-slate-100">
                    <button type="button" onClick={() => {setIsAddModalOpen(false); setIsEditModalOpen(false);}} className="flex-1 py-3 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition font-bold text-sm">Batal</button>
                    <button type="submit" className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition font-bold text-sm shadow-md shadow-blue-500/30 active:scale-95">Simpan Data</button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 👇 TAMBAHKAN MODAL DETAIL STATISTIK INI DI BAGIAN BAWAH, TEPAT SEBELUM PENUTUP </AdminLayout> 👇 */}
        {detailModal.isOpen && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-[60] p-4 animate-fade-in">
            <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-sm border border-white overflow-hidden flex flex-col max-h-[80vh]">
              
              <div className={`p-6 border-b flex justify-between items-center shrink-0 ${detailModal.colorClass.split(' ')[1]}`}>
                <h3 className={`text-sm font-black uppercase tracking-wide leading-tight ${detailModal.colorClass.split(' ')[0]}`}>{detailModal.title}</h3>
                <button onClick={() => setDetailModal({ isOpen: false, title: '', classes: {}, colorClass: '' })} className={`w-8 h-8 rounded-full flex items-center justify-center font-bold transition hover:bg-white/50 ${detailModal.colorClass.split(' ')[0]}`}>✕</button>
              </div>
              
              <div className="p-6 overflow-y-auto flex-1 bg-slate-50/50 space-y-3">
                {Object.entries(detailModal.classes)
                  .sort(([a], [b]) => a.localeCompare(b)) // Otomatis urut abjad kelas (1A, 1B, dll)
                  .map(([className, count]) => (
                  <div key={className} className="flex justify-between items-center bg-white p-4 rounded-xl border border-slate-100 shadow-sm hover:border-slate-300 transition-colors">
                    <span className="font-extrabold text-slate-700 text-sm uppercase tracking-wide">{className}</span>
                    <span className={`px-3 py-1 rounded-lg text-xs font-black shadow-inner border ${detailModal.colorClass}`}>
                      {count} Anak
                    </span>
                  </div>
                ))}
              </div>

            </div>
          </div>
        )}
      
    </AdminLayout>
  );
}