import { useNavigate, Link, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase'; 
import logoMij from '../assets/logo-mij.png';
import { useProfile } from '../hooks/useProfile'; // Import custom hook
import { useState } from 'react'; // Pastikan useState diimpor
import UbahPasswordModal from './UbahPasswordModal'; // Sesuaikan path jika perlu
import RoleSwitcher from './RoleSwitcher'; // sesuaikan path foldernya

export default function AdminLayout({ children, title }) {
  const navigate = useNavigate();
  const location = useLocation();
  
  // Panggil data dan fungsi dari custom hook (alias 'profile' menjadi 'userProfile' agar JSX di bawah tidak perlu diubah)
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
        ? "bg-slate-800 text-white shadow-md shadow-slate-800/20" 
        : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
    }`;
  };

  return (
    <div className="flex h-screen bg-[#f3f4f6] font-sans selection:bg-blue-100">
      
      {/* --- SIDEBAR FLOATING ISLAND --- */}
      <aside className="w-72 p-4 flex flex-col h-full">
        <div className="bg-white rounded-[2rem] shadow-sm shadow-slate-200/50 flex-1 flex flex-col overflow-hidden border border-white/60">
          
          <div className="p-8 pb-6 flex items-center gap-4">
            <div className="bg-slate-50 p-2.5 rounded-2xl border border-slate-100">
              <img src={logoMij} alt="Logo" className="w-10 h-10 object-contain" />
            </div>
            <div>
              <h1 className="font-bold text-lg text-slate-800 tracking-tight">MIJ Pantry</h1>
              <p className="text-xs text-slate-400 font-medium tracking-wide">ENTERPRISE OS</p>
            </div>
          </div>
          
          <nav className="flex-1 px-4 space-y-1.5 overflow-y-auto">
            {/* 🌟 Dashboard Utama (Hanya untuk Admin) */}
            {userProfile.role === 'admin' && (
              <Link to="/admin" className={getMenuClass('/admin')}>
                <span className="text-lg">✦</span> Dashboard Utama
              </Link>
            )}
            
            {/* 🌟 Data Master (Hanya untuk Admin) */}
            {userProfile.role === 'admin' && (
              <>
                <div className="pt-6 pb-2 px-4">
                  <p className="text-[10px] font-extrabold tracking-widest text-slate-400 uppercase">Data Master</p>
                </div>
                <Link to="/admin/users" className={getMenuClass('/admin/users')}>
                  <span className="text-lg">👥</span> Data Pegawai
                </Link>
                <Link to="/admin/students" className={getMenuClass('/admin/students')}>
                  <span className="text-lg">🎓</span> Data Siswa
                </Link>
              </>
            )}
            
            {/* 🌟 Manajemen Vendor (Database & Routing Hanya untuk Admin) */}
            {userProfile.role === 'admin' && (
              <>
                <div className="pt-6 pb-2 px-4">
                  <p className="text-[10px] font-extrabold tracking-widest text-slate-400 uppercase">Manajemen Vendor</p>
                </div>
                <Link to="/admin/vendors" className={getMenuClass('/admin/vendors')}>
                  <span className="text-lg">🏢</span> Database Vendor
                </Link>
                <Link to="/admin/mapping" className={getMenuClass('/admin/mapping')}>
                  <span className="text-lg">🔗</span> Routing (Mapping)
                </Link>
              </>
            )}

            {/* 🌟 Menu Tagihan & BAST (Tampil untuk Admin & Koordinator Pantry) */}
            { (userProfile.role === 'admin' || (userProfile.role === 'pantry' && userProfile.satdik_id === 'Koordinator Pantry')) && (
              <>
                {userProfile.role === 'pantry' && (
                  <div className="pt-6 pb-2 px-4">
                    <p className="text-[10px] font-extrabold tracking-widest text-slate-400 uppercase">Menu Keuangan</p>
                  </div>
                )}
                <Link 
                  to="/admin/billing" 
                  className={getMenuClass('/admin/billing')}
                >
                  <span className="text-xl">🧾</span>
                  Tagihan & BAST
                </Link>
              </>
            )}

            {/* 🌟 Operasional Ekstra & Analitik (Hanya untuk Admin) */}
            {userProfile.role === 'admin' && (
              <>
                <div className="pt-6 pb-2 px-4">
                  <p className="text-[10px] font-extrabold tracking-widest text-slate-400 uppercase">Operasional Ekstra</p>
                </div>
                <Link to="/admin/extras" className={getMenuClass('/admin/extras')}>
                  <span className="text-lg">☕</span> Tamu & Acara
                </Link>
                <Link to="/admin/komplain" className="block py-2.5 px-4 rounded-xl text-slate-600 hover:bg-blue-50 hover:text-blue-600 font-bold text-sm transition">
                  📢 Pusat Komplain
                </Link>

                <div className="pt-6 pb-2 px-4">
                  <p className="text-[10px] font-extrabold tracking-widest text-slate-400 uppercase">Analitik & Rekap</p>
                </div>
                {/* MENU BARU KITA */}
                <Link to="/admin/analitik" className={getMenuClass('/admin/analitik')}>
                  <span className="text-lg">📈</span> Dashboard Analitik
                </Link>
                <Link to="/admin/laporan" className={getMenuClass('/admin/laporan')}>
                  <span className="text-lg">📊</span> Cetak Laporan
                </Link>
                <Link to="/admin/audit" className={getMenuClass('/admin/audit')}>
                  <span className="text-lg">🕵️‍♂️</span> Audit Log Master
                </Link>
              </>
            )}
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

      {/* --- AREA KONTEN UTAMA --- */}
      <main className="flex-1 flex flex-col h-full overflow-hidden pr-4 py-4 pl-2">
        
        <header className="flex justify-between items-center mb-8 px-2 mt-2">
          <div>
            <h2 className="text-3xl font-bold text-slate-800 tracking-tight">{title}</h2>
            <p className="text-sm text-slate-500 font-medium mt-1">Sistem Informasi Manajemen Katering</p>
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