/*
 * Nama File: main.js
 * Deskripsi: Logika utama untuk aplikasi, otentikasi, dan fungsi global.
 * Versi: 15.0 (Penambahan Logika Custom Install Prompt PWA)
*/

// --- OBJEK UNTUK MENDAFTARKAN FUNGSI INISIALISASI SETIAP HALAMAN ---
window.pageInitializers = {};

// === Konstanta & Variabel Global ===
window.MASTER_KELAS_LIST = [
    'X_AP', 'X_KULINER', 'X_BANK', 'X_ULP',
    'XI_AP_1', 'XI_AP_2', 'XI_KULINER', 'XI_BANK', 'XI_ULP',
    'XII_AP_1', 'XII_AP_2', 'XII_KULINER_1', 'XII_KULINER_2', 'XII_BANK', 'XII_ULP'
];
const GOOGLE_SHEET_URL = "https://script.google.com/macros/s/AKfycbwv5TBHyhE0NI3NRw5sUEuLQaWS4HoHTRjDStNRWERxHYgqg7zY60DGADlm4NHGwds5Mw/exec";
const SCHOOL_QR_CODE_CONTENT = "SMKWU-ABSENSI-2025";
window.KELAS_LIST = [];

// Variabel untuk sistem notifikasi
let notificationQueue = [];
let isNotifying = false;
let isInitialLoad = true;

// --- VARIABEL BARU UNTUK CUSTOM INSTALL PROMPT ---
let deferredInstallPrompt = null;
// --- AKHIR VARIABEL BARU ---


// === Inisialisasi Aplikasi (Titik Masuk Utama) ===
document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
    setupInstallPromptListener(); // Setup listener PWA
});

async function initializeApp() {
    // 1. Muat data penting terlebih dahulu (seperti daftar kelas)
    await loadActiveKelasList();
    
    // 2. Periksa status otentikasi dan otorisasi
    checkAuth();
    
    // 3. Tambahkan listener umum seperti tombol logout
    attachCommonListeners();

    // 4. Jalankan logika spesifik untuk halaman yang sedang aktif
    runPageSpecificLogic();
}

// --- FUNGSI BARU: Setup Listener untuk PWA Install Prompt ---
function setupInstallPromptListener() {
    window.addEventListener('beforeinstallprompt', (event) => {
        // Mencegah prompt instalasi mini-infobar default browser
        event.preventDefault();
        // Simpan event agar bisa dipicu nanti
        deferredInstallPrompt = event;
        // Tampilkan tombol instalasi kustom kita
        showInstallPromotion();
        console.log('`beforeinstallprompt` event ditangkap.');
    });

    // Listener jika PWA berhasil diinstal
    window.addEventListener('appinstalled', () => {
      console.log('PWA berhasil diinstal');
      // Sembunyikan tombol install jika masih terlihat
      hideInstallPromotion();
      deferredInstallPrompt = null; // Hapus event yang tersimpan
    });
}

// --- FUNGSI BARU: Menampilkan tombol instalasi kustom ---
function showInstallPromotion() {
    const installButtonContainer = document.getElementById('install-app-container'); // Container untuk tombol
    const installButton = document.getElementById('install-app-button'); // Tombolnya
    
    if (installButtonContainer && installButton) {
        installButtonContainer.style.display = 'block'; // Tampilkan container
        installButton.addEventListener('click', handleInstallClick);
        console.log('Tombol instalasi kustom ditampilkan.');
    } else {
        console.warn('Elemen tombol instalasi (#install-app-button atau #install-app-container) tidak ditemukan di HTML.');
    }
}

// --- FUNGSI BARU: Menyembunyikan tombol instalasi kustom ---
function hideInstallPromotion() {
    const installButtonContainer = document.getElementById('install-app-container');
    if (installButtonContainer) {
        installButtonContainer.style.display = 'none';
    }
}

// --- FUNGSI BARU: Menangani klik pada tombol instalasi kustom ---
async function handleInstallClick() {
    if (!deferredInstallPrompt) {
        console.log('Tidak ada event install prompt yang tersedia.');
        return;
    }

    // Tampilkan prompt instalasi browser
    deferredInstallPrompt.prompt();

    // Tunggu respons pengguna
    const { outcome } = await deferredInstallPrompt.userChoice;
    console.log(`Respons pengguna terhadap prompt instalasi: ${outcome}`);

    // Kita sudah menggunakan prompt, tidak bisa digunakan lagi
    deferredInstallPrompt = null;

    // Sembunyikan tombol kustom
    hideInstallPromotion();
}
// --- AKHIR FUNGSI PWA BARU ---


async function loadActiveKelasList() {
    const cachedKelas = sessionStorage.getItem('activeKelasList');
    if (cachedKelas) {
        window.KELAS_LIST = JSON.parse(cachedKelas);
        return;
    }
    try {
        const settingsRef = db.collection('settings').doc('kelas_status');
        const doc = await settingsRef.get();
        if (doc.exists) {
            const settings = doc.data();
            window.KELAS_LIST = window.MASTER_KELAS_LIST.filter(kelas => settings[kelas] !== false);
        } else {
            window.KELAS_LIST = [...window.MASTER_KELAS_LIST];
        }
        sessionStorage.setItem('activeKelasList', JSON.stringify(window.KELAS_LIST));
    } catch (error) {
        console.error("Gagal memuat pengaturan kelas:", error);
        window.KELAS_LIST = [...window.MASTER_KELAS_LIST];
    }
}

function checkAuth() {
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    
    const adminPages = ['admin.html', 'siswa.html', 'rekap.html', 'konfirmasi.html', 'pengaturan.html', 'laporan-insiden.html', 'tahun-ajaran.html', 'generate-users.html', 'profil.html', 'absensi.html', 'statistik.html']; // Ditambah absensi & statistik
    const waliKelasPages = ['walikelas.html', 'profil.html'];
    const piketPages = ['piket.html'];
    const osisPages = ['osis.html'];
    const siswaPages = ['scan-siswa.html'];
    const publicPages = ['login.html', 'index.html', '404.html', 'offline.html', '']; // Ditambah offline.html

    if (!user) {
        if (!publicPages.includes(currentPage)) {
            window.location.href = 'login.html';
        }
        return;
    }

    let allowedPages = [];
    let redirectPage = 'login.html';

    switch (user.role) {
        case 'admin':
            allowedPages = [...adminPages, ...piketPages, ...osisPages]; // Admin bisa akses semua
            redirectPage = 'admin.html';
            break;
        case 'wali_kelas':
            allowedPages = waliKelasPages;
            redirectPage = 'walikelas.html';
            break;
        case 'guru_piket':
            allowedPages = piketPages;
            redirectPage = 'piket.html';
            break;
        case 'osis':
            allowedPages = osisPages;
            redirectPage = 'osis.html';
            break;
        case 'siswa':
            allowedPages = siswaPages;
            redirectPage = 'scan-siswa.html';
            break;
        default:
             console.error("Peran pengguna tidak dikenal:", user.role);
             auth.signOut(); // Logout jika peran tidak valid
             sessionStorage.clear();
             window.location.href = 'login.html';
             return;
    }

    // Gabungkan allowedPages dengan publicPages untuk pengecekan
    const accessiblePages = [...allowedPages, ...publicPages];
    if (!accessiblePages.includes(currentPage)) {
        console.warn(`Akses ditolak ke ${currentPage} untuk peran ${user.role}. Mengarahkan ke ${redirectPage}`);
        window.location.href = redirectPage;
    }
}

function attachCommonListeners() {
    document.body.addEventListener('click', function(e) {
        if (e.target.closest('.logout-btn')) {
            e.preventDefault();
            auth.signOut().then(() => {
                sessionStorage.clear();
                showToast('Logout berhasil!', 'success');
                setTimeout(() => { window.location.href = 'login.html'; }, 1000);
            }).catch(error => {
                console.error("Logout gagal:", error);
                showToast('Logout gagal. Coba lagi.', 'error');
            });
        }
    });
}

function runPageSpecificLogic() {
    const path = window.location.pathname.split('/').pop();
    // Tangani kasus root path '/' atau '/index.html' yang redirect ke login
    if (path === '' || path === 'index.html') {
         // Tidak perlu menjalankan initializer spesifik jika hanya redirect
        return;
    }
    const pageName = path.replace('.html', '');

    if (window.pageInitializers[pageName]) {
        try {
            window.pageInitializers[pageName]();
        } catch (error) {
            console.error(`Error saat menjalankan initializer untuk halaman ${pageName}:`, error);
        }
    } else {
        // Ini normal jika halaman seperti login.html atau 404.html tidak punya initializer
        if (!['login', 'index', '404', 'offline'].includes(pageName)) {
             console.warn(`Tidak ada initializer ditemukan untuk halaman: ${pageName}`);
        }
    }
}


// === FUNGSI SPESIFIK UNTUK ADMIN DASHBOARD ===
function initializeAdminDashboard() {
    const today = getLocalDateString();
    db.collection('absensi').doc(today).collection('data')
      .orderBy('timestamp', 'desc')
      .onSnapshot(snapshot => {
        let allDocs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })); // Simpan ID
        renderDailyRecapTable(allDocs);

        if (!isInitialLoad) {
            snapshot.docChanges().forEach(change => {
                if (change.type === 'added') {
                    notificationQueue.push(change.doc.data());
                    processNotificationQueue();
                }
            });
        }
        isInitialLoad = false;
    }, error => {
        console.error("Gagal memuat data real-time:", error);
        showToast('Gagal memuat data harian.', 'error');
    });

    const selesaiAbsensiBtn = document.getElementById('selesai-absensi-btn');
    if (selesaiAbsensiBtn) {
        selesaiAbsensiBtn.addEventListener('click', handleSelesaiAbsensi);
    }
    
    const downloadQrBtn = document.getElementById('download-qr-btn');
    if (downloadQrBtn) {
        downloadQrBtn.addEventListener('click', downloadSchoolQR);
    }
}
window.pageInitializers.admin = initializeAdminDashboard;


// ... (Sisa fungsi main.js tetap sama) ...
function renderDailyRecapTable(docs) {
    const tableBody = document.getElementById('rekap-table-body');
    if (!tableBody) return;
    
    tableBody.innerHTML = '';
    if (docs.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center;">Belum ada data absensi hari ini.</td></tr>';
        return;
    }
    docs.forEach(data => {
        const statusClass = data.status === 'Hadir (Telat)' ? 'status-telat' : 
                            data.status === 'Alpha' ? 'status-alpha' : 
                            (data.status === 'Sakit' || data.status === 'Izin') ? 'status-izin' : // Tambah kelas untuk Izin/Sakit
                            'status-hadir';
        const namaLink = `<a href="profil.html?nis=${data.nis}" class="nama-link">${data.nama || '-'}</a>`;

        tableBody.innerHTML += `
            <tr>
                <td>${data.nis || '-'}</td>
                <td>${namaLink}</td>
                <td>${(data.kelas || '').replace(/_/g, ' ')}</td>
                <td>${data.waktu || '-'}</td>
                <td><span class="status ${statusClass}">${data.status || 'Hadir'}</span></td>
            </tr>
        `;
    });
}

async function handleSelesaiAbsensi() {
    if (!confirm("Apakah Anda yakin? Siswa yang belum hadir akan dikirim ke halaman konfirmasi untuk ditinjau.")) {
        return;
    }
    showToast("Mengirim siswa untuk dikonfirmasi...", "info");
    const today = getLocalDateString();
    const batch = db.batch();
    let pendingCount = 0;
    try {
        const attendedSnapshot = await db.collection('absensi').doc(today).collection('data').get();
        const attendedNis = new Set(attendedSnapshot.docs.map(doc => doc.id));
        
        const pendingSnapshot = await db.collection('pending_confirmations').where('tanggal', '==', today).get();
        const alreadyPendingNis = new Set(pendingSnapshot.docs.map(doc => doc.data().nis));

        // Gunakan window.KELAS_LIST yang sudah difilter
        const activeKelasList = window.KELAS_LIST || window.MASTER_KELAS_LIST; 
        
        for (const kelas of activeKelasList) {
            const allSiswaSnapshot = await db.collection('siswa').doc(kelas).collection('data').get();
            allSiswaSnapshot.forEach(doc => {
                const siswa = doc.data();
                // Hanya proses siswa yang belum absen DAN belum ada di pending
                if (!attendedNis.has(siswa.nis) && !alreadyPendingNis.has(siswa.nis)) {
                    const pendingRecord = {
                        nis: siswa.nis,
                        nama: siswa.nama,
                        kelas: siswa.kelas,
                        tanggal: today,
                        status: 'pending' // Status default saat dikirim
                    };
                    // Gunakan ID unik untuk dokumen pending
                    const docRef = db.collection('pending_confirmations').doc(`${today}_${siswa.nis}`); 
                    batch.set(docRef, pendingRecord);
                    pendingCount++;
                }
            });
        }
        if (pendingCount > 0) {
            await batch.commit();
            showToast(`${pendingCount} siswa berhasil dikirim ke halaman Konfirmasi.`, "success");
        } else {
            showToast("Tidak ada siswa baru yang perlu dikonfirmasi (semua sudah absen atau sudah di pending).", "info");
        }
    } catch (error) {
        console.error("Gagal mengirim siswa untuk konfirmasi:", error);
        showToast("Terjadi kesalahan saat mengirim ke konfirmasi. Cek konsol.", "error");
    }
}


// === FUNGSI GLOBAL & HELPERS ===

window.getLocalDateString = function() {
    const now = new Date();
    // Optional: Sesuaikan dengan timezone jika diperlukan
    // const timeZone = 'Asia/Jakarta';
    // const zonedDate = new Date(now.toLocaleString('en-US', { timeZone }));
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

window.formatDateToYYYYMMDD = function(date) {
    if (!date || typeof date.getFullYear !== 'function') return null;
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

window.populateKelasDropdown = function(id) {
    const kelasSelect = document.getElementById(id);
    if (kelasSelect) {
        kelasSelect.innerHTML = '<option value="">-- Pilih Kelas --</option>';
        // Gunakan KELAS_LIST yang sudah difilter jika ada
        const listToUse = window.KELAS_LIST && window.KELAS_LIST.length > 0 ? window.KELAS_LIST : window.MASTER_KELAS_LIST;
        listToUse.forEach(kelas => {
            const option = document.createElement('option');
            option.value = kelas;
            option.textContent = kelas.replace(/_/g, ' ');
            kelasSelect.appendChild(option);
        });
    }
}

window.populateTahunDropdown = function(id) {
    const select = document.getElementById(id);
    if (!select) return;
    const currentYear = new Date().getFullYear();
    select.innerHTML = '';
    for (let year = currentYear; year >= 2023; year--) { // Mulai dari 2023 atau sesuai kebutuhan
        select.add(new Option(year, year));
    }
}

window.populateBulanDropdown = function(id) {
    const select = document.getElementById(id);
    if (!select) return;
    const namaBulan = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    select.innerHTML = '<option value="">-- Pilih Bulan --</option>';
    for (let i = 0; i < 12; i++) {
        const monthValue = String(i + 1).padStart(2, '0');
        select.add(new Option(namaBulan[i], monthValue));
    }
    // Set default ke bulan ini
    const currentMonthValue = String(new Date().getMonth() + 1).padStart(2, '0');
    select.value = currentMonthValue;
}


// === SISTEM NOTIFIKASI & POPUP ===

function processNotificationQueue() {
    if (isNotifying || notificationQueue.length === 0) {
        return;
    }
    isNotifying = true;
    const data = notificationQueue.shift();
    showRealtimeNotification(data, () => {
        isNotifying = false;
        processNotificationQueue();
    });
}

function showRealtimeNotification(data, callback) {
    // Implementasi popup notifikasi real-time jika diperlukan
    // ... (kode popup notifikasi seperti sebelumnya)
    console.log("Notifikasi Realtime:", data.nama, data.kelas, data.waktu);
    if (callback) callback(); // Langsung callback jika tidak ada UI notifikasi
}

window.showToast = function(message, type = 'success') {
    const toastElement = document.getElementById('toast');
    if (!toastElement) return;
    toastElement.textContent = message;
    toastElement.className = `toast show ${type}`;
    // Hapus kelas 'show' setelah animasi selesai (misalnya 4 detik)
    setTimeout(() => { toastElement.className = toastElement.className.replace('show', '') }, 4000);
}

// Fungsi download QR
function downloadSchoolQR() {
    const tempContainer = document.getElementById('qr-temp-container');
    if (!tempContainer) {
        showToast("Elemen temporer QR tidak ditemukan.", "error");
        return;
    }
    tempContainer.innerHTML = ''; // Kosongkan dulu
    
    // Pastikan library QRCode sudah dimuat
    if (typeof QRCode === 'undefined') {
         showToast("Library QRCode tidak ditemukan.", "error");
         return;
    }
    
    try {
        new QRCode(tempContainer, {
            text: SCHOOL_QR_CODE_CONTENT,
            width: 512, // Ukuran lebih besar untuk kualitas download
            height: 512,
            correctLevel: QRCode.CorrectLevel.H // Tingkat koreksi error tinggi
        });
    
        // Beri waktu sedikit untuk QRCode render canvas
        setTimeout(() => {
            const canvas = tempContainer.querySelector('canvas');
            if (canvas) {
                const link = document.createElement('a');
                link.download = 'QR_Absensi_SMKWU.png';
                link.href = canvas.toDataURL('image/png');
                link.click();
                showToast("QR Code berhasil diunduh.", "success");
            } else {
                showToast("Gagal membuat gambar QR.", "error");
            }
        }, 500); // Waktu tunggu 0.5 detik
    } catch (error) {
        console.error("Error saat membuat QR Code:", error);
        showToast("Gagal membuat QR Code. Cek konsol.", "error");
    }
}

// Fungsi Popup Sukses (untuk scan.js, osis.js, dll)
window.showSuccessPopup = function(title = 'Berhasil', message = 'Operasi berhasil dilakukan.') {
    const popup = document.getElementById('success-popup');
    const popupTitle = document.getElementById('popup-title');
    const popupMessage = document.getElementById('popup-message');
    if (!popup || !popupTitle || !popupMessage) return;

    popupTitle.textContent = title;
    popupMessage.textContent = message;
    popup.classList.add('show');

    // Sembunyikan popup setelah beberapa detik atau saat diklik
    const hidePopup = () => popup.classList.remove('show');
    popup.onclick = hidePopup; // Sembunyikan jika area luar diklik
    setTimeout(hidePopup, 3000); // Sembunyikan otomatis setelah 3 detik
}
