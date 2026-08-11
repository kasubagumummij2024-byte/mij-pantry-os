import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import AdminLayout from '../components/AdminLayout';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell, AreaChart, Area
} from 'recharts';

export default function AnalitikDashboard() {
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState('bulan'); // 'minggu', 'bulan', 'tahun'
  const [filterSatdik, setFilterSatdik] = useState('Semua Unit');
  
  const [trendData, setTrendData] = useState([]);
  const [pieData, setPieData] = useState([]);
  const [summary, setSummary] = useState({ total: 0, porsi: 0 });
  const [vendorChartData, setVendorChartData] = useState([]); // 🌟 STATE BARU UNTUK VENDOR

  // Palet Warna Profesional ala Tableau
  const COLORS = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6'];

  useEffect(() => {
    fetchAnalyticsData();
  }, [timeRange, filterSatdik]);

  const fetchAnalyticsData = async () => {
    setLoading(true);
    try {
      // 1. Tentukan Rentang Waktu
      const today = new Date();
      let startDate = new Date();
      if (timeRange === 'minggu') startDate.setDate(today.getDate() - 7);
      if (timeRange === 'bulan') startDate.setMonth(today.getMonth() - 1);
      if (timeRange === 'tahun') startDate.setFullYear(today.getFullYear() - 1);

      const startStr = startDate.toISOString().split('T')[0];
      const endStr = today.toISOString().split('T')[0];

      // 2. Tarik Data Vendor untuk Mapping Nama
      const { data: vendorsList } = await supabase.from('vendors').select('id, brand');
      const vendorDict = {};
      if (vendorsList) {
        vendorsList.forEach(v => vendorDict[v.id] = v.brand);
      }

      // 3. Tarik Data Order
      let query = supabase
        .from('vendor_orders')
        .select('order_date, vendor_id, actual_box_qty, actual_prasmanan_qty, target_pegawai, target_rendah, target_tinggi')
        .eq('qc_status', 'Selesai')
        .gte('order_date', startStr)
        .lte('order_date', endStr);

      const { data: orders, error } = await query;
      if (error) throw error;

      const hargaPegawai = 16000;
      const hargaRendah = 13000;
      const hargaTinggi = 15000;

      let dailyMap = {};
      let satdikMap = {
        'Pegawai (Pusat/Umum)': 0,
        'Kelas Rendah (KB, RA, MI 1-3)': 0,
        'Kelas Tinggi (MI 4-6, MTs, MA)': 0
      };
      let vendorExpenseMap = {}; // 🌟 WADAH BARU UNTUK VENDOR
      
      let totalPengeluaran = 0;
      let totalPorsi = 0;

      (orders || []).forEach(o => {
        const tgl = o.order_date;
        const vId = o.vendor_id;
        const porsiPegawai = o.target_pegawai || 0;
        const porsiRendah = o.target_rendah || 0;
        const porsiTinggi = o.target_tinggi || 0;

        const rpPegawai = porsiPegawai * hargaPegawai;
        const rpRendah = porsiRendah * hargaRendah;
        const rpTinggi = porsiTinggi * hargaTinggi;
        
        const harianTotalRp = rpPegawai + rpRendah + rpTinggi;
        const harianTotalPorsi = porsiPegawai + porsiRendah + porsiTinggi;

        let isValid = false;
        if (filterSatdik === 'Semua Unit') isValid = true;
        if (filterSatdik === 'Pegawai' && porsiPegawai > 0) isValid = true;
        if (filterSatdik === 'Kelas Rendah' && porsiRendah > 0) isValid = true;
        if (filterSatdik === 'Kelas Tinggi' && porsiTinggi > 0) isValid = true;

        if (isValid) {
          totalPengeluaran += harianTotalRp;
          totalPorsi += harianTotalPorsi;

          satdikMap['Pegawai (Pusat/Umum)'] += rpPegawai;
          satdikMap['Kelas Rendah (KB, RA, MI 1-3)'] += rpRendah;
          satdikMap['Kelas Tinggi (MI 4-6, MTs, MA)'] += rpTinggi;

          if (!dailyMap[tgl]) {
            dailyMap[tgl] = { tanggal: tgl, Pengeluaran: 0, Porsi: 0 };
          }
          dailyMap[tgl].Pengeluaran += harianTotalRp;
          dailyMap[tgl].Porsi += harianTotalPorsi;

          // 🌟 AGREGASI PENGELUARAN PER VENDOR
          if (!vendorExpenseMap[vId]) vendorExpenseMap[vId] = 0;
          vendorExpenseMap[vId] += harianTotalRp;
        }
      });

      const trendArray = Object.values(dailyMap).sort((a, b) => new Date(a.tanggal) - new Date(b.tanggal));
      
      const pieArray = Object.keys(satdikMap)
        .filter(key => satdikMap[key] > 0)
        .map(key => ({ name: key, value: satdikMap[key] }));

      // 🌟 FORMAT DATA VENDOR UNTUK GRAFIK (Diurutkan dari terbesar ke terkecil)
      const vendorArray = Object.keys(vendorExpenseMap).map(key => ({
        name: vendorDict[key] || 'Vendor Tidak Dikenal',
        Pengeluaran: vendorExpenseMap[key]
      })).sort((a, b) => b.Pengeluaran - a.Pengeluaran);

      setTrendData(trendArray);
      setPieData(pieArray);
      setVendorChartData(vendorArray); // 🌟 SET STATE VENDOR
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
      return (
        <div className="bg-slate-800/90 backdrop-blur-md p-4 rounded-xl border border-slate-700 shadow-2xl text-white">
          <p className="font-bold text-slate-300 mb-2">{label}</p>
          <p className="font-black text-emerald-400 text-lg">{formatRupiah(payload[0].value)}</p>
          {payload[1] && <p className="font-medium text-blue-300 text-sm mt-1">{payload[1].value} Porsi Terkirim</p>}
        </div>
      );
    }
    return null;
  };

  return (
    <AdminLayout title="Dashboard Analitik Katering">
      
      {/* 🌟 CONTROL PANEL (FILTER) */}
      <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 mb-8 flex flex-col md:flex-row gap-6 items-center justify-between relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-50 rounded-full blur-3xl opacity-60 -z-10"></div>
        
        <div className="flex gap-4 w-full md:w-auto">
          <div className="flex-1">
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Rentang Waktu</label>
            <select value={timeRange} onChange={(e) => setTimeRange(e.target.value)} className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-sm text-slate-700 focus:ring-2 focus:ring-indigo-500 transition-all">
              <option value="minggu">7 Hari Terakhir</option>
              <option value="bulan">30 Hari Terakhir</option>
              <option value="tahun">1 Tahun Terakhir</option>
            </select>
          </div>
          <div className="flex-1">
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Filter Unit (Satdik)</label>
            <select value={filterSatdik} onChange={(e) => setFilterSatdik(e.target.value)} className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-sm text-slate-700 focus:ring-2 focus:ring-indigo-500 transition-all">
              <option value="Semua Unit">Pusat & Semua Satdik</option>
              <option value="Pegawai">Khusus Pegawai (Pusat)</option>
              <option value="Kelas Rendah">Khusus Kelas Rendah</option>
              <option value="Kelas Tinggi">Khusus Kelas Tinggi</option>
            </select>
          </div>
        </div>

        <div className="text-right w-full md:w-auto border-t md:border-t-0 md:border-l border-slate-100 pt-4 md:pt-0 md:pl-6">
          <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Total Pengeluaran ({timeRange})</p>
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
          
          {/* 🌟 CHART 1: TREND PENGELUARAN (BAR/AREA CHART) */}
          <div className="xl:col-span-2 bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
            <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
              <span>📈</span> Tren Pengeluaran Harian
            </h3>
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

          {/* 🌟 CHART 2: DISTRIBUSI PER UNIT (DONUT CHART) */}
          <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 flex flex-col">
            <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
              <span>🍩</span> Distribusi Anggaran Unit
            </h3>
            <div className="flex-1 min-h-[250px] w-full relative">
               {pieData.length === 0 ? (
                <div className="w-full h-full flex items-center justify-center text-slate-400 font-medium">Data kosong.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%" cy="50%"
                      innerRadius={60}
                      outerRadius={90}
                      paddingAngle={5}
                      dataKey="value"
                      stroke="none"
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => formatRupiah(value)} contentStyle={{ borderRadius: '1rem', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
              {/* Text Center Donut */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none mt-4">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Total</span>
                <span className="text-lg font-black text-slate-700">100%</span>
              </div>
            </div>

            {/* Custom Legend */}
            <div className="mt-6 space-y-3">
              {pieData.map((entry, index) => (
                <div key={index} className="flex justify-between items-center text-sm">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }}></div>
                    <span className="font-bold text-slate-600 truncate max-w-[120px]" title={entry.name}>{entry.name}</span>
                  </div>
                  <span className="font-black text-slate-800">{formatRupiah(entry.value)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 🌟 CHART 3: DISTRIBUSI PEMBAYARAN PER VENDOR (BAR CHART) */}
          {!loading && vendorChartData.length > 0 && (
            <div className="xl:col-span-3 bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 mt-2">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                  <span>🏢</span> Rekapitulasi Pembayaran per Vendor (Omzet Katering)
                </h3>
                <span className="text-xs font-bold text-slate-400 bg-slate-100 px-3 py-1 rounded-lg">Basis Data Sponsorship</span>
              </div>
              
              <div className="h-[350px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={vendorChartData} layout="vertical" margin={{ top: 0, right: 30, left: 40, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#e2e8f0" />
                    <XAxis type="number" tickFormatter={(val) => `Rp${val/1000000}Jt`} axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                    <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#475569', fontSize: 13, fontWeight: 'bold'}} width={150} />
                    <Tooltip cursor={{fill: '#f8fafc'}} content={<CustomTooltip />} />
                    <Bar dataKey="Pengeluaran" fill="#10b981" radius={[0, 8, 8, 0]} barSize={32}>
                      {vendorChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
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