import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import WakasisLayout from '../components/WakasisLayout';

export default function WakasisHistory() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      // 1. Cek siapa Wakasis yang sedang login
      const { data: { user } } = await supabase.auth.getUser();
      
      if (user) {
        // 2. Tarik data pesanan HANYA milik Wakasis tersebut
        const { data, error } = await supabase
          .from('orders')
          .select('*')
          .eq('user_id', user.id)
          .order('order_date', { ascending: false });

        if (error) throw error;
        setHistory(data || []);
      }
    } catch (error) {
      alert("Gagal mengambil riwayat pesanan: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  // Fungsi untuk memberi warna pada badge status
  const getStatusBadge = (status) => {
    switch(status) {
      case 'Menunggu':
        return <span className="bg-amber-50 text-amber-600 px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider">⏳ Menunggu Konfirmasi</span>;
      case 'Dimasak':
        return <span className="bg-blue-50 text-blue-600 px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider">🍳 Sedang Diproses</span>;
      case 'Selesai':
        return <span className="bg-emerald-50 text-emerald-600 px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider">✅ Selesai Dikirim</span>;
      default:
        return <span className="bg-slate-50 text-slate-600 px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider">{status}</span>;
    }
  };

  return (
    <WakasisLayout title="Riwayat Pesanan">
      <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60">
        
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-6 border-b border-slate-100 pb-8">
          <div>
            <h3 className="text-2xl font-bold text-slate-800 tracking-tight">Log Pesanan Katering</h3>
            <p className="text-sm text-slate-500 font-medium mt-1">Pantau status pesanan harian Anda yang diproses oleh Dapur Pusat.</p>
          </div>
          
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 w-full md:w-auto flex gap-4">
             <div className="text-center px-4 border-r border-slate-200">
               <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Total Order</p>
               <p className="text-xl font-black text-slate-700">{history.length}</p>
             </div>
             <div className="text-center px-4">
               <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Bulan Ini</p>
               <p className="text-xl font-black text-slate-700">Mei</p>
             </div>
          </div>
        </div>

        {/* Tabel Frameless */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">ID Pesanan</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Tanggal Katering</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-center">Porsi Bersih</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Mayoritas Penyajian</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-right">Status Dapur</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="5" className="text-center p-8 text-slate-400 font-medium text-sm">Menarik data dari server...</td></tr>
              ) : history.length === 0 ? (
                <tr><td colSpan="5" className="text-center p-8 text-slate-400 font-medium text-sm">Belum ada riwayat pesanan yang tersimpan.</td></tr>
              ) : (
                history.map((item) => (
                  <tr key={item.id} className="group hover:bg-slate-50/50 transition-colors cursor-default">
                    <td className="p-4 text-sm font-bold text-slate-500 border-b border-slate-50 group-last:border-0">{item.id.substring(0,8).toUpperCase()}</td>
                    <td className="p-4 text-sm font-black text-slate-700 border-b border-slate-50 group-last:border-0">{item.order_date}</td>
                    <td className="p-4 text-center border-b border-slate-50 group-last:border-0">
                      <span className="text-lg font-bold text-indigo-600">{item.total_netto}</span>
                    </td>
                    <td className="p-4 text-sm font-medium text-slate-600 border-b border-slate-50 group-last:border-0">{item.serve_type}</td>
                    <td className="p-4 text-right border-b border-slate-50 group-last:border-0">
                      {getStatusBadge(item.status)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

      </div>
    </WakasisLayout>
  );
}