import { Navigate, useLocation } from 'react-router-dom';
import { useProfile } from '../hooks/useProfile';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { profile, loading, isAuthenticated } = useProfile();
  const location = useLocation();

  // Tampilan saat Satpam sedang mengecek KTP
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center animate-pulse">
          <span className="text-5xl mb-4">🛡️</span>
          <p className="font-black text-slate-500 tracking-widest uppercase text-sm">Memverifikasi Otoritas Akses...</p>
        </div>
      </div>
    );
  }

  // Jika penyusup sama sekali belum login -> Lempar ke halaman Login
  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  // --- Pengecualian Khusus (Role Switcher Akses Tambahan) ---
  // 1. Semua user bisa akses /pramubakti
  if (location.pathname.startsWith('/pramubakti')) {
    return children;
  }
  
  // 2. User ber-role 'logistik' diizinkan mengakses area /pantry
  if (profile.role === 'logistik' && location.pathname.startsWith('/pantry')) {
    return children;
  }

  // 3. 🌟 JALUR VVIP KASUBAG UMUM (NIP: 20120501115)
  // Gunakan String() agar kebal tipe angka/string & .startsWith agar tidak sensitif trailing slash
  if (String(profile?.nip) === '20120501115' && location.pathname.startsWith('/pantry/inventory')) {
    return children;
  }

  // 4. 🌟 IZINKAN ROLE 'pantry' (KOORDINATOR PANTRY) MENGAKSES AREA BILLING (/admin/billing)
  if (profile.role === 'pantry' && location.pathname.startsWith('/admin/billing')) {
    return children;
  }
  // ---------------------------------------------------------

  // Jika user SUDAH login, tapi ROLE-nya TIDAK ADA di daftar izin -> Cegat & Lempar!
  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    // Arahkan kembali ke habitat aslinya berdasarkan role utama di database
    if (profile.role === 'admin') return <Navigate to="/admin" replace />;
    if (profile.role === 'pantry') return <Navigate to="/pantry/rekap" replace />;
    if (profile.role === 'logistik') return <Navigate to="/logistik" replace />;
    if (profile.role === 'kepegawaian') return <Navigate to="/kepegawaian" replace />;
    if (profile.role === 'satdik') return <Navigate to="/wakasis" replace />;
    
    // 👇 Tambahkan baris ini agar jika nyasar, pramubakti dikembalikan ke portalnya
    if (profile.role === 'pramubakti') return <Navigate to="/pramubakti" replace />; 
    
    // Jika role tidak dikenali, lempar ke depan
    return <Navigate to="/" replace />; 
  }

  // PINTU TERBUKA
  return children;
}