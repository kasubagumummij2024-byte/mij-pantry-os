/**
 * Utilitas Terpusat untuk Manajemen Data MIJ Pantry OS
 * Semua logika penentuan kategori dan format data wajib melewati file ini.
 */

// 1. Fungsi Ekstrak Angka Kelas (Misal: "1A" -> 1, "12 MIPA" -> 12)
export const extractGradeLevel = (className) => {
  if (!className) return null;
  const match = className.match(/^(\d+)/);
  return match ? parseInt(match[1], 10) : null;
};

// 2. Fungsi Validasi Aturan Penyajian (Prasmanan vs Box)
// Aturan: KB/RA dan MI (Kelas 1-3) Wajib Prasmanan, sisanya Box.
export const getServeType = (satdik, className) => {
  if (!satdik || !className) return 'Kotak (Box)';
  
  const satdikLower = satdik.toLowerCase().trim();

  // Aturan 1: KB dan RA
  if (satdikLower === 'kelompok bermain' || satdikLower === 'raudhatul athfal') {
    return 'Prasmanan';
  }
  
  // Aturan 2: MI Kelas 1, 2, 3
  if (satdikLower === 'madrasah ibtidaiyah') {
    const grade = extractGradeLevel(className);
    if (grade !== null && grade >= 1 && grade <= 3) {
      return 'Prasmanan';
    }
  }
  
  // Default sisanya
  return 'Kotak (Box)';
};

// 3. Fungsi Validasi Aturan Wajib Katering Mengikat
export const isCateringMandatory = (satdik, className) => {
  if (!satdik) return false;
  
  const satdikLower = satdik.toLowerCase().trim();
  
  if (satdikLower === 'kelompok bermain' || satdikLower === 'raudhatul athfal') {
    return true;
  }
  
  if (satdikLower === 'madrasah ibtidaiyah') {
    const grade = extractGradeLevel(className);
    if (grade !== null && grade >= 1 && grade <= 3) {
      return true;
    }
  }
  
  return false;
};