import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase'; // Sesuaikan path jika berbeda

export default function PramubaktiLayout({ children, title }) {
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/login');
  };

  const [userProfile, setUserProfile] = useState({ full_name: '', role: '', satdik_id: '' });

  useEffect(() => {
    const fetchProfile = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        const { data } = await supabase
          .from('profiles')
          .select('full_name, role, satdik_id')
          .eq('id', session.user.id)
          .single();
        if (data) setUserProfile(data);
      }
    };
    fetchProfile();
  }, []);

  // Fungsi untuk membuat inisial nama otomatis di foto profil (Misal: Agus Wahyudi -> AW)
  const getInitials = (name) => {
    if (!name) return '..';
    return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  };

  return (
    <div className="flex flex-col h-screen bg-[#ecfeff] font-sans selection:bg-cyan-200">
      
      {/* HEADER MOBILE-FRIENDLY (PRO STYLE) */}
        <header className="bg-white px-4 md:px-6 py-4 shadow-sm flex justify-between items-center z-10 rounded-b-[2rem] mx-2 mt-2 border border-slate-100">
          
          {/* --- BAGIAN KIRI: LOGO & JUDUL --- */}
          <div className="flex items-center gap-3">
            <div className="bg-cyan-50 p-2.5 rounded-2xl border border-cyan-100 shrink-0">
              <span className="text-2xl">💧</span>
            </div>
            <div>
              <h1 className="font-bold text-base md:text-lg text-slate-800 tracking-tight leading-none">MIJ Pramubakti</h1>
              <p className="text-[9px] md:text-[10px] text-cyan-600 font-black tracking-widest uppercase mt-1">Layanan Galon</p>
            </div>
          </div>

          {/* --- BAGIAN KANAN: PROFILE & TOMBOL KELUAR --- */}
          <div className="flex items-center gap-2 md:gap-4 shrink-0">
            
            {/* Blok Profile (Floating Pill Style) */}
            <div className="group flex items-center gap-3 md:px-2 md:py-1.5 bg-transparent md:bg-slate-50 md:rounded-full md:border md:border-slate-100 md:hover:bg-white md:hover:shadow-md transition-all duration-300 cursor-pointer">
              {/* Teks hanya muncul di layar agak besar (tablet/desktop) */}
              <div className="text-right hidden sm:block pl-2 md:pl-3">
                <p className="text-xs md:text-sm font-bold text-slate-800 group-hover:text-cyan-600 transition-colors">
                  {userProfile.full_name || 'Memuat...'}
                </p>
                <p className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest mt-0.5">
                  <span className="text-cyan-500">{userProfile.role}</span> {userProfile.satdik_id ? `• ${userProfile.satdik_id}` : ''}
                </p>
              </div>
              
              {/* Avatar Gradien (Selalu Muncul) */}
              <div className="w-9 h-9 md:w-10 md:h-10 rounded-full bg-gradient-to-tr from-cyan-500 to-blue-500 shadow-inner flex items-center justify-center text-white text-sm font-black shrink-0 transform group-hover:scale-105 transition-transform duration-300">
                {getInitials(userProfile.full_name)}
              </div>
            </div>

            {/* Garis Pembatas (Hanya muncul di desktop) */}
            <div className="hidden md:block w-px h-8 bg-slate-200 mx-1"></div>

            {/* Tombol Keluar (Disesuaikan agar lebih proporsional) */}
            <button onClick={handleLogout} className="bg-rose-50 text-rose-600 px-3 md:px-4 py-2 md:py-2.5 rounded-xl text-[10px] md:text-xs font-bold hover:bg-rose-500 hover:text-white transition shadow-sm active:scale-95 shrink-0 flex items-center gap-1.5">
              <span className="hidden sm:inline">Keluar</span>
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 sm:hidden" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M3 3a1 1 0 00-1 1v12a1 1 0 102 0V4a1 1 0 00-1-1zm10.293 9.293a1 1 0 001.414 1.414l3-3a1 1 0 000-1.414l-3-3a1 1 0 10-1.414 1.414L14.586 9H7a1 1 0 100 2h7.586l-1.293 1.293z" clipRule="evenodd" />
              </svg>
            </button>
            
          </div>
        </header>

      {/* KONTEN UTAMA */}
      <main className="flex-1 overflow-auto p-4 md:p-8">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-2xl font-black text-slate-800 tracking-tight mb-6 px-2">{title}</h2>
          {children}
        </div>
      </main>
      
    </div>
  );
}