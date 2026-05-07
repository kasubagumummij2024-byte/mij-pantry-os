import WakasisLayout from '../components/WakasisLayout';

export default function WakasisDashboard() {
  return (
    <WakasisLayout title="Beranda Unit">
      
      {/* Kotak Sambutan Premium */}
      <div className="bg-white p-8 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 mb-8 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-indigo-100 to-purple-100 rounded-full blur-3xl -z-10 opacity-60 transform translate-x-1/3 -translate-y-1/3"></div>
        
        <h3 className="text-2xl font-bold text-slate-800 mb-3 tracking-tight">Halo, Selamat Bekerja! 👋</h3>
        <p className="text-slate-500 leading-relaxed max-w-2xl text-sm font-medium">
          Ini adalah portal khusus untuk <strong>Wakil Kepala Sekolah Bidang Kesiswaan</strong>. Di sini Anda dapat mengirimkan laporan jumlah siswa yang akan makan, serta jadwal libur/kegiatan khusus (seperti puasa sunnah) untuk pekan depan.
        </p>
      </div>

      {/* Kartu Informasi */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        <div className="bg-white p-6 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 flex items-center gap-6 group hover:-translate-y-1 transition-transform duration-300">
          <div className="w-16 h-16 rounded-[1.25rem] bg-indigo-50 text-indigo-600 flex items-center justify-center text-2xl group-hover:bg-indigo-600 group-hover:text-white transition-colors duration-300 shadow-inner">📝</div>
          <div>
            <h4 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1">Status Pesanan Pekan Ini</h4>
            <span className="text-xl font-bold text-slate-800 tracking-tight">Belum Dibuat</span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-[2rem] shadow-sm shadow-slate-200/50 border border-white/60 flex items-center gap-6 group hover:-translate-y-1 transition-transform duration-300">
          <div className="w-16 h-16 rounded-[1.25rem] bg-emerald-50 text-emerald-600 flex items-center justify-center text-2xl group-hover:bg-emerald-600 group-hover:text-white transition-colors duration-300 shadow-inner">🎓</div>
          <div>
            <h4 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest mb-1">Total Siswa Terdaftar</h4>
            <span className="text-3xl font-black text-slate-800 tracking-tight">-</span>
          </div>
        </div>

      </div>

    </WakasisLayout>
  );
}