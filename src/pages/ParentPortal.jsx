import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';

export default function ParentPortal() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  
  // Data State
  const [children, setChildren] = useState([]); // Anak yang sudah terdaftar di akun ini
  const [allStudents, setAllStudents] = useState([]); // Master data untuk dropdown
  
  // Form State
  const [selectedSatdik, setSelectedSatdik] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [cateringChoice, setCateringChoice] = useState(''); // 'yes' atau 'no'
  const [submitting, setSubmitting] = useState(false);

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

  const fetchParentData = async (email) => {
    try {
      // 1. Ambil data anak yang sudah diklaim orang tua ini
      const { data: claimedData, error: claimedError } = await supabase
        .from('students')
        .select('*')
        .eq('parent_email', email)
        .order('name', { ascending: true });
      if (claimedError) throw claimedError;
      setChildren(claimedData || []);

      // 2. Ambil seluruh data siswa untuk dropdown (Hanya yang belum diklaim orang lain)
      const { data: masterData, error: masterError } = await supabase
        .from('students')
        .select('*')
        .is('parent_email', null) // Hanya tampilkan yang belum punya parent_email
        .order('name', { ascending: true });
      if (masterError) throw masterError;
      setAllStudents(masterData || []);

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

  // Reset dropdown turunan jika parent dropdown berubah
  const handleSatdikChange = (e) => {
    setSelectedSatdik(e.target.value);
    setSelectedClass('');
    setSelectedStudentId('');
  };
  const handleClassChange = (e) => {
    setSelectedClass(e.target.value);
    setSelectedStudentId('');
  };

  // --- FUNGSI SUBMIT PENDAFTARAN (LOCKED) ---
  const handleRegister = async (e) => {
    e.preventDefault();
    if (!selectedStudentId) return alert("Pilih nama siswa terlebih dahulu!");
    if (!cateringChoice) return alert("Pilih apakah Ananda ikut katering atau tidak!");

    const isConfirm = window.confirm(
      "⚠️ PERHATIAN!\n\nPilihan ini bersifat MENGIKAT selama 1 Tahun Ajaran.\nAnda tidak dapat mengubah pilihan ini secara mandiri setelah menekan OK.\n\nApakah Anda yakin ingin menyimpan pendaftaran ini?"
    );
    if (!isConfirm) return;

    setSubmitting(true);
    try {
      const isCateringActive = cateringChoice === 'yes';
      const { error } = await supabase
        .from('students')
        .update({ 
          parent_email: user.email,
          is_catering_active: isCateringActive
        })
        .eq('id', selectedStudentId);

      if (error) throw error;

      alert("✅ Pendaftaran Berhasil Disimpan!");
      
      // Reset Form
      setSelectedSatdik('');
      setSelectedClass('');
      setSelectedStudentId('');
      setCateringChoice('');
      
      // Refresh Data
      fetchParentData(user.email);
    } catch (error) {
      alert("Gagal menyimpan data: " + error.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50 font-bold text-slate-500">Memuat Portal...</div>;

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 font-sans text-slate-800 selection:bg-indigo-500 selection:text-white">
      
      {/* --- KONDISI 1: BELUM LOGIN --- */}
      {!user ? (
        <div className="w-full max-w-md bg-white p-10 rounded-[2.5rem] shadow-xl shadow-slate-200/50 border border-slate-100 flex flex-col items-center text-center animate-fade-in">
          <div className="w-20 h-20 bg-indigo-50 text-indigo-600 rounded-3xl flex items-center justify-center text-4xl mb-6 shadow-inner">
            👨‍👩‍👧‍👦
          </div>
          <h1 className="text-2xl font-black tracking-tight text-slate-800 mb-2">Portal Orangtua</h1>
          <p className="text-sm font-medium text-slate-500 mb-8 leading-relaxed">
            Selamat datang di Portal Layanan Katering Madrasah Istiqlal Jakarta. Silakan masuk untuk mendaftarkan Ananda.
          </p>
          
          <button 
            onClick={loginWithGoogle}
            className="w-full flex items-center justify-center gap-3 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-6 py-4 rounded-2xl font-bold transition-all shadow-sm active:scale-95"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
            Masuk dengan Akun Google
          </button>
        </div>
      ) : (
        
        /* --- KONDISI 2: SUDAH LOGIN --- */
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
                <h2 className="text-xl font-black text-slate-800 mb-2">Status Pendaftaran Ananda</h2>
                <p className="text-xs font-medium text-slate-500 mb-6 leading-relaxed">
                  Berikut adalah data Ananda yang telah Anda konfirmasi. Status pendaftaran ini bersifat mengikat.
                </p>
                
                {children.length === 0 ? (
                  <div className="text-center py-10 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                    <span className="text-4xl mb-3 block">🚸</span>
                    <p className="text-sm font-bold text-slate-500">Belum ada data pendaftaran.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {children.map((child) => (
                      <div key={child.id} className="p-5 rounded-2xl border border-slate-100 bg-slate-50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div>
                          <p className="font-black text-slate-800 text-lg">{child.name}</p>
                          <div className="flex gap-2 mt-1.5 items-center">
                            <span className="text-[10px] font-bold text-slate-500">NIS: {child.nis || '-'}</span>
                            <span className="text-slate-300">•</span>
                            <span className="text-[10px] font-bold text-indigo-600 uppercase">{child.satdik_id} - {child.class_name}</span>
                          </div>
                        </div>
                        
                        {/* INDIKATOR STATUS (TERKUNCI) */}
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
              <p className="text-xs text-indigo-200 font-medium mb-6 leading-relaxed relative z-10">
                Silakan cari data Ananda untuk melakukan konfirmasi layanan katering.
              </p>
              
              <form onSubmit={handleRegister} className="space-y-4 relative z-10">
                
                {/* 1. Pilih Satdik */}
                <div>
                  <label className="block text-[10px] font-extrabold text-indigo-300 uppercase tracking-widest mb-1.5">1. Unit Satuan Pendidikan</label>
                  <select 
                    value={selectedSatdik} onChange={handleSatdikChange}
                    className="w-full px-4 py-3 bg-indigo-700/50 border border-indigo-500 rounded-xl outline-none focus:ring-2 focus:ring-white transition font-bold text-sm text-white appearance-none" 
                  >
                    <option value="" disabled className="text-slate-400">-- Pilih Unit --</option>
                    {uniqueSatdiks.map(satdik => <option key={satdik} value={satdik} className="text-slate-800">{satdik}</option>)}
                  </select>
                </div>

                {/* 2. Pilih Kelas */}
                <div className={`transition-opacity duration-300 ${!selectedSatdik ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
                  <label className="block text-[10px] font-extrabold text-indigo-300 uppercase tracking-widest mb-1.5">2. Rombongan Belajar (Kelas)</label>
                  <select 
                    value={selectedClass} onChange={handleClassChange} disabled={!selectedSatdik}
                    className="w-full px-4 py-3 bg-indigo-700/50 border border-indigo-500 rounded-xl outline-none focus:ring-2 focus:ring-white transition font-bold text-sm text-white appearance-none" 
                  >
                    <option value="" disabled>-- Pilih Kelas --</option>
                    {availableClasses.map(cls => <option key={cls} value={cls} className="text-slate-800">{cls}</option>)}
                  </select>
                </div>

                {/* 3. Pilih Nama Siswa */}
                <div className={`transition-opacity duration-300 ${!selectedClass ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
                  <label className="block text-[10px] font-extrabold text-indigo-300 uppercase tracking-widest mb-1.5">3. Nama Siswa</label>
                  <select 
                    value={selectedStudentId} onChange={(e) => setSelectedStudentId(e.target.value)} disabled={!selectedClass}
                    className="w-full px-4 py-3 bg-indigo-700/50 border border-indigo-500 rounded-xl outline-none focus:ring-2 focus:ring-white transition font-bold text-sm text-white appearance-none" 
                  >
                    <option value="" disabled>-- Pilih Nama Siswa --</option>
                    {availableStudents.length === 0 ? (
                      <option disabled>Tidak ada data / Sudah terdaftar semua</option>
                    ) : (
                      availableStudents.map(s => <option key={s.id} value={s.id} className="text-slate-800">{s.nis} - {s.name}</option>)
                    )}
                  </select>
                </div>

                {/* 4. Pilihan Katering */}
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
                
                <button 
                  type="submit" disabled={submitting || !selectedStudentId || !cateringChoice}
                  className="w-full py-4 mt-6 bg-slate-900 text-white hover:bg-slate-800 rounded-xl font-black text-sm transition shadow-xl shadow-slate-900/30 active:scale-95 disabled:opacity-50 disabled:active:scale-100"
                >
                  {submitting ? "Menyimpan Data..." : "💾 Simpan Pendaftaran (Final)"}
                </button>
              </form>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}