import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

// Pengaturan CORS (Sangat penting agar React bisa memanggil fungsi ini tanpa error)
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle request pemeriksaan dari browser (Preflight OPTIONS)
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // 1. Ambil data yang dikirim dari React (Frontend)
    const { userId, newPassword } = await req.json()

    // 2. Buat Klien Supabase menggunakan KUNCI MASTER (Service Role)
    // Deno.env akan secara otomatis mengambil Kunci Master dari server Supabase
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { autoRefreshToken: false, persistSession: false } }
    )

    // 3. Eksekusi Reset Password menggunakan hak akses Admin
    const { data, error } = await supabaseAdmin.auth.admin.updateUserById(
      userId,
      { password: newPassword }
    )

    if (error) throw error

    // 4. Kembalikan pesan sukses ke Frontend
    return new Response(
      JSON.stringify({ message: 'Password berhasil direset!' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    )
  } catch (error) {
    // Jika terjadi error, kembalikan pesan errornya
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
    )
  }
})