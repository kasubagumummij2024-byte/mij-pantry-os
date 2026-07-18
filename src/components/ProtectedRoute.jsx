import { Navigate } from 'react-router-dom';
import { useProfile } from '../hooks/useProfile';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { profile, loading, isAuthenticated } = useProfile();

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

  // Jika user SUDAH login, tapi ROLE-nya TIDAK ADA di daftar izin -> Cegat & Lempar!
  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    // Arahkan kembali ke habitat aslinya berdasarkan 5 role aplikasi
    if (profile.role === 'admin') return <Navigate to="/admin" replace />;
    if (profile.role === 'pantry') return <Navigate to="/pantry/rekap" replace />;
    if (profile.role === 'logistik') return <Navigate to="/logistik" replace />;
    if (profile.role === 'kepegawaian') return <Navigate to="/kepegawaian" replace />;
    if (profile.role === 'satdik') return <Navigate to="/wakasis" replace />;
    
    // Jika role tidak dikenali, lempar ke depan
    return <Navigate to="/" replace />; 
  }

  // PINTU TERBUKA
  return children;
}