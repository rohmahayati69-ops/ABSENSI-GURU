/**
 * KONFIGURASI APLIKASI ABSENSI QR GURU
 * SMP Islam Nurussalam Al-Khoir
 */
const APP_CONFIG = {
  // Tempelkan URL Web App Google Apps Script Anda di sini setelah Deploy.
  // Jika dibiarkan kosong (""), aplikasi otomatis berjalan dalam MODE DEMO (LocalStorage)
  // sehingga Anda bisa langsung mencoba semua fitur di browser.
  GAS_URL: "https://script.google.com/macros/s/AKfycbwKL36q_uQJ7Q2s-iP5f1eduV1rryqAfieQnxKgkkoQgdGBIb-da-zySBkZ76g-HY35/exec",

  // Identitas Sekolah
  SCHOOL_NAME: "SMP Islam Nurussalam Al-Khoir",
  SCHOOL_SUBTITLE: "Sistem Presensi Digital QR Code Guru & Tendik",
  SCHOOL_ADDRESS: "Sukoharjo, Jawa Tengah",
  SCHOOL_HEADMASTER: "Kepala Sekolah SMP Islam Nurussalam Al-Khoir",
  SCHOOL_HEADMASTER_NIP: "NIY. ............................",
  DEFAULT_LOGO: "logo-sekolah.svg",

  // Aturan Jam Kedatangan (Format 24 Jam: "HH:MM")
  // Guru yang scan melewati jam ini akan otomatis berstatus "Terlambat"
  LATE_THRESHOLD: "07:15",

  // Jeda (milidetik) antar scan agar kamera tidak memindai kartu yang sama berkali-kali
  SCAN_COOLDOWN_MS: 3200,

  // Akun Admin Cadangan (aktif hanya saat Mode Demo / GAS_URL kosong)
  DEMO_ADMINS: [
    { username: "admin", password: "123", nama: "Admin Piket", role: "Administrator" },
    { username: "piket", password: "123", nama: "Guru Piket", role: "Petugas Piket" }
  ]
};
