import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import LogistikLayout from '../components/LogistikLayout';
import LaporanPemakaian from '../components/LaporanPemakaian'; 

// Fungsi Pembantu
const toProperCase = (str) => {
  if (!str) return '';
  return str
    .toLowerCase()
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

export default function LogistikDashboard() {
  const [inventory, setInventory] = useState([]);
  const [activeLoans, setActiveLoans] = useState([]); // State untuk peminjaman aktif
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [actionModal, setActionModal] = useState({ isOpen: false, type: 'audit', data: null });
  const [lossModal, setLossModal] = useState({ isOpen: false, item: null, logs: [] });
  const [inputQty, setInputQty] = useState('');

  // State untuk Filter & Pagination
  const [searchPenyusutan, setSearchPenyusutan] = useState('');
  const [filterKategori, setFilterKategori] = useState('Semua');
  const [pagePenyusutan, setPagePenyusutan] = useState(1);
  const ITEMS_PER_PAGE = 5; 
  const [upcomingExtras, setUpcomingExtras] = useState([]);

  useEffect(() => {
    fetchInventory();
    fetchActiveLoans();
    fetchUpcomingExtras(); // Panggil fungsi baru
  }, []);

  const fetchUpcomingExtras = async () => {
    const today = new Date().toLocaleDateString('en-CA');
    try {
      const { data } = await supabase
        .from('daily_extras')
        .select('*')
        .gte('record_date', today)
        .order('record_date', { ascending: true });
      if (data) setUpcomingExtras(data);
    } catch (err) { console.error(err); }
  };

  const fetchInventory = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.from('kitchen_inventory').select('*').order('name', { ascending: true });
      if (error) throw error;
      setInventory(data || []);
    } catch (error) {
      console.error("Gagal memuat inventaris logistik:", error.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchActiveLoans = async () => {
    try {
      const { data, error } = await supabase
        .from('kitchen_transactions')
        .select('*')
        .eq('action', 'Pinjam')
        .eq('status', 'Dipinjam');
      if (error) throw error;
      setActiveLoans(data || []);
    } catch (err) {
      console.error("Gagal memuat data peminjaman aktif:", err.message);
    }
  };

  const openLossDetail = async (item) => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('kitchen_transactions')
        .select('*')
        .eq('item_id', item.id)
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      setLossModal({ isOpen: true, item, logs: data || [] });
    } catch (err) {
      alert("Gagal memuat detail riwayat: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleExecuteAction = async (e) => {
    e.preventDefault();
    const qty = parseFloat(inputQty); 
    if (isNaN(qty) || qty < 0) return alert("Masukkan jumlah/stok yang valid!");

    setSubmitting(true);
    try {
      const item = actionModal.data;
      let updatePayload = {};

      if (actionModal.type === 'purchase') {
        const newTotalReceived = (item.total_received || item.stock) + qty;
        const newStock = item.stock + qty;
        updatePayload = { total_received: newTotalReceived, stock: newStock };

        const { data: { user } } = await supabase.auth.getUser();
        let actorName = 'Admin Logistik';
        if (user) {
          const { data: profile } = await supabase.from('profiles').select('full_name').eq('id', user.id).single();
          if (profile?.full_name) actorName = profile.full_name;
        }

        await supabase.from('kitchen_transactions').insert([{
          item_id: item.id, item_name: item.name, action: 'Pasok', type: 'IN', qty: qty, actor_name: actorName, notes: `Penambahan stok / pengadaan baru`, status: 'Selesai'
        }]);
      } else {
        updatePayload = { stock: qty };
      }

      const { error } = await supabase.from('kitchen_inventory').update(updatePayload).eq('id', item.id);
      if (error) throw error;

      alert("Data logistik berhasil diperbarui!");
      setActionModal({ isOpen: false, type: 'audit', data: null });
      setInputQty('');
      fetchInventory();
      fetchActiveLoans();
    } catch (error) {
      alert("Gagal memperbarui data: " + error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const processedPenyusutan = useMemo(() => {
    return inventory
      .filter(item => {
        const matchSearch = (item.name || '').toLowerCase().includes(searchPenyusutan.toLowerCase());
        const matchCategory = filterKategori === 'Semua' || item.item_type === filterKategori;
        return matchSearch && matchCategory;
      })
      .sort((a, b) => (a.stock || 0) - (b.stock || 0));
  }, [inventory, searchPenyusutan, filterKategori]);
  const totalPagePenyusutan = Math.ceil(processedPenyusutan.length / ITEMS_PER_PAGE) || 1;
  const paginatedPenyusutan = processedPenyusutan.slice((pagePenyusutan - 1) * ITEMS_PER_PAGE, pagePenyusutan * ITEMS_PER_PAGE);

  // LOGIKA ALERT & METRIK
  const lowStockHabisPakai = processedPenyusutan.filter(item => 
    item.is_active && item.item_type === 'Habis Pakai' && item.stock <= 15
  );
  
  const damagedAssets = processedPenyusutan.filter(item => 
    item.is_active && item.item_type === 'Aset Peminjaman' && ( (item.total_received || item.stock) - item.stock ) > 0
  );

  const galonItem = inventory.find(i => (i.name || '').toLowerCase().includes('galon'));
  const totalJenisBarang = inventory.length;
  const totalBarangHilangRusak = inventory.reduce((sum, item) => {
    const totalMasuk = item.total_received || item.stock;
    const selisih = totalMasuk - item.stock;
    return sum + (selisih > 0 ? selisih : 0);
  }, 0);

  return (
    <LogistikLayout title="Manajemen & Audit Logistik Aset">
      <div className="space-y-8">
        
        {/* KARTU RINGKASAN METRIK */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-fade-in">
          <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center text-xl font-bold">📦</div>
            <div>
              <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Total Jenis Aset</p>
              <p className="text-2xl font-black text-slate-800">{totalJenisBarang} <span className="text-xs font-bold text-slate-400">Item</span></p>
            </div>
          </div>
          <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center text-xl font-bold">⚠️</div>
            <div>
              <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Akumulasi Penyusutan</p>
              <p className="text-2xl font-black text-rose-600">{Number(totalBarangHilangRusak.toFixed(2))} <span className="text-xs font-bold text-slate-400">Unit</span></p>
            </div>
          </div>
          <div className="bg-slate-900 p-6 rounded-[2rem] text-white shadow-md flex items-center gap-4 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-24 h-24 bg-white/5 rounded-full blur-xl"></div>
            <div className="w-12 h-12 rounded-2xl bg-white/10 text-white flex items-center justify-center text-xl font-bold">📋</div>
            <div>
              <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Status Validasi Fisik</p>
              <p className="text-base font-bold text-emerald-400">Sinkron Terkendali</p>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 h-full flex flex-col">
          <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-4 border-b border-slate-100 pb-3 flex items-center gap-2">
            <span>🤝</span> Agenda & Request Ekstra (Tamu, Rapat, Logistik)
          </h3>
          
          {upcomingExtras.length > 0 ? (
            <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2">
              {upcomingExtras.map((extra) => (
                <div key={extra.id} className="p-4 rounded-2xl border border-slate-100 bg-slate-50">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-[10px] font-black bg-indigo-600 text-white px-2 py-1 rounded-lg">📅 {extra.record_date}</span>
                    <span className="text-[10px] font-bold text-slate-500">Tamu: {extra.tamu} | Pekerja: {extra.pekerja_lepas}</span>
                  </div>
                  <p className="text-sm font-bold text-slate-700">{extra.snack_request}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-400 italic">Tidak ada agenda tamu/rapat mendatang.</p>
          )}
        </div>

        {/* ALERT BOX */}
        {(lowStockHabisPakai.length > 0 || damagedAssets.length > 0) && (
          <div className="bg-rose-50 border-l-4 border-rose-500 p-6 rounded-r-2xl shadow-sm space-y-6">
            <div className="flex items-start gap-4">
              <span className="text-3xl animate-bounce">🚨</span>
              <div>
                <h3 className="text-rose-800 font-black text-lg">Peringatan: Stok Menipis & Audit Aset!</h3>
                <p className="text-rose-600 text-sm font-medium">Item kritis yang membutuhkan tindakan:</p>
              </div>
            </div>

            {lowStockHabisPakai.length > 0 && (
              <div>
                <p className="text-[10px] font-extrabold text-rose-400 uppercase tracking-widest mb-2">Bahan Habis Pakai (Menipis):</p>
                <div className="flex flex-wrap gap-2">
                  {lowStockHabisPakai.map((item, idx) => (
                    <span key={idx} className="bg-white border border-rose-200 text-rose-700 text-xs font-bold px-3 py-1.5 rounded-lg shadow-sm">
                      {item.name} <span className="text-rose-400 ml-1 font-black">Sisa: {item.stock}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {damagedAssets.length > 0 && (
              <div>
                <p className="text-[10px] font-extrabold text-rose-400 uppercase tracking-widest mb-2">Aset Bermasalah (Penyusutan/Hilang):</p>
                <div className="flex flex-wrap gap-2">
                  {damagedAssets.map((item, idx) => (
                    <div key={idx} className="bg-white border border-rose-200 text-rose-700 text-xs font-bold pl-3 pr-1 py-1 rounded-lg shadow-sm flex items-center gap-2">
                      {item.name} <span className="text-rose-400 font-black">Susut: {(item.total_received || item.stock) - item.stock}</span>
                      <button onClick={() => openLossDetail(item)} className="p-1 hover:bg-rose-100 rounded text-base">👁️</button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {galonItem && (
          <div className="bg-cyan-50 border border-cyan-200 p-6 md:p-8 rounded-[2rem] shadow-sm flex flex-col md:flex-row items-center justify-between gap-6 animate-fade-in">
            <div className="flex items-center gap-5 w-full md:w-auto">
              <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center text-4xl shadow-sm border border-cyan-100">💧</div>
              <div>
                <h3 className="text-xl font-black text-cyan-900">{galonItem.name}</h3>
                <p className="text-sm font-bold text-cyan-700 mt-1">Stok Aktual Fisik: <span className="text-2xl font-black text-cyan-700 ml-1">{galonItem.stock}</span> <span className="uppercase text-xs opacity-80">{galonItem.unit}</span></p>
              </div>
            </div>
            <div className="flex gap-3 w-full md:w-auto">
              <button onClick={() => setActionModal({ isOpen: true, type: 'purchase', data: galonItem })} className="flex-1 md:flex-none px-6 py-3.5 bg-white border border-cyan-200 hover:bg-cyan-100 text-cyan-700 font-bold rounded-xl transition active:scale-95">➕ Pasok Galon</button>
              <button onClick={() => setActionModal({ isOpen: true, type: 'audit', data: galonItem })} className="flex-1 md:flex-none px-6 py-3.5 bg-cyan-600 hover:bg-cyan-700 text-white font-bold rounded-xl shadow-lg shadow-cyan-600/30 transition active:scale-95">⚙️ Opname Galon</button>
            </div>
          </div>
        )}

        {/* TABEL DATA INDUK UTAMA */}
          <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 animate-fade-in">
            <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-4">
               <div>
                 <h3 className="text-xl font-bold text-slate-800 tracking-tight">Kalkulator Penyusutan Inventaris</h3>
                 <p className="text-xs text-slate-500 font-medium mt-1">Selisih Total Masuk Pengadaan vs Hasil Opname Fisik.</p>
               </div>
               <button onClick={() => { fetchInventory(); fetchActiveLoans(); }} className="text-sm font-bold text-blue-600 hover:underline">↻ Sinkronisasi Data</button>
            </div>
            
            <div className="flex flex-col md:flex-row gap-4 mb-6 items-center justify-between">
              <div className="w-full md:w-1/2 relative">
                <span className="absolute left-4 top-3.5 text-slate-400">🔍</span>
                <input type="text" placeholder="Cari nama barang..." value={searchPenyusutan} onChange={(e) => { setSearchPenyusutan(e.target.value); setPagePenyusutan(1); }} className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm font-bold text-slate-700 focus:ring-2 focus:ring-blue-500 transition-all" />
              </div>
              <div className="w-full md:w-1/3">
                <select value={filterKategori} onChange={(e) => { setFilterKategori(e.target.value); setPagePenyusutan(1); }} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm font-bold text-slate-700 focus:ring-2 focus:ring-blue-500 transition-all">
                  <option value="Semua">Semua Kategori</option>
                  <option value="Habis Pakai">Bahan Habis Pakai</option>
                  <option value="Aset Peminjaman">Aset / Pinjaman</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto min-h-[350px]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr>
                    <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Nama Barang</th>
                    <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-center">Total Masuk<br/>(Pengadaan)</th>
                    <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-center">Stok Terakhir<br/>(Fisik Nyata)</th>
                    <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-center">Terpakai /<br/>Rusak / Hilang</th>
                    <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-right">Aksi Operasional</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan="5" className="text-center p-8 text-slate-400 font-medium text-sm">Menghitung matriks logistik...</td></tr>
                  ) : paginatedPenyusutan.length === 0 ? (
                    <tr><td colSpan="5" className="text-center p-8 text-slate-400 font-medium text-sm">Data tidak ditemukan.</td></tr>
                  ) : (
                    paginatedPenyusutan.map((item) => {
                      const totalMasuk = item.total_received != null ? item.total_received : item.stock;
                      const terpakaiAtauHilang = totalMasuk - item.stock;
                      const displayHilang = Number(terpakaiAtauHilang.toFixed(2));
                      const hasLoss = displayHilang > 0;
                      const itemLoans = activeLoans.filter(l => l.item_id === item.id);

                      return (
                        <tr key={item.id} className="hover:bg-slate-50/50 transition-colors border-b border-slate-50 last:border-0 group">
                          <td className="p-4">
                            <p className="font-bold text-slate-800 text-sm">{item.name || 'Tanpa Nama'}</p>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">{item.item_type || 'Umum'}</p>
                          </td>
                          <td className="p-4 text-center">
                            <span className="font-bold text-slate-600 text-base">{totalMasuk}</span>
                            <span className="text-xs text-slate-400 ml-1 font-medium">{item.unit || ''}</span>
                          </td>
                          <td className="p-4 text-center">
                            <span className={`px-3 py-1.5 border font-black rounded-xl text-sm inline-flex items-center gap-1 shadow-sm ${item.stock <= 15 ? 'bg-rose-50 text-rose-600 border-rose-200' : 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                              {item.stock} <span className="text-[10px] font-bold opacity-60 uppercase">{item.unit || ''}</span>
                            </span>

                            {itemLoans.length > 0 && (
                              <div className="mt-2 space-y-1 text-left bg-indigo-50/90 border border-indigo-100 p-2.5 rounded-xl shadow-sm">
                                <p className="text-[10px] font-extrabold text-indigo-700 uppercase tracking-wider flex items-center gap-1">
                                  <span>📤</span> Sedang Dipinjam:
                                </p>
                                {itemLoans.map(loan => (
                                  <div key={loan.id} className="text-[11px] font-bold text-slate-700 leading-tight">
                                    • <span className="text-rose-600 font-black">{parseFloat(loan.qty)} {item.unit}</span> oleh <span className="text-indigo-600">{loan.actor_name}</span> 
                                    <span className="text-slate-500 font-medium block text-[10px] mt-0.5">({loan.notes || 'Tanpa Keterangan'})</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="p-4 text-center">
                            {hasLoss ? (
                              <span className="px-3 py-1.5 bg-rose-50 border border-rose-100 text-rose-600 font-black rounded-xl text-sm shadow-sm inline-block">📉 {displayHilang}</span>
                            ) : (
                              <span className="text-xs font-bold text-slate-300">- Aman</span>
                            )}
                          </td>
                          <td className="p-4 text-right">
                            <div className="flex justify-end gap-2 opacity-100 lg:opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                              <button onClick={() => setActionModal({ isOpen: true, type: 'purchase', data: item })} className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-600 border border-indigo-200 text-indigo-700 hover:text-white font-bold text-xs rounded-xl transition shadow-sm">➕ Pasok Baru</button>
                              <button onClick={() => setActionModal({ isOpen: true, type: 'audit', data: item })} className="px-3 py-1.5 bg-slate-800 hover:bg-orange-500 text-white font-bold text-xs rounded-xl transition shadow-sm">⚙️ Opname Fisik</button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {totalPagePenyusutan > 1 && (
              <div className="flex justify-between items-center mt-6 pt-4 border-t border-slate-100 px-2">
                <span className="text-xs font-bold text-slate-400">Halaman {pagePenyusutan} dari {totalPagePenyusutan}</span>
                <div className="flex gap-2">
                  <button onClick={() => setPagePenyusutan(p => Math.max(1, p - 1))} disabled={pagePenyusutan === 1} className="px-4 py-2 bg-slate-50 border border-slate-200 text-slate-600 rounded-xl font-bold text-xs">◀ Prev</button>
                  <button onClick={() => setPagePenyusutan(p => Math.min(totalPagePenyusutan, p + 1))} disabled={pagePenyusutan === totalPagePenyusutan} className="px-4 py-2 bg-slate-50 border border-slate-200 text-slate-600 rounded-xl font-bold text-xs">Next ▶</button>
                </div>
              </div>
            )}
          </div>

          <LaporanPemakaian />
        </div>

        {/* --- MODAL DETAIL KERUSAKAN/KEHILANGAN --- */}
        {lossModal.isOpen && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-[2rem] w-full max-w-lg shadow-2xl p-8">
              <h3 className="text-xl font-black mb-4">Riwayat Kerusakan/Hilang: <span className="text-rose-600">{lossModal.item.name}</span></h3>
              <div className="max-h-60 overflow-y-auto space-y-3">
                {lossModal.logs.filter(l => l.action === 'Pinjam' && l.status === 'Selesai' && l.returned_qty < l.qty).map(log => (
                  <div key={log.id} className="p-3 bg-slate-50 rounded-xl text-xs font-bold text-slate-600">
                    <p>🗓️ {new Date(log.created_at).toLocaleDateString()} | Peminjam: {log.actor_name}</p>
                    <p>❗ Selisih: {log.qty - log.returned_qty} {log.unit || 'Unit'} | Catatan: {log.notes}</p>
                  </div>
                ))}
              </div>
              <button onClick={() => setLossModal({isOpen: false, item: null, logs: []})} className="w-full mt-6 py-3 bg-slate-800 text-white rounded-xl font-bold">Tutup</button>
            </div>
          </div>
        )}

        {/* --- MODAL AKSI (PASOK / OPNAME) --- */}
        {actionModal.isOpen && actionModal.data && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
            <div className="bg-white rounded-[2rem] w-full max-w-sm overflow-hidden shadow-2xl border border-white/20">
              <div className={`p-6 text-white flex justify-between items-start ${actionModal.type === 'purchase' ? 'bg-indigo-600' : 'bg-slate-900'}`}>
                <div>
                  <h3 className="text-lg font-black uppercase tracking-widest">{actionModal.type === 'purchase' ? '📦 Tambah Pasokan' : '⚙️ Audit Fisik'}</h3>
                  <p className="text-xs font-medium opacity-90 mt-1">Item: <span className="font-bold bg-white/20 px-2 py-0.5 rounded">{actionModal.data.name}</span></p>
                </div>
                <button onClick={() => setActionModal({isOpen: false, type: 'audit', data: null})} className="w-8 h-8 flex justify-center items-center rounded-full hover:bg-white/20 transition">✕</button>
              </div>
              <form onSubmit={handleExecuteAction} className="p-8 space-y-5">
                <div>
                  <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2 text-center">
                    {actionModal.type === 'purchase' ? `Jumlah Pengadaan (${actionModal.data.unit || 'Unit'})` : `Stok Akhir Nyata (${actionModal.data.unit || 'Unit'})`}
                  </label>
                  <input type="number" step="any" min="0" required autoFocus value={inputQty} onChange={(e) => setInputQty(e.target.value)} placeholder="0" className={`w-full text-center text-4xl font-black px-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-4 text-slate-800 transition ${actionModal.type === 'purchase' ? 'focus:ring-indigo-500/20' : 'focus:ring-slate-800/20'}`} />
                </div>
                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setActionModal({ isOpen: false, type: 'audit', data: null })} className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-sm rounded-xl transition">Batal</button>
                  <button type="submit" disabled={submitting} className={`flex-1 py-3 text-white font-bold text-sm rounded-xl shadow-md transition active:scale-95 disabled:opacity-50 ${actionModal.type === 'purchase' ? 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-500/30' : 'bg-slate-900 hover:bg-orange-500 hover:shadow-orange-500/30'}`}>
                    {submitting ? "Menyimpan..." : "💾 Simpan Log"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </LogistikLayout>
    );
  }