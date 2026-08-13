import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import AdminLayout from '../components/AdminLayout';
import * as XLSX from 'xlsx';

export default function AdminLaporan() {
  const [reportType, setReportType] = useState('orders'); // 'orders', 'qc', 'dapur', 'galon'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(false);
  const [previewData, setPreviewData] = useState([]);

  // Set default tanggal (7 hari terakhir)
  useEffect(() => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - 7);
    
    setEndDate(end.toISOString().split('T')[0]);
    setStartDate(start.toISOString().split('T')[0]);
  }, []);

  const handleFetchData = async (e) => {
    e.preventDefault();
    if (!startDate || !endDate) return alert("Pilih rentang tanggal terlebih dahulu!");
    if (new Date(startDate) > new Date(endDate)) return alert("Tanggal Akhir harus lebih besar dari Tanggal Mulai!");

    setLoading(true);
    setPreviewData([]);

    try {
      let dataFetched = [];

      // =================================================================
      // 1. LAPORAN PESANAN KATERING (WAKASIS)
      // =================================================================
      if (reportType === 'orders') {
        // Hapus join ke 'profiles' untuk menghindari error Foreign Key
        const { data, error } = await supabase
          .from('orders')
          .select('*')
          .gte('order_date', startDate)
          .lte('order_date', endDate)
          .order('order_date', { ascending: false });

        if (error) throw error;
        
        dataFetched = (data || []).map(row => ({
          "Tanggal Pesanan": row.order_date,
          "Unit (Satdik)": row.satdik_id || '-',
          "Kelas / Ruang": row.class_name || '-',
          "Tipe Penyajian": row.serve_type || 'Box',
          "Total Porsi": row.total_netto || 0,
          "Keterangan / Notes": row.notes || '-',
          "Status Pesanan": row.status || 'Selesai',
          "Pencatat": row.created_by || 'Sistem'
        }));
      }

      // =================================================================
      // 2. LAPORAN PENERIMAAN & QC (DAPUR PUSAT)
      // =================================================================
      else if (reportType === 'qc') {
        const { data, error } = await supabase
          .from('vendor_orders')
          .select(`*, vendors (brand)`) // Coba join vendor. Jika error, hapus join ini
          .gte('order_date', startDate)
          .lte('order_date', endDate)
          .order('order_date', { ascending: false });

        if (error) throw error;

        dataFetched = (data || []).map(row => ({
          "Tanggal Eksekusi": row.order_date,
          "Nama Vendor": row.vendors?.brand || row.vendor_id || 'Vendor Pusat',
          "Target Box": row.box_qty || 0,
          "Aktual Box": row.actual_box_qty || 0,
          "Target Prasmanan": row.prasmanan_qty || 0,
          "Aktual Prasmanan": row.actual_prasmanan_qty || 0,
          "Barang Rusak (Defect)": row.defect_qty || 0,
          "Target Distribusi Pegawai": row.target_pegawai || 0,
          "Target Kelas Rendah": row.target_rendah || 0,
          "Target Kelas Tinggi": row.target_tinggi || 0,
          "Status QC": row.qc_status || 'Menunggu',
          "Catatan Kualitas (QC Notes)": row.qc_notes || '-',
          "Waktu Penerimaan": row.received_at ? new Date(row.received_at).toLocaleString('id-ID') : '-'
        }));
      }

      // =================================================================
      // 3. LAPORAN RIWAYAT STOK DAPUR UMUM (KOPI/GULA)
      // =================================================================
      else if (reportType === 'dapur') {
        // Ambil data langsung dari transaksi, JANGAN join ke inventory agar tidak error "Barang Dihapus"
        const { data, error } = await supabase
          .from('kitchen_transactions')
          .select('*')
          .gte('created_at', `${startDate}T00:00:00`)
          .lte('created_at', `${endDate}T23:59:59`)
          .order('created_at', { ascending: false });

        if (error) throw error;

        // Filter: Hanya ambil yang BUKAN Galon
        const filteredDapur = (data || []).filter(item => {
          const name = (item.item_name || '').toLowerCase();
          return !name.includes('galon') && !name.includes('air mineral');
        });

        dataFetched = filteredDapur.map(row => {
          const isMasuk = row.action === 'Pasok' || row.type === 'IN' || row.action === 'Terima';
          return {
            "Waktu Transaksi": new Date(row.created_at).toLocaleString('id-ID'),
            "Jenis Mutasi": isMasuk ? 'BARANG MASUK' : 'BARANG KELUAR',
            "Nama Barang": row.item_name || 'Tanpa Nama', // 🌟 Ini mencegah error "Barang Dihapus"
            "Jumlah Nominal": isMasuk ? `+${row.qty}` : `-${row.qty}`,
            "Keterangan / Tujuan": row.notes || '-',
            "Aktor / Pihak": row.actor_name || 'Admin Dapur',
            "Status Akhir": row.status || '-'
          };
        });
      }

      // =================================================================
      // 4. LAPORAN DISTRIBUSI GALON AIR
      // =================================================================
      else if (reportType === 'galon') {
        // Ambil data murni dari transaksi dapur, kita filter khusus galon
        const { data, error } = await supabase
          .from('kitchen_transactions')
          .select('*')
          .gte('created_at', `${startDate}T00:00:00`)
          .lte('created_at', `${endDate}T23:59:59`)
          .order('created_at', { ascending: false });

        if (error) throw error;

        // Filter: HANYA Galon
        const filteredGalon = (data || []).filter(item => {
          const name = (item.item_name || '').toLowerCase();
          return name.includes('galon') || name.includes('air mineral');
        });

        dataFetched = filteredGalon.map(row => {
          const isMasuk = row.action === 'Pasok' || row.type === 'IN' || row.action === 'Terima';
          return {
            "Waktu Transaksi": new Date(row.created_at).toLocaleString('id-ID'),
            "Jenis Operasional": isMasuk ? 'PENGADAAN GALON' : 'PENGIRIMAN RUANGAN',
            "Nama Aset": row.item_name || 'Air Mineral Galon',
            "Jumlah Galon": isMasuk ? `+${row.qty}` : `-${row.qty}`,
            "Lokasi / Tujuan Pengiriman": row.notes || '-',
            "Petugas / Pramubakti": row.actor_name || 'Sistem'
          };
        });
      }

      if (dataFetched.length === 0) {
        alert("Tidak ada data transaksi yang ditemukan pada rentang tanggal tersebut.");
      }
      setPreviewData(dataFetched);

    } catch (err) {
      console.error(err);
      alert("Terjadi kesalahan saat menarik data: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadExcel = () => {
    if (previewData.length === 0) return alert("Silakan tarik data terlebih dahulu!");
    
    // Konversi JSON ke Sheet
    const ws = XLSX.utils.json_to_sheet(previewData);
    const wb = XLSX.utils.book_new();
    
    // Auto-size kolom agar rapi
    const colWidths = Object.keys(previewData[0]).map(key => ({ wch: Math.max(key.length, 15) }));
    ws['!cols'] = colWidths;

    XLSX.utils.book_append_sheet(wb, ws, "Laporan_Katering");
    
    const fileName = `Audit_${reportType.toUpperCase()}_${startDate}_to_${endDate}.xlsx`;
    XLSX.writeFile(wb, fileName);
  };

  // Komponen Helper untuk menampilkan Preview Tabel Dinamis
  const renderTablePreview = () => {
    if (previewData.length === 0) return null;
    
    const headers = Object.keys(previewData[0]);
    // Tampilkan maksimal 5 baris saja sebagai preview di layar
    const displayData = previewData.slice(0, 5);

    return (
      <div className="mt-8 bg-white border border-slate-100 rounded-[2rem] shadow-sm overflow-hidden animate-fade-in">
        <div className="p-6 md:p-8 border-b border-slate-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h3 className="text-lg font-black text-slate-800">Preview Data Transaksi</h3>
            <p className="text-xs font-medium text-emerald-600 mt-1">Ditemukan <b>{previewData.length}</b> baris data komprehensif.</p>
          </div>
          <button 
            onClick={handleDownloadExcel}
            className="px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm rounded-xl shadow-lg shadow-emerald-500/30 transition active:scale-95 flex items-center gap-2"
          >
            📥 Download Excel Lengkap
          </button>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50">
                {headers.map((head, idx) => (
                  <th key={idx} className="p-4 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest whitespace-nowrap">
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {displayData.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-blue-50/50 transition-colors border-b border-slate-50 last:border-0">
                  {headers.map((head, cIdx) => (
                    <td key={cIdx} className="p-4 text-xs font-bold text-slate-600 whitespace-nowrap">
                      {row[head]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        {previewData.length > 5 && (
          <div className="p-4 bg-amber-50 text-center border-t border-amber-100">
            <p className="text-xs font-bold text-amber-700">
              ⚠️ Menampilkan 5 data pratinjau teratas. Silakan klik "Download Excel" untuk melihat seluruh <b>{previewData.length}</b> baris beserta rincian lengkapnya.
            </p>
          </div>
        )}
      </div>
    );
  };

  return (
    <AdminLayout title="Pusat Cetak Laporan (Enterprise)">
      <div className="bg-white p-6 md:p-8 rounded-[2rem] shadow-sm border border-slate-100">
        <div className="mb-8">
          <h2 className="text-xl font-black text-slate-800">Filter Laporan & Audit Log</h2>
          <p className="text-xs font-medium text-slate-500 mt-1">Tarik riwayat transaksi operasional, katering, dan logistik Madrasah Istiqlal dengan data terperinci.</p>
        </div>

        <form onSubmit={handleFetchData} className="grid grid-cols-1 md:grid-cols-4 gap-6 items-end">
          
          <div className="md:col-span-1">
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Jenis Laporan / Modul</label>
            <select 
              value={reportType} 
              onChange={(e) => setReportType(e.target.value)}
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-slate-700 text-sm cursor-pointer"
            >
              <option value="orders">Pesanan Katering (Wakasis)</option>
              <option value="qc">Penerimaan & QC (Dapur)</option>
              <option value="dapur">Mutasi Inventaris Dapur</option>
              <option value="galon">Riwayat Distribusi Galon Air</option>
            </select>
          </div>

          <div className="md:col-span-1">
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Dari Tanggal</label>
            <input 
              type="date" 
              required
              value={startDate} 
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-slate-700 text-sm"
            />
          </div>

          <div className="md:col-span-1">
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Sampai Tanggal</label>
            <input 
              type="date" 
              required
              value={endDate} 
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-slate-700 text-sm"
            />
          </div>

          <div className="md:col-span-1">
            <button 
              type="submit" 
              disabled={loading}
              className="w-full py-3 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white font-bold text-sm rounded-xl shadow-md transition active:scale-95"
            >
              {loading ? "Menyusun Laporan..." : "🔍 Cari Data Detail"}
            </button>
          </div>

        </form>
      </div>

      {renderTablePreview()}

    </AdminLayout>
  );
}