import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import AdminLayout from '../components/AdminLayout';

export default function AdminAudit() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchLogs();
  }, []);

  const fetchLogs = async () => {
    const { data } = await supabase.from('audit_logs').select('*').order('created_at', { ascending: false });
    setLogs(data || []);
    setLoading(false);
  };

  return (
    <AdminLayout title="Audit Log Master Data">
      <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
        <div className="mb-6 flex justify-between items-center">
          <p className="text-sm text-slate-500 font-medium">Rekaman setiap perubahan data Master (Siswa, Pegawai, Vendor).</p>
          <button onClick={fetchLogs} className="text-blue-600 font-bold text-xs hover:underline">↻ Segarkan Log</button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-100">
                <th className="p-4">Waktu</th>
                <th className="p-4">Admin</th>
                <th className="p-4">Aksi</th>
                <th className="p-4">Tabel</th>
                <th className="p-4">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/50 transition">
                  <td className="p-4 text-xs font-bold text-slate-500">
                    {new Date(log.created_at).toLocaleString('id-ID')}
                  </td>
                  <td className="p-4 font-bold text-slate-700">{log.admin_name}</td>
                  <td className="p-4">
                    <span className={`px-2 py-1 rounded text-[10px] font-black uppercase ${
                      log.action_type === 'HAPUS' ? 'bg-rose-100 text-rose-600' : 
                      log.action_type === 'UBAH' ? 'bg-amber-100 text-amber-600' : 'bg-emerald-100 text-emerald-600'
                    }`}>
                      {log.action_type}
                    </span>
                  </td>
                  <td className="p-4 font-extrabold text-slate-400 text-xs">{log.target_table}</td>
                  <td className="p-4 text-slate-600 font-medium">{log.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminLayout>
  );
}