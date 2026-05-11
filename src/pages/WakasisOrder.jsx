import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import WakasisLayout from '../components/WakasisLayout';

export default function WakasisOrder() {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [orderDate, setOrderDate] = useState('');
  const [satdikName, setSatdikName] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  const [classOrders, setClassOrders] = useState([]);

  useEffect(() => {
    loadInitialData();
    checkLockStatus();
  }, []);
  
  const checkLockStatus = async () => {
    const { data } = await supabase.from('order_locks').select('is_weekly_locked').limit(1).maybeSingle();
    if (data) setIsLocked(data.is_weekly_locked);
  };

  const loadInitialData = async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      let currentSatdik = '';
      
      if (user) {
        const { data: profile } = await supabase.from('profiles').select('satdik_id').eq('id', user.id).single();
        currentSatdik = profile?.satdik_id || '';
        setSatdikName(currentSatdik || 'Semua Unit');
      }

      let query = supabase.from('students').select('class_name');
      if (currentSatdik) query = query.eq('satdik_id', currentSatdik);
      
      const { data: students, error } = await query;
      if (error) throw error;

      const classCounts = {};
      students.forEach(s => {
        const cName = s.class_name || 'Tanpa Kelas';
        classCounts[cName] = (classCounts[cName] || 0) + 1;
      });

      const initialOrders = Object.keys(classCounts).sort().map(cName => ({
        className: cName,
        totalStudents: classCounts[cName],
        absentFasting: 0,
        serveType: 'Kotak', 
        menuRequest: '' 
      }));

      setClassOrders(initialOrders);
    } catch (error) {
      alert("Gagal memuat data kelas: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRowChange = (index, field, value) => {
    const newOrders = [...classOrders];
    newOrders[index][field] = value;
    setClassOrders(newOrders);
  };

  const handleBatchApply = (field, value) => {
    if (value === 'IGNORE') return;
    const finalValue = value === 'CLEAR' ? '' : value;
    const newOrders = classOrders.map(order => ({...order, [field]: finalValue}));
    setClassOrders(newOrders);
  };

  const calculateGrandTotal = () => {
    return classOrders.reduce((sum, row) => sum + Math.max(0, row.totalStudents - row.absentFasting), 0);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!orderDate) return alert("Pilih tanggal pesanan terlebih dahulu!");
    setSubmitting(true);
    
    try {
      // --- 🚨 SATPAM PENJAGA PINTU TERAKHIR (REAL-TIME CHECK) ---
      const { data: lockCheck } = await supabase.from('order_locks').select('is_weekly_locked').limit(1).maybeSingle();
      if (lockCheck && lockCheck.is_weekly_locked) {
        setIsLocked(true); // Update tampilan UI langsung
        setSubmitting(false);
        return alert("⛔ MAAF! Dapur Pusat baru saja menutup akses pesanan. Data Anda tidak dapat dikirim.");
      }
      // ----------------------------------------------------------

      const { data: { user } } = await supabase.auth.getUser();
      
      const validOrders = classOrders.filter(row => Math.max(0, row.totalStudents - row.absentFasting) > 0);
      
      if (validOrders.length === 0) {
        setSubmitting(false);
        return alert("Tidak ada porsi yang dipesan. Silakan cek angka Anda.");
      }

      const payloads = validOrders.map(row => ({
        order_date: orderDate,
        satdik_id: satdikName,
        class_name: row.className,
        total_netto: Math.max(0, row.totalStudents - row.absentFasting),
        serve_type: row.serveType,
        special_request: row.menuRequest, 
        status: 'Menunggu',
        user_id: user.id
      }));

      const { error } = await supabase.from('orders').insert(payloads);
      if (error) throw error;

      alert(`Berhasil! Rincian pesanan untuk tanggal ${orderDate} telah dikirim ke Dapur Pusat.`);
      
      const resetOrders = classOrders.map(o => ({...o, absentFasting: 0, serveType: 'Kotak', menuRequest: ''}));
      setClassOrders(resetOrders);
      setOrderDate('');
      
    } catch (error) {
      alert("Gagal mengirim pesanan: " + error.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <WakasisLayout title="Pesanan Katering Dinamis">
      <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 flex flex-col">
        
        {/* HEADER */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-6 border-b border-slate-100 pb-8">
          <div>
            <h3 className="text-2xl font-bold text-slate-800 tracking-tight">Formulir Pesanan Harian</h3>
            <p className="text-sm text-slate-500 font-medium mt-1">Data kelas ditarik otomatis dari database Master Siswa.</p>
          </div>
          
          <div className="bg-indigo-50 p-4 rounded-2xl border border-indigo-100 w-full md:w-auto">
             <label className="block text-[10px] font-extrabold text-indigo-400 uppercase tracking-widest mb-1.5">Untuk Tanggal / Hari</label>
             <input 
               type="date" required 
               value={orderDate}
               onChange={(e) => setOrderDate(e.target.value)}
               className="w-full bg-transparent border-none focus:ring-0 outline-none font-bold text-indigo-700 text-lg cursor-pointer" 
             />
          </div>
        </div>

        {/* ALAT BANTU (BATCH APPLY) */}
        <div className="flex flex-wrap items-center gap-4 mb-6 p-4 bg-slate-50 rounded-2xl border border-slate-100">
          <span className="text-xs font-extrabold text-slate-400 uppercase tracking-widest">Terapkan ke Semua Kelas:</span>
          
          <select 
            onChange={(e) => { handleBatchApply('serveType', e.target.value); e.target.value = 'IGNORE'; }}
            className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none"
          >
            <option value="IGNORE">-- Ubah Penyajian --</option>
            <option value="Kotak">Semua Kotak</option>
            <option value="Prasmanan">Semua Prasmanan</option>
          </select>

          <select 
            onChange={(e) => { handleBatchApply('menuRequest', e.target.value); e.target.value = 'IGNORE'; }}
            className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none"
          >
            <option value="IGNORE">-- Ubah Menu / Catatan --</option>
            <option value="CLEAR">Kosongkan Semua Catatan</option>
            <option value="Nasi Kebuli">Semua Nasi Kebuli</option>
            <option value="Nasi Kuning">Semua Nasi Kuning</option>
          </select>
        </div>

        {/* TABEL MATRIX DINAMIS */}
        <div className="overflow-x-auto flex-1 mb-8">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Nama Kelas</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-center">Total Siswa<br/>(Dari DB)</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-center">Tdk Makan<br/>(Sakit/Puasa)</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-center">Porsi<br/>Bersih</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Tipe Penyajian</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Catatan / Instruksi Khusus</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" className="text-center p-8 text-slate-400 font-medium text-sm">Mensinkronkan data kelas...</td></tr>
              ) : classOrders.length === 0 ? (
                <tr><td colSpan="6" className="text-center p-8 text-slate-400 font-medium text-sm">Tidak ada data kelas untuk Unit {satdikName}. Hubungi Admin.</td></tr>
              ) : (
                classOrders.map((row, index) => {
                  const netto = Math.max(0, row.totalStudents - row.absentFasting);
                  return (
                    <tr key={index} className="group hover:bg-slate-50/50 transition-colors">
                      <td className="p-4 border-b border-slate-50 group-last:border-0">
                        <span className="bg-indigo-100 text-indigo-700 px-3 py-1.5 rounded-lg text-sm font-black uppercase tracking-wider">{row.className}</span>
                      </td>
                      
                      <td className="p-4 text-center border-b border-slate-50 group-last:border-0">
                        <span className="text-lg font-bold text-slate-800">{row.totalStudents}</span>
                      </td>
                      
                      <td className="p-4 text-center border-b border-slate-50 group-last:border-0">
                        <input 
                          type="number" min="0" max={row.totalStudents}
                          value={row.absentFasting || ''}
                          onChange={(e) => handleRowChange(index, 'absentFasting', parseInt(e.target.value) || 0)}
                          className="w-20 px-3 py-2 bg-rose-50 border-none rounded-xl text-center focus:ring-2 focus:ring-rose-500 outline-none font-bold text-rose-700"
                        />
                      </td>

                      <td className="p-4 text-center border-b border-slate-50 group-last:border-0">
                        <span className="text-xl font-black text-slate-800">{netto}</span>
                      </td>

                      <td className="p-4 border-b border-slate-50 group-last:border-0">
                        <select 
                          value={row.serveType}
                          onChange={(e) => handleRowChange(index, 'serveType', e.target.value)}
                          className="w-full px-3 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-slate-700 text-sm"
                        >
                          <option value="Kotak">Kotak (Box)</option>
                          <option value="Prasmanan">Prasmanan</option>
                        </select>
                      </td>

                      {/* --- PERBAIKAN: Memberikan min-w-[300px] dan mengecilkan teks placeholder --- */}
                      <td className="p-4 border-b border-slate-50 group-last:border-0">
                        <input 
                          type="text" list="menu-options"
                          value={row.menuRequest}
                          onChange={(e) => handleRowChange(index, 'menuRequest', e.target.value)}
                          className="w-full min-w-[280px] px-3 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-slate-700 text-sm placeholder:text-xs placeholder:font-medium placeholder:text-slate-400"
                          placeholder="Contoh: Kirim jam 08.00 ke Monas / Nasi Kuning"
                        />
                        <datalist id="menu-options">
                          <option value="Nasi Kebuli" />
                          <option value="Nasi Kuning" />
                          <option value="Menu Alergi Telur" />
                        </datalist>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* FOOTER */}
        <div className="mt-auto pt-6 border-t border-slate-100 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600 flex items-center justify-center text-white text-xl shadow-lg shadow-indigo-600/30">🍲</div>
            <div>
              <p className="text-xs font-extrabold text-slate-400 uppercase tracking-widest">Grand Total Hari Ini</p>
              <p className="text-3xl font-black text-slate-800 tracking-tight">{calculateGrandTotal()} <span className="text-lg font-bold text-slate-400">Porsi Bersih</span></p>
            </div>
          </div>

          {isLocked ? (
            <div className="mt-8 bg-rose-50 p-6 rounded-2xl border border-rose-200 text-center shadow-sm max-w-xl mx-auto flex-1">
              <span className="text-3xl mb-2 block">🔐</span>
              <p className="text-sm font-bold text-rose-600 uppercase tracking-widest">Akses Pesanan Ditutup</p>
              <p className="text-xs text-rose-500 font-medium mt-2">Dapur Pusat sudah merekap pesanan. Anda tidak dapat melakukan perubahan data. Silakan hubungi Koordinator Pantry.</p>
            </div>
          ) : (
            <div className="mt-8 flex justify-end flex-1">
              <button 
                onClick={handleSubmit} disabled={submitting}
                className="px-8 py-4 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-2xl font-bold shadow-lg shadow-blue-600/30 transition flex items-center gap-2"
              >
                {submitting ? "Menyimpan Data..." : "💾 Simpan & Ajukan Pesanan"}
              </button>
            </div>
          )}
        </div>

      </div>
    </WakasisLayout>
  );
}