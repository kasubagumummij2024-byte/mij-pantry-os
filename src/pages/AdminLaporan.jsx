import { useState } from 'react';
import { supabase } from '../lib/supabase';
import AdminLayout from '../components/AdminLayout';

export default function AdminLaporan() {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reportType, setReportType] = useState('orders'); 
  const [reportData, setReportData] = useState([]);
  const [loading, setLoading] = useState(false);

  const handleTarikData = async (e) => {
    e.preventDefault();
    if (!startDate || !endDate) return alert("Pilih rentang tanggal terlebih dahulu!");

    setLoading(true);
    try {
      let data = [];
      let error = null;

      if (reportType === 'orders') {
        // 1. Pesanan Katering
        const res = await supabase.from('orders')
          .select('*, profiles(full_name)')
          .gte('order_date', startDate)
          .lte('order_date', endDate)
          .order('order_date', { ascending: true });
        data = res.data; error = res.error;
      } 
      else if (reportType === 'qc') {
        // 2. Penerimaan & QC
        const res = await supabase.from('logistics_receipts')
          .select('*, vendor_orders(order_date, vendors(brand))')
          .gte('receipt_date', startDate)
          .lte('receipt_date', endDate)
          .order('receipt_date', { ascending: true });
        data = res.data; error = res.error;
      }
      else if (reportType === 'mutasi_dapur') {
        // 3. Mutasi Barang Dapur (Masuk/Keluar)
        const res = await supabase.from('kitchen_transactions')
          .select('*, kitchen_inventory(item_name, unit)')
          .gte('transaction_date', startDate)
          .lte('transaction_date', endDate)
          .order('transaction_date', { ascending: true })
          .order('created_at', { ascending: true });
        data = res.data; error = res.error;
      }
      else if (reportType === 'mutasi_galon') {
        // 4. Mutasi Galon Air (Masuk/Keluar & Siapa yang ambil)
        // Kita menggunakan foreign key profiles(full_name) untuk melacak nama petugas/pramubakti
        const res = await supabase.from('water_transactions')
          .select('*, profiles(full_name)')
          .gte('transaction_date', startDate)
          .lte('transaction_date', endDate)
          .order('transaction_date', { ascending: true })
          .order('created_at', { ascending: true });
        data = res.data; error = res.error;
      }

      if (error) throw error;
      
      if (data.length === 0) {
        alert("Tidak ada data pada rentang tanggal tersebut.");
      }
      setReportData(data || []);
    } catch (err) {
      alert("Gagal menarik data (Pastikan relasi tabel sudah benar): " + err.message);
    } finally {
      setLoading(false);
    }
  };

  // FUNGSI SAKTI: EXPORT KE EXCEL (CSV)
  const downloadExcel = () => {
    if (reportData.length === 0) return alert("Belum ada data yang ditarik!");

    let csvContent = "data:text/csv;charset=utf-8,";
    
    // Header & Row Generator berdasarkan tipe laporan
    if (reportType === 'orders') {
      csvContent += "Tanggal Pesanan,Unit (Satdik),Tipe Penyajian,Total Porsi Bersih,Status,Diinput Oleh\n";
      reportData.forEach(row => {
        csvContent += `${row.order_date},${row.satdik_id},${row.serve_type},${row.total_netto},${row.status},${row.profiles?.full_name || 'Sistem'}\n`;
      });
    } 
    else if (reportType === 'qc') {
      csvContent += "Tanggal Cek Fisik,Vendor,Target (Porsi),Box Diterima,Prasmanan Diterima,Kondisi,Catatan QC\n";
      reportData.forEach(row => {
        const vendorName = row.vendor_orders?.vendors?.brand || '-';
        csvContent += `${row.receipt_date},${vendorName},${row.expected_qty || 0},${row.received_box_qty || 0},${row.received_prasmanan_qty || 0},${row.condition},"${row.notes || ''}"\n`;
      });
    }
    else if (reportType === 'mutasi_dapur') {
      csvContent += "Tanggal Mutasi,Nama Barang,Jenis Mutasi,Jumlah,Satuan,Keterangan & Peruntukan\n";
      reportData.forEach(row => {
        const itemName = row.kitchen_inventory?.item_name || '[Item Dihapus]';
        const itemUnit = row.kitchen_inventory?.unit || '-';
        const jenisMutasi = row.type === 'IN' ? 'Barang Masuk (Tambah)' : 'Barang Keluar (Pakai)';
        csvContent += `${row.transaction_date},${itemName},${jenisMutasi},${row.qty},${itemUnit},"${row.notes || ''}"\n`;
      });
    }
    else if (reportType === 'mutasi_galon') {
      csvContent += "Tanggal Mutasi,Jenis Mutasi,Jumlah (Galon),Petugas / Pelaku,Keterangan & Tujuan\n";
      reportData.forEach(row => {
        const jenisMutasi = row.type === 'IN' ? 'Isi Ulang (Logistik)' : 'Pengambilan (Pramubakti)';
        const petugas = row.profiles?.full_name || 'Sistem / Anonim';
        csvContent += `${row.transaction_date},${jenisMutasi},${row.qty},${petugas},"${row.notes || ''}"\n`;
      });
    }

    // Eksekusi Download
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Laporan_MIJ_${reportType}_${startDate}_sd_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <AdminLayout title="Pusat Cetak Laporan">
      <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 mb-8">
        
        <div className="mb-6 border-b border-slate-100 pb-4">
          <h3 className="text-xl font-bold text-slate-800 tracking-tight">Filter Laporan & Audit</h3>
          <p className="text-sm text-slate-500 mt-1 font-medium">Tarik riwayat transaksi operasional, katering, dan logistik Madrasah Istiqlal.</p>
        </div>

        <form onSubmit={handleTarikData} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          
          <div className="md:col-span-1">
            <label className="block text-xs font-extrabold text-slate-400 uppercase mb-2">Jenis Laporan</label>
            <select 
              value={reportType} onChange={(e) => { setReportType(e.target.value); setReportData([]); }}
              className="w-full px-4 py-3 bg-slate-50 rounded-xl font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 appearance-none"
            >
              <option value="orders">Pesanan Katering (Wakasis)</option>
              <option value="qc">Penerimaan & QC (Dapur)</option>
              {/* DUA OPSI BARU */}
              <option value="mutasi_dapur">Riwayat Stok Dapur (Kopi/Gula)</option>
              <option value="mutasi_galon">Riwayat Distribusi Galon Air</option>
            </select>
          </div>

          <div className="md:col-span-1">
            <label className="block text-xs font-extrabold text-slate-400 uppercase mb-2">Dari Tanggal</label>
            <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full px-4 py-3 bg-slate-50 rounded-xl font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500" />
          </div>

          <div className="md:col-span-1">
            <label className="block text-xs font-extrabold text-slate-400 uppercase mb-2">Sampai Tanggal</label>
            <input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full px-4 py-3 bg-slate-50 rounded-xl font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500" />
          </div>

          <div className="md:col-span-1 flex gap-2">
            <button type="submit" disabled={loading} className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-sm shadow-md transition">
              {loading ? "Mencari..." : "🔍 Cari Data"}
            </button>
          </div>

        </form>
      </div>

      {/* HASIL PENCARIAN & TOMBOL EXPORT */}
      {reportData.length > 0 && (
        <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 animate-fade-in">
          <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-4">
            <div>
               <h3 className="text-lg font-bold text-slate-800">Preview Data Transaksi</h3>
               <p className="text-xs font-bold text-emerald-600 mt-1">Ditemukan {reportData.length} baris data.</p>
            </div>
            <button onClick={downloadExcel} className="px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-bold text-sm shadow-lg shadow-emerald-500/30 flex items-center gap-2 transition active:scale-95">
              <span>📥</span> Download Excel (.csv)
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-extrabold">
                  <th className="p-4 rounded-tl-xl whitespace-nowrap">Tanggal</th>
                  <th className="p-4">Informasi Utama</th>
                  <th className="p-4 text-center">Mutasi / Jumlah</th>
                  <th className="p-4 rounded-tr-xl">Keterangan / Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportData.slice(0, 5).map((row, idx) => {
                  
                  // LOGIKA CERDAS: Mengubah tampilan kolom berdasarkan jenis laporan yang dipilih
                  let col1 = '', col2 = '', col3 = '', col4 = '';
                  let isPlus = false, isMinus = false;

                  if (reportType === 'orders') {
                    col1 = row.order_date;
                    col2 = `Unit / Satdik: ${row.satdik_id}`;
                    col3 = `${row.total_netto} Porsi`;
                    col4 = `Status: ${row.status}`;
                  } 
                  else if (reportType === 'qc') {
                    col1 = row.receipt_date;
                    col2 = `Vendor: ${row.vendor_orders?.vendors?.brand || '-'}`;
                    col3 = `${(row.received_box_qty || 0) + (row.received_prasmanan_qty || 0)} Porsi`;
                    col4 = `Kondisi: ${row.condition}`;
                  } 
                  else if (reportType === 'mutasi_dapur') {
                    col1 = row.transaction_date;
                    col2 = `Barang: ${row.kitchen_inventory?.item_name || 'Dihapus'}`;
                    col3 = `${row.type === 'IN' ? '+' : '-'}${row.qty} ${row.kitchen_inventory?.unit || ''}`;
                    col4 = `Notes: ${row.notes}`;
                    isPlus = row.type === 'IN'; isMinus = row.type === 'OUT';
                  } 
                  else if (reportType === 'mutasi_galon') {
                    col1 = row.transaction_date;
                    col2 = `Oleh: ${row.profiles?.full_name || 'Sistem/Logistik'}`;
                    col3 = `${row.type === 'IN' ? '+' : '-'}${row.qty} Galon`;
                    col4 = `Tujuan: ${row.notes}`;
                    isPlus = row.type === 'IN'; isMinus = row.type === 'OUT';
                  }

                  return (
                    <tr key={idx} className="hover:bg-slate-50/50 transition">
                      <td className="p-4 font-bold text-slate-700 whitespace-nowrap">{col1}</td>
                      <td className="p-4 font-medium text-slate-600">{col2}</td>
                      <td className="p-4 text-center font-black">
                        <span className={`px-3 py-1.5 rounded-lg ${isPlus ? 'bg-emerald-100 text-emerald-700' : isMinus ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-800'}`}>
                          {col3}
                        </span>
                      </td>
                      <td className="p-4 text-xs font-medium text-slate-500 italic max-w-xs truncate" title={col4}>{col4}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {reportData.length > 5 && (
              <div className="text-center mt-6 p-4 bg-blue-50 rounded-xl border border-blue-100">
                <p className="text-xs font-bold text-blue-600">
                  👆 Menampilkan 5 data pratinjau teratas. Silakan klik "Download Excel" untuk melihat seluruh {reportData.length} baris data beserta rincian lengkapnya.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

    </AdminLayout>
  );
}