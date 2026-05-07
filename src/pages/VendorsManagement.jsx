import { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import AdminLayout from '../components/AdminLayout';
import * as XLSX from 'xlsx'; 

export default function VendorsManagement() {
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null); 
  
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const itemsPerPage = 10; 

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editData, setEditData] = useState({ id: '', name: '', brand: '', address: '', whatsapp_number: '' });

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newData, setNewData] = useState({ name: '', brand: '', address: '', whatsapp_number: '' });

  useEffect(() => {
    fetchVendors();
  }, [page]); 

  const fetchVendors = async () => {
    setLoading(true);
    const from = (page - 1) * itemsPerPage;
    const to = from + itemsPerPage - 1;

    const { data, error, count } = await supabase
      .from('vendors')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) alert("Gagal mengambil data: " + error.message);
    else {
      setVendors(data);
      setTotalPages(Math.ceil(count / itemsPerPage));
    }
    setLoading(false);
  };

  const handleDownloadTemplate = () => {
    const templateData = [
      { Nama: 'CV Berkah Rasa', Brand: 'Katering Ibu Budi', Alamat: 'Jl. Melati No 1', WhatsApp: '6281234567890' },
      { Nama: 'PT Dapur Nusantara', Brand: 'Nasi Box Mantab', Alamat: 'Jl. Mawar No 2', WhatsApp: '6289876543210' }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(templateData), "Template_Vendor");
    XLSX.writeFile(wb, "Template_Upload_Vendor.xlsx");
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const reader = new FileReader();

    reader.onload = async (evt) => {
      try {
        const wb = XLSX.read(evt.target.result, { type: 'binary' });
        const data = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]); 

        if (data.length === 0) return alert("File Excel kosong!");

        const formattedData = data.map(row => ({
          name: String(row.Nama || row.nama || ''),
          brand: String(row.Brand || row.brand || row.Merek || ''),
          address: String(row.Alamat || row.alamat || ''),
          // Membersihkan nomor WA dari karakter selain angka, dan mengubah awalan 0 menjadi 62
          whatsapp_number: String(row.WhatsApp || row.whatsapp || row.WA || '').replace(/\D/g,'').replace(/^0/, '62')
        }));

        const { error } = await supabase.from('vendors').insert(formattedData);
        if (error) throw error;
        
        alert(`Sukses mengunggah ${formattedData.length} data vendor!`);
        fetchVendors(); 
      } catch (error) {
        alert("Terjadi kesalahan. Pastikan format kolom sama dengan Template.");
      } finally {
        setUploading(false);
        fileInputRef.current.value = ""; 
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleEditClick = (vendor) => {
    setEditData(vendor);
    setIsEditModalOpen(true);
  };

  const handleUpdateVendor = async (e) => {
    e.preventDefault();
    const cleanWA = editData.whatsapp_number.replace(/\D/g,'').replace(/^0/, '62'); 
    
    const { error } = await supabase.from('vendors').update({
      name: editData.name, brand: editData.brand,
      address: editData.address, whatsapp_number: cleanWA
    }).eq('id', editData.id);

    if (error) {
      alert("Gagal: " + error.message);
    } else { 
      // --- KODE PANCINGAN AUDIT ---
      try {
        const { data: { user } } = await supabase.auth.getUser();
        await supabase.from('audit_logs').insert([{
          admin_name: user?.email || 'Admin',
          action_type: 'UBAH',
          target_table: 'VENDOR',
          description: `Mengubah data mitra: ${editData.brand}`
        }]);
      } catch (err) { console.error("Audit gagal:", err); }
      // ----------------------------

      setIsEditModalOpen(false); 
      fetchVendors(); 
    }
  };

  const handleAddVendor = async (e) => {
    e.preventDefault();
    const cleanWA = newData.whatsapp_number.replace(/\D/g,'').replace(/^0/, '62'); 

    const { error } = await supabase.from('vendors').insert([{...newData, whatsapp_number: cleanWA}]);
    
    if (error) {
      alert("Gagal: " + error.message);
    } else {
      // --- KODE PANCINGAN AUDIT ---
      try {
        const { data: { user } } = await supabase.auth.getUser();
        await supabase.from('audit_logs').insert([{
          admin_name: user?.email || 'Admin',
          action_type: 'TAMBAH',
          target_table: 'VENDOR',
          description: `Menambahkan mitra baru: ${newData.brand}`
        }]);
      } catch (err) { console.error("Audit gagal:", err); }
      // ----------------------------

      setIsAddModalOpen(false);
      setNewData({ name: '', brand: '', address: '', whatsapp_number: '' }); 
      fetchVendors(); 
    }
  };

  return (
    <AdminLayout title="Database Vendor">
      <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60">
        
        <div className="flex flex-col md:flex-row justify-between items-center mb-8 gap-4">
          <div className="flex items-center gap-3 bg-slate-50 p-2 rounded-2xl border border-slate-100 w-full md:w-auto">
             <button onClick={handleDownloadTemplate} className="px-4 py-2 bg-white text-slate-700 font-semibold text-sm rounded-xl shadow-sm hover:shadow transition">
               ↓ Template Excel
             </button>
             <p className="text-xs text-slate-500 font-medium px-2">Format standar WA: 628xxx</p>
          </div>

          <div className="flex gap-3 w-full md:w-auto">
            <input type="file" accept=".xlsx, .xls" ref={fileInputRef} onChange={handleFileUpload} className="hidden" />
            <button 
              onClick={() => fileInputRef.current.click()} disabled={uploading}
              className="flex-1 md:flex-none bg-slate-800 text-white px-5 py-2.5 rounded-xl hover:bg-slate-700 transition font-bold text-sm shadow-sm"
            >
              {uploading ? "Mengunggah..." : "↑ Import Excel"}
            </button>
            <button 
              onClick={() => setIsAddModalOpen(true)}
              className="flex-1 md:flex-none bg-blue-600 text-white px-5 py-2.5 rounded-xl hover:bg-blue-700 transition font-bold text-sm shadow-sm"
            >
              + Tambah Vendor
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Info Vendor / Perusahaan</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Alamat</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">No. WhatsApp</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-right">Menu</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="4" className="text-center p-8 text-slate-400 font-medium text-sm">Memuat database...</td></tr>
              ) : vendors.length === 0 ? (
                <tr><td colSpan="4" className="text-center p-8 text-slate-400 font-medium text-sm">Belum ada entri vendor.</td></tr>
              ) : (
                vendors.map((vendor) => (
                  <tr key={vendor.id} className="group hover:bg-slate-50/50 transition-colors">
                    <td className="p-4 border-b border-slate-50 group-last:border-0">
                      <div className="flex flex-col">
                        <span className="text-sm font-bold text-slate-800">{vendor.brand}</span>
                        <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">{vendor.name}</span>
                      </div>
                    </td>
                    <td className="p-4 text-sm font-medium text-slate-600 border-b border-slate-50 group-last:border-0">{vendor.address}</td>
                    <td className="p-4 border-b border-slate-50 group-last:border-0">
                      <span className="bg-emerald-50 text-emerald-600 px-3 py-1 rounded-lg text-xs font-bold tracking-wider">+{vendor.whatsapp_number}</span>
                    </td>
                    <td className="p-4 text-right border-b border-slate-50 group-last:border-0">
                      <button onClick={() => handleEditClick(vendor)} className="text-slate-400 hover:text-blue-600 font-bold text-sm bg-white hover:bg-blue-50 px-3 py-1.5 rounded-lg transition">Edit</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex justify-between items-center mt-6 pt-4 border-t border-slate-100">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Halaman {page} / {totalPages || 1}</span>
          <div className="flex gap-2">
            <button disabled={page === 1} onClick={() => setPage(page - 1)} className="px-4 py-2 bg-slate-50 text-slate-600 rounded-xl text-sm font-bold disabled:opacity-50 hover:bg-slate-100 transition">← Prev</button>
            <button disabled={page === totalPages || totalPages === 0} onClick={() => setPage(page + 1)} className="px-4 py-2 bg-slate-50 text-slate-600 rounded-xl text-sm font-bold disabled:opacity-50 hover:bg-slate-100 transition">Next →</button>
          </div>
        </div>
      </div>

      {/* --- MODAL TAMBAH & EDIT --- */}
      {(isAddModalOpen || isEditModalOpen) && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-md border border-white">
            <div className="p-8">
              <h3 className="text-2xl font-bold text-slate-800 mb-6 tracking-tight">
                {isAddModalOpen ? "Tambah Vendor Baru" : "Edit Vendor"}
              </h3>
              
              <form onSubmit={isAddModalOpen ? handleAddVendor : handleUpdateVendor} className="space-y-4">
                {/* Looping Input Form untuk kerapian kode */}
                {[
                  { id: 'brand', label: 'Nama Brand / Warung', desc: 'Contoh: Nasi Kebuli Mantab' },
                  { id: 'name', label: 'Nama Perusahaan/Legal', desc: 'Contoh: CV Berkah Rasa (Opsional)' },
                  { id: 'address', label: 'Alamat Lengkap', desc: 'Contoh: Jl. Sudirman No. 10' },
                  { id: 'whatsapp_number', label: 'No. WhatsApp (Aktif)', desc: 'Contoh: 628123456789' }
                ].map((field) => {
                  const state = isAddModalOpen ? newData : editData;
                  const setState = isAddModalOpen ? setNewData : setEditData;
                  return (
                    <div key={field.id}>
                      <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">{field.label}</label>
                      <input 
                        type="text" required={field.id !== 'name'} 
                        value={state[field.id]} placeholder={field.desc}
                        onChange={(e) => setState({...state, [field.id]: e.target.value})} 
                        className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition font-medium text-slate-700 text-sm" 
                      />
                    </div>
                  );
                })}
                
                <div className="flex gap-3 pt-6 mt-2">
                  <button type="button" onClick={() => {setIsAddModalOpen(false); setIsEditModalOpen(false);}} className="flex-1 py-3 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition font-bold text-sm">Batal</button>
                  <button type="submit" className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl transition font-bold text-sm shadow-sm">Simpan Data</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}