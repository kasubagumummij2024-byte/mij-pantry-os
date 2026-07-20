import { useState } from 'react';
import { supabase } from '../lib/supabase';
import Swal from 'sweetalert2';

export default function UbahPasswordModal({ isOpen, onClose }) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  // Jika modal tidak dibuka, jangan render apa-apa
  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();

    // 1. Validasi Input Dasar
    if (newPassword.length < 6) {
      return Swal.fire({
        icon: 'warning',
        title: 'Terlalu Pendek',
        text: 'Password baru minimal harus 6 karakter!',
        confirmButtonColor: '#f97316'
      });
    }

    if (newPassword !== confirmPassword) {
      return Swal.fire({
        icon: 'error',
        title: 'Tidak Cocok',
        text: 'Konfirmasi password tidak sama dengan password baru.',
        confirmButtonColor: '#f43f5e'
      });
    }

    // 2. Proses Update ke Supabase
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword
      });

      if (error) throw error;

      // 3. Notifikasi Sukses
      Swal.fire({
        icon: 'success',
        title: 'Berhasil!',
        text: 'Password Anda berhasil diubah. Harap ingat password baru ini baik-baik.',
        confirmButtonColor: '#10b981'
      });

      // Reset form dan tutup modal
      setNewPassword('');
      setConfirmPassword('');
      onClose();

    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Gagal Mengubah',
        text: err.message,
        confirmButtonColor: '#f43f5e'
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4 animate-fade-in">
      <div className="bg-white rounded-[2rem] w-full max-w-sm overflow-hidden shadow-2xl border border-white/20">
        
        {/* Header Modal */}
        <div className="p-6 bg-slate-800 text-white">
          <h3 className="text-lg font-black uppercase tracking-widest flex justify-between items-center">
            🔐 Ubah Password
            <button onClick={onClose} className="text-slate-400 hover:text-white transition text-xl">✕</button>
          </h3>
          <p className="text-xs font-medium text-slate-400 mt-1">Gunakan kombinasi yang mudah Anda ingat.</p>
        </div>

        {/* Form Modal */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Password Baru</label>
            <input 
              type="password" required minLength="6"
              value={newPassword} 
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-sm text-slate-700 outline-none focus:ring-2 focus:ring-slate-800 transition"
            />
          </div>

          <div>
            <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-2">Konfirmasi Password</label>
            <input 
              type="password" required minLength="6"
              value={confirmPassword} 
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ulangi password baru"
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-sm text-slate-700 outline-none focus:ring-2 focus:ring-slate-800 transition"
            />
          </div>

          <div className="flex gap-3 pt-4 border-t border-slate-100 mt-4">
            <button type="button" onClick={onClose} className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-sm rounded-xl transition">Batal</button>
            <button type="submit" disabled={loading} className="flex-1 py-3 bg-slate-800 hover:bg-slate-900 text-white font-bold text-sm rounded-xl shadow-md transition active:scale-95">
              {loading ? "Menyimpan..." : "💾 Simpan"}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}