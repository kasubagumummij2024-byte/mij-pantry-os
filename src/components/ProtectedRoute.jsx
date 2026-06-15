import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';

export default function ProtectedRoute({ children, allowedRoles }) {
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const location = useLocation();

  useEffect(() => {
    checkAuthAndRole();
  }, [location.pathname]); // Cek ulang setiap kali URL berubah

  const checkAuthAndRole = async () => {
    setLoading(true);
    try {
      // 1. Cek apakah user sedang login
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        setIsAuthenticated(false);
        setLoading(false);
        return;
      }

      setIsAuthenticated(true);

      // 2. Ambil KTP (Role) user dari tabel profiles
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', session.user.id)
        .single();

      if (!error && profile) {
        setUserRole(profile.role);
      }
    } catch (error) {
      console.error("Gagal memverifikasi akses:", error);
    } finally {
      setLoading(false);
    }
  };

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
  if (allowedRoles && !allowedRoles.includes(userRole)) {
    // Arahkan kembali ke habitat aslinya berdasarkan role
    if (userRole === 'admin') return <Navigate to="/admin" replace />;
    if (userRole === 'pantry') return <Navigate to="/pantry/rekap" replace />;
    if (userRole === 'logistik') return <Navigate to="/logistik" replace />;
    if (userRole === 'kepegawaian') return <Navigate to="/kepegawaian" replace />;
    if (userRole === 'satdik') return <Navigate to="/wakasis" replace />;
    
    // Jika role tidak dikenali, lempar ke depan
    return <Navigate to="/" replace />; 
  }

  // PINTU TERBUKA: Jika lolos semua hadangan, izinkan masuk ke halaman yang dituju
  return children;
}