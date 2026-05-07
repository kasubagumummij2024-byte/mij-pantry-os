import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import PantryLayout from '../components/PantryLayout';

export default function PantryInventory() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // State untuk form tambah item
  const [newItemName, setNewItemName] = useState('');
  const [newItemUnit, setNewItemUnit] = useState('Kg');
  const [customUnit, setCustomUnit] = useState(''); // State untuk isian manual
  const [isAdding, setIsAdding] = useState(false);

  useEffect(() => {
    fetchItems();
  }, []);

  const fetchItems = async () => {
    setLoading(true);
    try {
      // HANYA tarik barang yang is_active = TRUE
      const { data, error } = await supabase
        .from('kitchen_inventory')
        .select('*')
        .eq('is_active', true)
        .order('item_name');
      if (error) throw error;
      setItems(data || []);
    } catch (error) {
      alert("Gagal menarik data: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAddItem = async (e) => {
    e.preventDefault();
    if (!newItemName) return;
    
    // Tentukan satuan akhir (Dropdown atau Manual)
    const finalUnit = newItemUnit === 'Lainnya' ? customUnit : newItemUnit;
    if (!finalUnit) return alert("Satuan barang wajib diisi!");

    setIsAdding(true);
    try {
      const { error } = await supabase.from('kitchen_inventory').insert([{ 
        item_name: newItemName, 
        unit: finalUnit, 
        qty: 0, 
        status: 'Habis',
        is_active: true
      }]);
      if (error) throw error;
      
      setNewItemName('');
      setNewItemUnit('Kg');
      setCustomUnit('');
      fetchItems();
    } catch (error) {
      alert("Gagal menambah barang: " + error.message);
    } finally {
      setIsAdding(false);
    }
  };

  const handleMutation = async (itemId, currentQty, type, inputQty, notes) => {
    const mutQty = parseFloat(inputQty);
    if (!mutQty || mutQty <= 0) return alert("Masukkan angka yang valid!");
    if (type === 'OUT' && mutQty > currentQty) return alert("Gagal: Stok tidak mencukupi!");

    const newTotalQty = type === 'IN' ? currentQty + mutQty : currentQty - mutQty;
    let newStatus = 'Aman';
    if (newTotalQty === 0) newStatus = 'Habis';
    else if (newTotalQty <= 5) newStatus = 'Menipis';

    try {
      await supabase.from('kitchen_transactions').insert([{ item_id: itemId, type: type, qty: mutQty, notes: notes }]);
      await supabase.from('kitchen_inventory').update({ qty: newTotalQty, status: newStatus, last_updated: new Date().toISOString() }).eq('id', itemId);
      fetchItems(); 
    } catch (error) {
      alert("Terjadi kesalahan sistem: " + error.message);
    }
  };

  // FUNGSI BARU: Menonaktifkan Item (Soft Delete)
  const handleDeactivateItem = async (id, name) => {
    const confirmDeactivate = window.confirm(`Arsipkan "${name}"?\n\nBarang ini akan disembunyikan dari layar Dapur dan Logistik agar tidak dibelanjakan lagi, tetapi riwayat mutasinya tetap aman di sistem.`);
    if (!confirmDeactivate) return;

    try {
      const { error } = await supabase.from('kitchen_inventory').update({ is_active: false }).eq('id', id);
      if (error) throw error;
      fetchItems(); // Refresh layar
    } catch (error) {
      alert("Gagal menonaktifkan barang: " + error.message);
    }
  };

  return (
    <PantryLayout title="Sistem Mutasi Inventaris Dapur">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        <div className="xl:col-span-1 space-y-6">
          <div className="bg-orange-50 p-8 rounded-[2rem] border border-orange-100 shadow-sm">
            <h3 className="text-lg font-bold text-orange-800 mb-2 flex items-center gap-2"><span>➕</span> Item Baru</h3>
            <p className="text-xs text-orange-600 font-medium mb-6">Daftarkan bahan baku baru ke sistem.</p>
            
            <form onSubmit={handleAddItem} className="space-y-4">
              <input type="text" required value={newItemName} onChange={(e) => setNewItemName(e.target.value)} className="w-full px-4 py-3 rounded-xl outline-none text-sm font-bold" placeholder="Nama Barang (Cth: Tusuk Sate)" />
              
              {/* Dropdown Satuan dengan Opsi Manual */}
              <select value={newItemUnit} onChange={(e) => setNewItemUnit(e.target.value)} className="w-full px-4 py-3 rounded-xl outline-none text-sm font-bold bg-white">
                <option value="Kg">Kilogram (Kg)</option>
                <option value="Liter">Liter (L)</option>
                <option value="Botol">Botol</option>
                <option value="Kotak">Kotak</option>
                <option value="Pcs">Pcs / Buah</option>
                <option value="Ikat">Ikat</option>
                <option value="Lainnya">Lainnya (Tulis Manual)...</option>
              </select>

              {/* Muncul jika "Lainnya" dipilih */}
              {newItemUnit === 'Lainnya' && (
                <input type="text" required value={customUnit} onChange={(e) => setCustomUnit(e.target.value)} className="w-full px-4 py-3 rounded-xl outline-none text-sm font-bold border-2 border-orange-200" placeholder="Ketik satuan manual (Cth: Karung)" autoFocus />
              )}

              <button type="submit" disabled={isAdding} className="w-full py-3 bg-orange-500 text-white rounded-xl font-bold text-sm mt-2">Simpan Item Baru</button>
            </form>
          </div>
        </div>

        <div className="xl:col-span-2">
          <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
            <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-4">
              <h3 className="text-xl font-bold text-slate-800">Catat Pemakaian & Penerimaan</h3>
              <button onClick={fetchItems} className="text-slate-400 font-bold text-sm">↻ Refresh</button>
            </div>
            {loading ? <p className="text-center py-8 text-slate-400">Memuat...</p> : (
              <div className="space-y-4">
                {items.map((item) => (
                  <ItemRow key={item.id} item={item} onMutate={handleMutation} onDeactivate={handleDeactivateItem} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </PantryLayout>
  );
}

function ItemRow({ item, onMutate, onDeactivate }) {
  const [activeTab, setActiveTab] = useState(null);
  const [inputQty, setInputQty] = useState('');
  const [notes, setNotes] = useState('');

  const executeMutation = async (type) => {
    await onMutate(item.id, item.qty, type, inputQty, notes);
    setActiveTab(null); setInputQty(''); setNotes('');
  };

  return (
    <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 hover:shadow-md transition duration-300">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        
        <div className="flex-1 flex items-center gap-4">
          <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center text-xl shadow-sm border border-slate-100">
            {item.item_name.includes('Beras') ? '🌾' : item.item_name.includes('Minyak') ? '🛢️' : '📦'}
          </div>
          <div>
            <h4 className="font-bold text-slate-800 text-lg">{item.item_name}</h4>
            <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-widest ${item.status === 'Habis' ? 'bg-rose-100 text-rose-600' : item.status === 'Menipis' ? 'bg-amber-100 text-amber-600' : 'bg-emerald-100 text-emerald-600'}`}>
              {item.status}
            </span>
          </div>
        </div>

        <div className="text-center px-6">
          <p className="text-3xl font-black text-slate-800 leading-none">{item.qty} <span className="text-sm text-slate-400 ml-1">{item.unit}</span></p>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={() => setActiveTab(activeTab === 'OUT' ? null : 'OUT')} className="px-4 py-3 rounded-xl font-bold text-xs bg-rose-100 text-rose-600 hover:bg-rose-200">➖ Pakai</button>
          <button onClick={() => setActiveTab(activeTab === 'IN' ? null : 'IN')} className="px-4 py-3 rounded-xl font-bold text-xs bg-emerald-100 text-emerald-600 hover:bg-emerald-200">➕ Terima</button>
          
          <div className="w-px h-8 bg-slate-300 mx-1"></div>
          {/* Tombol Arsip (Soft Delete) */}
          <button onClick={() => onDeactivate(item.id, item.item_name)} className="px-3 py-3 rounded-xl bg-slate-200 text-slate-500 hover:bg-slate-700 hover:text-white transition group" title="Nonaktifkan Barang">
            <span className="text-sm">⛔</span>
          </button>
        </div>
      </div>

      {activeTab && (
        <div className={`mt-4 p-4 rounded-xl flex flex-col md:flex-row gap-4 border ${activeTab === 'IN' ? 'bg-emerald-50 border-emerald-100' : 'bg-rose-50 border-rose-100'}`}>
          <div className="flex items-center bg-white rounded-xl border border-slate-200 flex-1 md:max-w-[150px]">
             <input type="number" min="0.1" step="0.1" value={inputQty} onChange={(e) => setInputQty(e.target.value)} placeholder="Angka" className="w-full px-3 py-2 outline-none font-bold text-slate-700 text-center" />
             <span className="px-3 py-2 bg-slate-100 text-xs font-bold text-slate-500 uppercase border-l">{item.unit}</span>
          </div>
          <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Catatan Mutasi" className="flex-1 px-4 py-2 outline-none rounded-xl text-sm font-medium border border-slate-200" />
          <button onClick={() => executeMutation(activeTab)} className="px-6 py-2 rounded-xl text-white font-bold text-sm bg-slate-800 hover:bg-slate-700">Simpan Mutasi</button>
        </div>
      )}
    </div>
  );
}