import { createClient } from '@supabase/supabase-js';

// Ganti dua baris di bawah ini dengan URL dan Key dari Supabase Anda
// (Sama seperti yang Anda gunakan di aplikasi Mobile sebelumnya)
const supabaseUrl = 'https://dipyzpgmsphsdcqxcabb.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRpcHl6cGdtc3Boc2RjcXhjYWJiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc5Mjk2MjgsImV4cCI6MjA5MzUwNTYyOH0.W7hluGjCjQvU3eEg77CZOVIzcbn6FN8YfuSeIBje-Ig';

export const supabase = createClient(supabaseUrl, supabaseKey);