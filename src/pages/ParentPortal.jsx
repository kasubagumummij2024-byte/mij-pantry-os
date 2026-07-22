import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
// Import asset gambar masjid
import masjidBg from '../assets/masjid-istiqlal.png';

export default function ParentPortal() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  
  // Tambahkan state baru ini di bagian atas bersama state lainnya
  const [isRegistrationOpen, setIsRegistrationOpen] = useState(true);

  // Data State
  const [children, setChildren] = useState([]); 
  const [allStudents, setAllStudents] = useState([]); 
  
  // Form State
  const [selectedSatdik, setSelectedSatdik] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [cateringChoice, setCateringChoice] = useState(''); 
  const [submitting, setSubmitting] = useState(false);

  // --- FUNGSI TAHUN AJARAN OTOMATIS (OPSI A) ---
  const getActiveAcademicYear = () => {
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth() + 1; // Januari = 1, Juli = 7
    // Jika bulan Juli ke atas, masuk tahun ajaran baru
    if (currentMonth >= 7) return `${currentYear}/${currentYear + 1}`;
    return `${currentYear - 1}/${currentYear}`;
  };

  useEffect(() => {
    checkUser();
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        setUser(session.user);
        fetchParentData(session.user.email);
      } else {
        setUser(null);
        setChildren([]);
        setAllStudents([]);
      }
    });
    return () => { authListener.subscription.unsubscribe(); };
  }, []);

  const checkUser = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      setUser(session.user);
      fetchParentData(session.user.email);
    }
    setLoading(false);
  };

  // --- LOGIKA FETCH DATABASE BARU (TABEL REGISTRASI) ---
  const fetchParentData = async (email) => {
    try {
      const activeYear = getActiveAcademicYear();

      // BARU: Cek status buka/tutup pendaftaran dari database
      const { data: settingsData } = await supabase
        .from('app_settings')
        .select('setting_value')
        .eq('setting_key', 'is_registration_open')
        .single();
      
      if (settingsData) {
        setIsRegistrationOpen(settingsData.setting_value);
      }

      // 1. Ambil data anak yang didaftarkan orang tua ini di TAHUN AJARAN AKTIF
      const { data: claimedData, error: claimedError } = await supabase
        .from('catering_registrations')
        .select('*, students(name, nis, satdik_id)') // Join dengan tabel students
        .eq('parent_email', email)
        .eq('academic_year', activeYear);
        
      if (claimedError) throw claimedError;
      setChildren(claimedData || []);

      // 2. Ambil semua siswa yang statusnya AKTIF di sekolah
      const { data: allActiveStudents, error: studentError } = await supabase
        .from('students')
        .select('*')
        .eq('academic_status', 'Aktif');
        
      if (studentError) throw studentError;

      // 3. Cek siapa saja yang SUDAH terdaftar di katering tahun ini (oleh siapapun)
      const { data: allRegistrations } = await supabase
        .from('catering_registrations')
        .select('student_id')
        .eq('academic_year', activeYear);

      const registeredStudentIds = allRegistrations?.map(r => r.student_id) || [];

      // 4. Filter siswa untuk Dropdown: Hanya yang Aktif & BELUM terdaftar katering tahun ini
      const available = allActiveStudents.filter(s => !registeredStudentIds.includes(s.id));
      setAllStudents(available);

    } catch (error) {
      console.error("Gagal memuat data:", error);
    }
  };

  const loginWithGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/parent' } 
    });
    if (error) alert("Gagal Login Google: " + error.message);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  // --- LOGIKA CASCADING DROPDOWN ---
  const uniqueSatdiks = [...new Set(allStudents.map(s => s.satdik_id))].filter(Boolean).sort();
  const availableClasses = [...new Set(allStudents.filter(s => s.satdik_id === selectedSatdik).map(s => s.class_name))].filter(Boolean).sort();
  const availableStudents = allStudents.filter(s => s.satdik_id === selectedSatdik && s.class_name === selectedClass);

  const handleSatdikChange = (e) => {
    setSelectedSatdik(e.target.value);
    setSelectedClass('');
    setSelectedStudentId('');
  };
  const handleClassChange = (e) => {
    setSelectedClass(e.target.value);
    setSelectedStudentId('');
  };

  // --- FUNGSI SUBMIT PENDAFTARAN (TABEL REGISTRASI) ---
  const handleRegister = async (e) => {
    e.preventDefault();
    if (!selectedStudentId) return alert("Pilih nama siswa terlebih dahulu!");
    if (!cateringChoice) return alert("Pilih apakah Ananda ikut katering atau tidak!");

    const activeYear = getActiveAcademicYear();
    setSubmitting(true);

    try {
      // 1. CEK RIWAYAT FORM (Gunakan .limit(1) agar aman dari multiple rows jika sempat dobel)
      const { data: existingReg, error: regError } = await supabase
        .from('catering_registrations')
        .select('is_catering_active')
        .eq('student_id', parseInt(selectedStudentId))
        .eq('academic_year', activeYear)
        .limit(1);

      if (regError) throw regError;

      // 2. CEK STATUS MASTER DATA SISWA (Untuk anak wajib KB/RA/MI yang otomatis ikut)
      const { data: masterData, error: masterError } = await supabase
        .from('students')
        .select('is_catering_active')
        .eq('id', parseInt(selectedStudentId))
        .single();

      if (masterError) throw masterError;

      const hasForm = existingReg && existingReg.length > 0;
      const isMasterActive = masterData && masterData.is_catering_active === true;

      // 3. LOGIKA PENCEGATAN SUPER KETAT
      // Jika sudah ada riwayat form, ATAU status bawaannya sudah ikut katering -> TOLAK!
      if (hasForm || isMasterActive) {
        let statusText = "IKUT KATERING";
        
        // Cek jika ada riwayat form dan isinya adalah "Tidak Ikut"
        if (hasForm && existingReg[0].is_catering_active === false) {
          statusText = "TIDAK IKUT KATERING";
        }

        alert(`PEMBERITAHUAN:\n\nSistem mendeteksi bahwa Ananda sudah terdaftar dengan status: ${statusText}.\n\nStatus kepesertaan katering bersifat wajib dan mengikat selama 1 tahun ajaran. Jika Anda ingin melakukan perubahan, silakan hubungi Wali Kelas atau Admin Sekolah.`);
        
        // Reset form & Refresh data agar nama anak langsung hilang dari dropdown
        setSelectedSatdik('');
        setSelectedClass('');
        setSelectedStudentId('');
        setCateringChoice('');
        fetchParentData(user.email); 
        setSubmitting(false);
        return; 
      }

      // 4. JIKA BELUM TERDAFTAR SAMA SEKALI, LANJUT MINTA KONFIRMASI ORANG TUA
      const isConfirm = window.confirm(
        `⚠️ PERHATIAN!\n\nPilihan ini bersifat MENGIKAT untuk Tahun Ajaran ${activeYear}.\nAnda tidak dapat mengubah pilihan ini secara mandiri setelah menekan OK.\n\nApakah Anda yakin ingin menyimpan pendaftaran ini?`
      );
      
      if (!isConfirm) {
        setSubmitting(false);
        return;
      }

      const isCateringActive = cateringChoice === 'yes';
      
      // 5. INSERT KE TABEL
      const { error } = await supabase
        .from('catering_registrations')
        .insert([{ 
          student_id: parseInt(selectedStudentId),
          parent_email: user.email,
          academic_year: activeYear,
          registered_class: selectedClass,
          is_catering_active: isCateringActive
        }]);

      if (error) throw error; 

      alert(`✅ Pendaftaran Tahun Ajaran ${activeYear} Berhasil Disimpan!`);
      
      setSelectedSatdik('');
      setSelectedClass('');
      setSelectedStudentId('');
      setCateringChoice('');
      
      fetchParentData(user.email);
    } catch (error) {
      // TANGKAP ERROR INTERNET PUTUS ATAU TRIGGER DATABASE
      if (error.message === 'Failed to fetch') {
        alert("Gagal terhubung ke server. Pastikan koneksi internet Anda stabil, lalu muat ulang (refresh) halaman ini untuk melihat apakah data sudah masuk.");
        fetchParentData(user.email); 
      } else if (error.message.includes('Wajib/Mengikat')) {
        alert(`⛔ PENDAFTARAN DITOLAK\n\n${error.message}`);
      } else {
        alert("Gagal menyimpan data: " + error.message);
      }
    } finally {
      setSubmitting(false);
    }
  };
  
  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50 font-bold text-slate-500">Memuat Portal...</div>;

  // ==========================================
  // KONDISI 1: BELUM LOGIN (TAMPILAN ENTERPRISE)
  // ==========================================
  if (!user) {
    return (
      <div className="min-h-screen w-full relative flex flex-col justify-center items-center overflow-hidden font-sans">
        <img src={masjidBg} alt="Background Masjid Istiqlal" className="absolute inset-0 w-full h-full object-cover z-0" />
        <div className="absolute inset-0 bg-slate-950/75 z-10"></div>
        <div className="absolute top-[-100px] right-[-100px] w-[500px] h-[500px] bg-gradient-to-br from-indigo-500/20 to-cyan-500/10 blur-[100px] rounded-full z-10 animate-pulse-slow"></div>
        <div className="absolute bottom-[-100px] left-[-100px] w-[500px] h-[500px] bg-gradient-to-tr from-rose-500/10 to-amber-500/10 blur-[100px] rounded-full z-10 animate-pulse-slow-reverse"></div>

        <div className="relative z-20 w-full max-w-2xl mx-4 sm:mx-0 p-8 sm:p-12 md:p-16 bg-white/10 backdrop-blur-xl rounded-[2.5rem] border border-white/20 shadow-2xl shadow-slate-950/50 flex flex-col items-center transition-all duration-500 hover:shadow-indigo-500/20 hover:-translate-y-1.5 cursor-default">
          <div className="absolute top-0 left-0 right-0 h-1.5 rounded-t-full bg-gradient-to-r from-indigo-600 via-cyan-500 to-indigo-600"></div>

          <div className="w-full flex justify-between items-center mb-12 pb-6 border-b border-white/10">
            <div className="flex items-center gap-3">
               <div className="bg-indigo-600/30 p-3 rounded-2xl border border-indigo-400/30 shrink-0"><span className="text-3xl">🕌</span></div>
               <div>
                  <h2 className="text-2xl font-black text-white tracking-tight leading-none">MIJ Pantry OS</h2>
                  <p className="text-[10px] text-indigo-300 font-black tracking-widest uppercase mt-1">Enterprise Edition</p>
               </div>
            </div>
            <div className="text-right">
               <p className="text-xs font-black text-cyan-400 uppercase tracking-wider">Portal Resmi</p>
               <p className="text-[10px] font-medium text-slate-300 mt-1">Sistem Pendaftaran Katering</p>
            </div>
          </div>

          <div className="w-full text-center space-y-6">
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-white tracking-tighter leading-tight sm:leading-none">
              Selamat Datang di <br/>
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-cyan-300">Portal Orangtua</span>
            </h1>
            <p className="text-base sm:text-lg text-slate-200 font-medium leading-relaxed max-w-xl mx-auto">
              Selamat datang di gerbang resmi layanan gizi siswa Madrasah Istiqlal Jakarta. Daftarkan dan kelola katering Ananda dengan cepat, aman, dan transparan.
            </p>
          </div>

          <button onClick={loginWithGoogle} className="mt-16 w-full flex items-center justify-center gap-4 p-5 bg-white/95 hover:bg-white text-slate-950 rounded-3xl border border-white text-lg font-black tracking-tight shadow-xl shadow-slate-950/10 transition-all duration-300 transform active:scale-95 group">
            <svg className="w-6 h-6" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
            <span className="group-hover:text-indigo-600 transition-colors">Masuk Cepat & Aman dengan Google</span>
          </button>

          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 w-40 h-1 bg-white/10 rounded-full"></div>
        </div>
        
        <footer className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 text-[10px] text-slate-400 font-medium whitespace-nowrap">
           &copy; {new Date().getFullYear()} Madrasah Istiqlal Jakarta. Powered by MIJ Pantry OS Enterprise.
        </footer>
      </div>
    );
  }

  // ==========================================
  // KONDISI 2: SUDAH LOGIN (DASHBOARD PORTAL)
  // ==========================================
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 font-sans text-slate-800 selection:bg-indigo-500 selection:text-white">
      <div className="w-full max-w-4xl animate-fade-in py-8">
        
        {/* HEADER PORTAL */}
        <div className="flex flex-col md:flex-row justify-between items-center bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 mb-6 gap-4">
          <div className="flex items-center gap-4">
            <img src={user.user_metadata?.avatar_url || 'https://via.placeholder.com/40'} alt="Avatar" className="w-12 h-12 rounded-full border-2 border-indigo-100" />
            <div>
              <p className="text-xs font-extrabold text-slate-400 uppercase tracking-widest">Akun Orangtua</p>
              <p className="text-base font-bold text-slate-800">{user.user_metadata?.full_name || user.email}</p>
            </div>
          </div>
          <button onClick={handleLogout} className="px-5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-sm rounded-xl transition">Keluar Akun</button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* KIRI: STATUS ANAK TERDAFTAR (7 Kolom) */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
              <div className="flex justify-between items-start mb-2">
                <h2 className="text-xl font-black text-slate-800">Status Pendaftaran</h2>
                <span className="px-3 py-1 bg-slate-100 text-slate-600 text-[10px] font-black rounded-full uppercase tracking-widest">TA {getActiveAcademicYear()}</span>
              </div>
              <p className="text-xs font-medium text-slate-500 mb-6 leading-relaxed">
                Berikut adalah data Ananda yang telah Anda konfirmasi. Status pendaftaran ini bersifat mengikat.
              </p>
              
              {children.length === 0 ? (
                <div className="text-center py-10 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                  <span className="text-4xl mb-3 block">🚸</span>
                  <p className="text-sm font-bold text-slate-500">Belum ada data pendaftaran tahun ini.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {children.map((child) => (
                    <div key={child.id} className="p-5 rounded-2xl border border-slate-100 bg-slate-50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                      <div>
                        {/* Nama & NIS diambil dari relasi tabel students */}
                        <p className="font-black text-slate-800 text-lg">{child.students?.name}</p>
                        <div className="flex gap-2 mt-1.5 items-center">
                          <span className="text-[10px] font-bold text-slate-500">NIS: {child.students?.nis || '-'}</span>
                          <span className="text-slate-300">•</span>
                          {/* Kelas yang tampil adalah kelas saat didaftarkan */}
                          <span className="text-[10px] font-bold text-indigo-600 uppercase">{child.students?.satdik_id} - {child.registered_class}</span>
                        </div>
                      </div>
                      
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        {child.is_catering_active ? (
                          <span className="px-3 py-1.5 bg-emerald-100 text-emerald-700 rounded-xl text-xs font-black shadow-sm flex items-center gap-1.5">
                            🍲 Ikut Katering
                          </span>
                        ) : (
                          <span className="px-3 py-1.5 bg-rose-100 text-rose-700 rounded-xl text-xs font-black shadow-sm flex items-center gap-1.5">
                            🛑 Tidak Ikut
                          </span>
                        )}
                        <p className="text-[9px] font-bold text-slate-400 flex items-center gap-1">
                          🔒 Terkunci (Hubungi TU)
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* KANAN: FORM PENDAFTARAN BARU (5 Kolom) */}
          <div className="lg:col-span-5 bg-indigo-600 p-8 rounded-[2rem] shadow-lg shadow-indigo-600/20 text-white relative overflow-hidden h-fit">
            <div className="absolute -top-10 -right-10 w-32 h-32 bg-white/10 rounded-full blur-2xl"></div>
            
            <h2 className="text-xl font-black mb-2 relative z-10">Formulir Pendaftaran</h2>
            
            {/* KONDISI JIKA PENDAFTARAN DITUTUP */}
            {!isRegistrationOpen ? (
              <div className="relative z-10 mt-6 bg-rose-500/20 border border-rose-400/50 p-6 rounded-2xl backdrop-blur-sm text-center">
                <span className="text-4xl block mb-3">🔒</span>
                <h3 className="text-lg font-black text-rose-100 uppercase tracking-widest mb-2">Pendaftaran Ditutup</h3>
                <p className="text-sm font-medium text-rose-200 leading-relaxed">
                  Pendaftaran katering untuk pekan depan saat ini telah ditutup oleh Admin Pusat guna rekapitulasi dapur.
                  <br/><br/>
                  Silakan hubungi Wali Kelas atau Admin Madrasah jika Anda perlu melakukan perubahan darurat.
                </p>
              </div>
            ) : (
              // KONDISI NORMAL JIKA PENDAFTARAN DIBUKA (Tampilkan Form)
              <>
                <p className="text-xs text-indigo-200 font-medium mb-6 leading-relaxed relative z-10">
                  Silakan cari data Ananda untuk melakukan konfirmasi layanan katering.
                </p>
            
            <form onSubmit={handleRegister} className="space-y-4 relative z-10">
              
              <div>
                <label className="block text-[10px] font-extrabold text-indigo-300 uppercase tracking-widest mb-1.5">1. Unit Satuan Pendidikan</label>
                <select value={selectedSatdik} onChange={handleSatdikChange} className="w-full px-4 py-3 bg-indigo-700/50 border border-indigo-500 rounded-xl outline-none focus:ring-2 focus:ring-white transition font-bold text-sm text-white appearance-none">
                  <option value="" disabled className="text-slate-400">-- Pilih Unit --</option>
                  {uniqueSatdiks.map(satdik => <option key={satdik} value={satdik} className="text-slate-800">{satdik}</option>)}
                </select>
              </div>

              <div className={`transition-opacity duration-300 ${!selectedSatdik ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
                <label className="block text-[10px] font-extrabold text-indigo-300 uppercase tracking-widest mb-1.5">2. Rombongan Belajar (Kelas)</label>
                <select value={selectedClass} onChange={handleClassChange} disabled={!selectedSatdik} className="w-full px-4 py-3 bg-indigo-700/50 border border-indigo-500 rounded-xl outline-none focus:ring-2 focus:ring-white transition font-bold text-sm text-white appearance-none">
                  <option value="" disabled>-- Pilih Kelas --</option>
                  {availableClasses.map(cls => <option key={cls} value={cls} className="text-slate-800">{cls}</option>)}
                </select>
              </div>

              <div className={`transition-opacity duration-300 ${!selectedClass ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
                <label className="block text-[10px] font-extrabold text-indigo-300 uppercase tracking-widest mb-1.5">3. Nama Siswa</label>
                <select value={selectedStudentId} onChange={(e) => setSelectedStudentId(e.target.value)} disabled={!selectedClass} className="w-full px-4 py-3 bg-indigo-700/50 border border-indigo-500 rounded-xl outline-none focus:ring-2 focus:ring-white transition font-bold text-sm text-white appearance-none">
                  <option value="" disabled>-- Pilih Nama Siswa --</option>
                  {availableStudents.length === 0 ? (
                    <option disabled>Tidak ada data / Sudah terdaftar</option>
                  ) : (
                    availableStudents.map(s => <option key={s.id} value={s.id} className="text-slate-800">{s.nis} - {s.name}</option>)
                  )}
                </select>
              </div>

              <div className={`pt-4 border-t border-indigo-500/50 transition-opacity duration-300 ${!selectedStudentId ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
                <label className="block text-[10px] font-extrabold text-indigo-300 uppercase tracking-widest mb-3">4. Konfirmasi Layanan</label>
                <div className="grid grid-cols-2 gap-3">
                  <label className={`flex flex-col items-center justify-center p-3 rounded-xl border-2 cursor-pointer transition-all ${cateringChoice === 'yes' ? 'bg-white border-white text-indigo-700' : 'bg-indigo-700/30 border-indigo-500 text-indigo-200 hover:bg-indigo-700/60'}`}>
                    <input type="radio" name="catering" value="yes" checked={cateringChoice === 'yes'} onChange={(e) => setCateringChoice(e.target.value)} className="hidden" />
                    <span className="text-2xl mb-1">🍲</span>
                    <span className="font-black text-xs">IKUT</span>
                  </label>
                  <label className={`flex flex-col items-center justify-center p-3 rounded-xl border-2 cursor-pointer transition-all ${cateringChoice === 'no' ? 'bg-white border-white text-rose-600' : 'bg-indigo-700/30 border-indigo-500 text-indigo-200 hover:bg-indigo-700/60'}`}>
                    <input type="radio" name="catering" value="no" checked={cateringChoice === 'no'} onChange={(e) => setCateringChoice(e.target.value)} className="hidden" />
                    <span className="text-2xl mb-1">🛑</span>
                    <span className="font-black text-xs">TIDAK</span>
                  </label>
                </div>
              </div>
              
              <button type="submit" disabled={submitting || !selectedStudentId || !cateringChoice} className="w-full py-4 mt-6 bg-slate-900 text-white hover:bg-slate-800 rounded-xl font-black text-sm transition shadow-xl shadow-slate-900/30 active:scale-95 disabled:opacity-50 disabled:active:scale-100">
                {submitting ? "Menyimpan Data..." : "💾 Simpan Pendaftaran (Final)"}
              </button>
            </form>
            </>
           )}
          </div>

        </div>
      </div>
    </div>
  );
}
