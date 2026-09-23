import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import PantryLayout from '../components/PantryLayout';

export default function PantryQC() {
  const [vendors, setVendors] = useState([]);
  const [selectedVendor, setSelectedVendor] = useState('');
  
  // State Target & ID PO dari database vendor_orders (Termasuk Kompensasi)
  const [currentOrderId, setCurrentOrderId] = useState(null);
  const [expectedPorsi, setExpectedPorsi] = useState({ box: 0, prasmanan: 0, kompensasi: 0 });
  const [qcStatus, setQcStatus] = useState('Menunggu');
  const [loading, setLoading] = useState(false);

  // Form QC State (Termasuk Kompensasi Diterima)
  const [receivedBox, setReceivedBox] = useState(0);
  const [receivedPrasmanan, setReceivedPrasmanan] = useState(0);
  const [receivedKompensasi, setReceivedKompensasi] = useState(0);
  const [condition, setCondition] = useState('Baik & Lengkap');
  const [notes, setNotes] = useState('');

  // Format tanggal lokal agar anti-meleset karena Timezone
  const getTodayLocal = () => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };
  const today = getTodayLocal();

  useEffect(() => {
    fetchVendors();
  }, []);

  const fetchVendors = async () => {
    const { data } = await supabase.from('vendors').select('*');
    if (data) setVendors(data);
  };

  // MESIN PENARIK DATA PO (Termasuk Kompensasi)
  useEffect(() => {
    const fetchTargetPO = async () => {
      if (!selectedVendor) {
        resetForm();
        return;
      }
      
      setLoading(true);
      try {
        const { data: poData, error } = await supabase
          .from('vendor_orders')
          .select('*')
          .eq('vendor_id', selectedVendor)
          .eq('order_date', today)
          .maybeSingle();

        if (poData) {
          setCurrentOrderId(poData.id);
          setExpectedPorsi({ 
            box: poData.box_qty || 0, 
            prasmanan: poData.prasmanan_qty || 0,
            kompensasi: poData.kompensasi_qty || 0 
          });
          setQcStatus(poData.qc_status || 'Menunggu');
          
          // Jika sudah pernah di-QC, tampilkan data lamanya
          if (poData.qc_status === 'Selesai') {
            setReceivedBox(poData.actual_box_qty || 0);
            setReceivedPrasmanan(poData.actual_prasmanan_qty || 0);
            setReceivedKompensasi(poData.actual_kompensasi_qty || 0);
            setNotes(poData.qc_notes ? poData.qc_notes.replace(/^\[.*?\]\s*/, '') : '');
          } else {
            // Default isi form dengan expected porsi
            setReceivedBox(poData.box_qty || 0);
            setReceivedPrasmanan(poData.prasmanan_qty || 0);
            setReceivedKompensasi(poData.kompensasi_qty || 0);
            setNotes('');
          }
        } else {
          setCurrentOrderId(null);
          setExpectedPorsi({ box: 0, prasmanan: 0, kompensasi: 0 });
          resetForm();
        }
      } catch (error) {
        console.error("Gagal menarik data PO:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchTargetPO();
  }, [selectedVendor, today]);

  const resetForm = () => {
    setReceivedBox(0); 
    setReceivedPrasmanan(0); 
    setReceivedKompensasi(0);
    setNotes(''); 
    setCondition('Baik & Lengkap');
    setQcStatus('Menunggu');
  };

  const handleSubmitQC = async () => {
    if (!selectedVendor) return alert("Pilih vendor terlebih dahulu!");
    if (!currentOrderId) return alert("Belum ada Surat Pesanan (PO) untuk vendor ini hari ini. Silakan 'Tarik Rekap' di menu Kirim ke Vendor terlebih dahulu.");
    
    setLoading(true);
    try {
      // Kalkulasi jumlah cacat/selisih otomatis (Termasuk Kompensasi)
      const defectBox = Math.max(0, expectedPorsi.box - receivedBox);
      const defectPras = Math.max(0, expectedPorsi.prasmanan - receivedPrasmanan);
      const defectKomp = Math.max(0, expectedPorsi.kompensasi - receivedKompensasi);
      const totalDefect = defectBox + defectPras + defectKomp;

      const finalNotes = `[${condition}] ${notes}`.trim();

      // UPDATE DATA KE DATABASE (Termasuk Actual Kompensasi)
      const { error } = await supabase.from('vendor_orders').update({
        actual_box_qty: receivedBox,
        actual_prasmanan_qty: receivedPrasmanan,
        actual_kompensasi_qty: receivedKompensasi,
        defect_qty: totalDefect,
        qc_notes: finalNotes,
        qc_status: 'Selesai'
      }).eq('id', currentOrderId);

      if (error) throw error;
      
      alert(`✅ Laporan QC berhasil dikunci ke sistem!\n\n📦 Box: ${receivedBox} / ${expectedPorsi.box}\n🍲 Prasmanan: ${receivedPrasmanan} / ${expectedPorsi.prasmanan}\n🎁 Kompensasi: ${receivedKompensasi} / ${expectedPorsi.kompensasi}`);
      setQcStatus('Selesai');
      
    } catch (error) {
      alert("Gagal menyimpan QC: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <PantryLayout title="Quality Control Katering">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* KOLOM KIRI: VENDOR & TARGET */}
        <div className="bg-slate-900 p-8 rounded-[2rem] shadow-xl flex flex-col relative overflow-hidden">
          <div className="absolute top-0 right-0 p-8 opacity-10 text-6xl">🚚</div>
          <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-4 z-10">Pilih Vendor Kedatangan</h3>
          
          <select value={selectedVendor} onChange={(e) => setSelectedVendor(e.target.value)} className="w-full px-4 py-3 bg-white/10 text-white border border-white/20 rounded-xl outline-none font-bold text-sm z-10 mb-8 appearance-none focus:ring-2 focus:ring-blue-500 transition-all">
            <option value="" className="text-slate-800">-- Pilih Vendor --</option>
            {vendors.map(v => <option key={v.id} value={v.id} className="text-slate-800">{v.brand}</option>)}
          </select>

          {selectedVendor ? (
            <div className="bg-slate-800 p-6 rounded-2xl border border-slate-700 z-10 animate-fade-in space-y-4">
              <div className="flex justify-between items-center">
                <p className="text-xs font-medium text-slate-400">Target PO Hari Ini:</p>
                {qcStatus === 'Selesai' && <span className="text-[9px] bg-emerald-500/20 text-emerald-400 px-2 py-1 rounded uppercase font-bold tracking-widest">Tervalidasi ✅</span>}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-slate-900 p-3 rounded-xl border border-slate-700/50 text-center">
                  <p className="text-[9px] font-extrabold text-slate-500 uppercase">Box</p>
                  <p className="text-2xl font-black text-white">{loading ? '...' : expectedPorsi.box}</p>
                </div>
                <div className="bg-slate-900 p-3 rounded-xl border border-slate-700/50 text-center">
                  <p className="text-[9px] font-extrabold text-slate-500 uppercase">Prasmanan</p>
                  <p className="text-2xl font-black text-white">{loading ? '...' : expectedPorsi.prasmanan}</p>
                </div>
                <div className="bg-slate-900 p-3 rounded-xl border border-slate-700/50 text-center">
                  <p className="text-[9px] font-extrabold text-purple-400 uppercase">Kompensasi</p>
                  <p className="text-2xl font-black text-purple-300">{loading ? '...' : expectedPorsi.kompensasi}</p>
                </div>
              </div>
              {!currentOrderId && !loading && (
                <p className="text-[10px] text-rose-400 mt-2 font-bold text-center">⚠️ Belum ada PO di-generate untuk vendor ini hari ini.</p>
              )}
            </div>
          ) : (
            <div className="mt-auto text-center z-10 opacity-50">
              <p className="text-sm text-slate-400">Pilih vendor di atas<br/>untuk melihat target PO.</p>
            </div>
          )}
        </div>

        {/* KOLOM KANAN: FORM VALIDASI */}
        <div className="lg:col-span-2 bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 flex flex-col relative">
          {(!selectedVendor || !currentOrderId) && (
            <div className="absolute inset-0 bg-white/60 backdrop-blur-sm z-20 rounded-[2rem] flex items-center justify-center">
              <p className="font-bold text-slate-400">Silakan pilih vendor yang memiliki jadwal PO hari ini.</p>
            </div>
          )}

          <h3 className="text-xl font-bold text-slate-800 mb-8 border-b border-slate-100 pb-4">Cek Fisik & Validasi Kedatangan</h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <div>
              <label className="block text-center text-xs font-extrabold text-orange-500 uppercase tracking-widest mb-3">📦 Box Diterima</label>
              <input type="number" min="0" value={receivedBox} onChange={(e) => setReceivedBox(parseInt(e.target.value) || 0)} className="w-full text-center text-3xl font-black px-4 py-6 bg-orange-50 border border-orange-100 rounded-3xl outline-none focus:ring-4 focus:ring-orange-500/20 text-orange-700 transition-all" />
              {expectedPorsi.box > 0 && receivedBox !== expectedPorsi.box && (
                <p className="text-[10px] font-bold text-rose-500 mt-2 text-center">⚠️ Selisih {Math.abs(expectedPorsi.box - receivedBox)} Box</p>
              )}
            </div>
            <div>
              <label className="block text-center text-xs font-extrabold text-blue-500 uppercase tracking-widest mb-3">🍲 Prasmanan Diterima</label>
              <input type="number" min="0" value={receivedPrasmanan} onChange={(e) => setReceivedPrasmanan(parseInt(e.target.value) || 0)} className="w-full text-center text-3xl font-black px-4 py-6 bg-blue-50 border border-blue-100 rounded-3xl outline-none focus:ring-4 focus:ring-blue-500/20 text-blue-700 transition-all" />
              {expectedPorsi.prasmanan > 0 && receivedPrasmanan !== expectedPorsi.prasmanan && (
                <p className="text-[10px] font-bold text-rose-500 mt-2 text-center">⚠️ Selisih {Math.abs(expectedPorsi.prasmanan - receivedPrasmanan)} Porsi</p>
              )}
            </div>
            <div>
              <label className="block text-center text-xs font-extrabold text-purple-600 uppercase tracking-widest mb-3">🎁 Kompensasi Diterima</label>
              <input type="number" min="0" value={receivedKompensasi} onChange={(e) => setReceivedKompensasi(parseInt(e.target.value) || 0)} className="w-full text-center text-3xl font-black px-4 py-6 bg-purple-50 border border-purple-100 rounded-3xl outline-none focus:ring-4 focus:ring-purple-500/20 text-purple-700 transition-all" />
              {expectedPorsi.kompensasi > 0 && receivedKompensasi !== expectedPorsi.kompensasi && (
                <p className="text-[10px] font-bold text-rose-500 mt-2 text-center">⚠️ Selisih {Math.abs(expectedPorsi.kompensasi - receivedKompensasi)} Porsi</p>
              )}
            </div>
          </div>

          <div className="space-y-6 mt-auto">
            <div>
              <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Kondisi Makanan</label>
              <select value={condition} onChange={(e) => setCondition(e.target.value)} className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 text-sm appearance-none">
                <option value="Baik & Lengkap">✅ Baik & Lengkap</option>
                <option value="Kemasan Rusak">⚠️ Ada Kemasan Rusak</option>
                <option value="Basi / Tidak Layak">❌ Basi / Tidak Layak Konsumsi</option>
              </select>
            </div>
            
            <div>
              <label className="block text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-2">Catatan / Laporan Kerusakan</label>
              <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opsional: Tuliskan nama supir atau detail jika ada makanan yang rusak..." className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl font-medium text-slate-600 outline-none focus:ring-2 focus:ring-blue-500 text-sm" />
            </div>

            <button 
              onClick={handleSubmitQC} 
              disabled={loading}
              className={`w-full py-4 font-bold rounded-2xl shadow-xl transition-all active:scale-95 ${qcStatus === 'Selesai' ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/30' : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-600/30'}`}
            >
              {loading ? 'Menyimpan...' : qcStatus === 'Selesai' ? '🔄 Perbarui Laporan QC' : 'Kunci & Simpan Laporan QC'}
            </button>
          </div>
          
        </div>

      </div>
    </PantryLayout>
  );
}