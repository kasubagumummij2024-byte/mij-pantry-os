import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import PantryLayout from '../components/PantryLayout';
import * as XLSX from 'xlsx';
import Swal from 'sweetalert2';

export default function PantryRekap() {
  const [kompensasiAlerts, setKompensasiAlerts] = useState([]);
  const [activeTab, setActiveTab] = useState('harian');
  const [orders, setOrders] = useState([]);
  const [extraData, setExtraData] = useState({ pegawai_hadir: 0, pegawai_izin: 0, tamu: 0, pekerja_lepas: 0, snack_request: '', pegawai_izin_notes: '' });
  const [upcomingExtras, setUpcomingExtras] = useState([]);
  
  const [kbRaPct, setKbRaPct] = useState(80);
  const [isWeeklyLocked, setIsWeeklyLocked] = useState(false);
  const [loading, setLoading] = useState(true);

  const [editModal, setEditModal] = useState({ isOpen: false, data: null });
  const [submittingEdit, setSubmittingEdit] = useState(false);

  const [bulkEffModal, setBulkEffModal] = useState({ isOpen: false, startDate: '', endDate: '', newEff: 80 });
  const [isSubmittingBulk, setIsSubmittingBulk] = useState(false);

  const [filterDate, setFilterDate] = useState('');
  const [filterSatdik, setFilterSatdik] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterServeType, setFilterServeType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterSpecial, setFilterSpecial] = useState(''); // 🌟 TAMBAHAN: Filter Khusus Libur
  const [liburAlerts, setLiburAlerts] = useState([]);     // 🌟 TAMBAHAN: State Alarm Libur
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const today = new Date().toLocaleDateString('en-CA'); 

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const { data: lockData } = await supabase.from('order_locks').select('*').limit(1).maybeSingle();
      if (lockData) {
        if (lockData.kb_ra_percentage !== undefined) setKbRaPct(lockData.kb_ra_percentage);
        setIsWeeklyLocked(lockData.is_weekly_locked);
      }

      const { data: ordersData, error: ordersError } = await supabase
        .from('orders')
        .select('*')
        .order('order_date', { ascending: false });
     
      if (ordersError) throw ordersError;
      setOrders(ordersData || []);

      // 🌟 TAMBAHAN: Tangkap pesanan yang mengandung kata kunci REQUEST LIBUR
      const pendingLibur = (ordersData || []).filter(o => 
        o.special_request && o.special_request.includes('🚨 REQUEST LIBUR')
      );
      setLiburAlerts(pendingLibur);

      // Ambil data ekstra hari H dari daily_extras
      const { data: extraRecord } = await supabase
        .from('daily_extras')
        .select('*')
        .eq('record_date', today)
        .maybeSingle();
       
      // --- SINKRONISASI OTOMATIS DARI KEPEGAWAIAN (Tabel Orders) ---
      const kepegawaianOrderToday = (ordersData || []).find(o => o.order_date === today && o.satdik_id === 'KEPEGAWAIAN');
      
      const defaultHadir = kepegawaianOrderToday ? (kepegawaianOrderToday.porsi_masak ?? kepegawaianOrderToday.total_netto ?? 0) : 0;
      const defaultNotes = kepegawaianOrderToday?.special_request || '';

      if (extraRecord) {
        setExtraData({
          ...extraRecord,
          pegawai_hadir: extraRecord.pegawai_hadir > 0 ? extraRecord.pegawai_hadir : defaultHadir,
          pegawai_izin_notes: extraRecord.pegawai_izin_notes || defaultNotes
        });
      } else {
        setExtraData({ 
          pegawai_hadir: defaultHadir, 
          pegawai_izin: 0, 
          tamu: 0, 
          pekerja_lepas: 0, 
          snack_request: '', 
          pegawai_izin_notes: defaultNotes 
        });
      }
      // -------------------------------------------------------------

      // Ambil daftar agenda/ekstra dari hari ini ke depan
      const { data: extrasList } = await supabase
        .from('daily_extras')
        .select('*')
        .gte('record_date', today)
        .order('record_date', { ascending: true });
     
      setUpcomingExtras(extrasList || []);

    } catch (error) {
      console.error("Gagal memuat data:", error.message);
    } finally {
      // Tarik peringatan pesanan kompensasi baru dari Wakasis
      const { data: kompAlertData } = await supabase
        .from('orders')
        .select('*')
        .eq('serve_type', 'Snack Box Kompensasi')
        .gte('order_date', today)
        .eq('status', 'Menunggu');
      setKompensasiAlerts(kompAlertData || []);
      setLoading(false);
    }
  };

  const getPorsiMasak = (o) => {
    if (o.status && o.status !== 'Menunggu' && o.porsi_masak != null) {
      return o.porsi_masak; 
    }
    const isKBorRA = o.satdik_id === 'Kelompok Bermain' || o.satdik_id === 'Raudhatul Athfal';
    const serveType = (o.serve_type || '').toLowerCase();
    
    const isPrasmanan = serveType.includes('prasmanan');
    const isBoxOrKotak = serveType.includes('box') || serveType.includes('kotak') || serveType.includes('kompensasi');

    if (isKBorRA && isPrasmanan && !isBoxOrKotak) {
      return Math.ceil((o.total_netto || 0) * (kbRaPct / 100));
    }
    return o.total_netto || 0;
  };

  const todayOrders = orders.filter(o => o.order_date === today);
  const wakasisTodayMasak = todayOrders.reduce((sum, o) => sum + getPorsiMasak(o), 0);
  
  const satdikBreakdown = todayOrders.reduce((acc, o) => {
    if (!acc[o.satdik_id]) acc[o.satdik_id] = { PrasmananVendor: 0, PrasmananDapur: 0, Box: 0, Kompensasi: 0 };
   
    const porsiVendor = getPorsiMasak(o);
    const porsiDapur = o.total_netto || 0;
   
    const serveType = (o.serve_type || '').toLowerCase();
    const isKompensasi = serveType.includes('kompensasi');
    const isPrasmanan = serveType.includes('prasmanan') && !isKompensasi;
   
    if (isKompensasi) {
      acc[o.satdik_id].Kompensasi += porsiVendor;
    } else if (isPrasmanan) {
      acc[o.satdik_id].PrasmananVendor += porsiVendor;
      acc[o.satdik_id].PrasmananDapur += porsiDapur;
    } else {
      acc[o.satdik_id].Box += porsiVendor;
    }
    return acc;
  }, {});

  const filteredOrders = orders.filter(o => {
    const matchDate = filterDate ? o.order_date === filterDate : true;
    const matchSatdik = filterSatdik ? (o.satdik_id || '').toLowerCase().includes(filterSatdik.toLowerCase()) : true;
    const matchClass = filterClass ? (o.class_name || '').toLowerCase().includes(filterClass.toLowerCase()) : true;
    const matchServeType = filterServeType ? o.serve_type === filterServeType : true; 
    
    const currentStatus = o.status || 'Menunggu';
    const matchStatus = filterStatus ? currentStatus === filterStatus : true;

    // 🌟 TAMBAHAN: Logika penyaring data khusus pengajuan libur
    const matchSpecial = filterSpecial === 'Request Libur' 
      ? (o.special_request && o.special_request.includes('🚨 REQUEST LIBUR'))
      : true;

    return matchDate && matchSatdik && matchClass && matchServeType && matchStatus && matchSpecial;
  });

  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage) || 1;
  const currentData = filteredOrders.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const handleUpdatePct = async (val) => {
    let newVal = parseInt(val) || 0;
    if (newVal < 0) newVal = 0;
    if (newVal > 100) newVal = 100;
    
    setKbRaPct(newVal);
    await supabase.from('order_locks').update({ kb_ra_percentage: newVal }).not('id', 'is', null);
  };

  const handleConfirmOrder = async (o) => {
    if (!isWeeklyLocked) {
      return Swal.fire('Akses Terkunci', 'Kunci form pesanan pekanan terlebih dahulu di Dashboard Dapur Utama!', 'warning');
    }

    const result = await Swal.fire({
      title: 'Konfirmasi Pesanan', text: `Proses pesanan untuk ${o.satdik_id} kelas ${o.class_name || 'Total'}?`, icon: 'question', showCancelButton: true, confirmButtonColor: '#10b981'
    });

    if (!result.isConfirmed) return;

    try {
      const finalPorsi = getPorsiMasak(o); 
      const { error } = await supabase.from('orders').update({ status: 'Diproses', porsi_masak: finalPorsi }).eq('id', o.id);
      if (error) throw error;
      
      Swal.fire({ icon: 'success', title: 'Diproses!', timer: 1500, showConfirmButton: false });
      fetchData(); 
    } catch (error) {
      Swal.fire('Gagal', "Gagal mengonfirmasi pesanan: " + error.message, 'error');
    }
  };

  const handleConfirmAllFiltered = async () => {
    if (!isWeeklyLocked) {
      return Swal.fire('Akses Terkunci', 'Kunci form pesanan pekanan terlebih dahulu di Dashboard Dapur Utama!', 'warning');
    }

    const pendingOrders = filteredOrders.filter(o => o.status === 'Menunggu' || !o.status);
    if (pendingOrders.length === 0) return Swal.fire('Info', 'Semua pesanan sesuai filter Anda sudah dikonfirmasi!', 'info');

    const result = await Swal.fire({
      title: 'Konfirmasi Massal', text: `Anda akan mengonfirmasi ${pendingOrders.length} pesanan sekaligus. Lanjutkan?`, icon: 'question', showCancelButton: true, confirmButtonColor: '#10b981'
    });

    if (!result.isConfirmed) return;

    setLoading(true);
    try {
      const payload = pendingOrders.map(o => ({ id: o.id, porsi_masak: getPorsiMasak(o) }));
      const { error } = await supabase.rpc('confirm_bulk_orders', { p_orders: payload });
      if (error) throw error;
      Swal.fire({ icon: 'success', title: 'Berhasil!', timer: 2000, showConfirmButton: false });
      fetchData();
    } catch (error) {
      Swal.fire('Gagal', "Terjadi kesalahan: " + error.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateOrderByPantry = async (e) => {
    e.preventDefault();
    setSubmittingEdit(true);
    try {
      const o = editModal.data;
      const originalOrder = orders.find(item => item.id === o.id);
      const originalNetto = originalOrder.is_edited_by_pantry ? originalOrder.original_netto : originalOrder.total_netto;
      const originalReq = originalOrder.is_edited_by_pantry ? originalOrder.original_request : (originalOrder.special_request || '');

      let updatedPorsiMasak = o.total_netto; 
      const isKBorRA = o.satdik_id === 'Kelompok Bermain' || o.satdik_id === 'Raudhatul Athfal';
      const serveType = (o.serve_type || '').toLowerCase();
      const isPrasmanan = serveType.includes('prasmanan') && !serveType.includes('box') && !serveType.includes('kompensasi');

      if (isKBorRA && isPrasmanan) updatedPorsiMasak = Math.ceil(o.total_netto * (kbRaPct / 100));

      const { error } = await supabase.from('orders').update({
        total_netto: o.total_netto, porsi_masak: updatedPorsiMasak, special_request: o.special_request, edit_reason: o.edit_reason,
        is_edited_by_pantry: true, original_netto: originalNetto, original_request: originalReq
      }).eq('id', o.id);

      if (error) throw error;
      Swal.fire({ icon: 'success', title: 'Revisi Tersimpan', timer: 2500, showConfirmButton: false });
      setEditModal({ isOpen: false, data: null });
      fetchData();
    } catch (error) {
      Swal.fire('Gagal', "Gagal menyimpan revisi: " + error.message, 'error');
    } finally {
      setSubmittingEdit(false);
    }
  };

  const handleUnlockOrder = async (o) => {
    const result = await Swal.fire({
      title: 'Buka Kunci Pesanan?', text: `Pesanan kelas akan dikembalikan ke status "Menunggu".`, icon: 'warning', showCancelButton: true, confirmButtonColor: '#f59e0b'
    });
    if (!result.isConfirmed) return;

    setLoading(true);
    try {
      await supabase.from('orders').update({ status: 'Menunggu', porsi_masak: null }).eq('id', o.id);
      if (isWeeklyLocked) {
        await supabase.from('order_locks').update({ is_weekly_locked: false }).not('id', 'is', null);
        setIsWeeklyLocked(false);
      }
      Swal.fire({ icon: 'success', title: 'Akses Dibuka!', timer: 2000, showConfirmButton: false });
      fetchData();
    } catch (error) {
      Swal.fire('Gagal', "Terjadi kesalahan: " + error.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // 🌟 FUNGSI: Dapur Menolak Pengajuan Libur
  const handleRejectLibur = async (o) => {
    const reason = window.prompt(`TOLAK PENGAJUAN LIBUR\n\nKelas: ${o.class_name}\nTanggal: ${formatTanggalIndo(o.order_date)}\n\nMasukkan alasan (Contoh: Bahan makanan sudah terlanjur dimasak Vendor):`);
    
    if (reason === null) return;
    if (reason.trim() === '') return alert("Alasan penolakan wajib diisi untuk menginformasikan Wakasis!");

    setLoading(true);
    try {
      const { error } = await supabase
        .from('orders')
        .update({ special_request: `❌ LIBUR DITOLAK: ${reason}` })
        .eq('id', o.id);

      if (error) throw error;
      Swal.fire({ icon: 'success', title: 'Ditolak!', text: 'Pengajuan libur ditolak, alarm dimatikan.', timer: 2000, showConfirmButton: false });
      fetchData();
    } catch (error) {
      Swal.fire('Gagal', error.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // 🌟 FUNGSI: Dapur Menyetujui Pengajuan Libur
  const handleAcceptLibur = async (o) => {
    const isConfirm = window.confirm(`Setujui Libur untuk kelas ${o.class_name}?\n\nPorsi masak akan di-NOL-kan, dan tagihan BAST akan otomatis menyesuaikan.`);
    if (!isConfirm) return;

    setLoading(true);
    try {
      const { error } = await supabase
        .from('orders')
        .update({
          total_netto: 0,
          porsi_masak: 0,
          special_request: `✅ LIBUR DISETUJUI (Dapur & Vendor ACC)`,
          is_edited_by_pantry: true,
          original_netto: o.is_edited_by_pantry ? o.original_netto : o.total_netto,
          edit_reason: 'ACC Pengajuan Libur Mendadak'
        })
        .eq('id', o.id);

      if (error) throw error;
      Swal.fire({ icon: 'success', title: 'Disetujui!', text: 'Porsi berhasil di-NOL-kan, alarm dimatikan.', timer: 2000, showConfirmButton: false });
      fetchData();
    } catch (error) {
      Swal.fire('Gagal', error.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleBulkUpdateEfisiensi = async () => {
    const { startDate, endDate, newEff } = bulkEffModal;
    const effValue = Number(newEff);

    if (!startDate || !endDate) return Swal.fire('Peringatan', 'Pilih rentang tanggal terlebih dahulu!', 'warning');
    if (startDate > endDate) return Swal.fire('Peringatan', 'Tanggal awal tidak boleh lebih besar dari tanggal akhir!', 'warning');
    if (effValue <= 0 || effValue > 100) return Swal.fire('Error', 'Persentase harus antara 1 - 100', 'error');

    const targetOrders = orders.filter(o => {
      const isKBorRA = o.satdik_id === 'Kelompok Bermain' || o.satdik_id === 'Raudhatul Athfal';
      const serveType = (o.serve_type || '').toLowerCase();
      const isPrasmanan = serveType.includes('prasmanan') && !serveType.includes('box') && !serveType.includes('kompensasi');
      const inDateRange = o.order_date >= startDate && o.order_date <= endDate;
      return isKBorRA && isPrasmanan && inDateRange && o.status === 'Diproses';
    });

    if (targetOrders.length === 0) return Swal.fire('Info', 'Tidak ada pesanan KB/RA Prasmanan yang berstatus "Diproses" pada rentang tersebut.', 'info');

    const result = await Swal.fire({ title: 'Revisi Massal', text: `Ditemukan ${targetOrders.length} kelas KB & RA. Porsi masak akan direvisi. Lanjutkan?`, icon: 'warning', showCancelButton: true });
    if (!result.isConfirmed) return;

    setIsSubmittingBulk(true);
    try {
      const updatePromises = targetOrders.map(o => {
        const revisedNetto = Math.ceil((o.total_netto || 0) * (effValue / 100));
        return supabase.from('orders').update({ porsi_masak: revisedNetto }).eq('id', o.id);
      });
      await Promise.all(updatePromises);
      Swal.fire({ icon: 'success', title: 'Sukses Sapu Bersih!', timer: 3000, showConfirmButton: false });
      setBulkEffModal({ isOpen: false, startDate: '', endDate: '', newEff: 80 });
      fetchData(); 
    } catch (error) {
      Swal.fire('Gagal', 'Terjadi kesalahan: ' + error.message, 'error');
    } finally {
      setIsSubmittingBulk(false);
    }
  };

  const handleExportExcel = () => {
    if (orders.length === 0) return Swal.fire('Data Kosong', 'Tidak ada data untuk diekspor', 'info');
    
    const excelData = orders.map((o, index) => {
      const dataNetto = o.is_edited_by_pantry ? o.original_netto : o.total_netto;
      const dbTotal = o.total_students || dataNetto; 
      const missing = dbTotal - dataNetto;
      const keteranganSiswa = missing > 0 ? `${missing} Absen (${dataNetto}/${dbTotal})` : `Full (${dbTotal}/${dbTotal})`;

      return {
        'No': index + 1, 'Tanggal': o.order_date, 'Unit': o.satdik_id, 'Kelas': o.class_name || '-',
        'Keterangan Absensi': keteranganSiswa, 'Porsi Asli (Siswa)': o.total_netto, 
        'Porsi Masak (Dapur)': getPorsiMasak(o), 'Penyajian': o.serve_type, 
        'Catatan Khusus': o.special_request || '-', 'Status': o.status
      };
    });
    
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(excelData), "Laporan_Katering");
    XLSX.writeFile(wb, `Rekap_MIJ_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const tabClass = (name) => `px-6 py-3 rounded-2xl font-bold text-sm transition-all duration-300 ${activeTab === name ? "bg-orange-500 text-white shadow-md shadow-orange-500/30" : "bg-white text-slate-500 hover:bg-orange-50 border border-slate-100"}`;

  // Mengelompokkan alert kompensasi berdasarkan tanggal pesanan
  const groupedAlerts = kompensasiAlerts.reduce((acc, curr) => {
    if (!acc[curr.order_date]) acc[curr.order_date] = [];
    acc[curr.order_date].push(curr);
    return acc;
  }, {});

  // 🌟 TAMBAHAN: Mengelompokkan alert REQUEST LIBUR berdasarkan tanggal pesanan
  const groupedLiburAlerts = liburAlerts.reduce((acc, curr) => {
    if (!acc[curr.order_date]) acc[curr.order_date] = [];
    acc[curr.order_date].push(curr);
    return acc;
  }, {});

  const formatTanggalIndo = (tgl) => {
    if (!tgl) return '';
    return new Date(tgl + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  };

  return (
    <PantryLayout title="Rekapitulasi Produksi & Distribusi">
      <div className="flex flex-wrap gap-3 mb-8">
        <button onClick={() => setActiveTab('harian')} className={tabClass('harian')}>⚡ Eksekusi Hari Ini</button>
        <button onClick={() => setActiveTab('pekanan')} className={tabClass('pekanan')}>📅 Proyeksi Pekanan</button>
        <button onClick={() => setActiveTab('bulanan')} className={tabClass('bulanan')}>📁 Ekspor Bulanan</button>
      </div>

      {/* 🚨 ALARM RAKSASA FORCE MAJEURE (SMART ALERT) 🚨 */}
      {activeTab === 'harian' && kompensasiAlerts.length > 0 && (
        <div className="bg-gradient-to-r from-rose-600 to-rose-500 p-6 md:p-8 rounded-[2rem] shadow-xl shadow-rose-500/30 mb-8 border border-rose-400">
          <div className="flex items-start md:items-center gap-4 mb-6 border-b border-white/20 pb-4">
            <div className="bg-white/20 p-3 rounded-2xl animate-pulse">
              <span className="text-4xl block">🚨</span>
            </div>
            <div className="text-white">
              <h4 className="font-black text-2xl uppercase tracking-widest drop-shadow-sm">Tindakan Cepat!</h4>
              <p className="text-sm font-medium mt-1 text-rose-50">Wakasis telah mengajukan Snack Box Kompensasi baru. Segera QC untuk proses Vendor.</p>
            </div>
          </div>
          
          {/* Flex Wrap agar rapi jika cardnya sedikit (tidak melar seperti di SS 1) */}
          <div className="flex flex-wrap gap-4">
            {Object.entries(groupedAlerts).map(([date, items]) => (
              <div key={date} className="bg-white p-5 rounded-2xl flex flex-col justify-between w-full sm:w-[280px] shadow-sm border border-rose-100">
                <div className="mb-4">
                  <p className="text-[10px] font-black text-rose-400 uppercase tracking-widest mb-1">Target Distribusi</p>
                  <p className="font-black text-slate-800 text-lg">{formatTanggalIndo(date)}</p>
                  <p className="text-xs font-bold text-rose-600 bg-rose-50 px-2 py-1 rounded-md inline-block mt-2">
                    {items.length} Kelas Menunggu QC
                  </p>
                </div>
                <button 
                  onClick={() => {
                    setActiveTab('pekanan'); 
                    setFilterDate(date); 
                    setFilterServeType('Snack Box Kompensasi'); 
                    setFilterStatus('Menunggu'); // 🌟 SET OTOMATIS HANYA TAMPILKAN YANG BELUM QC!
                    setCurrentPage(1);
                  }} 
                  className="py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-black rounded-xl shadow-md text-xs uppercase tracking-wider active:scale-95 transition-all w-full"
                >
                  Buka & Filter Data ➡️
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 🚨 ALARM PENGAJUAN LIBUR MENDADAK (SOFT CANCEL) 🚨 */}
      {liburAlerts.length > 0 && (
        <div className="bg-gradient-to-r from-amber-500 to-amber-400 p-6 md:p-8 rounded-[2rem] shadow-xl shadow-amber-500/30 mb-8 border border-amber-300">
          <div className="flex items-start md:items-center gap-4 mb-6 border-b border-white/20 pb-4">
            <div className="bg-white/20 p-3 rounded-2xl animate-pulse">
              <span className="text-4xl block">✋</span>
            </div>
            <div className="text-white">
              <h4 className="font-black text-2xl uppercase tracking-widest drop-shadow-sm">Ada Pengajuan Libur Mendadak!</h4>
              <p className="text-sm font-medium mt-1 text-amber-50">Wakasis mengajukan pembatalan (libur) untuk pesanan yang PO-nya kemungkinan sudah ditarik. Segera mediasi dengan Vendor!</p>
            </div>
          </div>
          
          <div className="flex flex-wrap gap-4">
            {Object.entries(groupedLiburAlerts).map(([date, items]) => (
              <div key={date} className="bg-white p-5 rounded-2xl flex flex-col justify-between w-full sm:w-[280px] shadow-sm border border-amber-100">
                <div className="mb-4">
                  <p className="text-[10px] font-black text-amber-500 uppercase tracking-widest mb-1">Target Tanggal PO</p>
                  <p className="font-black text-slate-800 text-lg">{formatTanggalIndo(date)}</p>
                  <p className="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-1 rounded-md inline-block mt-2">
                    {items.length} Kelas Mengajukan Libur
                  </p>
                </div>
                <button 
                  onClick={() => {
                    setActiveTab('pekanan'); 
                    setFilterDate(date); 
                    setFilterSpecial('Request Libur'); // 🌟 AKTIFKAN FILTER KHUSUS
                    setFilterSatdik(''); setFilterClass(''); setFilterServeType(''); setFilterStatus(''); 
                    setCurrentPage(1);
                  }} 
                  className="py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-black rounded-xl shadow-md text-xs uppercase tracking-wider active:scale-95 transition-all w-full"
                >
                  Buka & Filter Data ➡️
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'harian' && (
        <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 animate-fade-in space-y-8">
          <div className="flex justify-between items-center border-b border-slate-100 pb-4">
            <h3 className="text-xl font-bold text-slate-800">Dapur Eksekusi: <span className="text-orange-500">{formatTanggalIndo(today)}</span></h3>
            <button onClick={fetchData} className="text-orange-600 font-bold text-sm hover:underline">↻ Refresh Real-time</button>
          </div>

          <div className="bg-orange-50 p-6 rounded-3xl border border-orange-100 flex flex-col md:flex-row items-center justify-between gap-6">
            <div>
              <h4 className="font-black text-orange-800 text-lg flex items-center gap-2"><span>⚙️</span> Efisiensi Porsi Anak (KB & RA)</h4>
              <p className="text-sm font-medium text-orange-600 mt-1">Hanya berlaku untuk porsi yang berstatus Menunggu. Porsi yang sudah diproses tidak akan berubah.</p>
            </div>
            <div className="flex items-center gap-3 bg-white p-2 rounded-2xl shadow-sm border border-orange-200">
              <input type="range" min="30" max="100" step="5" value={kbRaPct} onChange={(e) => handleUpdatePct(e.target.value)} className="w-32 md:w-48 accent-orange-500" />
              <input type="number" value={kbRaPct} onChange={(e) => handleUpdatePct(e.target.value)} className="w-16 text-center font-black text-xl text-orange-700 outline-none" />
              <span className="font-bold text-orange-400 pr-2">%</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-indigo-50 p-6 rounded-2xl border border-indigo-100 relative overflow-hidden flex flex-col">
              <p className="text-xs font-extrabold text-indigo-400 uppercase tracking-widest mb-3">Porsi Masak (Siswa & Staf)</p>
              
              <div className="space-y-3 flex-1 max-h-60 overflow-y-auto pr-2">
                {Object.keys(satdikBreakdown).length === 0 ? (
                  <p className="text-sm font-bold text-indigo-300 italic">Belum ada pesanan hari ini.</p>
                ) : (
                  Object.entries(satdikBreakdown).map(([satdik, porsi]) => {
                    const isKBRA = satdik === 'Kelompok Bermain' || satdik === 'Raudhatul Athfal';
                    return (
                      <div key={satdik} className="bg-white p-3 rounded-xl border border-indigo-100 shadow-sm mb-2">
                        <p className="text-[10px] font-black text-indigo-800 uppercase tracking-widest mb-2 border-b border-indigo-50 pb-1">{satdik}</p>
                        <div className="flex flex-col gap-2 text-[10px] font-bold">
                        {porsi.PrasmananVendor > 0 && (
                          isKBRA ? (
                            <div className="flex flex-col gap-1.5">
                              <span className="bg-rose-50 text-rose-700 px-2 py-1.5 rounded-lg border border-rose-200 shadow-sm flex justify-between">
                                <span>🍲 Order Vendor (Efisiensi)</span>
                                <span className="font-black text-rose-800">{porsi.PrasmananVendor} Porsi</span>
                              </span>
                              <span className="bg-emerald-50 text-emerald-700 px-2 py-1.5 rounded-lg border border-emerald-200 shadow-sm flex justify-between">
                                <span>🍽️ Siapkan Dapur (Real Siswa)</span>
                                <span className="font-black text-emerald-800">{porsi.PrasmananDapur} Porsi</span>
                              </span>
                            </div>
                          ) : (
                            <span className="bg-rose-100 text-rose-700 px-2 py-1 rounded-lg w-fit">🍲 Prasmanan: {porsi.PrasmananVendor} Porsi</span>
                          )
                        )}
                        {porsi.Box > 0 && <span className="bg-amber-100 text-amber-700 px-2 py-1 rounded-lg w-fit">📦 Box: {porsi.Box} Porsi</span>}
                        {porsi.Kompensasi > 0 && <span className="bg-purple-100 text-purple-700 px-2 py-1 rounded-lg w-fit">🎁 Kompensasi: {porsi.Kompensasi} Porsi</span>}
                      </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-indigo-200/50 flex justify-between items-end shrink-0">
                <p className="text-xs font-black text-indigo-600">Total Porsi Sistem</p>
                <p className="text-3xl font-black text-indigo-700">{wakasisTodayMasak}</p>
              </div>
            </div>
            
            <div className="bg-emerald-50 p-6 rounded-2xl border border-emerald-100 flex flex-col justify-between">
              <div>
                <p className="text-xs font-extrabold text-emerald-500 uppercase tracking-widest mb-1">Info Kehadiran Staf</p>
                <p className="text-3xl font-black text-emerald-700">{extraData.pegawai_hadir} <span className="text-sm font-bold opacity-70">Hadir</span></p>
              </div>
              <div className="mt-4 pt-3 border-t border-emerald-200/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                 <span className="text-[10px] font-bold text-emerald-600 uppercase">Porsi Terselamatkan:</span>
                 <span className="text-xs font-black text-rose-500 bg-rose-100 px-2 py-1 rounded-lg shadow-sm border border-rose-200">📦 {extraData.pegawai_izin} Porsi Izin</span>
              </div>
            </div>

            <div className="bg-amber-50 p-6 rounded-2xl border border-amber-100 flex flex-col justify-between">
              <div>
                <p className="text-xs font-extrabold text-amber-500 uppercase tracking-widest mb-1">Tamu & Pekerja (Hari Ini)</p>
                <p className="text-4xl font-black text-amber-700">{extraData.tamu + extraData.pekerja_lepas} <span className="text-sm">Porsi</span></p>
              </div>
            </div>
          </div>

          <div className="bg-slate-800 p-6 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow-lg">
            <span className="text-slate-300 font-bold uppercase tracking-widest text-sm">Grand Total Masak Hari Ini:</span>
            <span className="text-4xl font-black text-white text-right">
              {wakasisTodayMasak + extraData.tamu + extraData.pekerja_lepas} 
              <span className="text-lg text-slate-400 ml-2 block sm:inline">Porsi Bersih</span>
            </span>
          </div>

          <div className="bg-slate-50 p-6 rounded-[2rem] border border-slate-200 shadow-sm">
            {/* --- AGENDA & REQUEST EKSTRA MENDATANG --- */}
            <div className="bg-slate-50 p-6 rounded-[2rem] border border-slate-200 shadow-sm">
              <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-4 border-b border-slate-200 pb-3 flex items-center gap-2">
                <span>🤝</span> Agenda & Request Ekstra Mendatang (Persiapan Pantry & Dapur)
              </h3>
              
              {upcomingExtras.length > 0 ? (
                <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2">
                  {upcomingExtras.map((extra) => {
                    const isToday = extra.record_date === today;
                    return (
                      <div key={extra.id} className={`p-4 rounded-2xl border transition-all ${isToday ? 'bg-cyan-50 border-cyan-200 shadow-sm' : 'bg-white border-slate-200'}`}>
                        <div className="flex justify-between items-center mb-2 pb-2 border-b border-slate-100">
                          <span className={`text-[10px] font-black px-2.5 py-1 rounded-lg ${isToday ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-white'}`}>
                            {isToday ? '🔥 HARI INI' : `📅 Tgl: ${extra.record_date}`}
                          </span>
                          <span className="text-[10px] font-bold text-slate-600">Tamu VIP: {extra.tamu || 0} | Pekerja: {extra.pekerja_lepas || 0}</span>
                        </div>
                        <p className="text-sm font-bold text-slate-700 whitespace-pre-wrap">{extra.snack_request || 'Tidak ada instruksi khusus.'}</p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-slate-400 italic">Tidak ada agenda tamu/rapat mendatang yang terjadwal.</p>
              )}
            </div>

            {/* --- KOTAK INFORMASI TAMBAHAN & RINCIAN PORSI DITAHAN HRD (SINKRON DENGAN PRAMUBAKTI) --- */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {extraData.snack_request && (
                <div className="bg-amber-50 p-6 rounded-2xl border border-amber-200 shadow-sm flex items-start gap-4">
                  <span className="text-3xl">☕</span>
                  <div className="flex-1">
                    <p className="text-[10px] font-extrabold text-amber-500 uppercase tracking-widest mb-1">Request Spesial Hari Ini (Tamu & Rapat)</p>
                    <p className="text-amber-900 font-medium whitespace-pre-wrap text-sm leading-relaxed">{extraData.snack_request}</p>
                  </div>
                </div>
              )}
              
              {/* 🌟 KOTAK INI YANG SEBELUMNYA TIDAK MUNCUL DI REKAP HARIAN */}
              <div className="bg-rose-50 p-6 rounded-2xl border border-rose-200 shadow-sm flex items-start gap-4 md:col-span-2">
                <span className="text-3xl">📋</span>
                <div className="flex-1">
                  <div className="flex justify-between items-center mb-1">
                    <p className="text-[10px] font-extrabold text-rose-500 uppercase tracking-widest">Porsi Ditahan (HRD) - Rincian Staf Izin / Tidak Hadir</p>
                    <span className="bg-rose-500 text-white text-xs font-black px-2.5 py-0.5 rounded-full shadow-sm">
                      {extraData.pegawai_izin || 0} Porsi Cadangan
                    </span>
                  </div>
                  <p className="text-rose-900 font-medium whitespace-pre-wrap text-sm leading-relaxed bg-white/60 p-4 rounded-xl border border-rose-100 mt-2">
                    {extraData.pegawai_izin_notes || 'Belum ada rincian catatan ketidakhadiran staf yang diinput oleh Kepegawaian untuk hari ini.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'pekanan' && (
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 animate-fade-in">
          
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4 border-b border-slate-100 pb-4">
            <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2"><span>📅</span> Proyeksi Pesanan Pekanan</h3>
            
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">

              <button 
                onClick={() => setBulkEffModal({ isOpen: true, startDate: filterDate || today, endDate: '', newEff: kbRaPct })}
                className="px-5 py-2.5 font-bold text-sm rounded-xl shadow-md transition-all flex items-center gap-2 bg-indigo-500 hover:bg-indigo-600 text-white shadow-indigo-500/30 active:scale-95 flex-1 md:flex-none justify-center"
              >
                ⚙️ Revisi Efisiensi Massal
              </button>

              <button 
                onClick={handleConfirmAllFiltered} 
                disabled={!isWeeklyLocked}
                className={`px-5 py-2.5 font-bold text-sm rounded-xl shadow-md transition-all flex items-center justify-center gap-2 flex-1 md:flex-none ${!isWeeklyLocked ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none' : 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-emerald-500/30 active:scale-95'}`}
              >
                {isWeeklyLocked ? "✅ Konfirmasi Semua" : "🔒 Kunci Form"}
              </button>
            </div>
          </div>

          {!isWeeklyLocked && !loading && (
            <div className="mb-6 bg-amber-50 border border-amber-200 p-4 rounded-2xl flex items-center gap-4 shadow-sm animate-pulse">
              <span className="text-3xl">⚠️</span>
              <div>
                <h4 className="font-bold text-amber-800 text-sm">Formulir Pesanan Masih Terbuka!</h4>
                <p className="text-xs font-medium text-amber-700 mt-0.5">Anda belum bisa memproses pesanan. Silakan "Kunci Form Pesanan Pekanan" terlebih dahulu di Dashboard Dapur Utama.</p>
              </div>
            </div>
          )}

          {/* 🌟 INDIKATOR FILTER KHUSUS LIBUR AKTIF */}
          {filterSpecial === 'Request Libur' && (
            <div className="mb-4 bg-amber-100 text-amber-800 p-4 rounded-xl flex items-center justify-between border border-amber-200 shadow-sm animate-pulse">
              <span className="text-sm font-black flex items-center gap-2"><span>🚨</span> FILTER AKTIF: Hanya menampilkan kelas yang mengajukan libur mendadak!</span>
              <button onClick={() => setFilterSpecial('')} className="bg-amber-200 hover:bg-amber-300 px-4 py-1.5 rounded-lg text-xs font-black transition text-amber-900 shadow-sm">Tutup Filter ✕</button>
            </div>
          )}
          
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4 mb-6 bg-slate-50 p-6 rounded-3xl border border-slate-100">
            <div>
              <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Tanggal</label>
              <input type="date" value={filterDate} onChange={(e) => {setFilterDate(e.target.value); setCurrentPage(1);}} className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-orange-500/20" />
            </div>
            <div>
              <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Unit (Satdik)</label>
              <input type="text" placeholder="Cari MI, MTs..." value={filterSatdik} onChange={(e) => {setFilterSatdik(e.target.value); setCurrentPage(1);}} className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-orange-500/20" />
            </div>
            <div>
              <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Kelas</label>
              <input type="text" placeholder="Cari 10-A, 7-B..." value={filterClass} onChange={(e) => {setFilterClass(e.target.value); setCurrentPage(1);}} className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-orange-500/20" />
            </div>
            <div>
              <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Jenis Sajian</label>
              <select value={filterServeType} onChange={(e) => {setFilterServeType(e.target.value); setCurrentPage(1);}} className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-orange-500/20">
                <option value="">Semua Jenis</option>
                <option value="Snack Box Kompensasi">Kompensasi PJJ</option>
                <option value="Prasmanan">Prasmanan</option>
                <option value="Kotak">Kotak (Box)</option>
              </select>
            </div>
            
            {/* 🌟 TAMBAHAN: DROPDOWN FILTER STATUS */}
            <div>
              <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Status QC</label>
              <select value={filterStatus} onChange={(e) => {setFilterStatus(e.target.value); setCurrentPage(1);}} className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-orange-500/20">
                <option value="">Semua Status</option>
                <option value="Menunggu">⏳ Menunggu QC</option>
                <option value="Diproses">✅ Sudah Diproses</option>
              </select>
            </div>
            
            <div className="sm:col-span-2 md:col-span-3 xl:col-span-5 flex justify-end">
              <button 
                onClick={() => {
                  setFilterDate(''); setFilterSatdik(''); setFilterClass(''); setFilterServeType(''); setFilterStatus(''); 
                  setFilterSpecial(''); // 🌟 TAMBAHAN
                  setCurrentPage(1);
                }} 
                className="text-xs font-bold text-slate-400 hover:text-orange-500 transition flex items-center gap-1"
              >
                ↻ Reset Semua Filter
              </button>
            </div>
          </div>

          <div className="overflow-x-auto min-h-[400px]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr>
                  <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b border-slate-100 tracking-widest">Tanggal</th>
                  <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b border-slate-100 tracking-widest">Unit & Kelas</th>
                  <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b border-slate-100 tracking-widest">Rincian Porsi & Absensi</th>
                  <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b border-slate-100 tracking-widest text-right">Status & Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {currentData.length === 0 ? (
                  <tr><td colSpan="4" className="p-12 text-center text-slate-400 font-medium">Data tidak ditemukan sesuai filter.</td></tr>
                ) : (
                  currentData.map((o) => {
                    const porsiMasak = getPorsiMasak(o);
                    const isDiscounted = porsiMasak < (o.total_netto || 0);
                    // 🌟 TAMBAHAN: Detektor apakah kelas ini sedang minta libur
                    const isRequestLibur = o.special_request && o.special_request.includes('🚨 REQUEST LIBUR');
                    
                    const dataNetto = o.is_edited_by_pantry ? o.original_netto : o.total_netto;
                    const dbTotal = o.total_students || dataNetto; 
                    const missing = dbTotal - dataNetto;

                    return (
                      <tr key={o.id} className="hover:bg-slate-50/50 transition-colors group">
                        <td className="p-4 font-black text-slate-700 text-sm align-top">{formatTanggalIndo(o.order_date)}</td>
                        <td className="p-4 align-top">
                          <p className="font-bold text-slate-700 text-sm">{o.satdik_id}</p>
                          <p className="text-xs font-black text-indigo-600 uppercase">{o.class_name || 'Total Unit'}</p>
                          {o.is_edited_by_pantry && (
                            <span className="inline-block mt-1 bg-amber-100 text-amber-700 text-[9px] font-bold px-2 py-0.5 rounded uppercase tracking-wider">⚠️ Disesuaikan Dapur</span>
                          )}
                        </td>
                        <td className="p-4 align-top">
                          {o.serve_type?.toLowerCase() === 'prasmanan' ? (
                            <div className="flex flex-col items-start gap-1">
                              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 text-rose-600 font-bold rounded-xl text-xs border border-rose-100 shadow-sm">
                                <span className="text-base">🍲</span> {porsiMasak} Porsi Masak
                              </span>
                              <div className="flex items-center gap-1 mt-0.5">
                                {missing > 0 ? (
                                  <span className="text-[10px] font-bold text-rose-500 bg-rose-50 px-2 py-0.5 rounded border border-rose-100">{missing} Absen ({dataNetto}/{dbTotal})</span>
                                ) : (
                                  <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">✅ Full ({dbTotal})</span>
                                )}
                                {isDiscounted && <span className="text-[9px] font-bold text-indigo-400 border-l border-slate-200 pl-1.5 ml-1">Efisiensi: {porsiMasak}</span>}
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col items-start gap-1">
                              <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-bold rounded-xl text-xs border shadow-sm ${o.serve_type === 'Snack Box Kompensasi' ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>
                                <span className="text-base">{o.serve_type === 'Snack Box Kompensasi' ? '🎁' : '📦'}</span> {o.total_netto} Porsi Box
                              </span>
                              <div className="flex items-center gap-1 mt-0.5">
                                {missing > 0 ? (
                                  <span className="text-[10px] font-bold text-rose-500 bg-rose-50 px-2 py-0.5 rounded border border-rose-100">{missing} Absen ({dataNetto}/{dbTotal})</span>
                                ) : (
                                  <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">✅ Full ({dbTotal})</span>
                                )}
                              </div>
                            </div>
                          )}
                          
                          {o.special_request && o.special_request !== 'Menu Standar' && (
                            <p className="mt-2 text-[11px] font-bold text-rose-500 bg-rose-50 px-2 py-1 rounded-md inline-block border border-rose-100">⚠️ {o.special_request}</p>
                          )}
                        </td>
                        <td className="p-4 text-right align-top">
                          {/* 🌟 JIKA ADA REQUEST LIBUR, TAMPILKAN 2 TOMBOL AKSI CEPAT INI */}
                          {isRequestLibur ? (
                            <div className="flex flex-col items-end gap-2">
                              <span className="text-[9px] font-black text-amber-500 uppercase tracking-widest animate-pulse">Mediasi Vendor Diperlukan:</span>
                              <div className="flex justify-end gap-2 mt-1">
                                <button onClick={() => handleAcceptLibur(o)} className="px-3 py-1.5 bg-emerald-50 text-emerald-600 border border-emerald-200 hover:bg-emerald-500 hover:text-white text-[10px] font-bold uppercase tracking-wider rounded-lg shadow-sm transition">✅ ACC (Nol Porsi)</button>
                                <button onClick={() => handleRejectLibur(o)} className="px-3 py-1.5 bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-500 hover:text-white text-[10px] font-bold uppercase tracking-wider rounded-lg shadow-sm transition">❌ Tolak</button>
                              </div>
                            </div>
                          ) : (
                            /* --- RENDER MENU DEFAULT JIKA TIDAK ADA REQUEST LIBUR --- */
                            !o.status || o.status === 'Menunggu' ? (
                              <div className="flex items-center justify-end gap-2">
                                <button onClick={() => setEditModal({ isOpen: true, data: { ...o, edit_reason: o.edit_reason || '' } })} className="w-9 h-9 flex items-center justify-center bg-white border border-slate-200 hover:border-amber-500 hover:bg-amber-50 text-slate-400 hover:text-amber-600 rounded-lg transition-all shadow-sm" title="Revisi">✏️</button>
                                <button onClick={() => handleConfirmOrder(o)} disabled={!isWeeklyLocked} className={`px-4 py-2 font-bold text-xs rounded-lg transition-all shadow-sm ${!isWeeklyLocked ? 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed' : 'bg-white border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-600 text-slate-600'}`}>Proses ➡️</button>
                              </div>
                            ) : (
                              <div className="flex flex-col items-end gap-2">
                                <span className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-100 text-emerald-700 font-bold rounded-lg text-[10px] uppercase tracking-wider shadow-sm border border-emerald-200">✅ {o.status}</span>
                                <button onClick={() => handleUnlockOrder(o)} className="px-3 py-1.5 bg-rose-50 hover:bg-rose-500 border border-rose-200 text-rose-600 hover:text-white font-bold text-[10px] uppercase tracking-wider rounded-lg transition-all shadow-sm flex items-center gap-1" title="Buka Akses">🔓 Buka Akses</button>
                              </div>
                            )
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex justify-between items-center mt-8 pt-6 border-t border-slate-100">
              <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-30 text-slate-700 font-bold text-sm rounded-xl transition">← Sebelumnnya</button>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Halaman</span>
                <span className="w-8 h-8 flex items-center justify-center bg-orange-500 text-white rounded-lg font-black text-sm">{currentPage}</span>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">dari {totalPages}</span>
              </div>
              <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-30 text-slate-700 font-bold text-sm rounded-xl transition">Berikutnya →</button>
            </div>
          )}
        </div>
      )}
      
      {activeTab === 'bulanan' && (
        <div className="bg-white p-8 rounded-[2rem] text-center py-16 animate-fade-in shadow-sm border border-slate-100">
           <h3 className="text-2xl font-bold mb-4 text-slate-800">Export Arsip Keuangan</h3>
           <p className="text-slate-500 mb-6 font-medium text-sm">Laporan Excel akan menyimpan rincian "Porsi Masak" yang dibekukan saat hari H.</p>
           <button onClick={handleExportExcel} className="bg-emerald-500 hover:bg-emerald-600 text-white px-8 py-4 rounded-2xl font-black shadow-lg shadow-emerald-500/30 transition-all active:scale-95">⬇️ Download Rekap (.xlsx)</button>
        </div>
      )}

      {bulkEffModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white rounded-[2rem] w-full max-w-md overflow-hidden shadow-2xl border border-white/20 p-6">
            <h3 className="text-xl font-black text-slate-800 mb-2 flex items-center gap-2"><span>⚙️</span> Revisi Efisiensi Massal</h3>
            <div className="grid grid-cols-2 gap-4 mb-4 mt-6">
              <div><label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Mulai Tgl</label><input type="date" value={bulkEffModal.startDate} onChange={e => setBulkEffModal({...bulkEffModal, startDate: e.target.value})} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500" /></div>
              <div><label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Sampai Tgl</label><input type="date" value={bulkEffModal.endDate} onChange={e => setBulkEffModal({...bulkEffModal, endDate: e.target.value})} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500" /></div>
            </div>
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Persentase Efisiensi Baru</label>
            <div className="flex items-center gap-3 mb-8 bg-slate-50 px-4 py-3 border border-slate-200 rounded-xl focus-within:ring-2 focus-within:ring-indigo-500 transition">
                <input type="number" min="1" max="100" value={bulkEffModal.newEff} onChange={(e) => setBulkEffModal({...bulkEffModal, newEff: e.target.value})} className="w-full bg-transparent font-black text-3xl text-indigo-700 outline-none text-center" />
                <span className="text-xl font-black text-slate-400">%</span>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setBulkEffModal({ isOpen: false, startDate: '', endDate: '', newEff: 80 })} className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-sm rounded-xl transition">Batal</button>
              <button onClick={handleBulkUpdateEfisiensi} disabled={isSubmittingBulk} className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl shadow-md shadow-indigo-600/30 transition active:scale-95 flex items-center justify-center gap-2">
                {isSubmittingBulk ? 'Memproses...' : '🚀 Terapkan Massal'}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {editModal.isOpen && editModal.data && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white rounded-[2rem] w-full max-w-md overflow-hidden shadow-2xl border border-white/20">
            <div className="p-6 bg-amber-500 text-white">
              <h3 className="text-xl font-black uppercase tracking-widest flex justify-between items-center">✏️ Revisi Pesanan <button onClick={() => setEditModal({isOpen: false, data: null})} className="text-amber-200 hover:text-white transition">✕</button></h3>
              <p className="text-sm font-medium mt-1">Kelas: <span className="font-bold bg-white/20 px-2 py-0.5 rounded">{editModal.data.class_name}</span> | Tgl: {formatTanggalIndo(editModal.data.order_date)}</p>
            </div>
            <form onSubmit={handleUpdateOrderByPantry} className="p-8 space-y-5">
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Total Porsi (Siswa)</label>
                <input type="number" min="0" required value={editModal.data.total_netto} onChange={(e) => setEditModal({ ...editModal, data: { ...editModal.data, total_netto: parseInt(e.target.value) || 0 } })} className="w-full text-center text-4xl font-black px-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-4 focus:ring-amber-500/20 text-slate-800 transition" />
              </div>
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Catatan Khusus</label>
                <input type="text" value={editModal.data.special_request || ''} onChange={(e) => setEditModal({ ...editModal, data: { ...editModal.data, special_request: e.target.value } })} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-sm text-slate-700 outline-none focus:ring-2 focus:ring-amber-500 transition" />
              </div>
              <div className="bg-rose-50 p-4 rounded-xl border border-rose-100">
                <label className="block text-[10px] font-extrabold text-rose-500 uppercase tracking-widest mb-2">Alasan Revisi (Wajib)*</label>
                <textarea required rows="2" value={editModal.data.edit_reason || ''} onChange={(e) => setEditModal({ ...editModal, data: { ...editModal.data, edit_reason: e.target.value } })} placeholder="Contoh: Menu ditolak karena bahan habis..." className="w-full px-4 py-3 bg-white border border-rose-200 rounded-xl font-bold text-sm text-slate-700 outline-none focus:ring-2 focus:ring-rose-500 transition resize-none"></textarea>
                <p className="text-[9px] text-rose-500 font-bold mt-2 leading-tight">Wakasis akan melihat alasan ini di riwayat pesanan mereka.</p>
              </div>
              <div className="flex gap-3 pt-4 border-t border-slate-100 mt-6">
                <button type="button" onClick={() => setEditModal({isOpen: false, data: null})} className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-sm rounded-xl transition">Batal</button>
                <button type="submit" disabled={submittingEdit} className="flex-1 py-3 bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm rounded-xl shadow-md shadow-amber-500/30 transition active:scale-95">{submittingEdit ? "Menyimpan..." : "💾 Simpan Revisi"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PantryLayout>
  );
}