import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import PantryLayout from '../components/PantryLayout';

export default function PantryVendorOrder() {
  const [vendors, setVendors] = useState([]);
  const [selectedVendor, setSelectedVendor] = useState('');
  const [orderDate, setOrderDate] = useState('');
  
  // State untuk menyimpan hasil kalkulasi mesin
  const [calcResult, setCalcResult] = useState({ box: 0, prasmanan: 0, total: 0 });
  const [messageFormat, setMessageFormat] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchVendors();
  }, []);

  const fetchVendors = async () => {
    const { data } = await supabase.from('vendors').select('*');
    if (data) setVendors(data);
  };

  // FUNGSI SUPER: Menghitung otomatis berdasarkan Mapping
  const handleCalculate = async () => {
    if (!orderDate) return alert('Silakan pilih Tanggal Pesanan!');
    if (!selectedVendor) return alert('Silakan pilih Mitra Vendor!');
    
    setLoading(true);
    try {
      // 1. Tarik aturan Mapping (Routing) dari database
      const { data: routings } = await supabase.from('vendor_routing').select('*');
      
      // 2. Tarik semua pesanan dari Wakasis di tanggal tersebut
      const { data: orders } = await supabase.from('orders').eq('order_date', orderDate);
      
      let sumBox = 0;
      let sumPrasmanan = 0;

      // 3. Mesin Pencocokan (Matchmaking)
      if (orders && routings) {
        orders.forEach(order => {
          // Cari vendor mana yang memegang satdik/kelas ini
          const route = routings.find(r => r.satdik_id === order.satdik_id);
          
          // Jika cocok dengan vendor yang sedang dipilih di layar
          if (route && route.vendor_id === selectedVendor) {
            // Cek tipe penyajian dan jumlahkan
            if (order.serve_type.toLowerCase().includes('box')) {
              sumBox += (order.total_netto || 0);
            } else {
              sumPrasmanan += (order.total_netto || 0);
            }
          }
        });
      }

      const grandTotal = sumBox + sumPrasmanan;
      setCalcResult({ box: sumBox, prasmanan: sumPrasmanan, total: grandTotal });

      if (grandTotal === 0) {
        alert("Tidak ada pesanan dari unit/kelas yang di-mapping ke vendor ini pada tanggal tersebut.");
        setMessageFormat('');
        return;
      }

      // 4. Buat Draf WA Otomatis
      const vendorData = vendors.find(v => v.id === selectedVendor);
      const template = `Halo *${vendorData?.brand || 'Mitra Katering'}*,\n\nBerikut adalah Surat Pesanan Resmi (PO) Katering MIJ untuk:\n📅 Tanggal: *${orderDate}*\n\n*--- RINCIAN PENYAJIAN ---*\n🍱 Format Box: *${sumBox} Porsi*\n🍲 Format Prasmanan: *${sumPrasmanan} Porsi*\n\n*📦 GRAND TOTAL = ${grandTotal} Porsi*\n\nSesuai dengan mapping unit/kelas yang telah ditetapkan. Mohon disiapkan dengan baik dan dikirim tepat waktu ke Dapur Pusat MIJ.\n\nTerima kasih! 🙏`;
      
      setMessageFormat(template);
    } catch (error) {
      alert("Gagal menghitung mapping: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleKirimPO = async () => {
    if (calcResult.total === 0) return alert('Kalkulasi masih kosong!');
    
    setLoading(true);
    try {
      // 1. Simpan data PO resmi ke database (Tabel vendor_orders)
      const { error } = await supabase.from('vendor_orders').insert([{
        order_date: orderDate,
        vendor_id: selectedVendor,
        box_qty: calcResult.box,
        prasmanan_qty: calcResult.prasmanan
      }]);
      
      if (error) throw error;

      // 2. Buka WhatsApp
      const vendorData = vendors.find(v => v.id === selectedVendor);
      const encodedMessage = encodeURIComponent(messageFormat);
      window.open(`https://wa.me/${vendorData?.whatsapp_number}?text=${encodedMessage}`, '_blank');
      
      alert("PO Berhasil Disimpan ke Database dan diteruskan ke WhatsApp!");
    } catch (error) {
      alert("Gagal menyimpan PO: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <PantryLayout title="Distribusi Pesanan ke Vendor">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* KOLOM KIRI: PILIH TANGGAL & VENDOR */}
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
          <div className="mb-6 border-b border-slate-100 pb-4">
            <h3 className="text-xl font-bold text-slate-800">Sistem Tarik Data Otomatis</h3>
            <p className="text-xs text-slate-500 mt-1 font-medium">Data dihitung berdasarkan Mapping Unit (Wakasis) - Vendor.</p>
          </div>
          
          <div className="space-y-6">
            <div>
              <label className="block text-xs font-extrabold text-slate-400 uppercase mb-2">Pilih Tanggal Pesanan</label>
              <input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} className="w-full px-5 py-4 bg-slate-50 rounded-2xl outline-none font-bold text-slate-700" />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-400 uppercase mb-2">Pilih Vendor Tujuan</label>
              <select value={selectedVendor} onChange={(e) => setSelectedVendor(e.target.value)} className="w-full px-5 py-4 bg-slate-50 rounded-2xl outline-none font-bold text-slate-700 appearance-none">
                <option value="">-- Pilih Vendor Katering --</option>
                {vendors.map(v => <option key={v.id} value={v.id}>{v.brand}</option>)}
              </select>
            </div>
            
            <button onClick={handleCalculate} disabled={loading} className="w-full py-4 bg-slate-800 text-white rounded-2xl font-bold shadow-md hover:bg-slate-700 transition">
              {loading ? "Menarik Data Mapping..." : "🔄 Tarik Rekap Otomatis"}
            </button>
          </div>
        </div>

        {/* KOLOM KANAN: PREVIEW HASIL & KIRIM */}
        <div className="bg-orange-50 p-8 rounded-[2rem] border border-orange-100 flex flex-col h-full relative overflow-hidden">
          <h3 className="text-xl font-bold text-orange-800 mb-6 z-10 flex items-center gap-2"><span>📑</span> Draf Surat Pesanan (PO)</h3>
          
          <div className="flex-1 flex flex-col z-10">
            {messageFormat ? (
              <>
                <div className="bg-white/80 p-4 rounded-xl mb-4 border border-orange-200 flex justify-around text-center shadow-sm">
                  <div>
                    <p className="text-[10px] font-extrabold text-slate-400 uppercase">Jml Box</p>
                    <p className="text-2xl font-black text-orange-600">{calcResult.box}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-extrabold text-slate-400 uppercase">Jml Prasmanan</p>
                    <p className="text-2xl font-black text-orange-600">{calcResult.prasmanan}</p>
                  </div>
                </div>

                <textarea rows="8" readOnly value={messageFormat} className="w-full px-5 py-4 bg-white/80 rounded-2xl outline-none font-medium text-slate-700 text-sm resize-none mb-4" ></textarea>
                
                <button onClick={handleKirimPO} className="mt-auto w-full py-4 bg-orange-500 hover:bg-orange-600 text-white rounded-2xl font-bold flex justify-center items-center gap-2 shadow-lg transition">
                  <span className="text-xl">✈️</span> Simpan PO & Kirim WA
                </button>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-orange-600/50">
                <span className="text-6xl mb-4">🤖</span>
                <p className="text-sm font-bold text-center">Hasil kalkulasi mesin mapping<br/>akan muncul di sini.</p>
              </div>
            )}
          </div>
        </div>

      </div>
    </PantryLayout>
  );
}