import { useNavigate, Link, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useProfile } from '../hooks/useProfile';
import logoMij from '../assets/logo-mij.png';
import { useState } from 'react'; // Pastikan useState diimpor
import UbahPasswordModal from './UbahPasswordModal'; // Sesuaikan path jika perlu
import RoleSwitcher from './RoleSwitcher'; // sesuaikan path foldernya

export default function WakasisLayout({ children, title }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile: userProfile, getInitials } = useProfile();

  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/login');
  };

  const getMenuClass = (path) => {
    const isActive = location.pathname === path;
    return `flex items-center gap-3 px-4 py-3 rounded-2xl transition-all duration-300 font-semibold text-sm ${
      isActive 
        ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20" 
        : "text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"
    }`;
  };

  return (
    <div className="flex h-screen bg-[#f8f9fa] font-sans selection:bg-indigo-100">
      <aside className="w-72 p-4 flex flex-col h-full">
        <div className="bg-white rounded-[2rem] shadow-sm shadow-slate-200/50 flex-1 flex flex-col overflow-hidden border border-white/60">
          <div className="p-8 pb-6 flex items-center gap-4">
            <div className="bg-indigo-50 p-2.5 rounded-2xl border border-indigo-100">
              <img src={logoMij} alt="Logo" className="w-10 h-10 object-contain" />
            </div>
            <div>
              <h1 className="font-bold text-lg text-slate-800 tracking-tight">MIJ Pantry</h1>
              <p className="text-xs text-indigo-500 font-bold tracking-wide">PORTAL WAKASIS</p>
            </div>
          </div>
          
          <nav className="flex-1 px-4 space-y-1.5 overflow-y-auto mt-4">
            <Link to="/wakasis" className={getMenuClass('/wakasis')}>
              <span className="text-lg">🏠</span> Beranda Unit
            </Link>
            
            <div className="pt-6 pb-2 px-4">
              <p className="text-[10px] font-extrabold tracking-widest text-slate-400 uppercase">Manajemen Katering</p>
            </div>
            <Link to="/wakasis/order" className={getMenuClass('/wakasis/order')}>
              <span className="text-lg">📝</span> Pesanan Pekanan
            </Link>
            {/* 🌟 MENU BARU: KLAIM KOMPENSASI (Tampil Mencolok) */}
            <Link to="/wakasis/kompensasi" className={getMenuClass('/wakasis/kompensasi')}>
              <span className="text-lg">🚨</span> Kompensasi PJJ
            </Link>
            <Link to="/wakasis/history" className={getMenuClass('/wakasis/history')}>
              <span className="text-lg">🕒</span> Riwayat Pesanan
            </Link>
            <Link to="/wakasis/komplain" className="block py-2.5 px-4 rounded-xl text-slate-600 hover:bg-rose-50 hover:text-rose-600 font-bold text-sm transition">
              📢 Layanan Komplain
            </Link>
          </nav>
          
          <div className="p-4 mt-auto space-y-2">
            {/* Tombol Ubah Password */}
            <button 
              onClick={() => setIsPasswordModalOpen(true)}
              className="w-full flex items-center justify-center gap-2 bg-slate-100 text-slate-600 px-4 py-3 rounded-2xl hover:bg-slate-200 hover:text-slate-800 transition duration-300 font-bold text-sm"
            >
              🔐 Ubah Password
            </button>

            {/* Tombol Keluar (Sudah ada sebelumnya) */}
            <button 
              onClick={handleLogout} 
              className="w-full flex items-center justify-center gap-2 bg-rose-50 text-rose-600 px-4 py-3 rounded-2xl hover:bg-rose-500 hover:text-white transition duration-300 font-bold text-sm shadow-sm"
            >
              Keluar Sesi
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 flex flex-col h-full overflow-hidden pr-4 py-4 pl-2">
        <header className="flex justify-between items-center mb-8 px-2 mt-2">
          <div>
            <h2 className="text-3xl font-bold text-slate-800 tracking-tight">{title}</h2>
            <p className="text-sm text-slate-500 font-medium mt-1">Sistem Pemesanan Katering Unit</p>
          </div>
          
          <div className="flex items-center gap-3 px-4 py-2 bg-white rounded-2xl border border-slate-100 shadow-sm">
            <div className="text-right hidden md:block">
              <RoleSwitcher /> {/* <--- TOMBOL SWITCHER MUNCUL DI SINI */}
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

      {/* Panggil Modal di luar hirarki layout utama agar tidak tertutup z-index */}
      <UbahPasswordModal 
        isOpen={isPasswordModalOpen} 
        onClose={() => setIsPasswordModalOpen(false)} 
      />

    </div>
  );
}