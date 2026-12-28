/**
 * LOGIKA UTAMA APLIKASI ABSENSI QR GURU
 * SMP Islam Nurussalam Al-Khoir
 */

const STORAGE_KEYS = {
  SESSION: 'absensi_qr_admin_session',
  TEACHERS: 'absensi_qr_demo_teachers',
  LOGS: 'absensi_qr_demo_logs',
  SETTINGS: 'absensi_qr_settings',
  CUSTOM_LOGO: 'absensi_qr_custom_logo'
};

const BULAN_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const state = {
  admin: null,
  teachers: [],
  logs: [],
  settings: {
    NAMA_SEKOLAH: APP_CONFIG.SCHOOL_NAME,
    BATAS_JAM_MASUK: APP_CONFIG.LATE_THRESHOLD,
    KEPALA_SEKOLAH: APP_CONFIG.SCHOOL_HEADMASTER,
    NIY_KEPALA: APP_CONFIG.SCHOOL_HEADMASTER_NIP
  },
  scanner: null,
  isScanning: false,
  lastScanTime: 0,
  lastScanCode: ''
};

// ================= UTILITAS =================
const isLiveMode = () => Boolean(APP_CONFIG.GAS_URL && APP_CONFIG.GAS_URL.trim().startsWith('http'));

function getLogoSrc() {
  const custom = localStorage.getItem(STORAGE_KEYS.CUSTOM_LOGO);
  if (custom && (custom.startsWith('data:image/') || custom.startsWith('http://') || custom.startsWith('https://'))) {
    return custom;
  }
  return APP_CONFIG.DEFAULT_LOGO;
}

function showToast(message, isError = false) {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast' + (isError ? ' error' : '');
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

function playBeep(success = true) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = success ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(success ? 880 : 280, ctx.currentTime);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (success ? 0.14 : 0.25));
  } catch (e) {}
}

function getTodayYMD() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getNowHMS() {
  const d = new Date();
  return [
    String(d.getHours()).padStart(2, '0'),
    String(d.getMinutes()).padStart(2, '0'),
    String(d.getSeconds()).padStart(2, '0')
  ].join(':');
}

function getInitials(name) {
  return (name || 'G')
    .replace(/^(Ust\.?|Ustdz\.?|Drs\.?|H\.?|Hj\.?)\s+/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0] || '')
    .join('')
    .toUpperCase();
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getStatusBadgeClass(status) {
  const s = (status || '').toLowerCase();
  if (s === 'hadir') return 'badge-hadir';
  if (s === 'terlambat') return 'badge-terlambat';
  if (s === 'izin') return 'badge-izin';
  if (s === 'sakit') return 'badge-sakit';
  if (s.includes('dinas')) return 'badge-dinas';
  return 'badge-alpha';
}

// ================= API LAYER (LIVE GAS & DEMO LOCALSTORAGE) =================
function initDemoDataIfEmpty() {
  if (!localStorage.getItem(STORAGE_KEYS.TEACHERS)) {
    const sampleTeachers = [
      { id: 'GR-001', nama: 'Ust. Ahmad Fauzi, S.Pd.I', nip: 'NIY. 2021001', jabatan: 'PAI & Tahfidz', hp: '081234567801', foto: '', aktif: 'Aktif' },
      { id: 'GR-002', nama: 'Ustdz. Siti Rahmawati, S.Pd', nip: 'NIY. 2021002', jabatan: 'Bahasa Indonesia', hp: '081234567802', foto: '', aktif: 'Aktif' },
      { id: 'GR-003', nama: 'Budi Santoso, S.Kom', nip: 'NIY. 2022003', jabatan: 'Informatika', hp: '081234567803', foto: '', aktif: 'Aktif' },
      { id: 'GR-004', nama: 'Ustdz. Nurul Hidayah, S.Pd', nip: 'NIY. 2022004', jabatan: 'Matematika', hp: '081234567804', foto: '', aktif: 'Aktif' }
    ];
    localStorage.setItem(STORAGE_KEYS.TEACHERS, JSON.stringify(sampleTeachers));
  }
  if (!localStorage.getItem(STORAGE_KEYS.LOGS)) {
    localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify([]));
  }
}

async function apiPost(payload) {
  if (isLiveMode()) {
    const res = await fetch(APP_CONFIG.GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    return await res.json();
  }
  // Demo Mode (LocalStorage)
  return handleDemoApi(payload);
}

function handleDemoApi(payload) {
  initDemoDataIfEmpty();
  const teachers = JSON.parse(localStorage.getItem(STORAGE_KEYS.TEACHERS) || '[]');
  const logs = JSON.parse(localStorage.getItem(STORAGE_KEYS.LOGS) || '[]');
  const savedSettings = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || '{}');
  const settings = Object.assign({}, state.settings, savedSettings);

  switch (payload.action) {
    case 'login': {
      const u = (payload.username || '').trim().toLowerCase();
      const p = (payload.password || '').trim();
      const found = APP_CONFIG.DEMO_ADMINS.find(a => a.username === u && a.password === p);
      if (found) return { success: true, admin: found };
      return { success: false, message: 'Username atau password salah. (Demo: admin / 123)' };
    }
    case 'getBootstrap':
      return { success: true, data: { teachers, logs, settings } };

    case 'scanAbsen': {
      const idGuru = String(payload.idGuru || '').trim().toUpperCase();
      const guru = teachers.find(t => t.id.toUpperCase() === idGuru);
      if (!guru) return { success: false, message: `Kode QR "${payload.idGuru}" tidak terdaftar di Data Guru.` };

      const today = getTodayYMD();
      const existing = logs.find(l => l.tanggal === today && l.idGuru.toUpperCase() === guru.id.toUpperCase());
      if (existing) {
        return {
          success: false,
          duplicate: true,
          message: `${guru.nama} sudah absen hari ini (${existing.status} pukul ${existing.jamKedatangan}).`,
          guru
        };
      }
      const nowHMS = getNowHMS();
      const batas = settings.BATAS_JAM_MASUK || '07:15';
      const status = nowHMS.slice(0, 5) > batas ? 'Terlambat' : 'Hadir';
      const ket = status === 'Terlambat' ? `Melewati batas ${batas} WIB` : 'Tepat waktu';
      const d = new Date();
      const record = {
        idLog: 'LOG-' + Date.now(),
        tanggal: today,
        bulan: d.getMonth() + 1,
        tahun: d.getFullYear(),
        idGuru: guru.id,
        namaGuru: guru.nama,
        jamKedatangan: nowHMS,
        status,
        keterangan: ket,
        dicatatOleh: payload.adminName || 'Admin'
      };
      logs.push(record);
      localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(logs));
      return { success: true, message: 'Absensi berhasil dicatat!', record, guru };
    }

    case 'simpanKeterangan': {
      const guru = teachers.find(t => t.id === payload.idGuru);
      if (!guru) return { success: false, message: 'Guru tidak ditemukan.' };
      const tgl = payload.tanggal;
      const [thn, bln] = tgl.split('-').map(Number);
      const idx = logs.findIndex(l => l.tanggal === tgl && l.idGuru === guru.id);
      const entry = {
        idLog: idx >= 0 ? logs[idx].idLog : 'LOG-' + Date.now(),
        tanggal: tgl,
        bulan: bln,
        tahun: thn,
        idGuru: guru.id,
        namaGuru: guru.nama,
        jamKedatangan: payload.jamKedatangan || '-',
        status: payload.status,
        keterangan: payload.keterangan || '',
        dicatatOleh: payload.adminName || 'Admin'
      };
      if (idx >= 0) logs[idx] = entry;
      else logs.push(entry);
      localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(logs));
      return { success: true, message: `Status ${payload.status} untuk ${guru.nama} disimpan.` };
    }

    case 'hapusLog': {
      const next = logs.filter(l => l.idLog !== payload.idLog);
      localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(next));
      return { success: true, message: 'Log absensi dihapus.' };
    }

    case 'simpanGuru': {
      const g = payload.guru;
      const idx = teachers.findIndex(t => t.id === g.id);
      if (idx >= 0) teachers[idx] = g;
      else teachers.push(g);
      localStorage.setItem(STORAGE_KEYS.TEACHERS, JSON.stringify(teachers));
      return { success: true, message: 'Data guru berhasil disimpan.' };
    }

    case 'hapusGuru': {
      const next = teachers.filter(t => t.id !== payload.id);
      localStorage.setItem(STORAGE_KEYS.TEACHERS, JSON.stringify(next));
      return { success: true, message: 'Data guru dihapus.' };
    }

    case 'simpanPengaturan': {
      const merged = Object.assign({}, settings, payload.settings);
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(merged));
      return { success: true, message: 'Pengaturan disimpan.' };
    }

    default:
      return { success: false, message: 'Action tidak valid.' };
  }
}

// ================= INITIALIZATION =================
document.addEventListener('DOMContentLoaded', () => {
  applyBranding();
  startLiveClock();
  initFilters();
  bindEvents();

  const savedSession = sessionStorage.getItem(STORAGE_KEYS.SESSION);
  if (savedSession) {
    state.admin = JSON.parse(savedSession);
    enterDashboard();
  } else {
    updateLoginModeInfo();
  }
});

function updateLoginModeInfo() {
  const el = document.getElementById('login-mode-info');
  if (isLiveMode()) {
    el.innerHTML = 'Terhubung ke <strong>Google Sheets (Live)</strong>. Gunakan akun admin dari tab <code>Admin</code>.';
  } else {
    el.innerHTML = '<strong>Mode Demo Lokal Aktif</strong> (URL GAS belum diisi di <code>config.js</code>).<br/>Login uji coba: Username <code>admin</code> | Password <code>123</code>';
  }
}

function applyBranding() {
  const logo = getLogoSrc();
  const schoolName = state.settings.NAMA_SEKOLAH || APP_CONFIG.SCHOOL_NAME;
  ['login-logo', 'sidebar-logo', 'settings-logo-preview'].forEach(id => {
    const img = document.getElementById(id);
    if (img) img.src = logo;
  });
  const loginTitle = document.getElementById('login-school-name');
  const sideTitle = document.getElementById('sidebar-school-name');
  if (loginTitle) loginTitle.textContent = schoolName;
  if (sideTitle) sideTitle.textContent = schoolName;

  const badge = document.getElementById('conn-badge');
  if (badge) {
    badge.textContent = isLiveMode() ? 'Google Sheets Live' : 'Mode Demo Lokal';
    badge.className = 'conn-pill ' + (isLiveMode() ? 'live' : 'demo');
  }
}

function startLiveClock() {
  const update = () => {
    const now = new Date();
    const clockEl = document.getElementById('live-clock-text');
    if (clockEl) clockEl.textContent = `${getNowHMS()} WIB`;
    const dateEl = document.getElementById('today-date-label');
    if (dateEl) {
      dateEl.textContent = now.toLocaleDateString('id-ID', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
      });
    }
  };
  update();
  setInterval(update, 1000);
}

function initFilters() {
  const blnSel = document.getElementById('rekap-bulan');
  const thnSel = document.getElementById('rekap-tahun');
  const now = new Date();
  BULAN_NAMES.forEach((name, idx) => {
    const opt = document.createElement('option');
    opt.value = idx + 1;
    opt.textContent = name;
    if (idx === now.getMonth()) opt.selected = true;
    blnSel.appendChild(opt);
  });
  for (let y = now.getFullYear() - 2; y <= now.getFullYear() + 2; y++) {
    const opt = document.createElement('option');
    opt.value = y;
    opt.textContent = y;
    if (y === now.getFullYear()) opt.selected = true;
    thnSel.appendChild(opt);
  }
  document.getElementById('izin-tanggal').value = getTodayYMD();
}

// ================= EVENT BINDINGS =================
function bindEvents() {
  // Login
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-login');
    btn.disabled = true;
    btn.textContent = 'Memverifikasi...';
    try {
      const res = await apiPost({
        action: 'login',
        username: document.getElementById('login-username').value,
        password: document.getElementById('login-password').value
      });
      if (res.success) {
        state.admin = res.admin;
        sessionStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(res.admin));
        showToast(`Selamat datang, ${res.admin.nama}!`);
        enterDashboard();
      } else {
        showToast(res.message || 'Login gagal.', true);
      }
    } catch (err) {
      showToast('Gagal terhubung ke server: ' + err.message, true);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Masuk ke Panel Admin';
    }
  });

  // Logout
  document.getElementById('btn-logout').addEventListener('click', () => {
    stopScanner();
    sessionStorage.removeItem(STORAGE_KEYS.SESSION);
    state.admin = null;
    document.getElementById('app-view').classList.add('hidden');
    document.getElementById('login-view').classList.remove('hidden');
    updateLoginModeInfo();
  });

  // Mobile Menu
  document.getElementById('menu-toggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  // Navigation Tabs
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      switchTab(tab);
      document.getElementById('sidebar').classList.remove('open');
    });
  });

  // Scanner Controls
  document.getElementById('btn-start-scan').addEventListener('click', startScanner);
  document.getElementById('btn-stop-scan').addEventListener('click', stopScanner);
  document.getElementById('btn-manual-scan').addEventListener('click', () => {
    const inp = document.getElementById('manual-qr-input');
    if (inp.value.trim()) {
      processScanCode(inp.value.trim());
      inp.value = '';
    }
  });
  document.getElementById('manual-qr-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById('btn-manual-scan').click();
    }
  });
  document.getElementById('btn-refresh-data').addEventListener('click', loadAllData);

  // Izin Form
  document.getElementById('izin-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      action: 'simpanKeterangan',
      tanggal: document.getElementById('izin-tanggal').value,
      idGuru: document.getElementById('izin-guru').value,
      status: document.getElementById('izin-status').value,
      keterangan: document.getElementById('izin-keterangan').value.trim(),
      jamKedatangan: '-',
      adminName: state.admin?.nama || 'Admin'
    };
    const res = await apiPost(payload);
    showToast(res.message, !res.success);
    if (res.success) {
      document.getElementById('izin-keterangan').value = '';
      await loadAllData();
    }
  });

  // Rekap Filters & Export
  document.getElementById('rekap-bulan').addEventListener('change', renderRekap);
  document.getElementById('rekap-tahun').addEventListener('change', renderRekap);
  document.getElementById('btn-export-csv').addEventListener('click', exportRekapCSV);
  document.getElementById('btn-print-rekap').addEventListener('click', printRekapBulanan);

  // Data Guru Modal
  document.getElementById('btn-add-guru').addEventListener('click', () => openGuruModal(null));
  document.getElementById('btn-close-guru-modal').addEventListener('click', closeGuruModal);
  document.getElementById('btn-cancel-guru').addEventListener('click', closeGuruModal);
  document.getElementById('guru-foto-file').addEventListener('change', handleTeacherPhotoUpload);
  document.getElementById('guru-form').addEventListener('submit', handleSaveGuru);

  // Kartu Search & Print All
  document.getElementById('search-kartu').addEventListener('input', renderCardsGallery);
  document.getElementById('btn-print-all-cards').addEventListener('click', () => printCards(state.teachers));

  // Pengaturan & Logo
  document.getElementById('settings-form').addEventListener('submit', handleSaveSettings);
  document.getElementById('upload-logo-input').addEventListener('change', handleLogoUpload);
  document.getElementById('btn-reset-logo').addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEYS.CUSTOM_LOGO);
    applyBranding();
    renderCardsGallery();
    showToast('Logo dikembalikan ke logo bawaan.');
  });
}

async function enterDashboard() {
  document.getElementById('login-view').classList.add('hidden');
  document.getElementById('app-view').classList.remove('hidden');
  document.getElementById('admin-display-name').textContent = state.admin.nama;
  document.getElementById('admin-display-role').textContent = state.admin.role || 'Admin';
  applyBranding();
  await loadAllData();
}

function switchTab(tab) {
  const titles = {
    scan: 'Kamera Scan QR Kehadiran',
    izin: 'Keterangan Izin, Sakit & Tanpa Keterangan',
    rekap: 'Rekapitulasi Absensi Bulanan',
    guru: 'Manajemen Data Guru',
    kartu: 'Cetak Kartu ID QR Guru (Landscape)',
    pengaturan: 'Pengaturan Sistem & Logo Sekolah'
  };
  document.getElementById('topbar-title').textContent = titles[tab] || 'Dashboard';
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
  document.getElementById('tab-' + tab).classList.remove('hidden');

  if (tab !== 'scan' && state.isScanning) {
    stopScanner();
  }
  if (tab === 'kartu') renderCardsGallery();
  if (tab === 'rekap') renderRekap();
}

async function loadAllData() {
  try {
    const res = await apiPost({ action: 'getBootstrap' });
    if (res.success && res.data) {
      state.teachers = res.data.teachers || [];
      state.logs = res.data.logs || [];
      state.settings = Object.assign({}, state.settings, res.data.settings || {});
      applyBranding();
      populateSettingsForm();
      renderTodayDashboard();
      renderIzinSection();
      renderGuruTable();
      renderRekap();
      renderCardsGallery();
    }
  } catch (err) {
    showToast('Gagal memuat data: ' + err.message, true);
  }
}

// ================= SCANNER QR =================
async function startScanner() {
  if (state.isScanning) return;
  const placeholder = document.getElementById('scanner-placeholder');
  const startBtn = document.getElementById('btn-start-scan');
  const stopBtn = document.getElementById('btn-stop-scan');
  const facingMode = document.getElementById('camera-select').value || 'environment';

  placeholder.classList.add('hidden');
  state.scanner = new Html5Qrcode('qr-reader', {
    experimentalFeatures: { useBarCodeDetectorIfSupported: true }
  });
  try {
    await state.scanner.start(
      { facingMode },
      {
        fps: 20,
        qrbox: { width: 250, height: 250 },
        aspectRatio: 1.0,
        disableFlip: false
      },
      (decodedText) => {
        const now = Date.now();
        if (decodedText === state.lastScanCode && (now - state.lastScanTime) < APP_CONFIG.SCAN_COOLDOWN_MS) {
          return;
        }
        state.lastScanCode = decodedText;
        state.lastScanTime = now;
        processScanCode(decodedText);
      },
      () => {}
    );
    state.isScanning = true;
    startBtn.classList.add('hidden');
    stopBtn.classList.remove('hidden');
  } catch (err) {
    placeholder.classList.remove('hidden');
    showToast('Tidak dapat membuka kamera. Pastikan izin kamera diaktifkan & menggunakan HTTPS.', true);
  }
}

async function stopScanner() {
  if (state.scanner && state.isScanning) {
    try {
      await state.scanner.stop();
      state.scanner.clear();
    } catch (e) {}
  }
  state.isScanning = false;
  document.getElementById('scanner-placeholder').classList.remove('hidden');
  document.getElementById('btn-start-scan').classList.remove('hidden');
  document.getElementById('btn-stop-scan').classList.add('hidden');
}

const pendingScanCodes = new Set();

function renderScanFeedbackCard(guru, record, syncLabel = '') {
  const feedback = document.getElementById('scan-feedback-area');
  const avatarHtml = guru.foto
    ? `<img src="${guru.foto}" class="scan-avatar" alt="${escapeHtml(guru.nama)}" />`
    : `<div class="scan-avatar">${getInitials(guru.nama)}</div>`;
  const syncHtml = syncLabel
    ? `<span style="font-size:11px; color:var(--text-muted); margin-left:6px;">${syncLabel}</span>`
    : '';
  feedback.innerHTML = `
    <div class="scan-result-card ${record.status === 'Terlambat' ? 'warning' : ''}">
      ${avatarHtml}
      <div>
        <span class="badge ${getStatusBadgeClass(record.status)}">${escapeHtml(record.status)}</span>${syncHtml}
        <h4 style="margin:4px 0 2px; font-size:15px;">${escapeHtml(guru.nama)}</h4>
        <p style="font-size:12.5px; color:var(--text-muted);">${escapeHtml(guru.jabatan || guru.nip || guru.id)}</p>
        <p style="font-size:13px; font-weight:700; color:var(--emerald-900); margin-top:4px;">
          🕒 Jam Kedatangan: ${escapeHtml(record.jamKedatangan)} WIB
        </p>
      </div>
    </div>`;
}

async function processScanCode(rawCode) {
  const code = String(rawCode || '').trim();
  if (!code) return;
  const codeUpper = code.toUpperCase();
  if (pendingScanCodes.has(codeUpper)) return;

  const feedback = document.getElementById('scan-feedback-area');
  const today = getTodayYMD();

  // 1. Validasi instan dari data lokal (0 ms delay)
  const localGuru = state.teachers.find(t => String(t.id).trim().toUpperCase() === codeUpper);
  if (!localGuru) {
    playBeep(false);
    const msg = `Kode QR "${code}" tidak terdaftar di Data Guru.`;
    feedback.innerHTML = `
      <div class="scan-result-card error">
        <div class="scan-avatar" style="background:#dc2626;">!</div>
        <div>
          <h4 style="font-size:14.5px;">QR Tidak Valid</h4>
          <p style="font-size:12.5px; color:var(--text-muted); margin-top:3px;">${escapeHtml(msg)}</p>
        </div>
      </div>`;
    showToast(msg, true);
    return;
  }

  const localDup = state.logs.find(l => l.tanggal === today && String(l.idGuru).trim().toUpperCase() === codeUpper);
  if (localDup) {
    playBeep(false);
    const msg = `${localGuru.nama} sudah tercatat absen hari ini (${localDup.status} pukul ${localDup.jamKedatangan}).`;
    feedback.innerHTML = `
      <div class="scan-result-card warning">
        <div class="scan-avatar" style="background:#d97706;">!</div>
        <div>
          <h4 style="font-size:14.5px;">Sudah Tercatat Hari Ini</h4>
          <p style="font-size:12.5px; color:var(--text-muted); margin-top:3px;">${escapeHtml(msg)}</p>
        </div>
      </div>`;
    showToast(msg, false);
    return;
  }

  // 2. Tampilkan hasil & perbarui dashboard secara instan (Optimistic UI)
  pendingScanCodes.add(codeUpper);
  playBeep(true);

  const nowHMS = getNowHMS();
  let batas = String(state.settings.BATAS_JAM_MASUK || APP_CONFIG.LATE_THRESHOLD || '07:15').trim();
  if (!/^\d{2}:\d{2}$/.test(batas)) batas = '07:15';
  const status = nowHMS.slice(0, 5) > batas ? 'Terlambat' : 'Hadir';
  const d = new Date();
  const tempId = 'TEMP-' + Date.now();
  const optimisticRecord = {
    idLog: tempId,
    tanggal: today,
    bulan: d.getMonth() + 1,
    tahun: d.getFullYear(),
    idGuru: localGuru.id,
    namaGuru: localGuru.nama,
    jamKedatangan: nowHMS,
    status,
    keterangan: status === 'Terlambat' ? `Melewati batas ${batas} WIB` : 'Tepat waktu',
    dicatatOleh: state.admin?.nama || 'Admin'
  };

  state.logs.push(optimisticRecord);
  renderScanFeedbackCard(localGuru, optimisticRecord, isLiveMode() ? '⏳ Menyimpan...' : '');
  renderTodayDashboard();
  renderIzinSection();
  renderRekap();
  showToast(`Tercatat: ${localGuru.nama} (${nowHMS} WIB)`);

  // 3. Sinkronkan ke Google Sheets di latar belakang tanpa memblokir scan berikutnya
  try {
    const res = await apiPost({
      action: 'scanAbsen',
      idGuru: localGuru.id,
      batasJam: batas,
      adminName: state.admin?.nama || 'Admin'
    });
    const idx = state.logs.findIndex(l => l.idLog === tempId);
    if (res.success && res.record) {
      if (idx >= 0) state.logs[idx] = res.record;
      renderScanFeedbackCard(localGuru, res.record, isLiveMode() ? '✓ Tersimpan' : '');
      renderTodayDashboard();
      renderRekap();
    } else {
      if (idx >= 0) state.logs.splice(idx, 1);
      renderTodayDashboard();
      renderIzinSection();
      renderRekap();
      playBeep(false);
      feedback.innerHTML = `
        <div class="scan-result-card ${res.duplicate ? 'warning' : 'error'}">
          <div class="scan-avatar" style="background:${res.duplicate ? '#d97706' : '#dc2626'};">!</div>
          <div>
            <h4 style="font-size:14.5px;">${res.duplicate ? 'Sudah Tercatat Hari Ini' : 'Gagal Menyimpan'}</h4>
            <p style="font-size:12.5px; color:var(--text-muted); margin-top:3px;">${escapeHtml(res.message)}</p>
          </div>
        </div>`;
      showToast(res.message || 'Gagal menyimpan ke Google Sheets.', !res.duplicate);
    }
  } catch (err) {
    const idx = state.logs.findIndex(l => l.idLog === tempId);
    if (idx >= 0) state.logs.splice(idx, 1);
    renderTodayDashboard();
    renderIzinSection();
    renderRekap();
    showToast('Koneksi gagal saat menyimpan: ' + err.message, true);
  } finally {
    pendingScanCodes.delete(codeUpper);
  }
}

// ================= DASHBOARD HARI INI =================
function renderTodayDashboard() {
  const today = getTodayYMD();
  const todayLogs = state.logs.filter(l => l.tanggal === today).sort((a, b) => (b.jamKedatangan || '').localeCompare(a.jamKedatangan || ''));

  const totalGuru = state.teachers.length;
  const hadir = todayLogs.filter(l => l.status === 'Hadir').length;
  const telat = todayLogs.filter(l => l.status === 'Terlambat').length;
  const izin = todayLogs.filter(l => ['Izin', 'Sakit', 'Dinas Luar'].includes(l.status)).length;
  const markedIds = new Set(todayLogs.map(l => l.idGuru));
  const belum = Math.max(0, totalGuru - markedIds.size) + todayLogs.filter(l => l.status === 'Tanpa Keterangan').length;

  document.getElementById('stat-total-guru').textContent = totalGuru;
  document.getElementById('stat-hadir-today').textContent = hadir + telat;
  document.getElementById('stat-telat-today').textContent = telat;
  document.getElementById('stat-izin-today').textContent = izin;
  document.getElementById('stat-belum-today').textContent = belum;

  const tbody = document.getElementById('today-log-tbody');
  if (todayLogs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="3" style="text-align:center; color:var(--text-muted); padding:24px;">Belum ada guru yang absen hari ini.</td></tr>';
    return;
  }
  tbody.innerHTML = todayLogs.map(l => `
    <tr>
      <td><strong>${escapeHtml(l.namaGuru)}</strong><br/><small style="color:var(--text-muted);">${escapeHtml(l.idGuru)}</small></td>
      <td><strong>${escapeHtml(l.jamKedatangan || '-')}</strong></td>
      <td><span class="badge ${getStatusBadgeClass(l.status)}">${escapeHtml(l.status)}</span></td>
    </tr>
  `).join('');
}

// ================= IZIN & ALPHA =================
function renderIzinSection() {
  const select = document.getElementById('izin-guru');
  select.innerHTML = state.teachers.map(t =>
    `<option value="${escapeHtml(t.id)}">${escapeHtml(t.nama)} (${escapeHtml(t.id)})</option>`
  ).join('');

  const today = getTodayYMD();
  const markedToday = new Set(state.logs.filter(l => l.tanggal === today).map(l => l.idGuru));
  const unmarked = state.teachers.filter(t => !markedToday.has(t.id));

  const tbody = document.getElementById('unmarked-today-tbody');
  if (unmarked.length === 0) {
    tbody.innerHTML = '<tr><td colspan="2" style="text-align:center; color:var(--emerald-800); padding:24px;">Semua guru sudah tercatat statusnya hari ini.</td></tr>';
    return;
  }
  tbody.innerHTML = unmarked.map(t => `
    <tr>
      <td><strong>${escapeHtml(t.nama)}</strong><br/><small style="color:var(--text-muted);">${escapeHtml(t.jabatan || t.id)}</small></td>
      <td>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button class="btn btn-outline btn-sm" onclick="quickMarkStatus('${escapeHtml(t.id)}','Izin')">Izin</button>
          <button class="btn btn-outline btn-sm" onclick="quickMarkStatus('${escapeHtml(t.id)}','Sakit')">Sakit</button>
          <button class="btn btn-danger btn-sm" onclick="quickMarkStatus('${escapeHtml(t.id)}','Tanpa Keterangan')">Alpha</button>
        </div>
      </td>
    </tr>
  `).join('');
}

window.quickMarkStatus = async function(idGuru, status) {
  const ket = prompt(`Masukkan keterangan singkat untuk status "${status}" (boleh dikosongkan):`, status === 'Tanpa Keterangan' ? 'Tidak hadir tanpa keterangan' : '');
  if (ket === null) return;
  const res = await apiPost({
    action: 'simpanKeterangan',
    tanggal: getTodayYMD(),
    idGuru,
    status,
    keterangan: ket,
    jamKedatangan: '-',
    adminName: state.admin?.nama || 'Admin'
  });
  showToast(res.message, !res.success);
  if (res.success) await loadAllData();
};

// ================= REKAP BULANAN =================
function getFilteredMonthData() {
  const bulan = Number(document.getElementById('rekap-bulan').value);
  const tahun = Number(document.getElementById('rekap-tahun').value);
  const monthLogs = state.logs
    .filter(l => Number(l.bulan) === bulan && Number(l.tahun) === tahun)
    .sort((a, b) => (b.tanggal + b.jamKedatangan).localeCompare(a.tanggal + a.jamKedatangan));

  const summary = state.teachers.map((t, idx) => {
    const tLogs = monthLogs.filter(l => l.idGuru === t.id);
    const hadir = tLogs.filter(l => l.status === 'Hadir').length;
    const terlambat = tLogs.filter(l => l.status === 'Terlambat').length;
    const izin = tLogs.filter(l => l.status === 'Izin').length;
    const sakit = tLogs.filter(l => l.status === 'Sakit').length;
    const dinas = tLogs.filter(l => l.status === 'Dinas Luar').length;
    const alpha = tLogs.filter(l => l.status === 'Tanpa Keterangan').length;
    return {
      no: idx + 1,
      guru: t,
      hadir, terlambat, izin, sakit, dinas, alpha,
      totalHadir: hadir + terlambat
    };
  });

  return { bulan, tahun, monthLogs, summary };
}

function renderRekap() {
  const { monthLogs, summary } = getFilteredMonthData();

  const sumTbody = document.getElementById('rekap-summary-tbody');
  if (summary.length === 0) {
    sumTbody.innerHTML = '<tr><td colspan="10" style="text-align:center;">Belum ada data guru.</td></tr>';
  } else {
    sumTbody.innerHTML = summary.map(s => `
      <tr>
        <td>${s.no}</td>
        <td><strong>${escapeHtml(s.guru.nama)}</strong></td>
        <td>${escapeHtml(s.guru.nip || '-')}</td>
        <td><span class="badge badge-hadir">${s.hadir}</span></td>
        <td><span class="badge badge-terlambat">${s.terlambat}</span></td>
        <td><span class="badge badge-izin">${s.izin}</span></td>
        <td><span class="badge badge-sakit">${s.sakit}</span></td>
        <td><span class="badge badge-dinas">${s.dinas}</span></td>
        <td><span class="badge badge-alpha">${s.alpha}</span></td>
        <td><strong>${s.totalHadir} hari</strong></td>
      </tr>
    `).join('');
  }

  const detTbody = document.getElementById('rekap-detail-tbody');
  if (monthLogs.length === 0) {
    detTbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--text-muted); padding:20px;">Belum ada catatan absensi pada bulan ini.</td></tr>';
  } else {
    detTbody.innerHTML = monthLogs.map(l => `
      <tr>
        <td>${escapeHtml(l.tanggal)}</td>
        <td><strong>${escapeHtml(l.namaGuru)}</strong></td>
        <td><strong>${escapeHtml(l.jamKedatangan || '-')}</strong></td>
        <td><span class="badge ${getStatusBadgeClass(l.status)}">${escapeHtml(l.status)}</span></td>
        <td>${escapeHtml(l.keterangan || '-')}</td>
        <td>${escapeHtml(l.dicatatOleh || '-')}</td>
        <td><button class="btn btn-danger btn-sm" onclick="deleteLogItem('${escapeHtml(l.idLog)}')">Hapus</button></td>
      </tr>
    `).join('');
  }
}

window.deleteLogItem = async function(idLog) {
  if (!confirm('Hapus catatan absensi ini?')) return;
  const res = await apiPost({ action: 'hapusLog', idLog });
  showToast(res.message, !res.success);
  if (res.success) await loadAllData();
};

function exportRekapCSV() {
  const { bulan, tahun, summary, monthLogs } = getFilteredMonthData();
  const bulanNama = BULAN_NAMES[bulan - 1];
  const rows = [
    [`REKAP ABSENSI GURU - ${state.settings.NAMA_SEKOLAH}`],
    [`Periode: ${bulanNama} ${tahun}`],
    [],
    ['No', 'ID Guru', 'Nama Guru', 'NIP/NIY', 'Hadir Tepat Waktu', 'Terlambat', 'Izin', 'Sakit', 'Dinas Luar', 'Tanpa Keterangan', 'Total Hadir']
  ];
  summary.forEach(s => {
    rows.push([s.no, s.guru.id, s.guru.nama, s.guru.nip, s.hadir, s.terlambat, s.izin, s.sakit, s.dinas, s.alpha, s.totalHadir]);
  });
  rows.push([], ['RINCIAN LOG KEDATANGAN'], ['Tanggal', 'ID Guru', 'Nama Guru', 'Jam Kedatangan', 'Status', 'Keterangan', 'Petugas']);
  monthLogs.forEach(l => {
    rows.push([l.tanggal, l.idGuru, l.namaGuru, l.jamKedatangan, l.status, l.keterangan, l.dicatatOleh]);
  });

  const csvContent = '\uFEFF' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `Rekap_Absensi_Guru_${bulanNama}_${tahun}.csv`;
  a.click();
}

function printRekapBulanan() {
  const { bulan, tahun, summary } = getFilteredMonthData();
  const bulanNama = BULAN_NAMES[bulan - 1];
  const container = document.getElementById('print-report-sheet');
  container.innerHTML = `
    <div class="report-kop">
      <img src="${getLogoSrc()}" alt="Logo" />
      <div>
        <h2 style="margin:0; font-size:17px; color:#0a3d26;">${escapeHtml(state.settings.NAMA_SEKOLAH)}</h2>
        <p style="margin:2px 0 0; font-size:12px;">Laporan Rekapitulasi Kehadiran Guru — Periode ${bulanNama} ${tahun}</p>
      </div>
    </div>
    <table class="report-table">
      <thead>
        <tr>
          <th>No</th>
          <th>Nama Guru</th>
          <th>NIP / NIY</th>
          <th>Hadir</th>
          <th>Terlambat</th>
          <th>Izin</th>
          <th>Sakit</th>
          <th>Dinas</th>
          <th>Alpha</th>
          <th>Total Hadir</th>
        </tr>
      </thead>
      <tbody>
        ${summary.map(s => `
          <tr>
            <td>${s.no}</td>
            <td>${escapeHtml(s.guru.nama)}</td>
            <td>${escapeHtml(s.guru.nip || '-')}</td>
            <td>${s.hadir}</td>
            <td>${s.terlambat}</td>
            <td>${s.izin}</td>
            <td>${s.sakit}</td>
            <td>${s.dinas}</td>
            <td>${s.alpha}</td>
            <td><strong>${s.totalHadir}</strong></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    <div class="report-sign">
      <div class="report-sign-box">
        <p>Mengetahui,<br/>Kepala Sekolah</p>
        <div style="height:56px;"></div>
        <p><strong>${escapeHtml(state.settings.KEPALA_SEKOLAH || '')}</strong><br/>${escapeHtml(state.settings.NIY_KEPALA || '')}</p>
      </div>
    </div>
  `;
  document.body.classList.add('printing-report');
  window.print();
  setTimeout(() => document.body.classList.remove('printing-report'), 500);
}

// ================= DATA GURU =================
function renderGuruTable() {
  const tbody = document.getElementById('guru-tbody');
  if (state.teachers.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px;">Belum ada data guru.</td></tr>';
    return;
  }
  tbody.innerHTML = state.teachers.map(t => {
    const avatar = t.foto
      ? `<img src="${t.foto}" class="teacher-mini-avatar" alt="" />`
      : `<div class="teacher-mini-avatar">${getInitials(t.nama)}</div>`;
    return `
      <tr>
        <td><code><strong>${escapeHtml(t.id)}</strong></code></td>
        <td><div class="teacher-mini">${avatar}<span><strong>${escapeHtml(t.nama)}</strong></span></div></td>
        <td>${escapeHtml(t.nip || '-')}</td>
        <td>${escapeHtml(t.jabatan || '-')}</td>
        <td>${escapeHtml(t.hp || '-')}</td>
        <td>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-outline btn-sm" onclick="editGuruById('${escapeHtml(t.id)}')">Edit</button>
            <button class="btn btn-danger btn-sm" onclick="deleteGuruById('${escapeHtml(t.id)}')">Hapus</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function openGuruModal(guru) {
  document.getElementById('guru-modal').classList.remove('hidden');
  const isEdit = Boolean(guru);
  document.getElementById('guru-modal-title').textContent = isEdit ? 'Edit Data Guru' : 'Tambah Guru Baru';
  const idInput = document.getElementById('guru-id');
  idInput.value = isEdit ? guru.id : `GR-${String(state.teachers.length + 1).padStart(3, '0')}`;
  idInput.readOnly = isEdit;
  document.getElementById('guru-nama').value = isEdit ? guru.nama : '';
  document.getElementById('guru-nip').value = isEdit ? guru.nip : '';
  document.getElementById('guru-jabatan').value = isEdit ? guru.jabatan : '';
  document.getElementById('guru-hp').value = isEdit ? guru.hp : '';
  document.getElementById('guru-foto-data').value = isEdit ? (guru.foto || '') : '';
  document.getElementById('guru-foto-file').value = '';
  renderFotoPreview(isEdit ? guru.foto : '');
}

function closeGuruModal() {
  document.getElementById('guru-modal').classList.add('hidden');
}

function renderFotoPreview(src) {
  const wrap = document.getElementById('guru-foto-preview-wrap');
  wrap.innerHTML = src
    ? `<img src="${src}" style="width:68px; height:84px; object-fit:cover; border-radius:8px; border:1.5px solid var(--gold-400);" />`
    : '<small style="color:var(--text-muted);">Belum ada foto. Akan menampilkan inisial pada kartu.</small>';
}

function handleTeacherPhotoUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      // Kompres foto ke ukuran 220px agar ringan disimpan di Google Sheets
      const canvas = document.createElement('canvas');
      const maxW = 200;
      const scale = Math.min(1, maxW / img.width);
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      document.getElementById('guru-foto-data').value = dataUrl;
      renderFotoPreview(dataUrl);
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

async function handleSaveGuru(e) {
  e.preventDefault();
  const guru = {
    id: document.getElementById('guru-id').value.trim(),
    nama: document.getElementById('guru-nama').value.trim(),
    nip: document.getElementById('guru-nip').value.trim(),
    jabatan: document.getElementById('guru-jabatan').value.trim(),
    hp: document.getElementById('guru-hp').value.trim(),
    foto: document.getElementById('guru-foto-data').value || '',
    aktif: 'Aktif'
  };
  const res = await apiPost({ action: 'simpanGuru', guru });
  showToast(res.message, !res.success);
  if (res.success) {
    closeGuruModal();
    await loadAllData();
  }
}

window.editGuruById = function(id) {
  const g = state.teachers.find(t => t.id === id);
  if (g) openGuruModal(g);
};

window.deleteGuruById = async function(id) {
  if (!confirm(`Hapus data guru ${id}?`)) return;
  const res = await apiPost({ action: 'hapusGuru', id });
  showToast(res.message, !res.success);
  if (res.success) await loadAllData();
};

// ================= TEMPLATE KARTU ID LANDSCAPE + QR =================
function buildLandscapeCardElement(guru, qrElementId) {
  const logo = getLogoSrc();
  const schoolName = state.settings.NAMA_SEKOLAH || APP_CONFIG.SCHOOL_NAME;
  const photoHtml = guru.foto
    ? `<img src="${guru.foto}" alt="${escapeHtml(guru.nama)}" />`
    : `<span>${getInitials(guru.nama)}</span>`;

  const card = document.createElement('div');
  card.className = 'id-card-landscape';
  card.innerHTML = `
    <div class="id-card-header">
      <img src="${logo}" class="id-card-logo" alt="Logo" />
      <div class="id-card-school">
        <h4>${escapeHtml(schoolName)}</h4>
        <p>Kartu Identitas &amp; Presensi QR Guru</p>
      </div>
    </div>
    <div class="id-card-body">
      <div class="id-card-photo">${photoHtml}</div>
      <div class="id-card-info">
        <div class="id-card-role-pill">${escapeHtml(guru.jabatan || 'Tenaga Pendidik')}</div>
        <div class="id-card-name">${escapeHtml(guru.nama)}</div>
        <div class="id-card-meta">
          ${guru.nip ? `<div>${escapeHtml(guru.nip)}</div>` : ''}
          <div>Kode: <strong>${escapeHtml(guru.id)}</strong></div>
        </div>
      </div>
      <div class="id-card-qr-box">
        <div id="${qrElementId}" class="id-card-qr-canvas"></div>
        <div class="id-card-qr-code-text">${escapeHtml(guru.id)}</div>
      </div>
    </div>
    <div class="id-card-footer">
      Tunjukkan kartu ini kepada petugas piket untuk scan kehadiran
    </div>
  `;
  return card;
}

function renderCardsGallery() {
  const gallery = document.getElementById('cards-gallery');
  if (!gallery) return;
  const keyword = (document.getElementById('search-kartu')?.value || '').trim().toLowerCase();
  const list = state.teachers.filter(t =>
    !keyword || t.nama.toLowerCase().includes(keyword) || t.id.toLowerCase().includes(keyword)
  );
  gallery.innerHTML = '';

  if (list.length === 0) {
    gallery.innerHTML = '<p style="color:var(--text-muted);">Tidak ada guru yang cocok.</p>';
    return;
  }

  list.forEach((guru, idx) => {
    const wrap = document.createElement('div');
    wrap.className = 'id-card-wrapper';
    const qrId = `qr-gallery-${idx}-${guru.id.replace(/[^a-zA-Z0-9]/g, '')}`;
    const cardEl = buildLandscapeCardElement(guru, qrId);

    const btnPrintOne = document.createElement('button');
    btnPrintOne.className = 'btn btn-outline btn-sm';
    btnPrintOne.textContent = `🖨 Cetak Kartu ${guru.id}`;
    btnPrintOne.addEventListener('click', () => printCards([guru]));

    wrap.appendChild(cardEl);
    wrap.appendChild(btnPrintOne);
    gallery.appendChild(wrap);

    new QRCode(document.getElementById(qrId), {
      text: guru.id,
      width: 120,
      height: 120,
      colorDark: '#052215',
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.M
    });
  });
}

function printCards(teachersList) {
  const sheet = document.getElementById('print-cards-sheet');
  sheet.innerHTML = '';
  teachersList.forEach((guru, idx) => {
    const qrId = `qr-print-${idx}-${Date.now()}`;
    const cardEl = buildLandscapeCardElement(guru, qrId);
    sheet.appendChild(cardEl);
    new QRCode(document.getElementById(qrId), {
      text: guru.id,
      width: 140,
      height: 140,
      colorDark: '#052215',
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.M
    });
  });

  document.body.classList.add('printing-cards');
  setTimeout(() => {
    window.print();
    setTimeout(() => document.body.classList.remove('printing-cards'), 500);
  }, 250);
}

// ================= PENGATURAN & LOGO =================
function populateSettingsForm() {
  document.getElementById('set-school-name').value = state.settings.NAMA_SEKOLAH || APP_CONFIG.SCHOOL_NAME;
  document.getElementById('set-late-time').value = state.settings.BATAS_JAM_MASUK || APP_CONFIG.LATE_THRESHOLD;
  document.getElementById('set-headmaster').value = state.settings.KEPALA_SEKOLAH || '';
  document.getElementById('set-headmaster-nip').value = state.settings.NIY_KEPALA || '';
}

async function handleSaveSettings(e) {
  e.preventDefault();
  const settings = {
    NAMA_SEKOLAH: document.getElementById('set-school-name').value.trim(),
    BATAS_JAM_MASUK: document.getElementById('set-late-time').value,
    KEPALA_SEKOLAH: document.getElementById('set-headmaster').value.trim(),
    NIY_KEPALA: document.getElementById('set-headmaster-nip').value.trim()
  };
  const res = await apiPost({ action: 'simpanPengaturan', settings });
  showToast(res.message, !res.success);
  if (res.success) {
    state.settings = Object.assign({}, state.settings, settings);
    applyBranding();
    renderCardsGallery();
  }
}

function handleLogoUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    localStorage.setItem(STORAGE_KEYS.CUSTOM_LOGO, ev.target.result);
    applyBranding();
    renderCardsGallery();
    showToast('Logo sekolah berhasil diperbarui!');
  };
  reader.readAsDataURL(file);
}
