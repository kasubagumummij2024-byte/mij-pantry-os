import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase'; // Sesuaikan path jika berbeda

export default function KepegawaianLayout({ children, title }) {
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

  const getMenuClass = (path) => {
    const isActive = location.pathname === path;
    return `flex items-center gap-3 px-4 py-3 rounded-2xl transition-all duration-300 font-semibold text-sm ${
      isActive 
        ? "bg-teal-500 text-white shadow-md shadow-teal-500/20" 
        : "text-slate-500 hover:bg-teal-50 hover:text-teal-600"
    }`;
  };

  return (
    <div className="flex h-screen bg-[#f0fdfa] font-sans selection:bg-teal-100">
      
      {/* SIDEBAR KEPEGAWAIAN */}
      <aside className="w-72 p-4 flex flex-col h-full">
        <div className="bg-white rounded-[2rem] shadow-sm shadow-slate-200/50 flex-1 flex flex-col overflow-hidden border border-teal-50">
          
          <div className="p-8 pb-6 flex items-center gap-4">
            <div className="bg-teal-50 p-2.5 rounded-2xl border border-teal-100">
              <span className="text-2xl">👥</span>
            </div>
            <div>
              <h1 className="font-bold text-lg text-slate-800 tracking-tight">MIJ HRD</h1>
              <p className="text-[11px] text-teal-500 font-bold tracking-widest uppercase">Kepegawaian</p>
            </div>
          </div>
          
          <nav className="flex-1 px-4 space-y-1.5 overflow-y-auto mt-4">
            <Link to="/kepegawaian" className={getMenuClass('/kepegawaian')}>
              <span className="text-lg">📊</span> Update Kehadiran
            </Link>
          </nav>
          
          <div className="p-4 mt-auto">
            <button 
              onClick={handleLogout} 
              className="w-full flex items-center justify-center gap-2 bg-rose-50 text-rose-600 px-4 py-3.5 rounded-2xl hover:bg-rose-500 hover:text-white transition duration-300 font-bold text-sm shadow-sm"
            >
              Keluar Sesi
            </button>
          </div>
        </div>
      </aside>

      {/* KONTEN UTAMA */}
      <main className="flex-1 flex flex-col h-full overflow-hidden pr-4 py-4 pl-2">
        <header className="flex justify-between items-center mb-8 px-2 mt-2">
          <div>
            <h2 className="text-3xl font-bold text-slate-800 tracking-tight">{title}</h2>
            <p className="text-sm text-slate-500 font-medium mt-1">Pusat Data Kehadiran Staf & Pendidik</p>
          </div>
          
          {/* --- BLOK PROFILE POJOK KANAN ATAS --- */}
          <div className="flex items-center gap-3 px-4 py-2 bg-white rounded-2xl border border-slate-100 shadow-sm">
            <div className="text-right hidden md:block">
              <p className="text-sm font-bold text-slate-800">{userProfile.full_name || 'Memuat...'}</p>
              <p className="text-[10px] font-black text-indigo-600 uppercase tracking-widest mt-0.5">
                {userProfile.role} {userProfile.satdik_id ? `• ${userProfile.satdik_id}` : ''}
              </p>
            </div>
            <div className="w-10 h-10 rounded-full bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-700 font-black shrink-0">
              {getInitials(userProfile.full_name)}
            </div>
          </div>
        </header>
        
        <div className="flex-1 overflow-auto rounded-[2rem] pb-8">
          {children}
        </div>
      </main>
      
    </div>
  );
}