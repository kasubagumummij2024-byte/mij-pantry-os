import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import AdminDashboard from './pages/AdminDashboard';
import WakasisDashboard from './pages/WakasisDashboard';
import PantryDashboard from './pages/PantryDashboard';
import PantryQC from './pages/PantryQC';
import UsersManagement from './pages/UsersManagement';
import StudentsManagement from './pages/StudentsManagement';
import VendorsManagement from './pages/VendorsManagement';
import VendorMapping from './pages/VendorMapping';
import KepegawaianDashboard from './pages/KepegawaianDashboard';
import WakasisOrder from './pages/WakasisOrder';
import WakasisHistory from './pages/WakasisHistory';
import PantryRekap from './pages/PantryRekap';
import PantryVendorOrder from './pages/PantryVendorOrder';
import AdminExtras from './pages/AdminExtras';
import LogistikDashboard from './pages/LogistikDashboard';
import PantryInventory from './pages/PantryInventory';
import PramubaktiDashboard from './pages/PramubaktiDashboard';
import AdminLaporan from './pages/AdminLaporan';
import AdminAudit from './pages/AdminAudit';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Jika ada yang membuka web tanpa ketik alamat spesifik, arahkan ke Login */}
        <Route path="/" element={<Navigate to="/login" replace />} />
        
        {/* Rute Halaman */}
        <Route path="/login" element={<Login />} />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/admin/users" element={<UsersManagement/>} />
        <Route path="/wakasis" element={<WakasisDashboard />} />
        <Route path="/pantry" element={<PantryDashboard />} />
        <Route path="/pantry/qc" element={<PantryQC/>} />
        <Route path="/admin/students" element={<StudentsManagement/>} />
        <Route path="/admin/vendors" element={<VendorsManagement />} />
        <Route path="/admin/mapping" element={<VendorMapping />} />
        <Route path="/kepegawaian" element={<KepegawaianDashboard />} />
        <Route path="/wakasis/order" element={<WakasisOrder/>} />
        <Route path="/wakasis/history" element={<WakasisHistory />} />
        <Route path="/pantry/rekap" element={<PantryRekap />} />
        <Route path="/pantry/vendor-order" element={<PantryVendorOrder />} />
        <Route path="/admin/extras" element={<AdminExtras/>} />
        <Route path="/logistik" element={<LogistikDashboard />} />
        <Route path="/pantry/inventory" element={<PantryInventory />} />
        <Route path="/pramubakti" element={<PramubaktiDashboard />} />
        <Route path="/admin/laporan" element={<AdminLaporan />} />
        <Route path="/admin/audit" element={<AdminAudit />} />
      </Routes>
    </BrowserRouter>
  );
}