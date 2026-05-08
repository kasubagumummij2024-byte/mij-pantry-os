import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import WakasisLayout from '../components/WakasisLayout';

export default function WakasisHistory() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Filter & Pagination State
  const [filterDate, setFilterDate] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('user_id', user.id)
        .order('order_date', { ascending: false });

      if (error) throw error;
      setOrders(data || []);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  // LOGIKA FILTER
  const filteredOrders = orders.filter(o => {
    const matchDate = filterDate ? o.order_date === filterDate : true;
    const matchClass = filterClass ? (o.class_name || '').toLowerCase().includes(filterClass.toLowerCase()) : true;
    return matchDate && matchClass;
  });

  // LOGIKA PAGINATION
  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage);
  const currentData = filteredOrders.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <WakasisLayout title="Riwayat Pesanan">
      <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
        <h3 className="text-xl font-bold text-slate-800 mb-6">Log Pesanan Katering Rinci</h3>

        {/* BARIS FILTER */}
        <div className="flex flex-wrap gap-4 mb-6 bg-slate-50 p-4 rounded-2xl border border-slate-100">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Cari Tanggal</label>
            <input type="date" value={filterDate} onChange={(e) => {setFilterDate(e.target.value); setCurrentPage(1);}} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Cari Kelas</label>
            <input type="text" placeholder="Contoh: 10-A" value={filterClass} onChange={(e) => {setFilterClass(e.target.value); setCurrentPage(1);}} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div className="flex items-end">
            <button onClick={() => {setFilterDate(''); setFilterClass(''); setCurrentPage(1);}} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-sm rounded-xl transition">Reset Filter</button>
          </div>
        </div>

        {/* TABEL */}
        <div className="overflow-x-auto min-h-[400px]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b tracking-widest">Tgl Katering</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b tracking-widest">Nama Kelas</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b tracking-widest">Porsi Bersih</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b tracking-widest">Penyajian</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b tracking-widest">Status Dapur</th>
              </tr>
            </thead>
            <tbody>
              {currentData.length === 0 ? (
                <tr><td colSpan="5" className="text-center p-8 text-slate-400">Data tidak ditemukan.</td></tr>
              ) : (
                currentData.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50 transition-colors border-b border-slate-50 last:border-0">
                    <td className="p-4 font-black text-slate-700">{o.order_date}</td>
                    <td className="p-4 font-bold text-indigo-600">{o.class_name || 'Tanpa Kelas'}</td>
                    <td className="p-4 font-black text-slate-800 text-lg">{o.total_netto}</td>
                    <td className="p-4 font-bold text-slate-600">{o.serve_type}</td>
                    <td className="p-4"><span className="bg-amber-100 text-amber-700 px-3 py-1 rounded-lg text-xs font-bold uppercase">⏳ {o.status}</span></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        {totalPages > 1 && (
          <div className="flex justify-between items-center mt-6 pt-4 border-t border-slate-100">
            <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 font-bold text-sm rounded-xl">Sebelumnnya</button>
            <span className="text-sm font-bold text-slate-500">Halaman {currentPage} dari {totalPages}</span>
            <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 font-bold text-sm rounded-xl">Selanjutnya</button>
          </div>
        )}
      </div>
    </WakasisLayout>
  );
}