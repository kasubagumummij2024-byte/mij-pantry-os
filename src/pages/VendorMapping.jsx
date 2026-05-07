import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import AdminLayout from '../components/AdminLayout';

export default function VendorMapping() {
  const [mappings, setMappings] = useState([]);
  const [vendors, setVendors] = useState([]); // Untuk daftar pilihan di form
  const [loading, setLoading] = useState(true);
  
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newData, setNewData] = useState({ target_type: 'satdik', target_value: '', vendor_id: '' });

  useEffect(() => {
    fetchData();
  }, []); 

  const fetchData = async () => {
    setLoading(true);
    
    // 1. Ambil data vendor (untuk dropdown pilihan)
    const { data: vendorData } = await supabase.from('vendors').select('id, brand, name');
    if (vendorData) setVendors(vendorData);

    // 2. Ambil data mapping sekaligus 'join' dengan tabel vendor untuk mengambil nama brand-nya
    const { data: mappingData, error } = await supabase
      .from('vendor_mapping')
      .select(`
        *,
        vendors ( brand )
      `)
      .order('created_at', { ascending: false });

    if (error) {
      alert("Gagal mengambil data mapping: " + error.message);
    } else {
      setMappings(mappingData);
    }
    
    setLoading(false);
  };

  const handleAddMapping = async (e) => {
    e.preventDefault();
    const { error } = await supabase.from('vendor_mapping').insert([newData]);
    
    if (error) alert("Gagal menyimpan: " + error.message);
    else {
      setIsAddModalOpen(false);
      setNewData({ target_type: 'satdik', target_value: '', vendor_id: '' }); 
      fetchData(); 
    }
  };

  const handleDelete = async (id) => {
    const isConfirm = window.confirm("Apakah Anda yakin ingin menghapus aturan routing ini?");
    if (!isConfirm) return;

    const { error } = await supabase.from('vendor_mapping').delete().eq('id', id);
    if (error) alert("Gagal menghapus: " + error.message);
    else fetchData();
  };

  // Fungsi untuk mempercantik tampilan label Tipe Target
  const getTargetBadge = (type) => {
    if (type === 'satdik') return <span className="bg-blue-50 text-blue-600 px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider">Unit (Satdik)</span>;
    if (type === 'class') return <span className="bg-purple-50 text-purple-600 px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider">Kelas Spesifik</span>;
    if (type === 'pegawai') return <span className="bg-emerald-50 text-emerald-600 px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider">Grup Pegawai</span>;
    return type;
  };

  return (
    <AdminLayout title="Mapping & Routing Vendor">
      <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60">
        
        {/* Header Aksi */}
        <div className="flex flex-col md:flex-row justify-between items-center mb-8 gap-4">
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 w-full md:w-auto">
             <p className="text-sm text-slate-600 font-medium">
               Atur distribusi katering ke masing-masing vendor di sini. <br/>
               <span className="text-xs text-slate-400">Aturan yang lebih spesifik (Kelas) akan mengalahkan aturan umum (Satdik).</span>
             </p>
          </div>

          <button 
            onClick={() => setIsAddModalOpen(true)}
            className="w-full md:w-auto bg-slate-800 text-white px-6 py-3 rounded-xl hover:bg-slate-700 transition font-bold text-sm shadow-sm"
          >
            + Buat Aturan Routing
          </button>
        </div>

        {/* Tabel Frameless */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Kategori Target</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Nama Target</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Dikerjakan Oleh (Vendor)</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="4" className="text-center p-8 text-slate-400 font-medium text-sm">Memuat aturan routing...</td></tr>
              ) : mappings.length === 0 ? (
                <tr><td colSpan="4" className="text-center p-8 text-slate-400 font-medium text-sm">Belum ada aturan routing katering.</td></tr>
              ) : (
                mappings.map((map) => (
                  <tr key={map.id} className="group hover:bg-slate-50/50 transition-colors">
                    <td className="p-4 border-b border-slate-50 group-last:border-0">
                      {getTargetBadge(map.target_type)}
                    </td>
                    <td className="p-4 text-sm font-bold text-slate-700 border-b border-slate-50 group-last:border-0 uppercase">
                      {map.target_value}
                    </td>
                    <td className="p-4 border-b border-slate-50 group-last:border-0">
                      <div className="flex items-center gap-2">
                        <span className="text-lg">🍲</span>
                        <span className="text-sm font-bold text-slate-800">{map.vendors?.brand || 'Vendor tidak ditemukan'}</span>
                      </div>
                    </td>
                    <td className="p-4 text-right border-b border-slate-50 group-last:border-0">
                      <button onClick={() => handleDelete(map.id)} className="text-rose-400 hover:text-rose-600 font-bold text-sm bg-white hover:bg-rose-50 px-3 py-1.5 rounded-lg transition">Hapus</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* --- MODAL TAMBAH ATURAN --- */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-md border border-white">
            <div className="p-8">
              <h3 className="text-2xl font-bold text-slate-800 mb-6 tracking-tight">Buat Aturan Routing Baru</h3>
              
              <form onSubmit={handleAddMapping} className="space-y-4">
                <div>
                  <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Pilih Kategori Target</label>
                  <select 
                    value={newData.target_type} 
                    onChange={(e) => setNewData({...newData, target_type: e.target.value})} 
                    className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition font-bold text-slate-700 text-sm appearance-none"
                  >
                    <option value="satdik">Unit Pendidikan (Satdik)</option>
                    <option value="class">Kelas Spesifik</option>
                    <option value="pegawai">Grup Pegawai</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Nama Target</label>
                  <input 
                    type="text" required 
                    placeholder="Contoh: MTs, 7A, atau Pusat"
                    value={newData.target_value} 
                    onChange={(e) => setNewData({...newData, target_value: e.target.value})} 
                    className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition font-medium text-slate-700 text-sm uppercase" 
                  />
                  <p className="text-[10px] text-slate-400 mt-1.5 px-1">Pastikan penulisan sama persis dengan data siswa/pegawai.</p>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">Pilih Vendor (Katering)</label>
                  <select 
                    required
                    value={newData.vendor_id} 
                    onChange={(e) => setNewData({...newData, vendor_id: e.target.value})} 
                    className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition font-bold text-slate-700 text-sm appearance-none"
                  >
                    <option value="">-- Pilih Vendor --</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>{v.brand} ({v.name})</option>
                    ))}
                  </select>
                </div>
                
                <div className="flex gap-3 pt-6 mt-2">
                  <button type="button" onClick={() => setIsAddModalOpen(false)} className="flex-1 py-3 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition font-bold text-sm">Batal</button>
                  <button type="submit" className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl transition font-bold text-sm shadow-sm">Simpan Aturan</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}