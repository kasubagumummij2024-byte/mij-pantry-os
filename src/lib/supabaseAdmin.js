import { createClient } from '@supabase/supabase-js';

// Mengambil URL dan Service Role Key dari file .env
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseServiceKey = import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY;

// Inisialisasi Klien Khusus Admin (Bypass Security)
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});