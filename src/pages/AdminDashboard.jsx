import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import AdminLayout from '../components/AdminLayout';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts';

export default function AdminDashboard() {
  const [stats, setStats] = useState({ totalOrders: 0, totalStudents: 0, lowStock: 0 });
  const [chartData, setChartData] = useState([]);
  const [loading, setLoading] = useState(true);
  // Tambahkan state ini di atas
  const [isRegistrationOpen, setIsRegistrationOpen] = useState(true);

  // Modifikasi useEffect untuk sekalian mengambil status pendaftaran
  useEffect(() => {
    fetchDashboardStats();
    fetchRegistrationStatus(); // Tambahan pemanggilan
  }, []);

  // FUNGSI BARU: Ambil status pendaftaran
  const fetchRegistrationStatus = async () => {
    const { data } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', 'is_registration_open')
      .single();
    if (data) setIsRegistrationOpen(data.setting_value);
  };

  // FUNGSI BARU: Saklar Buka/Tutup Pendaftaran
  const toggleRegistrationStatus = async () => {
    const newValue = !isRegistrationOpen;
    const confirmMsg = newValue 
      ? "Buka kembali pendaftaran katering untuk orang tua?" 
      : "⚠️ TUTUP PENDAFTARAN?\nOrang tua tidak akan bisa mendaftar atau mengubah layanan katering sampai Anda membukanya kembali.";
    
    if (!window.confirm(confirmMsg)) return;

    try {
      const { error } = await supabase
        .from('app_settings')
        .update({ setting_value: newValue })
        .eq('setting_key', 'is_registration_open');
      
      if (error) throw error;
      
      setIsRegistrationOpen(newValue);
      alert(`Pendaftaran Katering berhasil ${newValue ? 'DIBUKA' : 'DITUTUP'}.`);
    } catch (error) {
      alert("Gagal merubah status: " + error.message);
    }
  };

  const fetchDashboardStats = async () => {
    setLoading(true);
    try {
      // 1. Hitung Total Pesanan Menunggu
      const { data: orders } = await supabase.from('orders').select('total_netto').eq('status', 'Menunggu');
      const totalO = orders?.reduce((sum, o) => sum + (o.total_netto || 0), 0) || 0;

      // 2. Hitung Siswa Total
      const { count: studentCount } = await supabase.from('students').select('*', { count: 'exact', head: true });

      // 3. Cek Barang Menipis/Habis
      const { data: kitchen } = await supabase.from('kitchen_inventory').select('*').in('status', ['Menipis', 'Habis']);
      
      setStats({
        totalOrders: totalO,
        totalStudents: studentCount || 0,
        lowStock: kitchen?.length || 0
      });

      // 4. Tarik Data untuk Grafik (5 Hari Terakhir)
      const { data: chartRaw } = await supabase.from('orders').select('order_date, total_netto').order('order_date', { ascending: false }).limit(5);
      if (chartRaw) {
        setChartData(chartRaw.reverse());
      }

    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminLayout title="Pusat Komando MIJ">
      
      {/* PANEL KONTROL PENDAFTARAN KATERING (TAMPILAN BARU) */}
      <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 mb-8 flex flex-col md:flex-row justify-between items-center gap-6">
        <div>
          <h3 className="text-lg font-black text-slate-800 flex items-center gap-2"><span>🌐</span> Portal Pendaftaran Orang Tua</h3>
          <p className="text-xs font-medium text-slate-500 mt-1">
            Gunakan tombol ini untuk memblokir pendaftaran setiap hari Jumat agar dapur bisa merekap pesanan.
          </p>
        </div>
        
        <button 
          onClick={toggleRegistrationStatus}
          className={`relative inline-flex h-12 w-48 items-center justify-center rounded-full font-black text-sm uppercase tracking-widest transition-all shadow-lg overflow-hidden group ${
            isRegistrationOpen 
              ? 'bg-emerald-100 text-emerald-700 shadow-emerald-500/20 hover:bg-emerald-200' 
              : 'bg-rose-100 text-rose-700 shadow-rose-500/20 hover:bg-rose-200'
          }`}
        >
          {/* Animasi Dot */}
          <span className={`absolute left-3 w-4 h-4 rounded-full transition-all duration-300 ${
            isRegistrationOpen ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
          }`}></span>
          
          <span className="ml-6">
            {isRegistrationOpen ? 'STATUS: BUKA' : 'STATUS: DITUTUP'}
          </span>
        </button>
      </div>

      {/* KARTU STATISTIK UTAMA */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <StatCard title="Porsi Akan Dimasak" value={stats.totalOrders} unit="Porsi" icon="🍱" color="bg-blue-600" />
        <StatCard title="Database Siswa" value={stats.totalStudents} unit="Anak" icon="👨‍🎓" color="bg-indigo-600" />
        <StatCard title="Alert Stok Dapur" value={stats.lowStock} unit="Item" icon="⚠️" color="bg-rose-500" />
      </div>

      {/* ========================================== */}
      {/* SHORTCUT AKSES CEPAT KE PORTAL UNIT LAIN   */}
      {/* ========================================== */}
      <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 mb-8">
        <h3 className="text-lg font-black text-slate-800 mb-6 flex items-center gap-2">
          <span>🚀</span> Pusat Komando Lintas Portal
        </h3>
        
        {/* Grid Menu Portal */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <PortalCard 
            title="Parent Portal" icon="👨‍👩‍👧‍👦" url="/parent" 
            color="bg-indigo-50 text-indigo-700 border-indigo-100 hover:bg-indigo-600 hover:text-white hover:border-indigo-600" 
          />
          <PortalCard 
            title="Portal Wakasis" icon="🎓" url="/wakasis" 
            color="bg-blue-50 text-blue-700 border-blue-100 hover:bg-blue-600 hover:text-white hover:border-blue-600" 
          />
          <PortalCard 
            title="Portal Pantry" icon="🍳" url="/pantry" 
            color="bg-amber-50 text-amber-700 border-amber-100 hover:bg-amber-500 hover:text-white hover:border-amber-500" 
          />
          <PortalCard 
            title="Logistik & Gudang" icon="📦" url="/logistik" 
            color="bg-emerald-50 text-emerald-700 border-emerald-100 hover:bg-emerald-500 hover:text-white hover:border-emerald-500" 
          />
          <PortalCard 
            title="Pramubakti (QC)" icon="🧹" url="/pramubakti" 
            color="bg-cyan-50 text-cyan-700 border-cyan-100 hover:bg-cyan-500 hover:text-white hover:border-cyan-500" 
          />
          <PortalCard 
            title="Kepegawaian" icon="👥" url="/kepegawaian" 
            color="bg-purple-50 text-purple-700 border-purple-100 hover:bg-purple-500 hover:text-white hover:border-purple-500" 
          />
        </div>
      </div>
      {/* ========================================== */}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* GRAFIK PESANAN KATERING */}
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
          <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2"><span>📊</span> Tren Pesanan Katering</h3>
          
          {/* Gunakan tinggi tetap 300px agar kontainer punya bentuk saat dimuat */}
          <div style={{ width: '100%', height: 300, minHeight: 300 }}>
            
            {/* JURUS PAMUNGKAS: Cek apakah data sudah ada dan loading sudah selesai */}
            {!loading && chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart 
                  data={chartData} 
                  margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis 
                    dataKey="order_date" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{fontSize: 10, fontWeight: 'bold'}} 
                  />
                  <YAxis axisLine={false} tickLine={false} tick={{fontSize: 10}} />
                  <Tooltip 
                    cursor={{fill: '#f8fafc'}} 
                    contentStyle={{borderRadius: '15px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)'}} 
                  />
                  <Bar dataKey="total_netto" radius={[10, 10, 0, 0]}>
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={index === chartData.length - 1 ? '#2563eb' : '#94a3b8'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              /* Tampilan sementara saat data masih ditarik */
              <div className="w-full h-full flex items-center justify-center text-slate-400 font-bold text-sm bg-slate-50 rounded-2xl border-2 border-dashed border-slate-100">
                {loading ? "Menyiapkan Grafik..." : "Belum ada data pesanan."}
              </div>
            )}
          </div>
        </div>

        {/* MONITORING CEPAT STOK KRITIS */}
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
          <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2"><span>🚨</span> Stok Perlu Belanja</h3>
          <div className="space-y-4">
            {stats.lowStock === 0 ? (
              <div className="text-center py-12 text-slate-400">
                <p className="text-4xl mb-2">✅</p>
                <p className="font-bold text-sm">Semua stok aman terkendali.</p>
              </div>
            ) : (
              <div className="overflow-auto max-h-[300px]">
                 <p className="text-xs font-bold text-rose-500 mb-4 animate-pulse">Logistik harus segera belanja item di bawah ini:</p>
                 {/* Daftar item kritis akan muncul di sini */}
              </div>
            )}
          </div>
        </div>

      </div>
    </AdminLayout>
  );
}

function StatCard({ title, value, unit, icon, color }) {
  return (
    <div className={`${color} p-8 rounded-[2rem] shadow-lg text-white relative overflow-hidden transition hover:scale-[1.02]`}>
      <div className="absolute top-[-10%] right-[-5%] text-8xl opacity-10">{icon}</div>
      <p className="text-xs font-extrabold opacity-70 uppercase tracking-widest mb-2">{title}</p>
      <div className="flex items-end gap-2">
        <span className="text-5xl font-black">{value}</span>
        <span className="text-sm font-bold opacity-70 mb-2">{unit}</span>
      </div>
    </div>
  );
}

// Tambahkan di baris paling bawah file AdminDashboard.jsx
function PortalCard({ title, icon, url, color }) {
  return (
    <a 
      href={url} 
      target="_blank" 
      rel="noopener noreferrer" 
      className={`flex flex-col items-center justify-center p-6 rounded-[1.5rem] border transition-all duration-300 shadow-sm hover:shadow-xl cursor-pointer group ${color}`}
    >
      <span className="text-4xl mb-3 group-hover:scale-110 group-hover:-translate-y-2 transition-all duration-300">{icon}</span>
      <span className="font-black text-[11px] uppercase tracking-widest text-center">{title}</span>
    </a>
  );
}