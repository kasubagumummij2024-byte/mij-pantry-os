import { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import AdminLayout from '../components/AdminLayout';
import * as XLSX from 'xlsx'; 

export default function StudentsManagement() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null); 
  
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSatdik, setFilterSatdik] = useState('');
  const [filterClass, setFilterClass] = useState('');

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalData, setTotalData] = useState(0); // <--- STATE BARU UNTUK TOTAL DATA
  const itemsPerPage = 10; 

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editData, setEditData] = useState({ id: '', nis: '', name: '', satdik_id: '', class_name: '' });

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newData, setNewData] = useState({ nis: '', name: '', satdik_id: '', class_name: '' });

  useEffect(() => {
    fetchStudents();
  }, [page, searchQuery, filterSatdik, filterClass]); 

  const fetchStudents = async () => {
    setLoading(true);
    const from = (page - 1) * itemsPerPage;
    const to = from + itemsPerPage - 1;

    let query = supabase.from('students').select('*', { count: 'exact' });

    if (searchQuery) {
      query = query.or(`name.ilike.%${searchQuery}%,nis.ilike.%${searchQuery}%`);
    }
    if (filterSatdik) {
      query = query.ilike('satdik_id', `%${filterSatdik}%`);
    }
    if (filterClass) {
      query = query.ilike('class_name', `%${filterClass}%`);
    }

    const { data, error, count } = await query
      .order('class_name', { ascending: true })
      .range(from, to);

    if (error) alert("Gagal mengambil data: " + error.message);
    else {
      setStudents(data);
      setTotalPages(Math.ceil(count / itemsPerPage));
      setTotalData(count || 0); // <--- MENYIMPAN TOTAL DATA KE STATE
    }
    setLoading(false);
  };

  const resetFilters = () => {
    setSearchQuery('');
    setFilterSatdik('');
    setFilterClass('');
    setPage(1);
  };

  const handleDownloadTemplate = () => {
    const templateData = [
      { NIS: '10112233', Nama: 'Budi Santoso', Satdik: 'MTs', Kelas: '7A' },
      { NIS: '10112234', Nama: 'Siti Aminah', Satdik: 'MA', Kelas: '10B' }
    ];
    const worksheet = XLSX.utils.json_to_sheet(templateData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Template_Siswa");
    XLSX.writeFile(workbook, "Template_Upload_Siswa.xlsx");
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const reader = new FileReader();

    reader.onload = async (evt) => {
      try {
        const wb = XLSX.read(evt.target.result, { type: 'binary' });
        const rawData = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' }); 
        if (rawData.length === 0) return alert("File Excel kosong atau tidak bisa dibaca!");
        const cleanData = rawData.map(row => {
          const newRow = {};
          for (let key in row) newRow[key.trim().toLowerCase()] = String(row[key]).trim();
          return newRow;
        });
        const formattedData = cleanData
          .filter(row => row.nama || row.nama_lengkap || row.name || row.name) 
          .map(row => ({
            nis: row.nis || '', 
            name: row.nama || row.nama_lengkap || row.name || row.name || '',
            satdik_id: row.satdik || '',
            class_name: row.kelas || ''
          }));

        if (formattedData.length === 0) return alert("Tidak ada data valid! Pastikan judul kolom di Excel adalah: nis, nama, satdik, kelas.");

        const { error } = await supabase.from('students').insert(formattedData);
        if (error) throw error; 
        
        try {
          const { data: { user } } = await supabase.auth.getUser();
          await supabase.from('audit_logs').insert([{
            admin_name: user?.email || 'Admin', action_type: 'TAMBAH', target_table: 'SISWA',
            description: `Upload massal: Menambahkan ${formattedData.length} siswa baru.`
          }]);
        } catch (err) { console.error("Audit gagal:", err); }

        alert(`Sukses! ${formattedData.length} data siswa berhasil diunggah.`);
        fetchStudents(); 
      } catch (error) {
        if (error.code === '23505') alert("Gagal: Ada NIS ganda!");
        else alert(`Gagal menyimpan data: ${error.message}`);
      } finally {
        setUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = ""; 
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleEditClick = (student) => { setEditData(student); setIsEditModalOpen(true); };

  const handleUpdateStudent = async (e) => {
    e.preventDefault();
    const { error } = await supabase.from('students').update({
      nis: editData.nis, name: editData.name, satdik_id: editData.satdik_id, class_name: editData.class_name
    }).eq('id', editData.id);

    if (error) alert("Gagal: " + error.message);
    else { 
      try {
        const { data: { user } } = await supabase.auth.getUser();
        await supabase.from('audit_logs').insert([{ admin_name: user?.email || 'Admin', action_type: 'UBAH', target_table: 'SISWA', description: `Mengubah data siswa: ${editData.name}` }]);
      } catch (err) { console.error("Audit gagal:", err); }
      setIsEditModalOpen(false); fetchStudents(); 
    }
  };

  const handleAddStudent = async (e) => {
    e.preventDefault();
    const { error } = await supabase.from('students').insert([newData]);
    if (error) alert("Gagal: " + error.message);
    else {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        await supabase.from('audit_logs').insert([{ admin_name: user?.email || 'Admin', action_type: 'TAMBAH', target_table: 'SISWA', description: `Menambahkan siswa baru: ${newData.name}` }]);
      } catch (err) { console.error("Audit gagal:", err); }
      setIsAddModalOpen(false); setNewData({ nis: '', name: '', satdik_id: '', class_name: '' }); fetchStudents(); 
    }
  };

  return (
    <AdminLayout title="Database Siswa">
      <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60">
        
        <div className="flex flex-col md:flex-row justify-between items-center mb-6 gap-4">
          <div className="flex items-center gap-3 bg-slate-50 p-2 rounded-2xl border border-slate-100 w-full md:w-auto">
             <button onClick={handleDownloadTemplate} className="px-4 py-2 bg-white text-slate-700 font-semibold text-sm rounded-xl shadow-sm hover:shadow transition">↓ Template Excel</button>
             <p className="text-xs text-slate-500 font-medium px-2">Format standar sistem</p>
          </div>

          <div className="flex gap-3 w-full md:w-auto">
            <input type="file" accept=".xlsx, .xls" ref={fileInputRef} onChange={handleFileUpload} className="hidden" />
            <button onClick={() => fileInputRef.current.click()} disabled={uploading} className="flex-1 md:flex-none bg-slate-800 text-white px-5 py-2.5 rounded-xl hover:bg-slate-700 transition font-bold text-sm shadow-sm">
              {uploading ? "Mengunggah..." : "↑ Import Excel"}
            </button>
            <button onClick={() => setIsAddModalOpen(true)} className="flex-1 md:flex-none bg-blue-600 text-white px-5 py-2.5 rounded-xl hover:bg-blue-700 transition font-bold text-sm shadow-sm">
              + Tambah Data
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-4 mb-6 bg-slate-50 p-4 rounded-2xl border border-slate-100">
          <input 
            type="text" 
            placeholder="🔍 Cari NIS atau Nama..." 
            value={searchQuery}
            onChange={(e) => {setSearchQuery(e.target.value); setPage(1);}}
            className="flex-1 px-5 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 transition shadow-sm"
          />
          <select 
            value={filterSatdik} 
            onChange={(e) => {setFilterSatdik(e.target.value); setPage(1);}}
            className="px-5 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 transition shadow-sm"
          >
            <option value="">Semua Unit (Satdik)</option>
            <option value="Kelompok Bermain">Kelompok Bermain (KB)</option>
            <option value="Raudhatul Athfal">Raudhatul Athfal (RA)</option>
            <option value="Madrasah Ibtidaiyah">Madrasah Ibtidaiyah (MI)</option>
            <option value="MTs">Madrasah Tsanawiyah (MTs)</option>
            <option value="MA">Madrasah Aliyah (MA)</option>
          </select>
          <input 
            type="text" 
            placeholder="Filter Kelas (Cth: KB BB1)" 
            value={filterClass}
            onChange={(e) => {setFilterClass(e.target.value); setPage(1);}}
            className="w-full lg:w-48 px-5 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 transition shadow-sm"
          />
          {(searchQuery || filterSatdik || filterClass) && (
            <button onClick={resetFilters} className="px-4 py-3 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-xl font-bold text-sm transition">
              ↻ Reset
            </button>
          )}
        </div>

        <div className="overflow-x-auto min-h-[400px]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">NIS</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Nama Siswa</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Satdik</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">Kelas</th>
                <th className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100 text-right">Menu</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="5" className="text-center p-8 text-slate-400 font-medium text-sm">Mencari & memuat database...</td></tr>
              ) : students.length === 0 ? (
                <tr><td colSpan="5" className="text-center p-8 text-slate-400 font-medium text-sm">Data siswa tidak ditemukan sesuai filter.</td></tr>
              ) : (
                students.map((student) => (
                  <tr key={student.id} className="group hover:bg-slate-50/50 transition-colors">
                    <td className="p-4 text-sm font-bold text-slate-700 border-b border-slate-50 group-last:border-0">{student.nis}</td>
                    <td className="p-4 text-sm font-medium text-slate-600 border-b border-slate-50 group-last:border-0">{student.name}</td>
                    <td className="p-4 border-b border-slate-50 group-last:border-0"><span className="bg-slate-100 text-slate-600 px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider">{student.satdik_id}</span></td>
                    <td className="p-4 border-b border-slate-50 group-last:border-0"><span className="bg-blue-50 text-blue-600 px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider">{student.class_name}</span></td>
                    <td className="p-4 text-right border-b border-slate-50 group-last:border-0"><button onClick={() => handleEditClick(student)} className="text-slate-400 hover:text-blue-600 font-bold text-sm bg-white hover:bg-blue-50 px-3 py-1.5 rounded-lg transition">Edit</button></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* --- PAGINATION & INFO TOTAL DATA (DIPERBARUI) --- */}
        <div className="flex flex-col sm:flex-row justify-between items-center mt-6 pt-4 border-t border-slate-100 gap-4">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Total: <span className="text-blue-600 text-sm font-black">{totalData}</span> Siswa <span className="mx-2 hidden sm:inline">|</span><br className="sm:hidden" /> Halaman {page} / {totalPages || 1}
          </span>
          <div className="flex gap-2">
            <button disabled={page === 1} onClick={() => setPage(page - 1)} className="px-4 py-2 bg-slate-50 text-slate-600 rounded-xl text-sm font-bold disabled:opacity-50 hover:bg-slate-100 transition">← Prev</button>
            <button disabled={page === totalPages || totalPages === 0} onClick={() => setPage(page + 1)} className="px-4 py-2 bg-slate-50 text-slate-600 rounded-xl text-sm font-bold disabled:opacity-50 hover:bg-slate-100 transition">Next →</button>
          </div>
        </div>
      </div>

      {(isAddModalOpen || isEditModalOpen) && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-md border border-white">
            <div className="p-8">
              <h3 className="text-2xl font-bold text-slate-800 mb-6 tracking-tight">{isAddModalOpen ? "Tambah Siswa Baru" : "Edit Data Siswa"}</h3>
              <form onSubmit={isAddModalOpen ? handleAddStudent : handleUpdateStudent} className="space-y-4">
                {['nis', 'name', 'satdik_id', 'class_name'].map((field) => {
                  const state = isAddModalOpen ? newData : editData;
                  const setState = isAddModalOpen ? setNewData : setEditData;
                  const labels = { nis: 'NIS', name: 'Nama Lengkap', satdik_id: 'Satdik (Unit)', class_name: 'Kelas' };
                  return (
                    <div key={field}>
                      <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">{labels[field]}</label>
                      <input type="text" required value={state[field]} onChange={(e) => setState({...state, [field]: e.target.value})} className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition font-medium text-slate-700 text-sm" />
                    </div>
                  );
                })}
                <div className="flex gap-3 pt-6 mt-2">
                  <button type="button" onClick={() => {setIsAddModalOpen(false); setIsEditModalOpen(false);}} className="flex-1 py-3 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition font-bold text-sm">Batal</button>
                  <button type="submit" className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl transition font-bold text-sm shadow-sm">Simpan</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}