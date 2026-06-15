import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import LogistikLayout from '../components/LogistikLayout';

export default function LogistikDashboard() {
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // State Modal Tambah Pengadaan / Audit Stok
  const [actionModal, setActionModal] = useState({ isOpen: false, type: 'audit', data: null });
  const [inputQty, setInputQty] = useState('');

  useEffect(() => {
    fetchInventory();
  }, []);

  const fetchInventory = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('kitchen_inventory')
        .select('*')
        .order('name', { ascending: true });

      if (error) throw error;
      setInventory(data || []);
    } catch (error) {
      console.error("Gagal memuat inventaris logistik:", error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleExecuteAction = async (e) => {
    e.preventDefault();
    // Menggunakan parseFloat agar mendukung desimal (seperti 94.5 Kg beras)
    const qty = parseFloat(inputQty); 
    if (isNaN(qty) || qty < 0) return alert("Masukkan jumlah/stok yang valid!");

    setSubmitting(true);
    try {
      const item = actionModal.data;
      let updatePayload = {};

      if (actionModal.type === 'purchase') {
        // SKENARIO A: Tambah Stok Baru (Pengadaan)
        updatePayload = {
          total_received: (item.total_received || item.stock) + qty,
          stock: item.stock + qty
        };
      } else {
        // SKENARIO B: Kelola / Audit Stok Terakhir (Fisik)
        if (qty > (item.total_received || item.stock)) {
          if (!window.confirm("Peringatan! Jumlah stok terakhir yang Anda masukkan melebihi total riwayat pengadaan. Tetap lanjutkan?")) {
            setSubmitting(false);
            return;
          }
        }
        updatePayload = {
          stock: qty
        };
      }

      const { error } = await supabase
        .from('kitchen_inventory')
        .update(updatePayload)
        .eq('id', item.id);

      if (error) throw error;

      alert("Data logistik berhasil diperbarui!");
      setActionModal({ isOpen: false, type: 'audit', data: null });
      setInputQty('');
      fetchInventory();
    } catch (error) {
      alert("Gagal memperbarui data: " + error.message);
    } finally {
      setSubmitting(false);
    }
  };

  // --- KAKULASI ANALITIK RINGKASAN ATAS ---
  const totalJenisBarang = inventory.length;
  // Menghitung akumulasi penyusutan
  const totalBarangHilangRusak = inventory.reduce((sum, item) => {
    const totalMasuk = item.total_received || item.stock;
    const selisih = totalMasuk - item.stock;
    return sum + (selisih > 0 ? selisih : 0);
  }, 0);

  return (
    <LogistikLayout title="Manajemen & Audit Logistik Aset">
      <div className="space-y-8">
        
        {/* KARTU RINGKASAN METRIK (MINIMALIS STYLISH) */}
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
              {/* Pembulatan desimal maksimal 2 angka agar rapi di UI */}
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

        {/* TABEL DATA INDUK UTAMA */}
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 animate-fade-in">
          <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-xl font-bold text-slate-800 tracking-tight">Kalkulator Penyusutan Inventaris</h3>
              <p className="text-xs text-slate-500 font-medium mt-1">Selisih antara Total Masuk Pengadaan dengan Hasil Opname Fisik Akhir.</p>
            </div>
            <button onClick={fetchInventory} className="text-sm font-bold text-blue-600 hover:underline">↻ Sinkronisasi Data</button>
          </div>

          <div className="overflow-x-auto min-h-[300px]">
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
                ) : inventory.length === 0 ? (
                  <tr><td colSpan="5" className="text-center p-8 text-slate-400 font-medium text-sm">Belum ada item logistik terdaftar.</td></tr>
                ) : (
                  inventory.map((item) => {
                    // Kalkulasi selisih yang aman dari data kosong (fallback ke stock fisik jika total_received belum diatur)
                    const totalMasuk = item.total_received != null ? item.total_received : item.stock;
                    const terpakaiAtauHilang = totalMasuk - item.stock;
                    // Format desimal (misal 94.5 tidak menjadi panjang berantakan)
                    const displayHilang = Number(terpakaiAtauHilang.toFixed(2));
                    const hasLoss = displayHilang > 0;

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
                          <span className="px-3 py-1.5 bg-slate-100 border border-slate-200 text-slate-700 font-black rounded-xl text-sm inline-flex items-center gap-1 shadow-sm">
                            {item.stock} <span className="text-[10px] font-bold opacity-60 uppercase">{item.unit || ''}</span>
                          </span>
                        </td>
                        
                        <td className="p-4 text-center">
                          {hasLoss ? (
                            <span className="px-3 py-1.5 bg-rose-50 border border-rose-100 text-rose-600 font-black rounded-xl text-sm shadow-sm inline-block">
                              📉 {displayHilang}
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-slate-300">- Aman</span>
                          )}
                        </td>

                        <td className="p-4 text-right">
                          <div className="flex justify-end gap-2 opacity-100 lg:opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                            <button 
                              onClick={() => setActionModal({ isOpen: true, type: 'purchase', data: item })}
                              className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-600 border border-indigo-200 text-indigo-700 hover:text-white font-bold text-xs rounded-xl transition shadow-sm"
                              title="Catat kedatangan stok barang baru dari supplier"
                            >
                              ➕ Pasok Baru
                            </button>
                            <button 
                              onClick={() => setActionModal({ isOpen: true, type: 'audit', data: item })}
                              className="px-3 py-1.5 bg-slate-800 hover:bg-orange-500 text-white font-bold text-xs rounded-xl transition shadow-sm"
                              title="Update angka stok fisik riil di lapangan"
                            >
                              ⚙️ Opname Fisik
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>

      {/* --- MODAL DIALOG INTERAKTIF --- */}
      {actionModal.isOpen && actionModal.data && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white rounded-[2rem] w-full max-w-sm overflow-hidden shadow-2xl border border-white/20">
            <div className={`p-6 text-white flex justify-between items-start ${actionModal.type === 'purchase' ? 'bg-indigo-600' : 'bg-slate-900'}`}>
              <div>
                <h3 className="text-lg font-black uppercase tracking-widest">
                  {actionModal.type === 'purchase' ? '📦 Tambah Pasokan' : '⚙️ Audit Fisik'}
                </h3>
                <p className="text-xs font-medium opacity-90 mt-1">Item: <span className="font-bold bg-white/20 px-2 py-0.5 rounded">{actionModal.data.name}</span></p>
              </div>
              <button onClick={() => setActionModal({isOpen: false, type: 'audit', data: null})} className="w-8 h-8 flex justify-center items-center rounded-full hover:bg-white/20 transition">✕</button>
            </div>

            <form onSubmit={handleExecuteAction} className="p-8 space-y-5">
              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2 text-center">
                  {actionModal.type === 'purchase' ? `Jumlah Pengadaan Tambahan (${actionModal.data.unit || 'Unit'})` : `Stok Akhir Nyata Saat Ini (${actionModal.data.unit || 'Unit'})`}
                </label>
                <input 
                  type="number" 
                  step="any" // Mengizinkan input desimal (misal 5.5 kg)
                  min="0" required autoFocus
                  value={inputQty} onChange={(e) => setInputQty(e.target.value)}
                  placeholder="0"
                  className={`w-full text-center text-4xl font-black px-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-4 text-slate-800 transition ${actionModal.type === 'purchase' ? 'focus:ring-indigo-500/20' : 'focus:ring-slate-800/20'}`} 
                />
                
                {/* Petunjuk Pintar */}
                <div className={`mt-4 p-4 rounded-xl border ${actionModal.type === 'purchase' ? 'bg-indigo-50 border-indigo-100' : 'bg-slate-50 border-slate-200'}`}>
                  <p className={`text-[10px] font-bold text-center leading-relaxed ${actionModal.type === 'purchase' ? 'text-indigo-600' : 'text-slate-500'}`}>
                    {actionModal.type === 'purchase' 
                      ? "Mengisi form ini akan menaikkan angka Total Pengadaan sekaligus menambah Stok Saat Ini secara otomatis." 
                      : "Mengisi form ini akan menyesuaikan data fisik riil tanpa mengubah akumulasi riwayat pengadaan awal."}
                  </p>
                </div>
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