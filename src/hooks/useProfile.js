import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase'; 

export const useProfile = () => {
  const [profile, setProfile] = useState({ full_name: '', role: '', satdik_id: '' });
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false); // Tambahan baru

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          setIsAuthenticated(true);
          const { data, error } = await supabase
            .from('profiles')
            .select('*') 
            // atau jika spesifik: .select('id, full_name, role, satdik_id, nip')
            .eq('id', session.user.id)
            .single();
          
          if (error) throw error;
          if (data) setProfile(data);
        } else {
          setIsAuthenticated(false);
        }
      } catch (error) {
        console.error("Gagal memuat profil:", error.message);
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, []);

  const getInitials = (name) => {
    if (!name) return '..';
    return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  };

  // Pastikan isAuthenticated ikut di-return
  return { profile, loading, isAuthenticated, getInitials };
};