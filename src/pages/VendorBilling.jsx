import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import AdminLayout from '../components/AdminLayout';

export default function VendorBilling() {
  const [vendors, setVendors] = useState([]);
  const [selectedVendor, setSelectedVendor] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  
  const [loading, setLoading] = useState(false);
  const [billingData, setBillingData] = useState(null);
  const [penaltyAmount, setPenaltyAmount] = useState(0);
  const [invoiceStatus, setInvoiceStatus] = useState('');
  const [isAuthorized, setIsAuthorized] = useState(false);

  useEffect(() => {
    checkUserAccessAndFetch();
  }, []);

  const checkUserAccessAndFetch = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        window.location.href = '/login';
        return;
      }

      const { data: profile } = await supabase.from('profiles').select('role, satdik_id').eq('id', user.id).single();

      const role = profile?.role;
      const satdik = profile?.satdik_id;
      const isAdmin = role === 'admin';
      const isKoordinatorPantry = role === 'pantry' && satdik === 'Koordinator Pantry';

      if (isAdmin || isKoordinatorPantry) {
        setIsAuthorized(true);
        fetchVendors();
      } else {
        alert("⚠️ Akses Dibatasi!\n\nHalaman ini hanya khusus untuk Admin dan Koordinator Pantry.");
        window.location.href = '/'; 
      }
    } catch (err) {
      console.error("Gagal memverifikasi hak akses:", err);
    }
  };

  const fetchVendors = async () => {
    const { data } = await supabase.from('vendors').select('*');
    if (data) setVendors(data);
  };

  const formatRupiah = (angka) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(angka || 0);
  };

  const formatTanggalIndo = (tgl) => {
    if (!tgl) return '';
    return new Date(tgl + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  const handleCalculateBilling = async () => {
    if (!selectedVendor || !startDate || !endDate) return alert("Lengkapi Vendor dan Rentang Tanggal!");
    if (new Date(startDate) > new Date(endDate)) return alert("Tanggal Akhir harus lebih besar dari Tanggal Mulai!");

    setLoading(true);
    try {
      const vendorData = vendors.find(v => v.id === selectedVendor);

      const { data: existingInvoices, error: invError } = await supabase
        .from('vendor_invoices')
        .select('*')
        .eq('vendor_id', selectedVendor)
        .eq('start_date', startDate)
        .eq('end_date', endDate)
        .eq('status', 'Terkunci');

      if (invError) throw invError;

      const { data: orders, error } = await supabase
        .from('vendor_orders')
        .select('*')
        .eq('vendor_id', selectedVendor)
        .eq('qc_status', 'Selesai')
        .gte('order_date', startDate)
        .lte('order_date', endDate);

      if (error) throw error;

      if (!orders || orders.length === 0) {
        alert("Tidak ada data penerimaan katering yang lolos QC pada rentang tanggal tersebut.");
        setBillingData(null);
        setLoading(false);
        return;
      }

      const { data: satdikOrders, error: satdikErr } = await supabase
        .from('orders')
        .select('*')
        .gte('order_date', startDate)
        .lte('order_date', endDate);

      if (satdikErr) throw satdikErr;

      // --- 🌟 1. IDENTIFIKASI OTOMATIS TUGAS VENDOR (RENDAH / TINGGI) ---
      let handlesPegawai = orders.some(o => (o.target_pegawai || 0) > 0);
      let handlesRendah = orders.some(o => (o.target_rendah || 0) > 0);
      let handlesTinggi = orders.some(o => (o.target_tinggi || 0) > 0);

      const allowedTiers = [];
      if (handlesPegawai) allowedTiers.push('pegawai');
      if (handlesRendah) allowedTiers.push('rendah');
      if (handlesTinggi) allowedTiers.push('tinggi');

      // Fungsi penentu tier bawaan masing-masing unit/satdik
      const getBaseTier = (satdikName, classNameStr = '') => {
        const name = satdikName.toLowerCase();
        if (name.includes('kepegawaian') || name.includes('pegawai') || name === 'hrd') return 'pegawai';
        if (name.includes('tsanawiyah') || name.includes('aliyah') || name === 'mts' || name === 'ma') return 'tinggi';
        if (name.includes('ibtidaiyah') || name === 'mi') {
          const cls = classNameStr.toLowerCase();
          if (cls.includes('4') || cls.includes('5') || cls.includes('6')) return 'tinggi';
          return 'rendah';
        }
        return 'rendah'; // Default untuk KB & RA
      };

      // Filter: Buang unit/satdik yang bukan jatah vendor ini
      const validSatdikOrders = satdikOrders.filter(ord => {
        const rawSatdik = ord.satdik_id || 'Lainnya';
        const satdikName = rawSatdik === 'KEPEGAWAIAN' ? 'HRD / Kepegawaian' : rawSatdik;
        const baseTier = getBaseTier(satdikName, ord.class_name);
        return allowedTiers.includes(baseTier);
      });
      // -------------------------------------------------------------------

      // 🌟 2. Ekstrak Total Kompensasi (HANYA DARI UNIT MILIK VENDOR INI)
      let dailyKompensasiMap = {};
      validSatdikOrders.forEach(ord => {
        if (ord.serve_type === 'Snack Box Kompensasi') {
          const qty = Number(ord.porsi_masak ?? ord.total_netto ?? 0);
          if (!dailyKompensasiMap[ord.order_date]) dailyKompensasiMap[ord.order_date] = 0;
          dailyKompensasiMap[ord.order_date] += qty;
        }
      });

      let totalBox = 0, totalPrasmanan = 0, totalDefect = 0;
      let validPegawai = 0, validRendah = 0, validTinggi = 0, validKompensasi = 0;
      let qcNotesList = [];
      let dailyDetailsMap = {}; 

      const pricePegawai = vendorData.price_pegawai || 0;
      const priceRendah = vendorData.price_rendah || 0;
      const priceTinggi = vendorData.price_tinggi || 0;
      const priceKompensasi = vendorData.price_kompensasi || 15000;

      orders.forEach(o => {
        const tgl = o.order_date;
        const targetBox = o.box_qty || 0;
        const actualBox = o.actual_box_qty || 0;
        const targetPras = o.prasmanan_qty || 0;
        const actualPras = o.actual_prasmanan_qty || 0;

        const boxRatio = targetBox > 0 ? (actualBox / targetBox) : 1;
        const prasRatio = targetPras > 0 ? (actualPras / targetPras) : 1;

        totalBox += actualBox;
        totalPrasmanan += actualPras;
        totalDefect += (o.defect_qty || 0);

        const pegTarget = o.target_pegawai || 0;
        const rendahTarget = o.target_rendah || 0;
        const tinggiTarget = o.target_tinggi || 0;
        
        // --- 🌟 3. KOMPENSASI DIAMBIL LANGSUNG DARI INPUT QC BARU ---
        const kompTarget = o.kompensasi_qty || dailyKompensasiMap[tgl] || 0;
        const kompValid = (o.actual_kompensasi_qty !== undefined && o.actual_kompensasi_qty !== null) 
                          ? o.actual_kompensasi_qty 
                          : Math.round(kompTarget * boxRatio);
                          
        const pegValid = Math.round(pegTarget * boxRatio);
        
        const sisaBoxActual = actualBox - pegValid;
        const sisaBoxTarget = targetBox - pegTarget;
        const subBoxRatio = sisaBoxTarget > 0 ? (Math.max(0, sisaBoxActual) / sisaBoxTarget) : boxRatio;

        const rendahValid = Math.round(rendahTarget * (rendahTarget > 0 && rendahTarget <= targetBox ? subBoxRatio : prasRatio));
        const tinggiValid = Math.round(tinggiTarget * prasRatio);

        validPegawai += pegValid;
        validRendah += rendahValid;
        validTinggi += tinggiValid;
        validKompensasi += kompValid;

        if (o.qc_notes && o.qc_notes.trim() !== '') {
          qcNotesList.push(`Tgl ${formatTanggalIndo(o.order_date)}: ${o.qc_notes}`);
        }

        dailyDetailsMap[tgl] = {
          date: tgl, pegawai: pegValid, rendah: rendahValid, tinggi: tinggiValid, kompensasi: kompValid
        };
      });

      let formattedDailyDetails = [];

      Object.keys(dailyDetailsMap).sort().forEach(tgl => {
        const vendorDay = dailyDetailsMap[tgl];
        
        // 🌟 4. LOOPING HANYA PADA SATDIK YANG LOLOS FILTER VENDOR
        const dayOrders = validSatdikOrders.filter(ord => ord.order_date === tgl);

        let satdikMap = {};

        dayOrders.forEach(ord => {
          const rawSatdik = ord.satdik_id || 'Lainnya';
          const satdikName = rawSatdik === 'KEPEGAWAIAN' ? 'HRD / Kepegawaian' : rawSatdik;
          const qty = Number(ord.porsi_masak !== null && ord.porsi_masak !== undefined ? ord.porsi_masak : ord.total_netto || 0);
          if (qty <= 0) return;

          let tier = 'rendah';
          let price = priceRendah;
          let displaySatdikName = satdikName;
          
          const baseTier = getBaseTier(satdikName, ord.class_name);
          tier = baseTier; 
          
          if (baseTier === 'pegawai') price = pricePegawai;
          if (baseTier === 'rendah') {
             price = priceRendah;
             displaySatdikName = satdikName.includes('Ibtidaiyah') ? 'Madrasah Ibtidaiyah (Kls 1,2,3)' : satdikName;
          }
          if (baseTier === 'tinggi') {
             price = priceTinggi;
             displaySatdikName = satdikName.includes('Ibtidaiyah') ? 'Madrasah Ibtidaiyah (Kls 4,5,6)' : satdikName;
          }

          if (ord.serve_type === 'Snack Box Kompensasi') {
            tier = 'kompensasi'; // Kategori terpisah untuk proporsi pembagian
            price = priceKompensasi;
            displaySatdikName = displaySatdikName + ' (Komp. Snack Box)';
          }

          if (!satdikMap[displaySatdikName]) satdikMap[displaySatdikName] = { satdik: displaySatdikName, tier, rawQty: 0, price };
          satdikMap[displaySatdikName].rawQty += qty;
        });

        let tierTotals = { pegawai: 0, rendah: 0, tinggi: 0, kompensasi: 0 };
        Object.values(satdikMap).forEach(item => {
          tierTotals[item.tier] += item.rawQty;
        });

        let itemsForDay = [];
        Object.values(satdikMap).forEach(item => {
          let finalQty = item.rawQty;
          
          if (tierTotals[item.tier] > 0) {
            const ratio = item.rawQty / tierTotals[item.tier];
            finalQty = Math.round(vendorDay[item.tier] * ratio);
          }

          if (finalQty > 0) {
            itemsForDay.push({ satdik: item.satdik, qty: finalQty, price: item.price, subtotal: finalQty * item.price });
          }
        });

        if (itemsForDay.length > 0) {
          formattedDailyDetails.push({ date: tgl, items: itemsForDay.sort((a, b) => a.satdik.localeCompare(b.satdik)) });
        }
      });

      const subPegawai = validPegawai * pricePegawai;
      const subRendah = validRendah * priceRendah;
      const subTinggi = validTinggi * priceTinggi;
      const subKompensasi = validKompensasi * priceKompensasi; 
      const subtotal = subPegawai + subRendah + subTinggi + subKompensasi;

      setBillingData({
        vendor: vendorData, orders: orders, totalBox, totalPrasmanan, totalDefect,
        totalPegawai: validPegawai, totalRendah: validRendah, totalTinggi: validTinggi, totalKompensasi: validKompensasi,
        pricePegawai, priceRendah, priceTinggi, priceKompensasi,
        subPegawai, subRendah, subTinggi, subKompensasi, subtotal,
        qcNotesList, dailyDetails: formattedDailyDetails
      });

      if (existingInvoices && existingInvoices.length > 0) {
        const savedInv = existingInvoices[0];
        setPenaltyAmount(savedInv.penalty_amount || 0);
        setInvoiceStatus('Terkunci');
      } else {
        setPenaltyAmount(0);
        setInvoiceStatus('Draft');
      }

    } catch (error) {
      alert("Gagal menghitung tagihan: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveInvoice = async () => {
    if (!billingData) return;
    setLoading(true);
    try {
      const invoiceNumber = `INV/MIJ/${new Date().getFullYear()}/${new Date().getMonth()+1}/${Math.floor(Math.random() * 10000)}`;
      const grandTotal = billingData.subtotal - penaltyAmount;

      const { error } = await supabase.from('vendor_invoices').insert([{
        vendor_id: billingData.vendor.id, invoice_number: invoiceNumber, start_date: startDate, end_date: endDate,
        total_box_qty: billingData.totalBox, total_prasmanan_qty: billingData.totalPrasmanan, total_defect_qty: billingData.totalDefect,
        subtotal: billingData.subtotal, penalty_amount: penaltyAmount, grand_total: grandTotal, status: 'Terkunci'
      }]);

      if (error) throw error;
      
      alert(`Tagihan Berhasil Disimpan! Nomor Tagihan: ${invoiceNumber}`);
      setInvoiceStatus('Terkunci');
    } catch (error) {
      alert("Gagal menyimpan invoice: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    const printContent = document.getElementById('printable-bast-area').innerHTML;
    const printWindow = window.open('', '_blank', 'height=900,width=1100');
    
    const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]')).map(node => node.outerHTML).join('\n');
    
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Cetak BAST & Invoice Resmi - F4</title>
          ${styles}
          <style>
            @page { size: 210mm 330mm portrait; margin: 0 !important; }
            * { box-sizing: border-box !important; }
            html, body { background: white !important; color: black !important; font-family: sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; margin: 0 !important; padding: 0 !important; width: 210mm !important; height: 330mm !important; overflow: hidden; }
            .f4-page { width: 210mm !important; height: 330mm !important; display: flex; flex-direction: column; justify-content: space-between; background: white !important; margin: 0 !important; padding: 0 !important; }
          </style>
        </head>
        <body>
          <div class="f4-page">
            ${printContent}
          </div>
          <script>
            window.onload = () => { setTimeout(() => { window.focus(); window.print(); window.close(); }, 600); };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const grandTotal = billingData ? billingData.subtotal - penaltyAmount : 0;

  if (!isAuthorized) {
    return (
      <div className="flex justify-center items-center h-screen bg-slate-50">
        <p className="font-bold text-slate-500 animate-pulse text-sm">Memeriksa hak akses portal...</p>
      </div>
    );
  }

  return (
    <AdminLayout title="Rekonsiliasi & Tagihan Vendor">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 flex flex-col h-fit">
          <h3 className="text-xl font-bold text-slate-800 border-b border-slate-100 pb-4 mb-6">Tarik Data Tagihan</h3>
          
          <div className="space-y-5">
            <div>
              <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Pilih Vendor Katering</label>
              <select value={selectedVendor} onChange={(e) => setSelectedVendor(e.target.value)} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-sm text-slate-700 focus:ring-2 focus:ring-blue-500">
                <option value="">-- Vendor --</option>
                {vendors.map(v => <option key={v.id} value={v.id}>{v.brand}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Mulai Tgl</label>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full px-3 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-sm text-slate-700 focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Sampai Tgl</label>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full px-3 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-sm text-slate-700 focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>

            <button onClick={handleCalculateBilling} disabled={loading} className="w-full py-3.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl shadow-lg shadow-slate-800/20 transition-all active:scale-95 mt-4">
              {loading ? "Menghitung..." : "🔄 Kalkulasi Tagihan"}
            </button>
          </div>
        </div>

        <div className="lg:col-span-2 bg-slate-50 p-8 rounded-[2rem] border border-slate-200 shadow-inner flex flex-col relative min-h-[500px]">
          {!billingData ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
              <span className="text-6xl mb-4">🧾</span>
              <p className="font-bold">Silakan tarik data tagihan di kolom kiri.</p>
            </div>
          ) : (
            <div className="flex flex-col h-full">
              <div className="flex justify-between items-start mb-6 border-b border-slate-200 pb-6">
                <div>
                  <h3 className="text-2xl font-black text-slate-800">Draf Penagihan Katering</h3>
                  <p className="text-sm font-medium text-slate-500">{billingData.vendor.brand} • Periode: {formatTanggalIndo(startDate)} - {formatTanggalIndo(endDate)}</p>
                </div>
                {invoiceStatus === 'Terkunci' && (
                  <span className="bg-emerald-100 text-emerald-700 font-bold px-4 py-2 rounded-xl text-sm">✅ Terkunci Permanen</span>
                )}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm text-center">
                  <p className="text-[10px] font-extrabold text-slate-400 uppercase">Valid Box</p>
                  <p className="text-xl font-black text-slate-700">{billingData.totalBox}</p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm text-center">
                  <p className="text-[10px] font-extrabold text-slate-400 uppercase">Valid Prasmanan</p>
                  <p className="text-xl font-black text-slate-700">{billingData.totalPrasmanan}</p>
                </div>
                <div className="bg-rose-50 p-4 rounded-xl border border-rose-100 shadow-sm text-center">
                  <p className="text-[10px] font-extrabold text-rose-400 uppercase">Cacat / Defect</p>
                  <p className="text-xl font-black text-rose-600">{billingData.totalDefect}</p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm text-center">
                  <p className="text-[10px] font-extrabold text-slate-400 uppercase">Total Subtotal</p>
                  <p className="text-sm font-black text-slate-700 mt-1">{formatRupiah(billingData.subtotal)}</p>
                </div>
              </div>

              <div className="bg-white p-6 rounded-2xl border border-slate-200 mb-6 flex items-center justify-between shadow-sm">
                <div>
                  <h4 className="font-bold text-slate-800">Pemotongan / Denda (Jika Ada)</h4>
                  <p className="text-xs text-slate-500 font-medium">Berdasarkan total cacat ({billingData.totalDefect} porsi) & QC notes.</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-black text-slate-400">Rp</span>
                  <input 
                    type="number" min="0" disabled={invoiceStatus === 'Terkunci'} value={penaltyAmount} onChange={(e) => setPenaltyAmount(parseInt(e.target.value) || 0)} 
                    className="w-40 px-4 py-2 bg-rose-50 border border-rose-200 rounded-xl outline-none font-black text-rose-600 text-right focus:ring-2 focus:ring-rose-500 disabled:opacity-50" 
                  />
                </div>
              </div>

              <div className="bg-blue-600 p-6 rounded-2xl text-white flex justify-between items-center shadow-lg shadow-blue-600/30 mb-8">
                <div>
                  <p className="text-[10px] font-extrabold text-blue-200 uppercase tracking-widest">Grand Total Dibayarkan</p>
                  <p className="text-3xl font-black">{formatRupiah(grandTotal)}</p>
                </div>
              </div>

              <div className="mt-auto flex gap-4">
                {invoiceStatus !== 'Terkunci' ? (
                  <button onClick={handleSaveInvoice} className="flex-1 py-4 bg-emerald-500 hover:bg-emerald-600 text-white font-black rounded-xl shadow-lg shadow-emerald-500/30 transition-all active:scale-95">
                    💾 Kunci & Simpan Tagihan
                  </button>
                ) : (
                  <button onClick={handlePrint} className="flex-1 py-4 bg-slate-800 hover:bg-slate-700 text-white font-black rounded-xl shadow-lg shadow-slate-800/30 transition-all active:scale-95 flex items-center justify-center gap-2">
                    🖨️ Cetak Dokumen BAST & Invoice Resmi
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {billingData && (
        <div id="printable-bast-area" className="hidden w-[210mm] h-[330mm] flex flex-col justify-between bg-white text-xs m-0 p-0">
          <div className="w-full m-0 p-0"><img src={`${window.location.origin}/images/headerkop.png`} alt="Kop Surat Atas" className="w-full h-auto object-cover block m-0 p-0" /></div>

          <div className="px-8 py-2 flex-1 flex flex-col justify-between w-full">
            <div className="w-full">
              <div className="text-center mb-3 border-b-2 border-black pb-2">
                <h1 className="text-base font-black uppercase">Berita Acara Serah Terima (BAST) & Rincian Tagihan</h1>
                <h2 className="text-xs font-bold mt-0.5">Layanan Katering Madrasah Istiqlal Jakarta</h2>
                <p className="text-[11px] mt-0.5">Periode Layanan: {formatTanggalIndo(startDate)} s.d {formatTanggalIndo(endDate)}</p>
              </div>

              <div className="mb-2 text-xs">
                <p className="font-bold">Kepada Yth,</p>
                <p className="font-bold text-sm">{billingData.vendor.brand}</p>
                <p>{billingData.vendor.name}</p>
                <p>{billingData.vendor.address}</p>
                <p>WA: +{billingData.vendor.whatsapp_number}</p>
              </div>

              <p className="mb-2 text-xs font-medium">Berdasarkan hasil rekapitulasi QC (Quality Control) Dapur Pusat MIJ, berikut adalah rincian tagihan katering harian yang telah disetujui:</p>

              <table className="w-full text-left border-collapse border border-black mb-2 text-xs">
                <thead>
                  <tr className="bg-gray-200">
                    <th className="border border-black py-1 px-2 text-center w-28">Tanggal</th>
                    <th className="border border-black py-1 px-2">Satuan Pendidikan / Unit</th>
                    <th className="border border-black py-1 px-2 text-center w-16">Jml Porsi</th>
                    <th className="border border-black py-1 px-2 text-right">Harga Satuan</th>
                    <th className="border border-black py-1 px-2 text-right">Total (Rp)</th>
                  </tr>
                </thead>
                <tbody>
                  {billingData.dailyDetails.map((day, dIndex) => {
                    const items = day.items || [];
                    if (items.length === 0) return null;
                    return items.map((item, rIndex) => (
                      <tr key={`${dIndex}-${rIndex}`}>
                        {rIndex === 0 && (
                          <td className="border border-black py-1 px-2 text-center font-bold align-top bg-white" rowSpan={items.length}>
                            {formatTanggalIndo(day.date)}
                          </td>
                        )}
                        <td className="border border-black py-1 px-2">{item.satdik}</td>
                        <td className="border border-black py-1 px-2 text-center">{item.qty}</td>
                        <td className="border border-black py-1 px-2 text-right">{formatRupiah(item.price)}</td>
                        <td className="border border-black py-1 px-2 text-right font-medium">{formatRupiah(item.subtotal)}</td>
                      </tr>
                    ));
                  })}
                  <tr className="border-t-2 border-black bg-gray-50">
                    <td colSpan="4" className="border border-black py-1 px-2 text-right font-bold uppercase">Subtotal Tagihan</td>
                    <td className="border border-black py-1 px-2 text-right font-black">{formatRupiah(billingData.subtotal)}</td>
                  </tr>
                  {penaltyAmount > 0 && (
                    <tr>
                      <td colSpan="4" className="border border-black py-1 px-2 text-right font-bold italic text-rose-600">Dikurangi: Penyesuaian/Denda QC (Total Defect: {billingData.totalDefect} Porsi)</td>
                      <td className="border border-black py-1 px-2 text-right font-black text-rose-600">- {formatRupiah(penaltyAmount)}</td>
                    </tr>
                  )}
                  <tr>
                    <td colSpan="4" className="border border-black py-1.5 px-2 text-right font-black uppercase bg-gray-200">Total Dibayarkan (Grand Total)</td>
                    <td className="border border-black py-1.5 px-2 text-right font-black text-sm bg-gray-200">{formatRupiah(grandTotal)}</td>
                  </tr>
                </tbody>
              </table>

              {billingData.qcNotesList.length > 0 && (
                <div className="mb-2 text-[11px]">
                  <p className="font-bold underline mb-0.5">Catatan Evaluasi / Kerusakan (QC):</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {billingData.qcNotesList.map((note, idx) => <li key={idx}>{note}</li>)}
                  </ul>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-8 text-center pt-2 w-full">
              <div><p className="mb-10 text-xs">Pihak Pertama (MIJ),</p><p className="font-bold underline text-xs">M. Ibrahim, S.Pd</p><p className="text-[11px]">Kabag TU & Umum</p></div>
              <div><p className="mb-10 text-xs">Pihak Kedua (Mitra Katering),</p><p className="font-bold underline text-xs">......................................</p><p className="text-[11px]">{billingData.vendor.brand}</p></div>
            </div>
          </div>

          <div className="w-full m-0 p-0"><img src={`${window.location.origin}/images/footerkop.png`} alt="Footer Kop Surat" className="w-full h-auto object-cover block m-0 p-0" /></div>
        </div>
      )}
    </AdminLayout>
  );
}