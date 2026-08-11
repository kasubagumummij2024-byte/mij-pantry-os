import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useNavigate } from 'react-router-dom';

export default function RoleSwitcher() {
  const [userRole, setUserRole] = useState('');
  const [userName, setUserName] = useState('');
  const [userNip, setUserNip] = useState(''); // <--- STATE UNTUK NIP
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    fetchUserData();
  }, []);

  const fetchUserData = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        // Tarik NIP juga dari database
        const { data: profile } = await supabase.from('profiles').select('full_name, role, nip').eq('id', user.id).single();
        if (profile) {
          setUserRole(profile.role);
          setUserName(profile.full_name);
          setUserNip(profile.nip || ''); // Simpan NIP-nya
        }
      }
    } catch (err) {
      console.error("Gagal memuat profil role switcher:", err);
    }
  };

  // Daftar seluruh portal beserta izin role yang bisa mengaksesnya
  const allPortals = [
    { name: 'Portal Admin (Pusat)', path: '/admin', icon: '✦', roles: ['admin'] }, // 🌟 TAMBAHAN BARU DI SINI
    { name: 'Dapur Utama (Pantry)', path: '/pantry', icon: '🍳', roles: ['admin', 'pantry', 'logistik'] }, 
    { name: 'Logistik Aset', path: '/logistik', icon: '📦', roles: ['admin', 'logistik'] },
    { name: 'Kepegawaian', path: '/kepegawaian', icon: '👔', roles: ['admin', 'kepegawaian'] },
    { name: 'Portal Satdik', path: '/wakasis', icon: '🏫', roles: ['admin', 'satdik'] },
    { name: 'Pramubakti (Catat Logistik)', path: '/pramubakti', icon: '🏃', roles: ['all'] }, 
    { name: 'Billing', path: '/admin/billing', icon: '💰', roles: ['admin'] }
  ];

  // Filter portal: Admin bisa melihat semua, user biasa melihat portal miliknya + Pramubakti
  const availablePortals = allPortals.filter(portal => {
    if (userRole === 'admin') return true;
    if (portal.roles.includes('all')) return true;
    if (portal.roles.includes(userRole)) return true;
    return false;
  });

  if (!userRole) return null;

  return (
    <div className="relative inline-block text-left">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 bg-orange-500/10 hover:bg-orange-500/20 text-orange-600 px-3 py-2 rounded-xl font-bold text-xs transition border border-orange-200 shadow-sm active:scale-95"
        title="Ganti Menu / Portal"
      >
        <span>🔄 Switch Portal</span>
        <span className="text-[10px]">▼</span>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-2xl border border-slate-100 py-2 z-50 animate-fade-in">
          <div className="px-4 py-2 border-b border-slate-100">
            <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Role Aktif: {userRole.toUpperCase()}</p>
            <p className="text-xs font-black text-slate-800 truncate">{userName}</p>
          </div>
          
          <div className="py-1">
            {availablePortals.map((portal) => (
              <button
                key={portal.path}
                onClick={() => {
                  setIsOpen(false);
                  navigate(portal.path);
                }}
                className="w-full text-left px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-orange-50 hover:text-orange-600 flex items-center gap-3 transition"
              >
                <span className="text-base">{portal.icon}</span>
                <span>{portal.name}</span>
              </button>
            ))}

            {/* --- JALUR VVIP KHUSUS KASUBAG UMUM (NIP: 20120501115) --- */}
            {userNip === '20120501115' && (
              <div className="border-t border-slate-100 mt-1 pt-1 bg-amber-50/50">
                <p className="px-4 py-1 text-[9px] font-extrabold tracking-widest text-amber-500 uppercase">Akses Eksekutif</p>
                <button
                  onClick={() => {
                    setIsOpen(false);
                    navigate('/pantry/inventory');
                  }}
                  className="w-full text-left px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-amber-100 hover:text-amber-700 flex items-center gap-3 transition"
                >
                  <span className="text-base">🧂</span>
                  <span>Manajemen Stok Dapur</span>
                </button>
              </div>
            )}
            {/* -------------------------------------------------------- */}
          </div>
        </div>
      )}
    </div>
  );
}