import { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import WakasisLayout from '../components/WakasisLayout';

export default function WakasisComplaint() {
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  
  // State Input Form
  const [description, setDescription] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    fetchMyComplaints();
  }, []);

  const fetchMyComplaints = async () => {
    setFetching(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from('complaints')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setComplaints(data || []);
    } catch (error) {
      console.error("Gagal memuat komplain:", error.message);
    } finally {
      setFetching(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!description) return alert("Deskripsi komplain wajib diisi!");
    if (!photoFile) return alert("Mohon lampirkan foto bukti komplain!");

    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      // 1. Ambil data profil untuk dicatat
      const { data: profile } = await supabase.from('profiles').select('full_name, satdik_id').eq('id', user.id).single();
      const submitterName = profile?.full_name || 'Wakasis';
      const satdikId = profile?.satdik_id || '-';

      // 2. Upload Foto ke Storage
      const fileExt = photoFile.name.split('.').pop();
      const fileName = `${Date.now()}_${user.id}.${fileExt}`;
      const { error: uploadError } = await supabase.storage.from('complaints_photos').upload(fileName, photoFile);
      if (uploadError) throw uploadError;

      // 3. Dapatkan Public URL Foto
      const { data: publicUrlData } = supabase.storage.from('complaints_photos').getPublicUrl(fileName);
      const photoUrl = publicUrlData.publicUrl;

      // 4. Simpan ke Database
      const { error: insertError } = await supabase.from('complaints').insert([{
        user_id: user.id,
        submitter_name: submitterName,
        satdik_id: satdikId,
        description: description,
        photo_url: photoUrl,
        status: 'Menunggu'
      }]);

      if (insertError) throw insertError;

      alert("Laporan komplain berhasil dikirim ke Admin!");
      setDescription('');
      setPhotoFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      fetchMyComplaints();

    } catch (error) {
      alert("Gagal mengirim komplain: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <WakasisLayout title="Layanan Komplain & Evaluasi">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* KOLOM KIRI: FORM INPUT */}
        <div className="lg:col-span-1">
          <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 sticky top-8">
            <h3 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2"><span>📢</span> Lapor Kendala</h3>
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Kendala / Masalah Makanan</label>
                <textarea 
                  rows="4" required
                  value={description} onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ceritakan detail kendalanya (Contoh: Ada kerikil di nasi kelas 1A, lauk ayam basi...)"
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-rose-500 outline-none transition font-medium text-slate-700 text-sm resize-none"
                ></textarea>
              </div>
              
              <div>
                <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Upload Foto Bukti</label>
                <input 
                  type="file" accept="image/*" required
                  ref={fileInputRef}
                  onChange={(e) => setPhotoFile(e.target.files[0])}
                  className="w-full text-sm text-slate-500 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-bold file:bg-rose-50 file:text-rose-700 hover:file:bg-rose-100"
                />
              </div>

              <button type="submit" disabled={loading} className="w-full py-4 mt-4 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 text-white rounded-xl font-bold text-sm shadow-md transition">
                {loading ? "Mengirim..." : "Kirim Laporan Komplain"}
              </button>
            </form>
          </div>
        </div>

        {/* KOLOM KANAN: RIWAYAT KOMPLAIN */}
        <div className="lg:col-span-2">
          <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
            <h3 className="text-xl font-bold text-slate-800 mb-6">Riwayat Komplain Saya</h3>
            
            <div className="space-y-4">
              {fetching ? (
                <p className="text-center p-8 text-slate-400 font-medium">Memuat riwayat...</p>
              ) : complaints.length === 0 ? (
                <div className="text-center p-12 bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
                  <span className="text-4xl mb-3 block">👍</span>
                  <p className="text-slate-500 font-bold">Belum ada catatan komplain.</p>
                </div>
              ) : (
                complaints.map((c) => (
                  <div key={c.id} className="p-5 border border-slate-100 bg-slate-50/50 rounded-2xl flex flex-col md:flex-row gap-6 hover:shadow-md transition">
                    <div className="shrink-0">
                      <img src={c.photo_url} alt="Bukti" className="w-24 h-24 object-cover rounded-xl border border-slate-200 shadow-sm" />
                    </div>
                    <div className="flex-1">
                      <div className="flex justify-between items-start mb-2">
                        <span className="text-xs font-bold text-slate-400">{new Date(c.created_at).toLocaleString('id-ID')}</span>
                        <span className={`text-[10px] px-2.5 py-1 rounded-lg font-black uppercase tracking-widest ${c.status === 'Selesai' ? 'bg-emerald-100 text-emerald-700' : c.status === 'Diproses' ? 'bg-amber-100 text-amber-700' : 'bg-slate-200 text-slate-600'}`}>
                          {c.status}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-700">{c.description}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

      </div>
    </WakasisLayout>
  );
}