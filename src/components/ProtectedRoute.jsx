import { Navigate, useLocation } from 'react-router-dom';
import { useProfile } from '../hooks/useProfile';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { profile, loading, isAuthenticated } = useProfile();
  const location = useLocation();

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

  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  // --- Pengecualian Khusus (Bypass) ---
  if (location.pathname.startsWith('/pramubakti')) return children;
  
  if (profile.role === 'logistik' && location.pathname.startsWith('/pantry')) return children;

  if (profile.role === 'pantry' && location.pathname.startsWith('/admin/billing')) return children;
  // ---------------------------------------------------------

  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    if (profile.role === 'admin') return <Navigate to="/admin" replace />;
    if (profile.role === 'pantry') return <Navigate to="/pantry/rekap" replace />;
    if (profile.role === 'logistik') return <Navigate to="/logistik" replace />;
    if (profile.role === 'kepegawaian') return <Navigate to="/kepegawaian" replace />;
    if (profile.role === 'satdik') return <Navigate to="/wakasis" replace />;
    if (profile.role === 'pramubakti') return <Navigate to="/pramubakti" replace />; 
    
    return <Navigate to="/" replace />; 
  }

  return children;
}