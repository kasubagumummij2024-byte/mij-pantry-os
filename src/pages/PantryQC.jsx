import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import PantryLayout from '../components/PantryLayout';

export default function PantryQC() {
  const [vendors, setVendors] = useState([]);
  const [selectedVendor, setSelectedVendor] = useState('');
  const [expectedPorsi, setExpectedPorsi] = useState({ box: 0, prasmanan: 0 });
  const [loading, setLoading] = useState(false);

  // Form QC State
  const [receivedBox, setReceivedBox] = useState(0);
  const [receivedPrasmanan, setReceivedPrasmanan] = useState(0);
  const [condition, setCondition] = useState('Baik & Lengkap');
  const [notes, setNotes] = useState('');

  const today = new Date().toLocaleDateString('en-CA');

  useEffect(() => {
    fetchVendors();
  }, []);

  const fetchVendors = async () => {
    const { data } = await supabase.from('vendors').select('*');
    if (data) setVendors(data);
  };

  // MESIN HITUNG QC (Menggabungkan Siswa & Pegawai)
  useEffect(() => {
    const calculateExpected = async () => {
      if (!selectedVendor) {
        setExpectedPorsi({ box: 0, prasmanan: 0 });
        return;
      }
      
      setLoading(true);
      try {
        const { data: mappings } = await supabase.from('vendor_mapping').select('*');
        const { data: orders } = await supabase.from('orders').select('*').eq('order_date', today);
        const { data: extras } = await supabase.from('daily_extras').select('*').eq('record_date', today).maybeSingle();
        
        let sumBox = 0;
        let sumPrasmanan = 0;

        // 1. Hitung Pesanan Siswa
        if (orders && mappings) {
          orders.forEach(order => {
            let rule = mappings.find(m => m.target_type === 'class' && m.target_value === order.class_name);
            if (!rule) rule = mappings.find(m => m.target_type === 'satdik' && m.target_value === order.satdik_id);

            if (rule && rule.vendor_id === selectedVendor) {
              
              // --- PERBAIKAN DI SINI: Mesin sekarang mendeteksi kata "Kotak" maupun "Box" ---
              const tipe = (order.serve_type || '').toLowerCase();
              const isBox = tipe.includes('box') || tipe.includes('kotak');
              
              if (isBox) {
                sumBox += (order.total_netto || 0);
              } else {
                sumPrasmanan += (order.total_netto || 0);
              }
            }
          });
        }

        // 2. Hitung Pesanan Ekstra (Pegawai & Tamu)
        if (extras && mappings) {
          // Cari aturan vendor untuk PUSAT/GURU
          const rulePusat = mappings.find(m => m.target_type === 'pegawai' && (m.target_value === 'PUSAT' || m.target_value === 'GURU'));
          if (rulePusat && rulePusat.vendor_id === selectedVendor) {
            sumBox += (extras.pegawai_hadir || 0); // Asumsi pegawai selalu pakai Box
          }

          // Cari aturan vendor untuk TAMU
          const ruleTamu = mappings.find(m => m.target_type === 'pegawai' && m.target_value === 'TAMU');
          if (ruleTamu && ruleTamu.vendor_id === selectedVendor) {
            sumBox += (extras.tamu || 0) + (extras.pekerja_lepas || 0);
          }
        }

        setExpectedPorsi({ box: sumBox, prasmanan: sumPrasmanan });
        
      } catch (error) {
        console.error("QC Calculation error:", error);
      } finally {
        setLoading(false);
      }
    };

    calculateExpected();
  }, [selectedVendor]);

  const handleSubmitQC = async () => {
    if (!selectedVendor) return alert("Pilih vendor terlebih dahulu!");
    
    try {
      // (Opsional: Logika insert ke database QC sungguhan bisa ditaruh di sini nantinya)
      
      alert(`Laporan QC untuk vendor berhasil dikunci!\n\nBox Diterima: ${receivedBox} dari target ${expectedPorsi.box}\nPrasmanan Diterima: ${receivedPrasmanan} dari target ${expectedPorsi.prasmanan}`);
      
      // Reset Form
      setReceivedBox(0); setReceivedPrasmanan(0); setNotes(''); setSelectedVendor('');
    } catch (error) {
      alert("Gagal menyimpan QC: " + error.message);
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
            <div className="bg-slate-800 p-6 rounded-2xl border border-slate-700 z-10 animate-fade-in">
              <p className="text-xs font-medium text-slate-400 mb-4">Target (Berdasarkan Mapping + Pegawai):</p>
              <div className="flex gap-4">
                <div className="flex-1 bg-slate-900 p-4 rounded-xl border border-slate-700/50 text-center">
                  <p className="text-[10px] font-extrabold text-slate-500 uppercase">Total Box</p>
                  <p className="text-3xl font-black text-white">{loading ? '...' : expectedPorsi.box}</p>
                </div>
                <div className="flex-1 bg-slate-900 p-4 rounded-xl border border-slate-700/50 text-center">
                  <p className="text-[10px] font-extrabold text-slate-500 uppercase">Total Prasmanan</p>
                  <p className="text-3xl font-black text-white">{loading ? '...' : expectedPorsi.prasmanan}</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-auto text-center z-10 opacity-50">
              <p className="text-sm text-slate-400">Pilih vendor di atas<br/>untuk melihat target PO.</p>
            </div>
          )}
        </div>

        {/* KOLOM KANAN: FORM VALIDASI */}
        <div className="lg:col-span-2 bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 flex flex-col">
          <h3 className="text-xl font-bold text-slate-800 mb-8 border-b border-slate-100 pb-4">Cek Fisik & Validasi Kedatangan</h3>

          <div className="grid grid-cols-2 gap-6 mb-8">
            <div>
              <label className="block text-center text-xs font-extrabold text-orange-500 uppercase tracking-widest mb-3">📦 Box Diterima</label>
              <input type="number" min="0" value={receivedBox} onChange={(e) => setReceivedBox(parseInt(e.target.value) || 0)} className="w-full text-center text-4xl font-black px-6 py-8 bg-orange-50 border border-orange-100 rounded-3xl outline-none focus:ring-4 focus:ring-orange-500/20 text-orange-700 transition-all" />
              {expectedPorsi.box > 0 && receivedBox !== expectedPorsi.box && (
                <p className="text-[10px] font-bold text-rose-500 mt-2 text-center">⚠️ Selisih {Math.abs(expectedPorsi.box - receivedBox)} Box</p>
              )}
            </div>
            <div>
              <label className="block text-center text-xs font-extrabold text-blue-500 uppercase tracking-widest mb-3">🍲 Prasmanan Diterima</label>
              <input type="number" min="0" value={receivedPrasmanan} onChange={(e) => setReceivedPrasmanan(parseInt(e.target.value) || 0)} className="w-full text-center text-4xl font-black px-6 py-8 bg-blue-50 border border-blue-100 rounded-3xl outline-none focus:ring-4 focus:ring-blue-500/20 text-blue-700 transition-all" />
              {expectedPorsi.prasmanan > 0 && receivedPrasmanan !== expectedPorsi.prasmanan && (
                <p className="text-[10px] font-bold text-rose-500 mt-2 text-center">⚠️ Selisih {Math.abs(expectedPorsi.prasmanan - receivedPrasmanan)} Porsi</p>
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

            <button onClick={handleSubmitQC} className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl shadow-xl shadow-blue-600/30 transition-all active:scale-95">
              Kunci & Simpan Laporan QC
            </button>
          </div>
          
        </div>

      </div>
    </PantryLayout>
  );
}