import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import Swal from 'sweetalert2';
import KepegawaianLayout from '../components/KepegawaianLayout'; 

export default function KepegawaianDashboard() {
  const [activeTab, setActiveTab] = useState('harian-order');
  const [loading, setLoading] = useState(false);
  const [isWeeklyLocked, setIsWeeklyLocked] = useState(false);

  // --- RENTANG TANGGAL PEKAN DEPAN ---
  const getNextWeekRange = () => {
    const today = new Date();
    const day = today.getDay();
    const diffToMonday = day === 0 ? -6 : 1 - day;
    
    const nextMonday = new Date(today);
    nextMonday.setDate(today.getDate() + diffToMonday + 7);
    
    const nextSaturday = new Date(nextMonday);
    nextSaturday.setDate(nextMonday.getDate() + 5);

    const formatDateStr = (d) => {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    };

    return {
      minDate: formatDateStr(nextMonday),
      maxDate: formatDateStr(nextSaturday)
    };
  };

  const { minDate, maxDate } = getNextWeekRange();

  // --- STATE TAB 1: ORDER PER TANGGAL ---
  const [orderDate, setOrderDate] = useState(minDate);
  const [pegawaiMadrasah, setPegawaiMadrasah] = useState(0);
  const [pegawaiTraining, setPegawaiTraining] = useState(0);
  const [siswaMagang, setSiswaMagang] = useState({ KB: 0, RA: 0, MI: 0, MTs: 0, MA: 0 });
  const [serveType, setServeType] = useState('Box'); // <--- DEFAULT PENYAJIAN: BOX
  const [existingOrderId, setExistingOrderId] = useState(null);
  const [specialRequest, setSpecialRequest] = useState(''); // <--- STATE CATATAN KHUSUS

  const totalMagang = Object.values(siswaMagang).reduce((acc, val) => acc + (parseInt(val) || 0), 0);
  const totalStaff = (parseInt(pegawaiMadrasah) || 0) + (parseInt(pegawaiTraining) || 0) + totalMagang;

  // --- STATE TAB 2: UPDATE KETIDAKHADIRAN HARIAN ---
  // Menggunakan tanggal HARI INI secara default, bukan pekan depan
  const [filterDate, setFilterDate] = useState(new Date().toLocaleDateString('en-CA'));
  const [dailyData, setDailyData] = useState({ pegawai_izin: 0, pegawai_izin_notes: '' });
  const [todayProjected, setTodayProjected] = useState(0);

  useEffect(() => {
    fetchLockStatus();
  }, []);

  useEffect(() => {
    fetchOrderDataByDate();
  }, [orderDate]);

  useEffect(() => {
    fetchDailyAttendanceData();
  }, [filterDate]);

  const fetchLockStatus = async () => {
    const { data: lockData } = await supabase.from('order_locks').select('is_weekly_locked').limit(1).maybeSingle();
    setIsWeeklyLocked(lockData?.is_weekly_locked || false);
  };

  // Cek apakah di tanggal tersebut sudah ada order untuk mencegah duplikasi (Double Order)
  const fetchOrderDataByDate = async () => {
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('satdik_id', 'KEPEGAWAIAN')
        .eq('order_date', orderDate)
        .maybeSingle();

      if (data) {
        setExistingOrderId(data.id);
        setServeType(data.serve_type || 'Box');
        
        const reqStr = data.special_request || '';
        
        // --- AMBIL CATATAN DARI DATABASE ---
        // Jika format lama mengandung rincian staf, kita pisahkan baris catatannya jika ada teks tambahan
        const lines = reqStr.split('\n');
        // Baris pertama biasanya rincian angka, baris berikutnya adalah catatan murni (jika ada)
        const customNote = lines.length > 1 ? lines.slice(1).join('\n') : (reqStr.includes('Pegawai:') ? '' : reqStr);
        setSpecialRequest(customNote);
        // ------------------------------------

        const match = reqStr.match(/Pegawai: (\d+), Training: (\d+), Magang: \d+ \(KB:(\d+), RA:(\d+), MI:(\d+), MTs:(\d+), MA:(\d+)\)/);
        
        if (match) {
          setPegawaiMadrasah(parseInt(match[1]) || 0);
          setPegawaiTraining(parseInt(match[2]) || 0);
          setSiswaMagang({
            KB: parseInt(match[3]) || 0,
            RA: parseInt(match[4]) || 0,
            MI: parseInt(match[5]) || 0,
            MTs: parseInt(match[6]) || 0,
            MA: parseInt(match[7]) || 0
          });
        } else {
          setPegawaiMadrasah(data.total_netto || 0);
          setPegawaiTraining(0);
          setSiswaMagang({ KB: 0, RA: 0, MI: 0, MTs: 0, MA: 0 });
        }
      } else {
        setExistingOrderId(null);
        setPegawaiMadrasah(0);
        setPegawaiTraining(0);
        setSiswaMagang({ KB: 0, RA: 0, MI: 0, MTs: 0, MA: 0 });
        setServeType('Box');
        
        // --- REVISI: Beri nilai default jam 9 untuk pesanan baru Kepegawaian ---
        setSpecialRequest('Kirim Jam 09.00 WIB'); 
        // ----------------------------------------------------------------------
      }
    } catch (err) {
      console.error("Gagal memuat order tanggal:", err);
    }
  };

  const fetchDailyAttendanceData = async () => {
    try {
      const { data: extraRecord } = await supabase
        .from('daily_extras')
        .select('*')
        .eq('record_date', filterDate)
        .maybeSingle();

      setDailyData({
        pegawai_izin: extraRecord?.pegawai_izin || 0,
        pegawai_izin_notes: extraRecord?.pegawai_izin_notes || ''
      });

      const { data: todayOrder } = await supabase
        .from('orders')
        .select('total_netto')
        .eq('satdik_id', 'KEPEGAWAIAN')
        .eq('order_date', filterDate)
        .maybeSingle();
      
      setTodayProjected(todayOrder ? todayOrder.total_netto : 0);
    } catch (err) {
      console.error("Gagal memuat data kehadiran:", err);
    }
  };

  // --- FUNGSI SUBMIT ANTI DOUBLE ORDER (UPDATE JIKA ADA, INSERT JIKA BELUM) ---
  const handleSubmitOrderDate = async (e) => {
    e.preventDefault();
    if (isWeeklyLocked) return Swal.fire('Terkunci!', 'Form pesanan saat ini dikunci oleh Dapur Pusat.', 'warning');
    if (totalStaff <= 0) return Swal.fire('Error', 'Jumlah total porsi tidak boleh 0.', 'error');

    setLoading(true);
    try {
      // Gabungkan rincian angka dengan catatan bebas agar terbaca sempurna oleh mesin PO vendor
      let rincianText = `Pegawai: ${pegawaiMadrasah}, Training: ${pegawaiTraining}, Magang: ${totalMagang} (KB:${siswaMagang.KB}, RA:${siswaMagang.RA}, MI:${siswaMagang.MI}, MTs:${siswaMagang.MTs}, MA:${siswaMagang.MA})`;
      
      if (specialRequest.trim() !== '') {
        rincianText += `\n${specialRequest.trim()}`;
      }

      if (existingOrderId) {
        // PENCEGAH DUPLIKASI 1: Jika ID sudah ada di tanggal ini, lakukan UPDATE murni
        const { error } = await supabase.from('orders').update({
          total_students: totalStaff,
          total_netto: totalStaff,
          serve_type: serveType,
          special_request: rincianText
        }).eq('id', existingOrderId);
        
        if (error) throw error;
        Swal.fire('Berhasil Diperbarui!', `Pesanan tanggal ${orderDate} berhasil diperbarui tanpa duplikasi.`, 'success');
      } else {
        // PENCEGAH DUPLIKASI 2: Double check sekali lagi ke database sebelum insert baru
        const { data: doubleCheck } = await supabase
          .from('orders')
          .select('id')
          .eq('satdik_id', 'KEPEGAWAIAN')
          .eq('order_date', orderDate)
          .maybeSingle();

        if (doubleCheck) {
          // Jika ternyata sudah keduluan ada, arahkan ke update
          const { error } = await supabase.from('orders').update({
            total_students: totalStaff,
            total_netto: totalStaff,
            serve_type: serveType,
            special_request: rincianText
          }).eq('id', doubleCheck.id);
          if (error) throw error;
          Swal.fire('Berhasil Disinkronkan!', `Data tanggal ${orderDate} sudah ada sebelumnya dan telah diperbarui.`, 'success');
        } else {
          // Jika benar-benar belum ada, lakukan INSERT baru
          const { error } = await supabase.from('orders').insert([{
            satdik_id: 'KEPEGAWAIAN',
            class_name: 'Guru & Staf',
            order_date: orderDate,
            total_students: totalStaff,
            total_netto: totalStaff,
            serve_type: serveType,
            status: 'Menunggu',
            special_request: rincianText
          }]);
          if (error) throw error;
          Swal.fire('Berhasil!', `Pesanan tanggal ${orderDate} berhasil disimpan.`, 'success');
        }
      }

      fetchOrderDataByDate();
    } catch (error) {
      Swal.fire('Gagal', 'Terjadi kesalahan: ' + error.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitDaily = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data: existing } = await supabase.from('daily_extras').select('id').eq('record_date', filterDate).maybeSingle();

      if (existing) {
        await supabase.from('daily_extras').update({
          pegawai_izin: parseInt(dailyData.pegawai_izin || 0),
          pegawai_izin_notes: dailyData.pegawai_izin_notes
        }).eq('id', existing.id);
      } else {
        await supabase.from('daily_extras').insert([{
          record_date: filterDate,
          pegawai_hadir: 0,
          pegawai_izin: parseInt(dailyData.pegawai_izin || 0),
          pegawai_izin_notes: dailyData.pegawai_izin_notes,
          tamu: 0, pekerja_lepas: 0
        }]);
      }

      Swal.fire('Tersimpan!', `Laporan ketidakhadiran tanggal ${filterDate} berhasil diperbarui.`, 'success');
      fetchDailyAttendanceData();
    } catch (error) {
      Swal.fire('Gagal', 'Terjadi kesalahan: ' + error.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleMagangChange = (satdik, val) => {
    setSiswaMagang(prev => ({ ...prev, [satdik]: parseInt(val) || 0 }));
  };

  const formatTanggalIndo = (tgl) => {
    if (!tgl) return '';
    return new Date(tgl + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  };

  const tabClass = (name) => `px-6 py-3 rounded-2xl font-bold text-sm transition-all duration-300 ${activeTab === name ? "bg-teal-600 text-white shadow-md shadow-teal-600/30" : "bg-white text-slate-500 hover:bg-teal-50 border border-slate-100"}`;

  return (
    <KepegawaianLayout title="Manajemen Konsumsi Kepegawaian">
      <div className="flex flex-wrap gap-3 mb-8">
        <button onClick={() => setActiveTab('harian-order')} className={tabClass('harian-order')}>📅 Order Pesanan Per Tanggal</button>
        <button onClick={() => setActiveTab('absensi')} className={tabClass('absensi')}>⚡ Laporan Ketidakhadiran (Simpan Porsi)</button>
      </div>

      {activeTab === 'harian-order' && (
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 animate-fade-in">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-slate-100 pb-6 mb-6 gap-4">
            <div>
              <h3 className="text-xl font-bold text-slate-800">Form Order Konsumsi Kepegawaian</h3>
              <p className="text-sm font-medium text-slate-500 mt-1">Pilih tanggal spesifik dalam rentang pekan depan.</p>
            </div>
            <div className={`px-4 py-2 rounded-xl border text-sm font-bold ${existingOrderId ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-amber-50 text-amber-600 border-amber-200'}`}>
              {existingOrderId ? 'Sudah Dipesan (Mode Update) ✅' : 'Belum Dibuat ⚠️'}
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
            <form onSubmit={handleSubmitOrderDate} className="space-y-6">
              {isWeeklyLocked && (
                <div className="bg-rose-50 border border-rose-200 p-4 rounded-xl text-rose-700 text-xs font-bold flex items-center gap-2">
                  <span>🔒</span> Form saat ini dikunci oleh Dapur Pusat.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Pilih Tanggal Konsumsi</label>
                  <input 
                    type="date" 
                    min={minDate} 
                    max={maxDate} 
                    value={orderDate} 
                    onChange={(e) => setOrderDate(e.target.value)} 
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500/20 text-slate-800 font-bold" 
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Bentuk Penyajian</label>
                  <select 
                    value={serveType} 
                    onChange={(e) => setServeType(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500/20 text-slate-800 font-bold"
                  >
                    <option value="Box">📦 Nasi Kotak (Box)</option>
                    <option value="Prasmanan">🍲 Prasmanan</option>
                  </select>
                </div>
              </div>
              <p className="text-xs font-medium text-teal-600 -mt-3">📅 {formatTanggalIndo(orderDate)}</p>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Pegawai Madrasah</label>
                  <input type="number" min="0" disabled={isWeeklyLocked} value={pegawaiMadrasah} onChange={(e) => setPegawaiMadrasah(e.target.value)} className="w-full text-xl font-black px-4 py-2.5 bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500/20 text-slate-700 transition" />
                </div>
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Pegawai Training</label>
                  <input type="number" min="0" disabled={isWeeklyLocked} value={pegawaiTraining} onChange={(e) => setPegawaiTraining(e.target.value)} className="w-full text-xl font-black px-4 py-2.5 bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500/20 text-slate-700 transition" />
                </div>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <div className="flex justify-between items-end mb-3">
                  <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Siswa Magang (Per Satdik)</label>
                  <span className="text-xs font-bold text-teal-600 bg-teal-50 px-2 py-1 rounded-md">Total: {totalMagang}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {['KB', 'RA', 'MI', 'MTs', 'MA'].map(satdik => (
                    <div key={satdik}>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1 text-center">{satdik}</label>
                      <input type="number" min="0" disabled={isWeeklyLocked} value={siswaMagang[satdik]} onChange={(e) => handleMagangChange(satdik, e.target.value)} className="w-full text-center text-sm font-black px-2 py-2 bg-white border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-teal-500/20 text-slate-700 transition" />
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-teal-50 p-5 rounded-2xl border border-teal-100 flex justify-between items-center">
                <span className="text-xs font-extrabold text-teal-700 uppercase tracking-widest">Total Porsi Tanggal Ini:</span>
                <span className="text-3xl font-black text-teal-700">{totalStaff} <span className="text-sm font-bold opacity-70">Orang</span></span>
              </div>

              {/* --- KOTAK ISIAN CATATAN KHUSUS KEPEGAWAIAN --- */}
              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100">
                <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">
                  Catatan Khusus / Instruksi Kepegawaian (Opsional)
                </label>
                <textarea
                  rows="2"
                  disabled={isWeeklyLocked}
                  value={specialRequest}
                  onChange={(e) => setSpecialRequest(e.target.value)}
                  placeholder="Contoh: Pisahkan 5 porsi untuk ruang transit tamu VIP"
                  className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl font-bold text-sm text-slate-700 outline-none focus:ring-2 focus:ring-teal-500 transition resize-none disabled:opacity-50"
                ></textarea>
              </div>
              {/* ----------------------------------------------- */}

              <button type="submit" disabled={loading || isWeeklyLocked} className="w-full px-8 py-4 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl shadow-lg shadow-teal-600/30 transition active:scale-95 disabled:opacity-50">
                {loading ? "Menyimpan..." : existingOrderId ? "🔄 Perbarui Pesanan Tanggal Ini" : "💾 Simpan Order Tanggal Ini"}
              </button>
            </form>
            
            <div className="bg-slate-800 text-white p-6 md:p-8 rounded-[2rem] shadow-xl relative overflow-hidden h-fit">
              <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full blur-2xl -z-10"></div>
              <h4 className="text-sm font-black uppercase tracking-widest text-teal-400 mb-5">💡 Info Sistem Terpadu</h4>
              <ul className="list-decimal pl-5 space-y-4 text-sm text-slate-300 font-medium leading-relaxed">
                <li>Sistem kini dilengkapi <b className="text-white">Pencegah Double Order</b>. Jika tanggal yang dipilih sudah ada datanya, tombol otomatis memperbarui data lama tanpa membuat baris ganda.</li>
                <li>Bentuk penyajian dapat dipilih (Box / Prasmanan) dengan *default* Nasi Kotak (Box).</li>
                <li>Jumlah pesanan per tanggal ini akan menjadi <b className="text-white">DASAR TAGIHAN (Billing)</b> ke vendor katering.</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'absensi' && (
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 animate-fade-in">
          <div className="border-b border-slate-100 pb-6 mb-6">
            <h3 className="text-xl font-bold text-slate-800">Laporan Ketidakhadiran Staf</h3>
            <p className="text-sm font-medium text-slate-500 mt-1">Catat jumlah staf yang berhalangan hadir agar Pantry dapat mengamankan porsinya sebagai cadangan.</p>
          </div>

          <form onSubmit={handleSubmitDaily} className="space-y-6 max-w-3xl">
            <div className="flex items-center gap-4 bg-teal-50 p-4 rounded-2xl border border-teal-100 mb-6">
              <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center text-xl shadow-sm">🍱</div>
              <div>
                <p className="text-[10px] font-extrabold text-teal-600 uppercase tracking-widest">Porsi Terpesan Hari Ini (Sesuai Order Tanggal)</p>
                <p className="text-2xl font-black text-teal-800">{todayProjected} <span className="text-sm font-bold opacity-70">Porsi</span></p>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Tanggal Absensi / Ketidakhadiran</label>
              <input 
                type="date" 
                // min={minDate} dan max={maxDate} dihapus agar bebas memilih hari ini atau kemarin
                value={filterDate} 
                onChange={(e) => setFilterDate(e.target.value)} 
                className="w-full md:w-1/3 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500/20 text-slate-800 font-bold" 
              />
              <p className="text-xs font-medium text-teal-600 mt-1">📅 {formatTanggalIndo(filterDate)}</p>
            </div>

            <div className="bg-rose-50 p-6 rounded-2xl border border-rose-200 max-w-md">
              <label className="block text-xs font-extrabold text-rose-600 uppercase tracking-widest mb-2">Jumlah Pegawai Izin / Tidak Hadir</label>
              <input type="number" min="0" value={dailyData.pegawai_izin} onChange={(e) => setDailyData({...dailyData, pegawai_izin: e.target.value})} className="w-full text-3xl font-black px-4 py-3 bg-white border border-rose-300 text-rose-700 rounded-xl outline-none focus:ring-2 focus:ring-rose-500 transition" />
              <p className="text-[10px] text-rose-500 font-bold mt-2">Porsi ini akan di-keep oleh Pantry sebagai cadangan konsumsi mendadak.</p>
            </div>

            <div>
              <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">
                Catatan Detail / Keterangan Asal Satdik <span className="text-rose-500">*Wajib Diisi</span>
              </label>
              <textarea 
                rows="3" 
                required 
                value={dailyData.pegawai_izin_notes} 
                onChange={(e) => setDailyData({...dailyData, pegawai_izin_notes: e.target.value})} 
                placeholder="Contoh: 1 Guru MI (Sakit), 1 Staf RA (Izin), 1 Magang MTs (Sakit)" 
                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-sm text-slate-700 outline-none focus:ring-2 focus:ring-teal-500 transition resize-none"
              ></textarea>
              <p className="text-[10px] font-bold text-slate-400 mt-1">Catatan ini menjadi acuan utama bagi Pantry untuk memetakan distribusi porsi cadangan ke satdik terkait.</p>
            </div>

            <button type="submit" disabled={loading} className="w-full md:w-auto px-8 py-4 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl shadow-lg shadow-teal-600/30 transition active:scale-95 disabled:opacity-50">
              {loading ? "Menyimpan..." : "💾 Simpan Laporan Ketidakhadiran"}
            </button>
          </form>
        </div>
      )}
    </KepegawaianLayout>
  );
}
