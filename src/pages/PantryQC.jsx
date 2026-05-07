import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import PantryLayout from '../components/PantryLayout';

export default function PantryQC() {
  const [dailyPOs, setDailyPOs] = useState([]);
  const [selectedPOId, setSelectedPOId] = useState('');
  
  const [formData, setFormData] = useState({ received_box: 0, received_prasmanan: 0, condition: 'Baik & Lengkap', notes: '' });
  const [loading, setLoading] = useState(true);
  const [isSaved, setIsSaved] = useState(false);

  const today = new Date().toLocaleDateString('en-CA');

  useEffect(() => {
    fetchTodayPOs();
  }, []);

  const fetchTodayPOs = async () => {
    setLoading(true);
    try {
      // Tarik Surat Pesanan (PO) khusus HARI INI beserta nama vendornya
      const { data, error } = await supabase
        .from('vendor_orders')
        .select('*, vendors(brand)')
        .eq('order_date', today);
        
      if (error) throw error;
      setDailyPOs(data || []);
    } catch (error) {
      alert("Gagal memuat PO hari ini: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  // Saat Dapur memilih Vendor yang baru datang di dropdown
  const handleSelectPO = async (poId) => {
    setSelectedPOId(poId);
    setIsSaved(false);
    
    if (!poId) {
      setFormData({ received_box: 0, received_prasmanan: 0, condition: 'Baik & Lengkap', notes: '' });
      return;
    }

    const selectedPO = dailyPOs.find(po => po.id === poId);

    try {
      // Cek apakah PO ini sudah pernah di-QC sebelumnya
      const { data: receipt } = await supabase
        .from('logistics_receipts')
        .select('*')
        .eq('vendor_order_id', poId)
        .single();
      
      if (receipt) {
        setFormData({
          received_box: receipt.received_box_qty || 0,
          received_prasmanan: receipt.received_prasmanan_qty || 0,
          condition: receipt.condition || 'Baik & Lengkap',
          notes: receipt.notes || ''
        });
        setIsSaved(true);
      } else {
        // Jika belum, isi defaultnya 0 (Dapur harus hitung fisik dari awal)
        setFormData({
          received_box: 0,
          received_prasmanan: 0,
          condition: 'Baik & Lengkap',
          notes: ''
        });
      }
    } catch (error) {
      console.error(error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedPOId) return alert("Pilih Truk/Vendor yang datang terlebih dahulu!");
    
    const selectedPO = dailyPOs.find(po => po.id === selectedPOId);
    
    setLoading(true);
    try {
      const { error } = await supabase.from('logistics_receipts').upsert({
        receipt_date: today,
        vendor_order_id: selectedPO.id,
        vendor_id: selectedPO.vendor_id,
        expected_qty: selectedPO.box_qty + selectedPO.prasmanan_qty, // Legacy data
        received_box_qty: formData.received_box,
        received_prasmanan_qty: formData.received_prasmanan,
        condition: formData.condition,
        notes: formData.notes
      }, { onConflict: 'vendor_order_id' });

      if (error) throw error;
      alert("QC Penerimaan Berhasil Disimpan!");
      setIsSaved(true);
    } catch (error) {
      alert("Gagal menyimpan QC: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  // Cari data PO yang sedang aktif dipilih
  const activePO = dailyPOs.find(po => po.id === selectedPOId);

  return (
    <PantryLayout title="Quality Control Katering">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* KOLOM KIRI: INFO PO */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-slate-800 p-8 rounded-[2rem] shadow-lg relative overflow-hidden h-full">
             <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500 rounded-full blur-3xl -z-10 opacity-30"></div>
             
             <label className="block text-xs font-extrabold text-blue-400 uppercase tracking-widest mb-2 z-10">Pilih Vendor Kedatangan</label>
             <select 
               value={selectedPOId}
               onChange={(e) => handleSelectPO(e.target.value)}
               className="w-full px-4 py-3 bg-slate-700 border-none rounded-xl text-white font-bold mb-8 outline-none"
             >
               <option value="">-- Pilih Vendor --</option>
               {dailyPOs.map(po => (
                 <option key={po.id} value={po.id}>{po.vendors?.brand}</option>
               ))}
             </select>

             {activePO ? (
               <div className="bg-slate-900/80 p-6 rounded-2xl border border-slate-700 animate-fade-in">
                 <p className="text-sm text-slate-400 font-medium mb-4">Target (Berdasarkan Surat Pesanan):</p>
                 <div className="grid grid-cols-2 gap-4 text-center">
                   <div className="bg-slate-800 p-3 rounded-xl">
                     <p className="text-[10px] text-slate-400 uppercase font-bold">Total Box</p>
                     <p className="text-3xl font-black text-white">{activePO.box_qty}</p>
                   </div>
                   <div className="bg-slate-800 p-3 rounded-xl">
                     <p className="text-[10px] text-slate-400 uppercase font-bold">Total Prasmanan</p>
                     <p className="text-3xl font-black text-white">{activePO.prasmanan_qty}</p>
                   </div>
                 </div>
               </div>
             ) : (
               <div className="text-center text-slate-500 py-8 border-2 border-dashed border-slate-700 rounded-2xl">
                 Pilih vendor di atas<br/>untuk melihat target PO.
               </div>
             )}
          </div>
        </div>

        {/* KOLOM KANAN: FORM QC FISIK */}
        <div className="lg:col-span-2">
          <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
            <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-4">
              <h3 className="text-xl font-bold text-slate-800">Cek Fisik & Validasi</h3>
              {isSaved && <span className="bg-emerald-50 text-emerald-600 px-3 py-1 rounded-lg text-xs font-bold uppercase">✅ Terverifikasi</span>}
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* INPUT BOX FISIK */}
                <div className="bg-orange-50/50 p-6 rounded-2xl border border-orange-100">
                  <label className="block text-xs font-extrabold text-orange-600 uppercase mb-2 text-center">📦 Box Diterima</label>
                  <input 
                    type="number" min="0" required disabled={!activePO}
                    value={formData.received_box === 0 ? '' : formData.received_box}
                    onChange={(e) => setFormData({...formData, received_box: parseInt(e.target.value) || 0})}
                    className={`w-full px-5 py-4 border-2 rounded-xl text-center font-black text-3xl outline-none transition ${activePO && formData.received_box < activePO.box_qty ? 'bg-rose-50 border-rose-200 text-rose-600' : 'bg-white border-orange-200 text-orange-700 focus:ring-2 focus:ring-orange-500'}`} 
                    placeholder="0"
                  />
                  {activePO && formData.received_box < activePO.box_qty && (
                    <p className="text-[10px] text-rose-500 mt-2 font-bold text-center">⚠️ Kurang {activePO.box_qty - formData.received_box} Box!</p>
                  )}
                </div>

                {/* INPUT PRASMANAN FISIK */}
                <div className="bg-blue-50/50 p-6 rounded-2xl border border-blue-100">
                  <label className="block text-xs font-extrabold text-blue-600 uppercase mb-2 text-center">🍲 Prasmanan Diterima</label>
                  <input 
                    type="number" min="0" required disabled={!activePO}
                    value={formData.received_prasmanan === 0 ? '' : formData.received_prasmanan}
                    onChange={(e) => setFormData({...formData, received_prasmanan: parseInt(e.target.value) || 0})}
                    className={`w-full px-5 py-4 border-2 rounded-xl text-center font-black text-3xl outline-none transition ${activePO && formData.received_prasmanan < activePO.prasmanan_qty ? 'bg-rose-50 border-rose-200 text-rose-600' : 'bg-white border-blue-200 text-blue-700 focus:ring-2 focus:ring-blue-500'}`} 
                    placeholder="0"
                  />
                  {activePO && formData.received_prasmanan < activePO.prasmanan_qty && (
                    <p className="text-[10px] text-rose-500 mt-2 font-bold text-center">⚠️ Kurang {activePO.prasmanan_qty - formData.received_prasmanan} Porsi!</p>
                  )}
                </div>

              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase mb-2">Kondisi Makanan</label>
                <select 
                  disabled={!activePO}
                  value={formData.condition}
                  onChange={(e) => setFormData({...formData, condition: e.target.value})}
                  className="w-full px-5 py-4 bg-slate-50 rounded-2xl font-bold text-slate-700 text-sm outline-none appearance-none"
                >
                  <option value="Baik & Lengkap">Baik & Lengkap</option>
                  <option value="Ada yang Rusak/Tumpah">Ada yang Rusak / Tumpah</option>
                  <option value="Terlambat Datang">Terlambat Datang</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-400 uppercase mb-2">Catatan / Laporan Kerusakan</label>
                <textarea 
                  rows="2" disabled={!activePO}
                  value={formData.notes}
                  onChange={(e) => setFormData({...formData, notes: e.target.value})}
                  className="w-full px-5 py-4 bg-slate-50 rounded-2xl font-medium text-slate-700 text-sm outline-none resize-none" 
                  placeholder="Opsional: Tuliskan nama supir atau detail makanan yang rusak..."
                ></textarea>
              </div>

              <div className="pt-4">
                <button type="submit" disabled={loading || !activePO} className="w-full py-4 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-2xl font-bold shadow-lg shadow-blue-600/30 transition">
                  {loading ? "Menyimpan Laporan..." : isSaved ? "Update Data QC" : "Kunci & Simpan Laporan QC"}
                </button>
              </div>
            </form>
          </div>
        </div>

      </div>
    </PantryLayout>
  );
}