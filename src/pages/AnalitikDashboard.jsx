import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import AdminLayout from '../components/AdminLayout';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, AreaChart, Area
} from 'recharts';

export default function AnalitikDashboard() {
  const [loading, setLoading] = useState(true);
  
  const [timeRange, setTimeRange] = useState('bulan');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [filterSatdik, setFilterSatdik] = useState('Semua Unit');
  const [filterMISub, setFilterMISub] = useState('Semua MI'); 

  const [trendData, setTrendData] = useState([]);
  const [pieData, setPieData] = useState([]);
  const [summary, setSummary] = useState({ total: 0, porsi: 0 });
  const [vendorChartData, setVendorChartData] = useState([]); 

  const COLORS = ['#4f46e5', '#f59e0b', '#f43f5e', '#10b981', '#ec4899', '#0ea5e9', '#8b5cf6'];

  useEffect(() => {
    if (timeRange === 'custom' && (!customStartDate || !customEndDate)) return;
    fetchAnalyticsData();
  }, [timeRange, filterSatdik, filterMISub, customStartDate, customEndDate]);

  const fetchAnalyticsData = async () => {
    setLoading(true);
    try {
      const today = new Date();
      let startStr = '';
      let endStr = today.toISOString().split('T')[0];

      if (timeRange === 'minggu') {
        const d = new Date(); d.setDate(today.getDate() - 7);
        startStr = d.toISOString().split('T')[0];
      } else if (timeRange === 'bulan') {
        const d = new Date(); d.setMonth(today.getMonth() - 1);
        startStr = d.toISOString().split('T')[0];
      } else if (timeRange === 'tahun') {
        const d = new Date(); d.setFullYear(today.getFullYear() - 1);
        startStr = d.toISOString().split('T')[0];
      } else if (timeRange === 'custom') {
        startStr = customStartDate;
        endStr = customEndDate;
        if (new Date(startStr) > new Date(endStr)) {
          alert("Peringatan: Tanggal Mulai tidak boleh lebih besar dari Tanggal Akhir!");
          setLoading(false);
          return;
        }
      }

      // 1. REVISI DISINI: Tarik semua kolom harga dari database vendors
      const { data: vendorsList } = await supabase.from('vendors').select('id, brand, price_pegawai, price_rendah, price_tinggi, price_kompensasi');
      const vendorDict = {};
      if (vendorsList) {
        vendorsList.forEach(v => vendorDict[v.id] = v); // Simpan seluruh objek vendor (bukan cuma brand)
      }

      const { data: wakasisOrders } = await supabase
        .from('orders')
        .select('order_date, satdik_id, class_name, total_netto, porsi_masak, serve_type') 
        .gte('order_date', startStr)
        .lte('order_date', endStr);

      let dailyRatio = {};
      (wakasisOrders || []).forEach(o => {
        const date = o.order_date;
        if (!dailyRatio[date]) dailyRatio[date] = { KB: 0, RA: 0, MI_Rendah: 0, MI_Tinggi: 0, MTs: 0, MA: 0, Kompensasi: 0 };
        
        const satdik = (o.satdik_id || '').toLowerCase();
        const kelas = (o.class_name || '').toLowerCase();
        const qty = o.porsi_masak != null ? Number(o.porsi_masak) : Number(o.total_netto || 0);
        
        if (o.serve_type === 'Snack Box Kompensasi') dailyRatio[date].Kompensasi += qty;
        else if (satdik.includes('kelompok bermain') || satdik === 'kb') dailyRatio[date].KB += qty;
        else if (satdik.includes('raudhatul athfal') || satdik === 'ra') dailyRatio[date].RA += qty;
        else if (satdik.includes('madrasah tsanawiyah') || satdik === 'mts') dailyRatio[date].MTs += qty;
        else if (satdik.includes('madrasah aliyah') || satdik === 'ma') dailyRatio[date].MA += qty;
        else if (satdik.includes('madrasah ibtidaiyah') || satdik === 'mi') {
          if (/[123]/.test(kelas)) dailyRatio[date].MI_Rendah += qty;
          else if (/[456]/.test(kelas)) dailyRatio[date].MI_Tinggi += qty;
          else dailyRatio[date].MI_Rendah += qty;
        }
      });

      const { data: orders, error } = await supabase
        .from('vendor_orders')
        .select('order_date, vendor_id, target_pegawai, target_rendah, target_tinggi')
        .eq('qc_status', 'Selesai')
        .gte('order_date', startStr)
        .lte('order_date', endStr);

      if (error) throw error;

      // Harga hardcode TELAH DIHAPUS. Kita set dinamis di dalam loop di bawah.

      let dailyMap = {};
      let satdikMap = {
        'Pegawai (Pusat)': { rupiah: 0, porsi: 0 },
        'KB (Kelompok Bermain)': { rupiah: 0, porsi: 0 },
        'RA (Raudhatul Athfal)': { rupiah: 0, porsi: 0 },
        'MI Kelas Rendah (1-3)': { rupiah: 0, porsi: 0 },
        'MI Kelas Tinggi (4-6)': { rupiah: 0, porsi: 0 },
        'MTs (Madrasah Tsanawiyah)': { rupiah: 0, porsi: 0 },
        'MA (Madrasah Aliyah)': { rupiah: 0, porsi: 0 },
        'Kompensasi PJJ (Snack)': { rupiah: 0, porsi: 0 },
        'Tagihan Ekstra / VIP': { rupiah: 0, porsi: 0 } // 🌟 TAMBAHAN UNTUK TUMPENG DLL
      };
      let vendorExpenseMap = {}; 
      
      let totalPengeluaran = 0;
      let totalPorsi = 0;

      (orders || []).forEach(o => {
        const tgl = o.order_date;
        const vId = o.vendor_id;
        
        // 2. REVISI DISINI: Set harga dinamis berdasarkan vendor_id yang memasak di hari tersebut
        const vendorPrices = vendorDict[vId] || {};
        const hargaPegawai = vendorPrices.price_pegawai || 16000;
        const hargaRendah = vendorPrices.price_rendah || 13000;
        const hargaTinggi = vendorPrices.price_tinggi || 16000;
        const hargaKompensasi = vendorPrices.price_kompensasi || 15000;
        
        const dReq = dailyRatio[tgl] || { KB: 0, RA: 0, MI_Rendah: 0, MI_Tinggi: 0, MTs: 0, MA: 0, Kompensasi: 0 };
        
        const sumRendah = dReq.KB + dReq.RA + dReq.MI_Rendah;
        const sumTinggi = dReq.MTs + dReq.MA + dReq.MI_Tinggi;

        const rKB = sumRendah ? dReq.KB / sumRendah : 0;
        const rRA = sumRendah ? dReq.RA / sumRendah : 0;
        const rMI_Rendah = sumRendah ? dReq.MI_Rendah / sumRendah : (sumRendah === 0 ? 1 : 0);

        const rMTs = sumTinggi ? dReq.MTs / sumTinggi : 0;
        const rMA = sumTinggi ? dReq.MA / sumTinggi : 0;
        const rMI_Tinggi = sumTinggi ? dReq.MI_Tinggi / sumTinggi : (sumTinggi === 0 ? 1 : 0);

        // 🌟 DIKELILINGI Math.round() AGAR PORSI MENJADI BILANGAN BULAT SEMPURNA
        const pKB = Math.round((o.target_rendah || 0) * rKB);
        const pRA = Math.round((o.target_rendah || 0) * rRA);
        const pMI_Rendah = Math.round((o.target_rendah || 0) * rMI_Rendah);
        
        const pMI_Tinggi = Math.round((o.target_tinggi || 0) * rMI_Tinggi);
        const pMTs = Math.round((o.target_tinggi || 0) * rMTs);
        const pMA = Math.round((o.target_tinggi || 0) * rMA);
        const pPegawai = o.target_pegawai || 0;
        const pKompensasi = Math.round(dReq.Kompensasi || 0); 

        let validKB = 0, validRA = 0, validMI_Rendah = 0, validMI_Tinggi = 0, validMTs = 0, validMA = 0, validPegawai = 0, validKompensasi = 0;

        if (filterSatdik === 'Semua Unit') {
          validKB = pKB; validRA = pRA; validMI_Rendah = pMI_Rendah; validMI_Tinggi = pMI_Tinggi;
          validMTs = pMTs; validMA = pMA; validPegawai = pPegawai; validKompensasi = pKompensasi;
        } else if (filterSatdik === 'Pegawai') validPegawai = pPegawai;
        else if (filterSatdik === 'KB') validKB = pKB;
        else if (filterSatdik === 'RA') validRA = pRA;
        else if (filterSatdik === 'MTs') validMTs = pMTs;
        else if (filterSatdik === 'MA') validMA = pMA;
        else if (filterSatdik === 'MI') {
          if (filterMISub === 'Semua MI') {
            validMI_Rendah = pMI_Rendah;
            validMI_Tinggi = pMI_Tinggi;
          } else if (filterMISub === 'MI Rendah') {
            validMI_Rendah = pMI_Rendah;
          } else if (filterMISub === 'MI Tinggi') {
            validMI_Tinggi = pMI_Tinggi;
          }
        }

        const validTotalPorsi = validKB + validRA + validMI_Rendah + validMI_Tinggi + validMTs + validMA + validPegawai + validKompensasi;
        
        // Perhitungan uang menggunakan variabel dinamis
        const validTotalRp = (validKB * hargaRendah) + (validRA * hargaRendah) + (validMI_Rendah * hargaRendah) + 
                             (validMI_Tinggi * hargaTinggi) + (validMTs * hargaTinggi) + (validMA * hargaTinggi) + 
                             (validPegawai * hargaPegawai) + (validKompensasi * hargaKompensasi);

        if (validTotalPorsi > 0) {
          totalPengeluaran += validTotalRp;
          totalPorsi += Math.round(validTotalPorsi);

          satdikMap['Pegawai (Pusat)'].rupiah += (validPegawai * hargaPegawai);
          satdikMap['Pegawai (Pusat)'].porsi += Math.round(validPegawai);

          satdikMap['KB (Kelompok Bermain)'].rupiah += (validKB * hargaRendah);
          satdikMap['KB (Kelompok Bermain)'].porsi += Math.round(validKB);

          satdikMap['RA (Raudhatul Athfal)'].rupiah += (validRA * hargaRendah);
          satdikMap['RA (Raudhatul Athfal)'].porsi += Math.round(validRA);

          satdikMap['MI Kelas Rendah (1-3)'].rupiah += (validMI_Rendah * hargaRendah);
          satdikMap['MI Kelas Rendah (1-3)'].porsi += Math.round(validMI_Rendah);

          satdikMap['MI Kelas Tinggi (4-6)'].rupiah += (validMI_Tinggi * hargaTinggi);
          satdikMap['MI Kelas Tinggi (4-6)'].porsi += Math.round(validMI_Tinggi);

          satdikMap['MTs (Madrasah Tsanawiyah)'].rupiah += (validMTs * hargaTinggi);
          satdikMap['MTs (Madrasah Tsanawiyah)'].porsi += Math.round(validMTs);

          satdikMap['MA (Madrasah Aliyah)'].rupiah += (validMA * hargaTinggi);
          satdikMap['MA (Madrasah Aliyah)'].porsi += Math.round(validMA);

          satdikMap['Kompensasi PJJ (Snack)'].rupiah += (validKompensasi * hargaKompensasi);
          satdikMap['Kompensasi PJJ (Snack)'].porsi += Math.round(validKompensasi);

          if (!dailyMap[tgl]) dailyMap[tgl] = { tanggal: tgl, Pengeluaran: 0, Porsi: 0 };
          dailyMap[tgl].Pengeluaran += validTotalRp;
          dailyMap[tgl].Porsi += Math.round(validTotalPorsi);

          if (!vendorExpenseMap[vId]) vendorExpenseMap[vId] = { rupiah: 0, porsi: 0 };
          vendorExpenseMap[vId].rupiah += validTotalRp;
          vendorExpenseMap[vId].porsi += Math.round(validTotalPorsi);
        }
      });

      // 🌟 KODE BARU: MENGAMBIL DAN MENGHITUNG TAGIHAN KHUSUS/VIP DARI INVOICE TERKUNCI
      // SAFETY CHECK: Hanya masukkan Tagihan Ekstra jika dashboard dalam mode "Semua Unit" (Global)
      if (filterSatdik === 'Semua Unit') {
        const { data: invoices } = await supabase
          .from('vendor_invoices')
          .select('vendor_id, extra_bills')
          .eq('status', 'Terkunci');

        (invoices || []).forEach(inv => {
          const extras = inv.extra_bills || [];
          extras.forEach(ex => {
            // Hanya hitung tagihan ekstra yang tanggalnya masuk dalam filter analitik saat ini
            if (ex.date >= startStr && ex.date <= endStr) {
              const vId = inv.vendor_id;
              
              // 1. Tambahkan ke Grand Total (Header Angka)
              totalPengeluaran += ex.subtotal;
              totalPorsi += ex.qty; // Qty disamakan sebagai porsi agar statistik tidak error

              // 2. Tambahkan ke Distribusi Pie Chart (Warna & Potongan Baru)
              satdikMap['Tagihan Ekstra / VIP'].rupiah += ex.subtotal;
              satdikMap['Tagihan Ekstra / VIP'].porsi += ex.qty;

              // 3. Tambahkan ke Grafik Tren Harian (Garis Naik)
              if (!dailyMap[ex.date]) dailyMap[ex.date] = { tanggal: ex.date, Pengeluaran: 0, Porsi: 0 };
              dailyMap[ex.date].Pengeluaran += ex.subtotal;
              dailyMap[ex.date].Porsi += ex.qty;

              // 4. Tambahkan ke Omzet Vendor (Grafik Batang)
              if (!vendorExpenseMap[vId]) vendorExpenseMap[vId] = { rupiah: 0, porsi: 0 };
              vendorExpenseMap[vId].rupiah += ex.subtotal;
              vendorExpenseMap[vId].porsi += ex.qty;
            }
          });
        });
      }
      // 🌟 AKHIR KODE BARU

      const trendArray = Object.values(dailyMap).sort((a, b) => new Date(a.tanggal) - new Date(b.tanggal));
      
      const pieArray = Object.keys(satdikMap)
        .filter(key => satdikMap[key].rupiah > 0)
        .map(key => ({ name: key, value: satdikMap[key].rupiah, porsi: satdikMap[key].porsi }));

      // 3. REVISI DISINI: Karena bentuk vendorDict sekarang object utuh, kita ambil properti 'brand'-nya
      const vendorArray = Object.keys(vendorExpenseMap).map(key => ({
        name: vendorDict[key]?.brand || 'Vendor Tidak Dikenal',
        Pengeluaran: vendorExpenseMap[key].rupiah,
        porsi: vendorExpenseMap[key].porsi
      })).sort((a, b) => b.Pengeluaran - a.Pengeluaran);

      setTrendData(trendArray);
      setPieData(pieArray);
      setVendorChartData(vendorArray); 
      setSummary({ total: totalPengeluaran, porsi: totalPorsi });

    } catch (err) {
      console.error("Gagal memuat analitik:", err);
    } finally {
      setLoading(false);
    }
  };

  const formatRupiah = (angka) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(angka || 0);
  };

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-slate-800/95 backdrop-blur-md p-4 rounded-xl border border-slate-700 shadow-2xl text-white">
          <p className="font-bold text-slate-300 mb-2 border-b border-slate-700 pb-1">{label || data.name}</p>
          <p className="font-black text-emerald-400 text-base">{formatRupiah(data.Pengeluaran || data.value)}</p>
          <p className="font-bold text-blue-300 text-sm mt-1">🍱 {data.porsi || data.Porsi || 0} Porsi Tereksekusi</p>
        </div>
      );
    }
    return null;
  };

  const getRangeLabel = () => {
    if (timeRange === 'custom') return 'Kustom';
    if (timeRange === 'minggu') return 'Mingguan';
    if (timeRange === 'bulan') return 'Bulanan';
    return 'Tahunan';
  };

  return (
    <AdminLayout title="Dashboard Analitik Katering">
      <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 mb-8 flex flex-col xl:flex-row gap-6 items-center justify-between relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-50 rounded-full blur-3xl opacity-60 -z-10"></div>
        
        <div className="flex flex-col md:flex-row gap-4 w-full xl:w-auto flex-wrap">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Rentang Waktu</label>
            <select value={timeRange} onChange={(e) => setTimeRange(e.target.value)} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-sm text-slate-700 focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer">
              <option value="minggu">7 Hari Terakhir</option>
              <option value="bulan">30 Hari Terakhir</option>
              <option value="tahun">1 Tahun Terakhir</option>
              <option value="custom">Kustomisasi Tanggal...</option>
            </select>
          </div>

          {timeRange === 'custom' && (
            <div className="flex-1 flex gap-2 min-w-[250px] animate-fade-in">
              <div className="w-1/2">
                <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Dari Tanggal</label>
                <input type="date" value={customStartDate} onChange={e => setCustomStartDate(e.target.value)} className="w-full px-3 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-xs text-slate-700 focus:ring-2 focus:ring-indigo-500 cursor-pointer" />
              </div>
              <div className="w-1/2">
                <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Sampai Tanggal</label>
                <input type="date" value={customEndDate} onChange={e => setCustomEndDate(e.target.value)} className="w-full px-3 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-xs text-slate-700 focus:ring-2 focus:ring-indigo-500 cursor-pointer" />
              </div>
            </div>
          )}

          <div className="flex-1 min-w-[200px]">
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Filter Unit (Satdik)</label>
            <select value={filterSatdik} onChange={(e) => { setFilterSatdik(e.target.value); setFilterMISub('Semua MI'); }} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-sm text-slate-700 focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer">
              <option value="Semua Unit">Pusat & Semua Satdik</option>
              <option value="Pegawai">Khusus Pegawai (Pusat)</option>
              <option value="KB">Kelompok Bermain (KB)</option>
              <option value="RA">Raudhatul Athfal (RA)</option>
              <option value="MI">Madrasah Ibtidaiyah (MI)</option>
              <option value="MTs">Madrasah Tsanawiyah (MTs)</option>
              <option value="MA">Madrasah Aliyah (MA)</option>
            </select>
          </div>

          {filterSatdik === 'MI' && (
            <div className="flex-1 min-w-[200px] animate-fade-in">
              <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Rincian Kelas MI</label>
              <select value={filterMISub} onChange={(e) => setFilterMISub(e.target.value)} className="w-full px-4 py-3 bg-indigo-50 border border-indigo-200 rounded-xl outline-none font-bold text-sm text-indigo-700 focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer">
                <option value="Semua MI">MI Keseluruhan</option>
                <option value="MI Rendah">MI Kelas Rendah (1, 2, 3)</option>
                <option value="MI Tinggi">MI Kelas Tinggi (4, 5, 6)</option>
              </select>
            </div>
          )}
        </div>

        <div className="text-left md:text-right w-full xl:w-auto border-t xl:border-t-0 xl:border-l border-slate-100 pt-4 xl:pt-0 xl:pl-6 min-w-[220px]">
          <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Total Pengeluaran ({getRangeLabel()})</p>
          <p className="text-3xl font-black text-slate-800">{loading ? 'Menghitung...' : formatRupiah(summary.total)}</p>
          <p className="text-xs font-bold text-emerald-500 mt-1">🍱 {summary.porsi} Total Porsi Tereksekusi</p>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center h-64 animate-pulse">
          <span className="text-4xl mb-4">📊</span>
          <p className="font-bold text-slate-400">Merender Visualisasi Data...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
          
          <div className="xl:col-span-2 bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
            <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2"><span>📈</span> Tren Pengeluaran Harian</h3>
            <div className="h-[350px] w-full">
              {trendData.length === 0 ? (
                <div className="w-full h-full flex items-center justify-center text-slate-400 font-medium">Belum ada data transaksi di rentang ini.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendData} margin={{ top: 10, right: 10, left: 20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorRp" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="tanggal" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} dy={10} />
                    <YAxis yAxisId="left" tickFormatter={(val) => `Rp${val/1000000}Jt`} axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} dx={-10} />
                    <Tooltip content={<CustomTooltip />} />
                    <Area yAxisId="left" type="monotone" dataKey="Pengeluaran" stroke="#4f46e5" strokeWidth={4} fillOpacity={1} fill="url(#colorRp)" />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 flex flex-col">
            <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2"><span>🍩</span> Distribusi Anggaran Unit</h3>
            <div className="flex-1 min-h-[250px] w-full relative">
               {pieData.length === 0 ? (
                <div className="w-full h-full flex items-center justify-center text-slate-400 font-medium">Data kosong.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={60} outerRadius={90} paddingAngle={5} dataKey="value" stroke="none">
                      {pieData.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              )}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none mt-4">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Total</span>
                <span className="text-lg font-black text-slate-700">100%</span>
              </div>
            </div>

            <div className="mt-6 space-y-3">
              {pieData.map((entry, index) => (
                <div key={index} className="flex justify-between items-center text-sm border-b border-slate-50 pb-2 last:border-0">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: COLORS[index % COLORS.length] }}></div>
                    <span className="font-bold text-slate-600 truncate max-w-[110px]" title={entry.name}>{entry.name}</span>
                  </div>
                  <div className="text-right">
                    <p className="font-black text-slate-800 text-xs">{formatRupiah(entry.value)}</p>
                    <p className="text-[10px] font-extrabold text-blue-600">🍱 {entry.porsi} Porsi</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {!loading && vendorChartData.length > 0 && (
            <div className="xl:col-span-3 bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 mt-2">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2"><span>🏢</span> Rekapitulasi Pembayaran per Vendor (Omzet Katering)</h3>
                <span className="text-xs font-bold text-slate-400 bg-slate-100 px-3 py-1 rounded-lg">Basis Data Sponsorship</span>
              </div>
              
              <div className="h-[350px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={vendorChartData} layout="vertical" margin={{ top: 0, right: 30, left: 40, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#e2e8f0" />
                    <XAxis type="number" tickFormatter={(val) => `Rp${val/1000000}Jt`} axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                    <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#475569', fontSize: 13, fontWeight: 'bold'}} width={150} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="Pengeluaran" fill="#10b981" radius={[0, 8, 8, 0]} barSize={32}>
                      {vendorChartData.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

        </div>
      )}
    </AdminLayout>
  );
}