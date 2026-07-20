import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import AdminLayout from '../components/AdminLayout';

export default function VendorMapping() {
  const [mappings, setMappings] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Data Master dari Tabel Students untuk Auto-Generate Kelas
  const [masterSatdiks, setMasterSatdiks] = useState([]);
  const [masterClasses, setMasterClasses] = useState([]);

  // State Modal Smart Builder
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  
  // State Form Modal
  const [selectedVendor, setSelectedVendor] = useState('');
  const [routingType, setRoutingType] = useState('satdik'); // 'satdik', 'custom_kelas', 'pegawai'
  const [selectedSatdik, setSelectedSatdik] = useState(''); // Untuk global satdik
  const [selectedCustomSatdik, setSelectedCustomSatdik] = useState(''); // Untuk filter checkbox kelas
  const [checkedClasses, setCheckedClasses] = useState([]); // Array kelas yang dicentang
  const [pegawaiGroup, setPegawaiGroup] = useState('');

  // State Filter Tabel
  const [filterKategori, setFilterKategori] = useState('');
  const [filterTarget, setFilterTarget] = useState('');
  const [filterVendor, setFilterVendor] = useState('');

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    setLoading(true);
    try {
      // 1. Ambil data Mappings
      const { data: mapData } = await supabase.from('vendor_mapping').select('*, vendors(name)').order('created_at', { ascending: false });
      
      // 2. Ambil data Vendors
      const { data: venData } = await supabase.from('vendors').select('*').eq('is_active', true);
      
      // 3. Ambil Master Kelas dari tabel Students (SANGAT PENTING untuk Auto-Generate)
      const { data: studentData } = await supabase.from('students').select('satdik_id, class_name');
      
      if (studentData) {
        // Ekstrak Unit (Satdik) unik
        const uniqueSatdiks = [...new Set(studentData.map(s => s.satdik_id))].filter(Boolean).sort();
        setMasterSatdiks(uniqueSatdiks);
        
        // Ekstrak Kelas unik per Satdik
        const uniqueClasses = [];
        studentData.forEach(s => {
          if (s.satdik_id && s.class_name) {
            if (!uniqueClasses.some(c => c.class_name === s.class_name && c.satdik_id === s.satdik_id)) {
              uniqueClasses.push({ satdik_id: s.satdik_id, class_name: s.class_name });
            }
          }
        });
        // Sortir agar berurutan (1A, 1B, 2A...)
        uniqueClasses.sort((a, b) => a.class_name.localeCompare(b.class_name));
        setMasterClasses(uniqueClasses);
      }

      setMappings(mapData || []);
      setVendors(venData || []);
    } catch (error) {
      alert("Gagal memuat data: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Hapus aturan routing ini?")) return;
    const { error } = await supabase.from('vendor_mapping').delete().eq('id', id);
    if (error) alert("Gagal menghapus: " + error.message);
    else fetchInitialData();
  };

  // --- LOGIKA SMART CHECKBOX (QUICK SELECT) ---
  const handleCheckboxChange = (className) => {
    if (checkedClasses.includes(className)) {
      setCheckedClasses(checkedClasses.filter(c => c !== className));
    } else {
      setCheckedClasses([...checkedClasses, className]);
    }
  };

  const handleQuickSelect = (action) => {
    const availableClasses = masterClasses.filter(c => c.satdik_id === selectedCustomSatdik).map(c => c.class_name);
    
    if (action === 'all') {
      setCheckedClasses(availableClasses);
    } else if (action === 'none') {
      setCheckedClasses([]);
    } else if (action === '1-3' || action === '4-6') {
      // Asumsi penamaan kelas dimulai dengan angka (misal: "1A", "5B", "MI 2C")
      const filtered = availableClasses.filter(className => {
        const match = className.match(/\d+/); // Cari angka pertama dalam nama kelas
        if (!match) return false;
        const grade = parseInt(match[0]);
        if (action === '1-3') return grade >= 1 && grade <= 3;
        if (action === '4-6') return grade >= 4 && grade <= 6;
        return false;
      });
      // Gabungkan dengan yang sudah dicentang agar tidak saling menimpa
      const combined = new Set([...checkedClasses, ...filtered]);
      setCheckedClasses([...combined]);
    }
  };

  // --- LOGIKA PENYIMPANAN MASSAL (BATCH INSERT) ---
  const handleSaveMapping = async (e) => {
    e.preventDefault();
    if (!selectedVendor) return alert("Pilih Vendor (Dapur) pelaksana terlebih dahulu!");

    setSubmitting(true);
    try {
      let payloads = [];

      if (routingType === 'satdik') {
        if (!selectedSatdik) throw new Error("Pilih Unit Pendidikan!");
        // REVISI: target_name diubah jadi target_value
        payloads.push({ target_type: 'Unit Pendidikan', target_value: selectedSatdik, vendor_id: selectedVendor });
      } 
      else if (routingType === 'pegawai') {
        if (!pegawaiGroup) throw new Error("Ketikkan grup/nama pegawai!");
        // REVISI: target_name diubah jadi target_value
        payloads.push({ target_type: 'Grup Pegawai', target_value: pegawaiGroup, vendor_id: selectedVendor });
      } 
      else if (routingType === 'custom_kelas') {
        if (checkedClasses.length === 0) throw new Error("Minimal centang 1 kelas untuk dibuatkan aturannya!");
        // Generate banyak payload sekaligus sesuai jumlah centang
        payloads = checkedClasses.map(className => ({
          target_type: 'Kelas Spesifik',
          // REVISI: target_name diubah jadi target_value
          target_value: className,
          vendor_id: selectedVendor
        }));
      }

      // Upsert/Insert massal ke Supabase
      const { error } = await supabase.from('vendor_mapping').insert(payloads);
      if (error) throw error;

      alert(`✅ SUKSES! Berhasil membuat ${payloads.length} aturan routing baru.`);
      setIsModalOpen(false);
      resetForm();
      fetchInitialData();

    } catch (error) {
      alert("Gagal menyimpan: " + error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setSelectedVendor('');
    setRoutingType('satdik');
    setSelectedSatdik('');
    setSelectedCustomSatdik('');
    setCheckedClasses([]);
    setPegawaiGroup('');
  };

  // Filter Table Data
  const filteredMappings = mappings.filter(m => {
    const matchKat = filterKategori ? m.target_type === filterKategori : true;
    // REVISI: m.target_name diubah jadi m.target_value
    const matchTarget = filterTarget ? m.target_value?.toLowerCase().includes(filterTarget.toLowerCase()) : true;
    const matchVendor = filterVendor ? m.vendors?.name?.toLowerCase().includes(filterVendor.toLowerCase()) : true;
    return matchKat && matchTarget && matchVendor;
  });

  return (
    <AdminLayout title="Mapping & Routing Vendor">
      <div className="space-y-6">
        
        {/* HEADER & TOMBOL ADD */}
        <div className="bg-white p-6 md:p-8 rounded-[2rem] border border-slate-100 shadow-sm flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <h2 className="text-xl font-black text-slate-800">Distribusi Beban Katering</h2>
            <p className="text-xs font-medium text-slate-500 mt-1 leading-relaxed">
              Aturan Kelas Spesifik (misal: MI 1A) akan menimpa/mengalahkan aturan Global (misal: Seluruh MI).
            </p>
          </div>
          <button onClick={() => setIsModalOpen(true)} className="w-full md:w-auto px-6 py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm rounded-xl shadow-lg shadow-slate-900/20 transition active:scale-95 whitespace-nowrap">
            + Buat Aturan Routing
          </button>
        </div>

        {/* TABEL DATA */}
        <div className="bg-white p-6 md:p-8 rounded-[2rem] border border-slate-100 shadow-sm">
          {/* Baris Filter */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6 pb-6 border-b border-slate-100">
            <div>
              <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5 block">Filter Kategori</label>
              <select value={filterKategori} onChange={e => setFilterKategori(e.target.value)} className="w-full bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500">
                <option value="">Semua Kategori</option>
                <option value="Unit Pendidikan">Unit Pendidikan (Global)</option>
                <option value="Kelas Spesifik">Kelas Spesifik</option>
                <option value="Grup Pegawai">Grup Pegawai</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5 block">Filter Nama Target</label>
              <input type="text" placeholder="Cari MI, 6C, Pusat..." value={filterTarget} onChange={e => setFilterTarget(e.target.value)} className="w-full bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5 block">Filter Vendor</label>
                <input type="text" placeholder="Cari nama vendor..." value={filterVendor} onChange={e => setFilterVendor(e.target.value)} className="w-full bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              {(filterKategori || filterTarget || filterVendor) && (
                <button onClick={() => {setFilterKategori(''); setFilterTarget(''); setFilterVendor('');}} className="px-3 py-2.5 text-xs font-bold text-rose-500 hover:bg-rose-50 rounded-xl transition">Reset</button>
              )}
            </div>
          </div>

          {/* Tabel Isi */}
          <div className="overflow-x-auto min-h-[400px]">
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
                  <tr><td colSpan="4" className="text-center p-8 text-slate-400 text-sm font-medium">Memuat data matrix...</td></tr>
                ) : filteredMappings.length === 0 ? (
                  <tr><td colSpan="4" className="text-center p-8 text-slate-400 text-sm font-medium">Tidak ada aturan routing yang ditemukan.</td></tr>
                ) : (
                  filteredMappings.map((map) => (
                    <tr key={map.id} className="hover:bg-slate-50/50 transition-colors border-b border-slate-50 group">
                      <td className="p-4 text-xs font-black text-indigo-600 uppercase tracking-wider">{map.target_type}</td>
                      {/* REVISI: map.target_name diubah jadi map.target_value */}
                      <td className="p-4 text-sm font-bold text-slate-800">{map.target_value}</td>
                      <td className="p-4 font-bold text-slate-700">🍲 {map.vendors?.name || 'Vendor Terhapus'}</td>
                      <td className="p-4 text-right">
                        <button onClick={() => handleDelete(map.id)} className="text-xs font-bold text-rose-500 hover:text-white bg-transparent hover:bg-rose-500 px-3 py-1.5 rounded-lg transition opacity-100 lg:opacity-0 group-hover:opacity-100">Hapus</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* --- MODAL SMART BUILDER --- */}
        {isModalOpen && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
            <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-3xl border border-white/20 flex flex-col max-h-[90vh]">
              
              <div className="p-6 md:p-8 border-b border-slate-100 flex justify-between items-center shrink-0">
                <div>
                  <h3 className="text-2xl font-black text-slate-800 tracking-tight">Smart Routing Builder</h3>
                  <p className="text-xs font-medium text-slate-500 mt-1">Buat banyak aturan sekaligus dalam sekali simpan.</p>
                </div>
                <button onClick={() => {setIsModalOpen(false); resetForm();}} className="w-10 h-10 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-full flex items-center justify-center font-bold transition">✕</button>
              </div>

              <div className="p-6 md:p-8 overflow-y-auto">
                <form id="routingForm" onSubmit={handleSaveMapping} className="space-y-6">
                  
                  {/* PILIH VENDOR */}
                  <div className="bg-indigo-50 p-6 rounded-2xl border border-indigo-100">
                    <label className="block text-xs font-extrabold text-indigo-800 uppercase tracking-widest mb-2">1. Pilih Dapur/Vendor Pelaksana</label>
                    <select required value={selectedVendor} onChange={(e) => setSelectedVendor(e.target.value)} className="w-full px-4 py-3 bg-white border border-indigo-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 transition font-bold text-sm text-slate-800">
                      <option value="" disabled>-- Pilih Vendor --</option>
                      {vendors.map(v => <option key={v.id} value={v.id}>🍲 {v.name}</option>)}
                    </select>
                  </div>

                  {/* JENIS ATURAN (TABS) */}
                  <div>
                    <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-3">2. Tentukan Jenis Target Jangkauan</label>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <label className={`cursor-pointer p-4 rounded-xl border-2 text-center transition-all ${routingType === 'satdik' ? 'bg-white border-indigo-600 shadow-sm' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'}`}>
                        <input type="radio" name="rtype" className="hidden" checked={routingType === 'satdik'} onChange={() => setRoutingType('satdik')} />
                        <div className="text-xl mb-1">🏢</div>
                        <div className={`text-xs font-black uppercase ${routingType === 'satdik' ? 'text-indigo-600' : 'text-slate-500'}`}>Seluruh Unit<br/>(Global Satdik)</div>
                      </label>
                      <label className={`cursor-pointer p-4 rounded-xl border-2 text-center transition-all ${routingType === 'custom_kelas' ? 'bg-white border-blue-600 shadow-sm' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'}`}>
                        <input type="radio" name="rtype" className="hidden" checked={routingType === 'custom_kelas'} onChange={() => setRoutingType('custom_kelas')} />
                        <div className="text-xl mb-1">🎯</div>
                        <div className={`text-xs font-black uppercase ${routingType === 'custom_kelas' ? 'text-blue-600' : 'text-slate-500'}`}>Rentang / Centang<br/>Kelas Spesifik</div>
                      </label>
                      <label className={`cursor-pointer p-4 rounded-xl border-2 text-center transition-all ${routingType === 'pegawai' ? 'bg-white border-amber-600 shadow-sm' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'}`}>
                        <input type="radio" name="rtype" className="hidden" checked={routingType === 'pegawai'} onChange={() => setRoutingType('pegawai')} />
                        <div className="text-xl mb-1">👔</div>
                        <div className={`text-xs font-black uppercase ${routingType === 'pegawai' ? 'text-amber-600' : 'text-slate-500'}`}>Grup Pegawai<br/>(Non-Siswa)</div>
                      </label>
                    </div>
                  </div>

                  {/* KONTEN DINAMIS BERDASARKAN TAB */}
                  <div className="pt-2">
                    
                    {/* MODE 1: GLOBAL SATDIK */}
                    {routingType === 'satdik' && (
                      <div className="animate-fade-in">
                        <select value={selectedSatdik} onChange={(e) => setSelectedSatdik(e.target.value)} className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 transition font-bold text-sm text-slate-800">
                          <option value="" disabled>-- Pilih Unit Pendidikan --</option>
                          {masterSatdiks.map(satdik => <option key={satdik} value={satdik}>{satdik}</option>)}
                        </select>
                        <p className="text-[10px] font-bold text-slate-400 mt-2">Semua siswa di unit ini otomatis masuk ke vendor terpilih, kecuali kelas tertentu diatur berbeda (ditimpa).</p>
                      </div>
                    )}

                    {/* MODE 2: CUSTOM KELAS (MATRIX BUILDER) */}
                    {routingType === 'custom_kelas' && (
                      <div className="animate-fade-in space-y-4">
                        <select value={selectedCustomSatdik} onChange={(e) => {setSelectedCustomSatdik(e.target.value); setCheckedClasses([]);}} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 transition font-bold text-sm text-slate-800">
                          <option value="" disabled>-- Muat Daftar Kelas Dari Unit... --</option>
                          {masterSatdiks.map(satdik => <option key={satdik} value={satdik}>{satdik}</option>)}
                        </select>

                        {selectedCustomSatdik && (
                          <div className="bg-white border border-blue-100 rounded-2xl p-5 shadow-sm">
                            <div className="flex flex-wrap gap-2 mb-4 border-b border-slate-100 pb-4">
                              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest self-center mr-2">Pilih Cepat:</span>
                              <button type="button" onClick={() => handleQuickSelect('1-3')} className="px-3 py-1 bg-blue-50 hover:bg-blue-100 text-blue-600 text-xs font-bold rounded-lg transition">Kelas 1 s/d 3</button>
                              <button type="button" onClick={() => handleQuickSelect('4-6')} className="px-3 py-1 bg-blue-50 hover:bg-blue-100 text-blue-600 text-xs font-bold rounded-lg transition">Kelas 4 s/d 6</button>
                              <button type="button" onClick={() => handleQuickSelect('all')} className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-lg transition">Centang Semua</button>
                              <button type="button" onClick={() => handleQuickSelect('none')} className="px-3 py-1 bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold rounded-lg transition">Reset</button>
                            </div>
                            
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-48 overflow-y-auto pr-2">
                              {masterClasses.filter(c => c.satdik_id === selectedCustomSatdik).map(cls => (
                                <label key={cls.class_name} className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition-colors ${checkedClasses.includes(cls.class_name) ? 'bg-blue-50 border-blue-200' : 'bg-slate-50 border-slate-100 hover:bg-slate-100'}`}>
                                  <input type="checkbox" checked={checkedClasses.includes(cls.class_name)} onChange={() => handleCheckboxChange(cls.class_name)} className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500" />
                                  <span className={`text-xs font-bold ${checkedClasses.includes(cls.class_name) ? 'text-blue-700' : 'text-slate-600'}`}>{cls.class_name}</span>
                                </label>
                              ))}
                            </div>
                            <div className="mt-3 text-right">
                              <span className="text-xs font-black text-blue-600 bg-blue-50 px-3 py-1 rounded-full">{checkedClasses.length} Kelas Dipilih</span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* MODE 3: PEGAWAI */}
                    {routingType === 'pegawai' && (
                      <div className="animate-fade-in">
                        <input type="text" value={pegawaiGroup} onChange={(e) => setPegawaiGroup(e.target.value)} placeholder="Misal: Pusat, Keamanan, Kebersihan..." className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 transition font-bold text-sm text-slate-800" />
                      </div>
                    )}

                  </div>
                </form>
              </div>

              <div className="p-6 md:p-8 bg-slate-50 border-t border-slate-100 shrink-0 flex gap-3">
                <button type="button" onClick={() => {setIsModalOpen(false); resetForm();}} className="flex-1 py-3 text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition font-bold text-sm">Batal</button>
                <button type="submit" form="routingForm" disabled={submitting} className="flex-[2] py-3 bg-slate-900 hover:bg-blue-600 text-white rounded-xl transition font-black text-sm shadow-md active:scale-95 disabled:opacity-50 flex justify-center items-center gap-2">
                  {submitting ? "Memproses Data..." : "💾 Generate Aturan Routing"}
                </button>
              </div>

            </div>
          </div>
        )}

      </div>
    </AdminLayout>
  );
}