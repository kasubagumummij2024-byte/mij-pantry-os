import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import logoMij from '../assets/logo-mij.png';

export default function Login() {
  const [nip, setNip] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Membersihkan spasi di awal/akhir jika tidak sengaja terketik
      const cleanNip = nip.trim();
      const emailLogin = cleanNip.includes('@') ? cleanNip : `${cleanNip}@pantry.mij.id`;

      // 1. Proses Login Authentication
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: emailLogin,
        password: password,
      });

      if (authError) {
        alert(`Login Gagal: ${authError.message === 'Invalid login credentials' ? 'NIP atau Password salah!' : authError.message}`);
        setLoading(false);
        return;
      }

      // 2. Ambil data Role dari tabel 'profiles'
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', authData.user.id)
        .single();

      if (profileError || !profileData) {
        alert("Profil tidak ditemukan di database!");
      } else {
        // 3. Arahkan ke halaman sesuai Role
        const userRole = profileData.role;
        
        if (userRole === 'admin') {
          navigate('/admin');
        } else if (userRole === 'satdik') {
          navigate('/wakasis');
        } else if (userRole === 'pantry') {
          navigate('/pantry');
        } else if (userRole === 'logistik') {
          navigate('/logistik');
        } else if (userRole === 'kepegawaian') {
          navigate('/kepegawaian');
        } else if (userRole === 'pramubakti') { // <-- Tambahan untuk Pramubakti
          navigate('/pramubakti');
        } else {
          alert("Akses tidak dikenali. Hubungi Admin.");
        }
      }
    } catch (error) {
      alert("Terjadi kesalahan sistem.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center bg-[#f8fafc] overflow-hidden font-sans selection:bg-blue-200">
      
      {/* BACKGROUND DEKORASI (Mesh Gradient ala macOS) */}
      <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-blue-400 rounded-full mix-blend-multiply filter blur-[128px] opacity-40 animate-pulse"></div>
      <div className="absolute top-[20%] right-[-10%] w-96 h-96 bg-emerald-400 rounded-full mix-blend-multiply filter blur-[128px] opacity-30 animate-pulse" style={{ animationDelay: '2s' }}></div>
      <div className="absolute bottom-[-20%] left-[20%] w-[30rem] h-[30rem] bg-indigo-400 rounded-full mix-blend-multiply filter blur-[128px] opacity-30 animate-pulse" style={{ animationDelay: '4s' }}></div>

      {/* CARD LOGIN (Premium Floating Island) */}
      <div className="relative w-full max-w-md p-8 md:p-12 bg-white/80 backdrop-blur-2xl rounded-[2.5rem] shadow-2xl shadow-slate-200/50 border border-white/60 z-10 m-4">
        
        <div className="text-center mb-10">
          <div className="w-24 h-24 bg-white rounded-[2rem] shadow-lg border border-slate-100 flex items-center justify-center mx-auto mb-6 transform rotate-3 hover:rotate-0 transition-transform duration-300">
            <img 
              src={logoMij} 
              alt="Logo MIJ" 
              className="w-16 h-16 object-contain" 
            />
          </div>
          <h1 className="text-3xl font-black text-slate-800 tracking-tight">MIJ Pantry</h1>
          <p className="text-xs font-bold text-blue-600 mt-2 uppercase tracking-widest bg-blue-50 py-1.5 px-3 rounded-lg inline-block">Enterprise OS</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-6">
          <div>
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2 pl-2">Nomor Induk Pegawai (NIP)</label>
            <input 
              type="text" 
              required 
              value={nip} 
              onChange={(e) => setNip(e.target.value)}
              className="w-full px-6 py-4 bg-slate-50/50 border border-slate-200 rounded-2xl focus:bg-white focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all font-bold text-slate-700 placeholder-slate-400"
              placeholder="Contoh: 20121201134"
            />
          </div>

          <div>
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2 pl-2">Password</label>
            <input 
              type="password" 
              required 
              value={password} 
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-6 py-4 bg-slate-50/50 border border-slate-200 rounded-2xl focus:bg-white focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all font-bold text-slate-700 placeholder-slate-400"
              placeholder="••••••••"
            />
          </div>

          <button 
            type="submit" 
            disabled={loading}
            className="w-full py-5 mt-4 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-2xl font-black text-lg shadow-xl shadow-blue-600/30 active:scale-95 transition-all flex justify-center items-center gap-2"
          >
            {loading ? "Memverifikasi Data..." : "Masuk ke Sistem"}
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-slate-100 text-center">
          <p className="text-xs font-medium text-slate-400 leading-relaxed">
            Hanya untuk penggunaan internal.<br/> Pastikan NIP terdaftar di Sistem Madrasah Istiqlal Jakarta.
          </p>
        </div>

      </div>
    </div>
  );
}