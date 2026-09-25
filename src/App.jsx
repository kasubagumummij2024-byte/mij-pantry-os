import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute'; // 🛡️ Import komponen Satpam

// --- Import Halaman ---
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
import WakasisComplaint from './pages/WakasisComplaint';
import WakasisKompensasi from './pages/WakasisKompensasi';
import AdminComplaints from './pages/AdminComplaints';
import ParentPortal from './pages/ParentPortal';
import VendorBilling from './pages/VendorBilling';
// 🌟 IMPORT HALAMAN ANALITIK BARU
import AnalitikDashboard from './pages/AnalitikDashboard';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* =========================================
            1. RUTE PUBLIK (TIDAK PERLU DIJAGA) 
        ========================================= */}
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/parent" element={<ParentPortal />} />

        {/* =========================================
            2. AREA ADMIN (KENDALI PENUH)
        ========================================= */}
        <Route path="/admin" element={<ProtectedRoute allowedRoles={['admin']}><AdminDashboard /></ProtectedRoute>} />
        <Route path="/admin/users" element={<ProtectedRoute allowedRoles={['admin']}><UsersManagement/></ProtectedRoute>} />
        <Route path="/admin/students" element={<ProtectedRoute allowedRoles={['admin']}><StudentsManagement/></ProtectedRoute>} />
        <Route path="/admin/vendors" element={<ProtectedRoute allowedRoles={['admin']}><VendorsManagement /></ProtectedRoute>} />
        <Route path="/admin/mapping" element={<ProtectedRoute allowedRoles={['admin']}><VendorMapping /></ProtectedRoute>} />
        <Route path="/admin/extras" element={<ProtectedRoute allowedRoles={['admin']}><AdminExtras/></ProtectedRoute>} />
        {/* 🌟 TAMBAHKAN RUTE ANALITIK DI BAWAH RUTE LAPORAN (Bagian AREA ADMIN) */}
        <Route path="/admin/laporan" element={<ProtectedRoute allowedRoles={['admin']}><AdminLaporan /></ProtectedRoute>} />
        <Route path="/admin/analitik" element={<ProtectedRoute allowedRoles={['admin']}><AnalitikDashboard /></ProtectedRoute>} />
        <Route path="/admin/audit" element={<ProtectedRoute allowedRoles={['admin']}><AdminAudit /></ProtectedRoute>} />
        <Route path="/admin/komplain" element={<ProtectedRoute allowedRoles={['admin']}><AdminComplaints /></ProtectedRoute>} />

        {/* =========================================
            3. AREA SATDIK / WAKASIS (+ Admin)
        ========================================= */}
        <Route path="/wakasis" element={<ProtectedRoute allowedRoles={['satdik', 'admin']}><WakasisDashboard /></ProtectedRoute>} />
        <Route path="/wakasis/order" element={<ProtectedRoute allowedRoles={['satdik', 'admin']}><WakasisOrder/></ProtectedRoute>} />
        <Route path="/wakasis/history" element={<ProtectedRoute allowedRoles={['satdik', 'admin']}><WakasisHistory /></ProtectedRoute>} />
        <Route path="/wakasis/komplain" element={<ProtectedRoute allowedRoles={['satdik', 'admin']}><WakasisComplaint /></ProtectedRoute>} />
        {/* 🌟 TAMBAHKAN RUTE KOMPENSASI DI SINI */}
        <Route path="/wakasis/kompensasi" element={<ProtectedRoute allowedRoles={['satdik', 'admin']}><WakasisKompensasi/></ProtectedRoute>} />

        {/* =========================================
            4. AREA DAPUR / PANTRY (+ Admin)
        ========================================= */}
        <Route path="/pantry" element={<ProtectedRoute allowedRoles={['pantry', 'admin']}><PantryDashboard /></ProtectedRoute>} />
        <Route path="/pantry/qc" element={<ProtectedRoute allowedRoles={['pantry', 'admin']}><PantryQC/></ProtectedRoute>} />
        <Route path="/pantry/rekap" element={<ProtectedRoute allowedRoles={['pantry', 'admin']}><PantryRekap /></ProtectedRoute>} />
        <Route path="/pantry/vendor-order" element={<ProtectedRoute allowedRoles={['pantry', 'admin']}><PantryVendorOrder /></ProtectedRoute>} />
        <Route path="/pantry/inventory" element={<ProtectedRoute allowedRoles={['pantry', 'admin']}><PantryInventory /></ProtectedRoute>} />

        {/* =========================================
            5. AREA SPESIFIK LAINNYA (+ Admin)
        ========================================= */}
        {/* Logistik */}
        <Route path="/logistik" element={<ProtectedRoute allowedRoles={['logistik', 'admin']}><LogistikDashboard /></ProtectedRoute>} />
        
        {/* Kepegawaian */}
        <Route path="/kepegawaian" element={<ProtectedRoute allowedRoles={['kepegawaian', 'admin']}><KepegawaianDashboard /></ProtectedRoute>} />
        
        {/* Pramubakti */}
        <Route path="/pramubakti" element={<ProtectedRoute allowedRoles={['pramubakti', 'admin']}><PramubaktiDashboard /></ProtectedRoute>} />
        <Route 
          path="/admin/billing" 
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <VendorBilling />
            </ProtectedRoute>
          } 
        />

      </Routes>
    </BrowserRouter>
  );
}