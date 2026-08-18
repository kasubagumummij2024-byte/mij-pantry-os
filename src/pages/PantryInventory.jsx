import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import PantryLayout from '../components/PantryLayout';

// Letakkan ini tepat di bawah import, di atas fungsi utama
const toProperCase = (str) => {
  if (!str) return '';
  return str
    .toLowerCase()
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

export default function PramubaktiDashboard() {
  // ... sisa kode Kawan ...
  const [activeTab, setActiveTab] = useState('stok'); // Tab Navigasi
  const [items, setItems] = useState([]);
  const [loans, setLoans] = useState([]); // Data Peminjaman Aktif
  const [pramubaktiList, setPramubaktiList] = useState([]);
  const [loading, setLoading] = useState(true);

  // --- PERBAIKAN: Tambah state 'stock' untuk Item Baru ---
  const [newItem, setNewItem] = useState({ name: '', unit: '', item_type: 'Habis Pakai', stock: '' });

  // Filter & Pagination (Tab Stok)
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;

  // --- PERBAIKAN: Tambah state 'stock' untuk Edit Modal ---
  const [modal, setModal] = useState({ isOpen: false, item: null, action: '', qty: '', actor: '' });
  const [editModal, setEditModal] = useState({ isOpen: false, id: null, name: '', unit: '', item_type: '', stock: '' });
  
  // State Modal Pengembalian
  const [returnModal, setReturnModal] = useState({ isOpen: false, loanId: null, item: null, expectedQty: 0, returnedQty: '', notes: '' });

  // Tambahkan state ini di bawah state loading
  const [userRole, setUserRole] = useState('');

  useEffect(() => {
    fetchData();
    fetchLoans();
    fetchPramubakti();
    checkUserRole(); // 🌟 Panggil fungsi baru ini
  }, []);

  // 🌟 FUNGSI BARU: Ambil Role
  const checkUserRole = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data } = await supabase.from('profiles').select('role').eq('id', user.id).single();
      setUserRole(data?.role || '');
    }
  };

  const fetchData = async () => {
    setLoading(true);
    const { data } = await supabase.from('kitchen_inventory').select('*').order('name', { ascending: true });
    setItems(data || []);
    setLoading(false);
  };

  const fetchLoans = async () => {
    const { data } = await supabase.from('kitchen_transactions').select('*').eq('action', 'Pinjam').eq('status', 'Dipinjam').order('created_at', { ascending: false });
    setLoans(data || []);
  };

  const fetchPramubakti = async () => {
    const { data } = await supabase.from('profiles').select('*').ilike('role', '%pramubakti%'); 
    if (data) setPramubaktiList([...new Set(data.map(p => p.nama || p.name || p.full_name || p.email).filter(Boolean))]);
  };

  const handleAddItem = async (e) => {
    e.preventDefault();
    if(!newItem.name) return alert("Silakan isi Nama Barang!");
    if(!newItem.unit) return alert("Silakan isi Satuan Ukur!");

    // Panggil fungsi toProperCase di sini
    const cleanedName = toProperCase(newItem.name); 

    const nameLower = cleanedName.toLowerCase();
    if ((nameLower.includes('galon') || nameLower.includes('air mineral')) && userRole !== 'logistik' && userRole !== 'admin') {
      return alert("⚠️ Akses Ditolak!\n\nHanya role LOGISTIK yang berhak menambah master data Galon.");
    }

    try {
      const initialStock = parseFloat(newItem.stock) || 0; 

      const { error } = await supabase.from('kitchen_inventory').insert([{ 
        name: cleanedName, // <--- Gunakan variabel yang sudah diformat
        unit: newItem.unit, 
        item_type: newItem.item_type, 
        stock: initialStock,
        is_active: true 
      }]);
      
      if (error) throw error;
      alert("✅ Berhasil! Item baru telah ditambahkan.");
      setNewItem({ name: '', unit: '', item_type: 'Habis Pakai', stock: '' });
      fetchData();
    } catch(err) {
      alert("⛔ Gagal menambah barang: " + err.message);
    }
  };

  const handleDeactivate = async (id, name) => {
    if (!window.confirm(`Nonaktifkan barang "${name}"?`)) return;
    try {
      await supabase.from('kitchen_inventory').update({ is_active: false }).eq('id', id);
      alert("✅ Barang berhasil disembunyikan!");
      fetchData();
    } catch(err) {
      alert("⛔ Gagal menonaktifkan: " + err.message);
    }
  };

  const handleUpdateItem = async (e) => {
    e.preventDefault();

    // Panggil fungsi toProperCase di sini
    const cleanedName = toProperCase(editModal.name); 

    const editNameLower = cleanedName.toLowerCase();
    if ((editNameLower.includes('galon') || editNameLower.includes('air mineral')) && userRole !== 'logistik' && userRole !== 'admin') {
      return alert("⚠️ Akses Ditolak!\n\nHanya role LOGISTIK yang berhak mengedit data Galon.");
    }

    try {
      const updatedStock = parseFloat(editModal.stock) || 0;

      await supabase.from('kitchen_inventory').update({ 
        name: cleanedName, // <--- Gunakan variabel yang sudah diformat
        unit: editModal.unit, 
        item_type: editModal.item_type,
        stock: updatedStock
      }).eq('id', editModal.id);

      alert("✅ Data barang berhasil diupdate!");
      setEditModal({ isOpen: false, id: null, name: '', unit: '', item_type: '', stock: '' });
      fetchData();
    } catch(err) {
      alert("⛔ Gagal update barang: " + err.message);
    }
  };

  const openModal = (item, action) => {
    setModal({ isOpen: true, item, action, qty: '', actor: '' });
  };

  const submitTransaction = async (e) => {
    e.preventDefault();
    const parsedQty = parseFloat(modal.qty);
    if (!parsedQty || parsedQty <= 0) return alert("Jumlah tidak valid!");
    
    try {
      // 🌟 1. TARIK DATA USER YANG SEDANG LOGIN (Kecuali jika Pinjam)
      let finalActorName = 'Dapur Pusat';
      
      if (modal.action === 'Pinjam' && modal.actor) {
        // Jika aksi Pinjam, gunakan nama Pramubakti dari form input
        finalActorName = modal.actor;
      } else {
        // Jika Terima / Pakai, tarik nama asli user yang login
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const { data: profile } = await supabase.from('profiles').select('full_name, name, nama').eq('id', user.id).single();
          // Cari nama dari kolom yang tersedia di tabel profiles Kawan
          if (profile) finalActorName = profile.full_name || profile.name || profile.nama || 'Dapur Pusat';
        }
      }

      let newStock = parseFloat(modal.item.stock || 0);
      newStock = (modal.action === 'Pakai' || modal.action === 'Pinjam') ? newStock - parsedQty : newStock + parsedQty;

      const { error: invErr } = await supabase.from('kitchen_inventory').update({ stock: newStock }).eq('id', modal.item.id);
      if (invErr) throw invErr;

      // 🌟 2. MASUKKAN finalActorName KE DALAM DATABASE TRANSAKSI
      const { error: trxErr } = await supabase.from('kitchen_transactions').insert([{
        item_id: modal.item.id, 
        item_name: modal.item.name || 'Tanpa Nama', 
        action: modal.action, 
        qty: parsedQty, 
        actor_name: finalActorName, // <--- SUDAH DINAMIS DI SINI
        status: modal.action === 'Pinjam' ? 'Dipinjam' : 'Selesai'
      }]);
      if (trxErr) throw trxErr;

      alert(`✅ Berhasil mencatat ${modal.action} barang!`);
      setModal({ isOpen: false, item: null, action: '', qty: '', actor: '' });
      fetchData(); fetchLoans();
    } catch(err) {
      alert("⛔ Gagal melakukan transaksi: " + err.message);
    }
  };

  const submitReturn = async (e) => {
    e.preventDefault();
    const retQty = parseFloat(returnModal.returnedQty);
    if (retQty < 0) return alert("Jumlah tidak boleh minus!");

    try {
      let newStock = parseFloat(returnModal.item.stock || 0) + retQty;
      await supabase.from('kitchen_inventory').update({ stock: newStock }).eq('id', returnModal.item.id);

      await supabase.from('kitchen_transactions').update({
        status: 'Selesai',
        returned_qty: retQty,
        notes: returnModal.notes || (retQty < returnModal.expectedQty ? `Kurang/Rusak ${returnModal.expectedQty - retQty}` : 'Lengkap')
      }).eq('id', returnModal.loanId);

      alert("✅ Pengembalian berhasil dicatat!");
      setReturnModal({ isOpen: false, loanId: null, item: null, expectedQty: 0, returnedQty: '', notes: '' });
      fetchData(); fetchLoans();
    } catch(err) {
      alert("⛔ Gagal mencatat pengembalian: " + err.message);
    }
  };

  const filteredItems = items.filter(i => i.is_active !== false && (searchQuery ? (i.name || '').toLowerCase().includes(searchQuery.toLowerCase()) : true) && (filterType ? i.item_type === filterType : true));
  const totalPages = Math.ceil(filteredItems.length / itemsPerPage) || 1;
  const currentData = filteredItems.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <PantryLayout title="Sistem Mutasi Inventaris Dapur">
      <datalist id="satuan-list">
        <option value="Kg"/><option value="Liter"/><option value="Pcs"/><option value="Bungkus"/><option value="Dus"/><option value="Ikat"/><option value="Galon"/>
      </datalist>

      {/* TAB NAVIGASI */}
      <div className="flex gap-4 mb-8 border-b border-slate-200 pb-4">
        <button onClick={() => setActiveTab('stok')} className={`px-6 py-3 rounded-xl font-bold text-sm transition ${activeTab === 'stok' ? 'bg-slate-800 text-white shadow-lg' : 'bg-white text-slate-500 hover:bg-slate-100'}`}>📦 Manajemen Stok</button>
        <button onClick={() => setActiveTab('pinjaman')} className={`px-6 py-3 rounded-xl font-bold text-sm transition flex items-center gap-2 ${activeTab === 'pinjaman' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-white text-slate-500 hover:bg-slate-100'}`}>
          📝 Daftar Peminjaman Aktif
          {loans.length > 0 && <span className="bg-rose-500 text-white text-[10px] px-2 py-0.5 rounded-full">{loans.length}</span>}
        </button>
      </div>

      {activeTab === 'stok' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-fade-in">
          <div className="lg:col-span-1">
            <div className="bg-orange-50 p-8 rounded-[2rem] border border-orange-100 sticky top-8">
              <h3 className="text-xl font-bold text-orange-800 mb-6 flex items-center gap-2"><span>➕</span> Item Baru</h3>
              <form onSubmit={handleAddItem} className="space-y-4">
                <div><label className="block text-[10px] font-extrabold text-orange-500 uppercase tracking-widest mb-1.5">Kategori</label><select value={newItem.item_type} onChange={e => setNewItem({...newItem, item_type: e.target.value})} className="w-full px-4 py-3 border-none outline-none focus:ring-2 focus:ring-orange-400 rounded-xl font-bold text-slate-700 text-sm"><option value="Habis Pakai">Bahan Habis Pakai</option><option value="Aset Peminjaman">Aset / Alat</option></select></div>
                <div><label className="block text-[10px] font-extrabold text-orange-500 uppercase tracking-widest mb-1.5">Nama Barang</label><input type="text" required placeholder="Cth: Beras Pandan Wangi" value={newItem.name} onChange={e => setNewItem({...newItem, name: e.target.value})} className="w-full px-4 py-3 border-none outline-none focus:ring-2 focus:ring-orange-400 rounded-xl font-bold text-slate-700 text-sm" /></div>
                <div><label className="block text-[10px] font-extrabold text-orange-500 uppercase tracking-widest mb-1.5">Satuan</label><input type="text" required list="satuan-list" placeholder="Pilih atau ketik satuan..." value={newItem.unit} onChange={e => setNewItem({...newItem, unit: e.target.value})} className="w-full px-4 py-3 border-none outline-none focus:ring-2 focus:ring-orange-400 rounded-xl font-bold text-slate-700 text-sm" /></div>
                
                {/* --- TAMBAHAN: STOK AWAL --- */}
                <div>
                  <label className="block text-[10px] font-extrabold text-orange-500 uppercase tracking-widest mb-1.5">Stok Awal (Opsional)</label>
                  <input type="number" step="any" min="0" placeholder="0" value={newItem.stock} onChange={e => setNewItem({...newItem, stock: e.target.value})} className="w-full px-4 py-3 border-none outline-none focus:ring-2 focus:ring-orange-400 rounded-xl font-bold text-slate-700 text-sm" />
                </div>
                {/* --------------------------- */}

                <button type="submit" className="w-full py-4 mt-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-bold shadow-lg shadow-orange-500/30 transition active:scale-95">Simpan Item Baru</button>
              </form>
            </div>
          </div>

          <div className="lg:col-span-2 bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
            <div className="flex gap-4 mb-6"><input type="text" placeholder="Cari nama barang..." value={searchQuery} onChange={(e) => {setSearchQuery(e.target.value); setCurrentPage(1);}} className="flex-1 px-4 py-2 border border-slate-200 rounded-lg text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-blue-500" /><select value={filterType} onChange={(e) => {setFilterType(e.target.value); setCurrentPage(1);}} className="flex-1 px-4 py-2 border border-slate-200 rounded-lg text-sm font-bold text-slate-600 outline-none focus:ring-2 focus:ring-blue-500"><option value="">Semua Kategori</option><option value="Habis Pakai">Bahan Habis Pakai</option><option value="Aset Peminjaman">Aset / Alat</option></select></div>
            
            <div className="space-y-4 min-h-[400px]">
              {loading ? <p className="text-center p-8 text-slate-400 font-medium">Memuat stok...</p> : currentData.length === 0 ? <p className="text-center p-8 text-slate-400 font-medium">Barang tidak ditemukan.</p> : currentData.map(item => (
                <div key={item.id} className="flex flex-col lg:flex-row justify-between items-center bg-white border border-slate-200 p-4 rounded-2xl hover:border-orange-300 transition-all gap-4">
                  <div className="flex items-center gap-4 w-full lg:w-auto">
                    <div className="min-w-[48px] h-12 bg-slate-50 rounded-xl flex items-center justify-center text-2xl border border-slate-100">{item.item_type === 'Habis Pakai' ? '📦' : '🍽️'}</div>
                    <div>
                      <p className="font-bold text-slate-800 text-lg leading-tight">{item.name || <span className="text-rose-500 italic text-sm">⚠ Belum Ada Nama</span>}</p>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-widest ${item.item_type === 'Habis Pakai' ? 'bg-amber-100 text-amber-700' : 'bg-indigo-100 text-indigo-700'}`}>{item.item_type}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 w-full lg:w-auto justify-between lg:justify-end">
                    <div className="text-center min-w-[80px]">
                      <p className={`text-3xl font-black ${item.stock <= 0 ? 'text-rose-500' : 'text-slate-800'}`}>{parseFloat(item.stock)}</p>
                      <p className="text-xs font-bold text-slate-400 uppercase">{item.unit}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {item.item_type === 'Habis Pakai' ? (
                        <><button onClick={() => openModal(item, 'Pakai')} className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-xs rounded-lg border border-rose-200 transition">− Pakai</button><button onClick={() => openModal(item, 'Terima')} className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 font-bold text-xs rounded-lg border border-emerald-200 transition">+ Terima</button></>
                      ) : (
                        <button onClick={() => openModal(item, 'Pinjam')} className="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 font-bold text-xs rounded-lg border border-indigo-200 transition">📤 Pinjamkan</button>
                      )}
                      <div className="w-px h-8 bg-slate-200 mx-1"></div>
                      
                      {/* UPDATE TOMBOL EDIT: Mengirim data stok ke Modal */}
                      <button onClick={() => setEditModal({isOpen: true, ...item, unit: item.unit || '', stock: item.stock || 0})} className="w-9 h-9 flex items-center justify-center bg-white border border-slate-200 text-slate-500 hover:bg-blue-50 hover:text-blue-600 rounded-lg transition">✏️</button>
                      
                      <button onClick={() => handleDeactivate(item.id, item.name)} className="w-9 h-9 flex items-center justify-center bg-white border border-slate-200 text-slate-400 hover:bg-slate-100 hover:text-slate-600 rounded-lg transition">🚫</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            
            {totalPages > 1 && (
              <div className="flex justify-between items-center mt-6 pt-4 border-t border-slate-100"><button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage===1} className="px-4 py-2 bg-slate-50 hover:bg-slate-100 text-xs font-bold rounded-lg disabled:opacity-50">← Prev</button><span className="text-xs font-bold text-slate-400">Hal {currentPage} / {totalPages}</span><button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage===totalPages} className="px-4 py-2 bg-slate-50 hover:bg-slate-100 text-xs font-bold rounded-lg disabled:opacity-50">Next →</button></div>
            )}
          </div>
        </div>
      )}

      {/* TAB BUKU PEMINJAMAN */}
      {activeTab === 'pinjaman' && (
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 animate-fade-in min-h-[500px]">
          <h3 className="text-xl font-bold text-slate-800 mb-6">Daftar Aset yang Sedang Dipinjam</h3>
          {loans.length === 0 ? (
            <div className="text-center p-12 text-slate-400"><span className="text-6xl mb-4 block animate-bounce">☕</span><p className="font-bold">Semua aset aman. Tidak ada yang sedang dipinjam.</p></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead><tr><th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b border-slate-100">Tanggal & Waktu</th><th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b border-slate-100">Nama Peminjam</th><th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b border-slate-100">Barang Pinjaman</th><th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b border-slate-100 text-center">Jumlah</th><th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase border-b border-slate-100 text-right">Aksi</th></tr></thead>
                <tbody>
                  {loans.map(loan => (
                    <tr key={loan.id} className="hover:bg-slate-50 transition">
                      <td className="p-4 text-xs font-bold text-slate-500">{new Date(loan.created_at).toLocaleString('id-ID')}</td>
                      <td className="p-4 font-bold text-indigo-700">{loan.actor_name}</td>
                      <td className="p-4 font-bold text-slate-800">{loan.item_name}</td>
                      <td className="p-4 font-black text-center text-rose-500 text-lg">{parseFloat(loan.qty)}</td>
                      <td className="p-4 text-right">
                        <button onClick={() => setReturnModal({ isOpen: true, loanId: loan.id, item: items.find(i => i.id === loan.item_id), expectedQty: parseFloat(loan.qty), returnedQty: parseFloat(loan.qty), notes: '' })} className="px-4 py-2 bg-teal-500 hover:bg-teal-600 text-white font-bold text-xs rounded-xl shadow-md shadow-teal-500/30 transition active:scale-95">Terima Pengembalian</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MODAL TRANSAKSI (PAKAI/TERIMA/PINJAM) */}
      {modal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white rounded-[2rem] w-full max-w-sm overflow-hidden shadow-2xl border border-white/20">
            <div className={`p-6 text-white ${modal.action === 'Pakai' ? 'bg-rose-500' : modal.action === 'Terima' ? 'bg-emerald-500' : 'bg-indigo-500'}`}><h3 className="text-xl font-black uppercase tracking-widest">{modal.action} Barang</h3><p className="text-sm font-medium opacity-90">{modal.item.name}</p></div>
            <form onSubmit={submitTransaction} className="p-8 space-y-5">
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Jumlah {modal.action} ({modal.item.unit})</label>
                <input type="number" step="any" min="0.01" required value={modal.qty} onChange={e => setModal({...modal, qty: e.target.value})} placeholder="Cth: 1.5 atau 0.25" className="w-full text-center text-4xl font-black px-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-4 focus:ring-blue-500/20 text-slate-800 transition placeholder:text-base placeholder:font-medium placeholder:text-slate-400" />
              </div>
              {modal.action === 'Pinjam' && (
                <div>
                  <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Peminjam (Pramubakti)</label>
                  <input type="text" required list="staff-list" value={modal.actor} onChange={e => setModal({...modal, actor: e.target.value})} placeholder="Pilih atau ketik nama..." className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-slate-700 text-sm" />
                  <datalist id="staff-list">{pramubaktiList.map((nama, i) => <option key={i} value={nama} />)}</datalist>
                </div>
              )}
              <div className="flex gap-3 pt-4 border-t border-slate-100">
                <button type="button" onClick={() => setModal({isOpen: false, item: null, action: '', qty: '', actor: ''})} className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-500 font-bold text-sm rounded-xl transition">Batal</button>
                <button type="submit" className={`flex-1 py-3 text-white font-bold text-sm rounded-xl shadow-md transition ${modal.action === 'Pakai' ? 'bg-rose-500 hover:bg-rose-600' : modal.action === 'Terima' ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-indigo-500 hover:bg-indigo-600'}`}>Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PENGEMBALIAN & CATATAN SELISIH */}
      {returnModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white rounded-[2rem] w-full max-w-md overflow-hidden shadow-2xl border border-white/20">
            <div className="p-6 bg-teal-500 text-white"><h3 className="text-xl font-black uppercase tracking-widest">Terima Pengembalian</h3><p className="text-sm font-medium opacity-90">Target Kembali: {returnModal.expectedQty} {returnModal.item?.unit}</p></div>
            <form onSubmit={submitReturn} className="p-8 space-y-5">
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Fisik yang Dikembalikan</label>
                <input type="number" step="any" min="0" max={returnModal.expectedQty} required value={returnModal.returnedQty} onChange={e => setReturnModal({...returnModal, returnedQty: e.target.value})} className="w-full text-center text-4xl font-black p-4 bg-teal-50 border border-teal-100 outline-none focus:ring-4 focus:ring-teal-500/20 text-teal-700 rounded-2xl transition" />
                {parseFloat(returnModal.returnedQty) < returnModal.expectedQty && <p className="text-xs text-rose-500 font-bold mt-2 text-center">⚠ Selisih kurang {returnModal.expectedQty - parseFloat(returnModal.returnedQty)} {returnModal.item?.unit}!</p>}
              </div>
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Catatan Kerusakan (Opsional)</label>
                <input type="text" value={returnModal.notes} onChange={e => setReturnModal({...returnModal, notes: e.target.value})} placeholder="Contoh: Pecah 1 gelas" className="w-full p-4 bg-slate-50 border border-slate-200 outline-none focus:ring-2 focus:ring-teal-500 rounded-xl font-medium text-sm text-slate-600 transition" />
              </div>
              <div className="flex gap-3 pt-4 border-t border-slate-100">
                <button type="button" onClick={() => setReturnModal({isOpen: false, loanId: null, item: null, expectedQty: 0, returnedQty: '', notes: ''})} className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-500 font-bold text-sm rounded-xl transition">Batal</button>
                <button type="submit" className="flex-1 py-3 bg-teal-500 hover:bg-teal-600 text-white font-bold text-sm rounded-xl shadow-md shadow-teal-500/30 transition">Simpan Pengembalian</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDIT BARANG */}
      {editModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white rounded-[2rem] w-full max-w-sm overflow-hidden shadow-2xl">
            <div className="p-6 bg-slate-800 text-white"><h3 className="text-xl font-black uppercase tracking-widest">✏️ Edit Barang</h3></div>
            <form onSubmit={handleUpdateItem} className="p-8 space-y-4">
              <div><label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Nama Barang</label><input type="text" required value={editModal.name} onChange={e=>setEditModal({...editModal, name: e.target.value})} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 font-bold text-slate-700" /></div>
              <div><label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Kategori Barang</label><select value={editModal.item_type} onChange={e=>setEditModal({...editModal, item_type: e.target.value})} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 font-bold text-slate-700"><option value="Habis Pakai">Bahan Habis Pakai</option><option value="Aset Peminjaman">Aset / Alat</option></select></div>
              <div><label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Satuan Ukur</label><input type="text" required list="satuan-list" value={editModal.unit} onChange={e=>setEditModal({...editModal, unit: e.target.value})} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 font-bold text-slate-700" /></div>
              
              {/* --- TAMBAHAN: KOREKSI STOK --- */}
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Koreksi Stok Fisik</label>
                <input type="number" step="any" min="0" required value={editModal.stock} onChange={e=>setEditModal({...editModal, stock: e.target.value})} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 font-bold text-slate-700" />
              </div>
              {/* ----------------------------- */}

              <div className="flex gap-3 pt-6 mt-2 border-t border-slate-100">
                <button type="button" onClick={() => setEditModal({isOpen: false, id: null, name: '', unit: '', item_type: '', stock: ''})} className="flex-1 py-3 text-slate-500 bg-slate-100 hover:bg-slate-200 rounded-xl font-bold text-sm transition">Batal</button>
                <button type="submit" className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-sm shadow-md transition">Update</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PantryLayout>
  );
}