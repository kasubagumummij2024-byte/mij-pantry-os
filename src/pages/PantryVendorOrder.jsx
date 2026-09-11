import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import PantryLayout from '../components/PantryLayout';

export default function PantryVendorOrder() {
  const [vendors, setVendors] = useState([]);
  const [selectedVendor, setSelectedVendor] = useState('');
  
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  
  const [calcResult, setCalcResult] = useState({ box: 0, prasmanan: 0, total: 0 });
  const [dailyResults, setDailyResults] = useState({}); 
  const [messageFormat, setMessageFormat] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchVendors();
  }, []);

  const fetchVendors = async () => {
    const { data } = await supabase.from('vendors').select('*');
    if (data) setVendors(data);
  };

  const formatTanggalIndo = (tgl) => {
    if (!tgl) return '';
    const dateObj = new Date(tgl + 'T00:00:00'); 
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    return dateObj.toLocaleDateString('id-ID', options);
  };

  const handleCalculate = async () => {
    if (!startDate || !endDate) return alert('Silakan pilih rentang Tanggal Mulai dan Tanggal Akhir!');
    if (new Date(startDate) > new Date(endDate)) return alert('Tanggal Akhir tidak boleh lebih kecil dari Tanggal Mulai!');
    if (!selectedVendor) return alert('Silakan pilih Mitra Vendor!');
    
    setLoading(true);
    try {
      const { data: mappings, error: mapError } = await supabase.from('vendor_mapping').select('*');
      if (mapError) throw mapError;
      
      const { data: orders, error: ordError } = await supabase
        .from('orders')
        .select('*')
        .gte('order_date', startDate)
        .lte('order_date', endDate);
        
      if (ordError) throw ordError;
      
      let sumBoxOverall = 0;
      let sumPrasmananOverall = 0;
      let tempDaily = {}; 
      let unprocessedDates = new Set();

      if (orders && mappings) {
        orders.forEach(order => {
          // --- REVISI LOGIKA PENCARI MATCHING (SINKRON DENGAN DATABASE & KEPEGAWAIAN) ---
        let matchedRule = mappings.find(m => m.target_type === 'Kelas Spesifik' && m.target_value === order.class_name);
        
        if (!matchedRule) {
          // Tangani khusus jika data order berasal dari Kepegawaian (dicocokkan dengan target 'Pusat' atau 'Grup Pegawai')
          let searchSatdik = order.satdik_id;
          if (searchSatdik === 'KEPEGAWAIAN') {
            matchedRule = mappings.find(m => (m.target_type === 'Unit Pendidikan' || m.target_type === 'Grup Pegawai') && (m.target_value === 'Pusat' || m.target_value.toLowerCase().includes('pegawai')));
          } else {
            matchedRule = mappings.find(m => m.target_type === 'Unit Pendidikan' && m.target_value === searchSatdik);
          }
        }
        // -------------------------------------------------------------------------------

          if (matchedRule && matchedRule.vendor_id === selectedVendor) {
            
            if (!order.status || order.status === 'Menunggu') {
              unprocessedDates.add(order.order_date);
            }

            const tgl = order.order_date;
            
            if (!tempDaily[tgl]) {
              tempDaily[tgl] = { 
                box: 0, prasmanan: 0, total: 0, 
                pegawai: 0, rendah: 0, tinggi: 0,
                satdik: {}, groupedNotes: {} // 🌟 Menggunakan object cerdas untuk grouping
              };
            }
            const satdikName = order.satdik_id || 'Umum';
            if (!tempDaily[tgl].satdik[satdikName]) {
              tempDaily[tgl].satdik[satdikName] = { box: 0, prasmanan: 0 };
            }

            const tipe = (order.serve_type || '').toLowerCase();
            const netto = order.porsi_masak != null ? order.porsi_masak : (order.total_netto || 0);

            // --- LOGIKA BARU: Grouping Catatan Khusus agar Elegan & Tidak Repetitif ---
            const notes = (order.special_request || order.catatan || '').trim();
            if (notes !== '' && notes !== 'Libur' && notes !== 'Menu Standar') {
              const targetName = order.class_name || 'Umum';
              
              if (!tempDaily[tgl].groupedNotes[notes]) {
                tempDaily[tgl].groupedNotes[notes] = {};
              }
              if (!tempDaily[tgl].groupedNotes[notes][satdikName]) {
                tempDaily[tgl].groupedNotes[notes][satdikName] = [];
              }
              // Kumpulkan nama kelas ke dalam kelompok teks catatannya
              tempDaily[tgl].groupedNotes[notes][satdikName].push(targetName);
            }
            // -------------------------------------------------------------------------
            
            // 1. Catat Format Penyajian (Box/Prasmanan) untuk kebutuhan Dapur & Vendor
            const isBox = tipe.includes('box') || tipe.includes('kotak');
            if (isBox) {
              tempDaily[tgl].box += netto;
              tempDaily[tgl].satdik[satdikName].box += netto; 
              sumBoxOverall += netto;
            } else {
              tempDaily[tgl].prasmanan += netto;
              tempDaily[tgl].satdik[satdikName].prasmanan += netto; 
              sumPrasmananOverall += netto;
            }
            tempDaily[tgl].total += netto;

            // --- KODE PEMILAH TUNGGAL DAN FINAL ---
          const rawSatdik = order.satdik_id || '';
          const rawKelas = order.class_name || '';
          
          const satdikUP = rawSatdik.toUpperCase().replace(/\s+/g, ' ').trim(); 
          const kelasUP = rawKelas.toUpperCase().replace(/\s+/g, ' ').trim();
          
          const KELAS_RENDAH = [
            'A6', 'BB 1', 'BB 2', 'BK 1', 'BK 2', 
            'A1', 'A2', 'A3', 'A4', 'A5', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6',
            '1A', '1B', '1C', '2A', '2B', '2C', '3A', '3B', '3C'
          ];

          const KELAS_TINGGI = [
            '4A', '4B', '5A', '5B', '5C', '6A', '6B', 
            '7A', '7B', '7C', '8A', '8B', '8C', '9A', '9B', '9C',
            'X-A', 'X-B', 'XI-A', 'XI-B', 'XII-A', 'XII-B'
          ];
          
          let category = 'tinggi'; 

          if (satdikUP === 'KEPEGAWAIAN' || satdikUP === 'PUSAT' || satdikUP.includes('PEGAWAI')) {
            category = 'pegawai';
          } 
          else if (KELAS_RENDAH.includes(kelasUP)) {
            category = 'rendah';
          } 
          else if (KELAS_TINGGI.includes(kelasUP)) {
            category = 'tinggi';
          } 
          else {
            if (satdikUP.includes('KB') || satdikUP.includes('RA') || satdikUP.includes('BERMAIN') || satdikUP.includes('RAUDHATUL')) {
              category = 'rendah';
            } else if (satdikUP.includes('MTS') || satdikUP.includes('TSANAWIYAH') || satdikUP.includes('MA') || satdikUP.includes('ALIYAH')) {
              category = 'tinggi';
            } else if (satdikUP.includes('MI') || satdikUP.includes('IBTIDAIYAH')) {
              const classNum = parseInt(kelasUP.replace(/[^0-9]/g, '')) || 0;
              category = (classNum >= 1 && classNum <= 3) ? 'rendah' : 'tinggi';
            }
          }

          console.log(`[RADAR FINAL] Kelas: "${kelasUP}" -> Masuk ke Keranjang: ${category}`);

          if (category === 'pegawai') tempDaily[tgl].pegawai += netto;
          else if (category === 'rendah') tempDaily[tgl].rendah += netto;
          else tempDaily[tgl].tinggi += netto;
          // -------------------------------------------------------------
          }
        });
      }

      if (unprocessedDates.size > 0) {
        const formattedUnprocessed = Array.from(unprocessedDates)
          .sort()
          .map(d => `👉 ${formatTanggalIndo(d)}`)
          .join('\n');

        alert(`⛔ STOP! PELANGGARAN SOP!\n\nAda pesanan Wakasis yang BELUM ANDA VERIFIKASI (Status: Menunggu) pada tanggal berikut:\n\n${formattedUnprocessed}\n\nSilakan buka menu "Rekap Harian" -> tab "Proyeksi Pekanan" dan konfirmasi/proses pesanan tersebut terlebih dahulu sebelum mengirim PO ke Vendor.`);
        
        setMessageFormat('');
        setCalcResult({ box: 0, prasmanan: 0, total: 0 });
        setLoading(false);
        return; 
      }

      const grandTotal = sumBoxOverall + sumPrasmananOverall;
      setCalcResult({ box: sumBoxOverall, prasmanan: sumPrasmananOverall, total: grandTotal });
      setDailyResults(tempDaily);

      if (grandTotal === 0) {
        alert("Tidak ada pesanan untuk vendor ini pada rentang tanggal tersebut.");
        setMessageFormat('');
        return;
      }

      const vendorData = vendors.find(v => v.id === selectedVendor);
      
      let template = `Assalamu'alaikum Wr. Wb. *${vendorData?.brand || 'Mitra Katering'}*,\n\nBerikut adalah Surat Pesanan Resmi (PO) Katering MIJ untuk periode:\n🗓️ *${formatTanggalIndo(startDate)}* s.d *${formatTanggalIndo(endDate)}*\n\n*--- RINCIAN PESANAN HARIAN ---*\n`;
      
      Object.keys(tempDaily).sort().forEach(date => {
        const d = tempDaily[date];
        template += `\n📅 *${formatTanggalIndo(date)}*\n`;
        
        template += `🍱 Format Box: *${d.box} Porsi*\n`;
        if (d.box > 0) {
          Object.keys(d.satdik).forEach(s => {
            if (d.satdik[s].box > 0) template += `   ├ ${s}: ${d.satdik[s].box} Porsi\n`;
          });
        }
        
        template += `🍲 Format Prasmanan: *${d.prasmanan} Porsi*\n`;
        if (d.prasmanan > 0) {
          Object.keys(d.satdik).forEach(s => {
            if (d.satdik[s].prasmanan > 0) template += `   ├ ${s}: ${d.satdik[s].prasmanan} Porsi\n`;
          });
        }
        
        // --- RENDER CATATAN KHUSUS SUPER ELEGAN ---
        const noteKeys = Object.keys(d.groupedNotes);
        if (noteKeys.length > 0) {
          template += `⚠️ *Catatan Khusus:*\n`;
          noteKeys.forEach(noteText => {
            const unitObj = d.groupedNotes[noteText];
            const units = Object.keys(unitObj);
            
            // Format 1: Jika pesanan HANYA dari Kepegawaian (Tampil lurus 1 baris)
            if (units.length === 1 && (units[0] === 'KEPEGAWAIAN' || units[0].includes('PEGAWAI'))) {
              template += `  ▪️ [${units[0]}] ${noteText}\n`;
              return;
            }

            // Format 2: Jika pesanan dari Unit Sekolah, gabungkan nama kelasnya
            let applyTo = units.map(unit => {
              const classes = unitObj[unit];
              // Jika kelas yang pesan lebih dari 3 kelas, kita ringkas angkanya saja!
              if (classes.length > 3) {
                return `*${unit}* (${classes.length} Kelas)`;
              }
              return `*${unit}* (${classes.join(', ')})`;
            }).join(' | ');

            template += `  ▪️ *${noteText}*\n     👉 Berlaku u/: ${applyTo}\n`;
          });
        }
        // ------------------------------------------
      });

      template += `\n*📦 GRAND TOTAL PERIODE INI = ${grandTotal} Porsi*\n\nSesuai dengan pemetaan yang telah ditetapkan. Mohon disiapkan dengan baik dan dikirim tepat waktu ke Dapur Pusat MIJ.\n\nTerima kasih! 🙏\n\nWassalamu'alaikum Wr. Wb.`;

      setMessageFormat(template);
    } catch (error) {
      alert("Gagal menghitung mapping: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const formatWANumber = (number) => {
    if (!number) return '';
    let cleaned = number.replace(/\D/g, ''); 
    if (cleaned.startsWith('0')) {
      cleaned = '62' + cleaned.substring(1);
    }
    return cleaned;
  };

  const handleKirimPO = async () => {
    if (calcResult.total === 0) return alert('Kalkulasi masih kosong!');
    
    setLoading(true);
    try {
      const dates = Object.keys(dailyResults);

      // --- LOGIKA BARU: UPSERT (CEK DULU SEBELUM INSERT) ---
      for (const date of dates) {
        const payloadPO = {
          box_qty: dailyResults[date].box,
          prasmanan_qty: dailyResults[date].prasmanan,
          target_pegawai: dailyResults[date].pegawai,
          target_rendah: dailyResults[date].rendah,
          target_tinggi: dailyResults[date].tinggi
        };

        // 1. Cek apakah PO untuk vendor dan tanggal ini sudah ada di database
        // Gunakan maybeSingle() agar tidak error jika datanya memang belum ada
        const { data: existingPO } = await supabase
          .from('vendor_orders')
          .select('id')
          .eq('vendor_id', selectedVendor)
          .eq('order_date', date)
          .maybeSingle();

        if (existingPO) {
          // 2a. Jika SUDAH ADA (misal karena Revisi), maka timpa datanya (UPDATE)
          const { error: updateError } = await supabase
            .from('vendor_orders')
            .update(payloadPO)
            .eq('id', existingPO.id);
            
          if (updateError) throw updateError;
        } else {
          // 2b. Jika BELUM ADA, maka buat baru (INSERT)
          const { error: insertError } = await supabase
            .from('vendor_orders')
            .insert([{
              vendor_id: selectedVendor,
              order_date: date,
              status: 'Menunggu Kedatangan',
              qc_status: 'Menunggu',
              ...payloadPO
            }]);
            
          if (insertError) throw insertError;
        }
      }
      // -----------------------------------------------------

      // Lanjut ke proses pengiriman WhatsApp
      const vendorData = vendors.find(v => v.id === selectedVendor);
      const waNumber = formatWANumber(vendorData?.whatsapp_number);
      
      if (!waNumber) {
        alert("Data PO Tersimpan/Diperbarui! NAMUN: Nomor WhatsApp vendor tidak ditemukan. Silakan kirim pesan secara manual.");
        return;
      }

      const encodedMessage = encodeURIComponent(messageFormat);
      window.open(`https://wa.me/${waNumber}?text=${encodedMessage}`, '_blank');
      
      alert("PO Berhasil Disimpan/Diperbarui di Database dan dialihkan ke WhatsApp!");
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
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 h-fit">
          <div className="mb-6 border-b border-slate-100 pb-4">
            <h3 className="text-xl font-bold text-slate-800">Sistem Tarik Data Otomatis</h3>
            <p className="text-xs text-slate-500 mt-1 font-medium">Data dihitung berdasarkan Mapping Unit & Kelas - Vendor.</p>
          </div>
          
          <div className="space-y-6">
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Mulai Tanggal</label>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full px-4 py-3 bg-slate-50 rounded-2xl border border-slate-100 focus:ring-2 focus:ring-orange-500 outline-none font-bold text-slate-700 transition text-sm" />
              </div>
              <div>
                <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Sampai Tanggal</label>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full px-4 py-3 bg-slate-50 rounded-2xl border border-slate-100 focus:ring-2 focus:ring-orange-500 outline-none font-bold text-slate-700 transition text-sm" />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Pilih Vendor Tujuan</label>
              <select value={selectedVendor} onChange={(e) => setSelectedVendor(e.target.value)} className="w-full px-5 py-4 bg-slate-50 rounded-2xl border border-slate-100 focus:ring-2 focus:ring-orange-500 outline-none font-bold text-slate-700 appearance-none transition">
                <option value="">-- Pilih Vendor Katering --</option>
                {vendors.map(v => <option key={v.id} value={v.id}>{v.brand}</option>)}
              </select>
            </div>
            
            <button onClick={handleCalculate} disabled={loading} className="w-full py-4 mt-4 bg-slate-800 text-white rounded-2xl font-bold shadow-xl shadow-slate-800/20 hover:bg-slate-700 active:scale-95 transition-all flex justify-center items-center gap-2">
              {loading ? "Menarik Data Mapping..." : "🔄 Tarik Rekap Otomatis"}
            </button>
          </div>
        </div>

        {/* KOLOM KANAN: PREVIEW HASIL & KIRIM */}
        <div className="bg-orange-50 p-8 rounded-[2rem] border border-orange-100 flex flex-col h-full relative overflow-hidden min-h-[500px]">
          <h3 className="text-xl font-bold text-orange-800 mb-6 z-10 flex items-center gap-2"><span>📑</span> Draf Surat Pesanan (PO)</h3>
          
          <div className="flex-1 flex flex-col z-10">
            {messageFormat ? (
              <>
                <div className="bg-white/80 p-4 rounded-2xl mb-4 border border-orange-200 flex justify-around text-center shadow-sm backdrop-blur-sm">
                  <div>
                    <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Grand Total Box</p>
                    <p className="text-3xl font-black text-orange-600">{calcResult.box}</p>
                  </div>
                  <div className="w-px bg-orange-200"></div>
                  <div>
                    <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Grand Total Prasmanan</p>
                    <p className="text-3xl font-black text-orange-600">{calcResult.prasmanan}</p>
                  </div>
                </div>

                <textarea rows="10" readOnly value={messageFormat} className="w-full flex-1 px-5 py-4 bg-white/80 rounded-2xl border border-orange-200 outline-none font-medium text-slate-700 text-sm resize-none mb-4 shadow-sm backdrop-blur-sm" ></textarea>
                
                <button onClick={handleKirimPO} className="w-full py-4 bg-[#25D366] hover:bg-[#1DA851] text-white rounded-2xl font-black flex justify-center items-center gap-2 shadow-xl shadow-[#25D366]/30 active:scale-95 transition-all mt-auto">
                  <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.347-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.876 1.213 3.074.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                  Kirim PO via WhatsApp
                </button>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-orange-600/50">
                <span className="text-6xl mb-4 animate-bounce">🤖</span>
                <p className="text-sm font-bold text-center leading-relaxed">Pilih rentang tanggal dan vendor,<br/>lalu klik Tarik Rekap.</p>
              </div>
            )}
          </div>
        </div>

      </div>
    </PantryLayout>
  );
}
