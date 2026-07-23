import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useProfile } from '../hooks/useProfile';
import { useState } from 'react'; // Pastikan useState diimpor
import UbahPasswordModal from './UbahPasswordModal'; // Sesuaikan path jika perlu
import RoleSwitcher from './RoleSwitcher'; // sesuaikan path foldernya

export default function PramubaktiLayout({ children, title }) {
  const navigate = useNavigate();
  const { profile: userProfile, getInitials } = useProfile();

  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/login');
  };

  return (
    <div className="flex flex-col h-screen bg-[#ecfeff] font-sans selection:bg-cyan-200">
      <header className="bg-white px-4 md:px-6 py-4 shadow-sm flex justify-between items-center z-10 rounded-b-[2rem] mx-2 mt-2 border border-slate-100">
        <div className="flex items-center gap-3">
          <div className="bg-cyan-50 p-2.5 rounded-2xl border border-cyan-100 shrink-0">
            <span className="text-2xl">💧</span>
          </div>
          <div>
            <h1 className="font-bold text-base md:text-lg text-slate-800 tracking-tight leading-none">MIJ Pramubakti</h1>
            <p className="text-[9px] md:text-[10px] text-cyan-600 font-black tracking-widest uppercase mt-1">Layanan Galon</p>
          </div>
        </div>

        <div className="flex items-center gap-2 md:gap-4 shrink-0">
          <div className="group flex items-center gap-3 md:px-2 md:py-1.5 bg-transparent md:bg-slate-50 md:rounded-full md:border md:border-slate-100 md:hover:bg-white md:hover:shadow-md transition-all duration-300 cursor-pointer">
            <div className="text-right hidden sm:block pl-2 md:pl-3">
              <RoleSwitcher /> {/* <--- TOMBOL SWITCHER MUNCUL DI SINI */}
              <p className="text-xs md:text-sm font-bold text-slate-800 group-hover:text-cyan-600 transition-colors">
                {userProfile.full_name || 'Memuat...'}
              </p>
              <p className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest mt-0.5">
                <span className="text-cyan-500">{userProfile.role}</span> {userProfile.satdik_id ? `• ${userProfile.satdik_id}` : ''}
              </p>
            </div>
            
            <div className="w-9 h-9 md:w-10 md:h-10 rounded-full bg-gradient-to-tr from-cyan-500 to-blue-500 shadow-inner flex items-center justify-center text-white text-sm font-black shrink-0 transform group-hover:scale-105 transition-transform duration-300">
              {getInitials(userProfile.full_name)}
            </div>
          </div>

          <div className="hidden md:block w-px h-8 bg-slate-200 mx-1"></div>

          {/* Tombol Ubah Password (Icon untuk Mobile, Teks untuk Desktop) */}
          <button 
            onClick={() => setIsPasswordModalOpen(true)}
            className="bg-slate-100 text-slate-600 px-3 md:px-4 py-2 md:py-2.5 rounded-xl text-[10px] md:text-xs font-bold hover:bg-slate-200 hover:text-slate-800 transition shadow-sm active:scale-95 flex items-center gap-1.5"
          >
            <span className="hidden sm:inline">🔐 Password</span>
            <span className="sm:hidden">🔐</span>
          </button>

          {/* Tombol Keluar */}
          <button onClick={handleLogout} className="bg-rose-50 text-rose-600 px-3 md:px-4 py-2 md:py-2.5 rounded-xl text-[10px] md:text-xs font-bold hover:bg-rose-500 hover:text-white transition shadow-sm active:scale-95 flex items-center gap-1.5">
            <span className="hidden sm:inline">Keluar</span>
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 sm:hidden" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M3 3a1 1 0 00-1 1v12a1 1 0 102 0V4a1 1 0 00-1-1zm10.293 9.293a1 1 0 001.414 1.414l3-3a1 1 0 000-1.414l-3-3a1 1 0 10-1.414 1.414L14.586 9H7a1 1 0 100 2h7.586l-1.293 1.293z" clipRule="evenodd" />
            </svg>
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-auto p-4 md:p-8">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-2xl font-black text-slate-800 tracking-tight mb-6 px-2">{title}</h2>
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