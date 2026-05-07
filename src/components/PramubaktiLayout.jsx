import { useNavigate, Link, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';

export default function PramubaktiLayout({ children, title }) {
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/login');
  };

  return (
    <div className="flex flex-col h-screen bg-[#ecfeff] font-sans selection:bg-cyan-200">
      
      {/* HEADER MOBILE-FRIENDLY */}
      <header className="bg-white px-6 py-4 shadow-sm flex justify-between items-center z-10 rounded-b-[2rem] mx-2 mt-2">
        <div className="flex items-center gap-3">
          <div className="bg-cyan-50 p-2.5 rounded-2xl border border-cyan-100">
            <span className="text-2xl">💧</span>
          </div>
          <div>
            <h1 className="font-bold text-lg text-slate-800 tracking-tight leading-none">MIJ Pramubakti</h1>
            <p className="text-[10px] text-cyan-600 font-black tracking-widest uppercase mt-1">Layanan Galon</p>
          </div>
        </div>
        <button onClick={handleLogout} className="bg-rose-50 text-rose-600 px-4 py-2 rounded-xl text-xs font-bold hover:bg-rose-500 hover:text-white transition">
          Keluar
        </button>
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