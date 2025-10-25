/*
 * Nama File: scan-siswa.js
 * Deskripsi: Logika untuk halaman scan absensi oleh siswa (scan QR sekolah + validasi GPS).
 * Versi: 2.5 (Menambahkan Initializer Function dan Perbaikan Error Handling)
*/

// --- PENGATURAN PENTING (Bisa dipindah ke file konfigurasi jika perlu) ---
// Koordinat default (jika gagal load dari Firestore)
let schoolCoordinates = {
    // latitude: -7.002952775091485, // Contoh: Koordinat SMK Widya Utama (Ganti dengan yg benar)
    // longitude: 107.62314415727063
};
let maxRadiusMeters = 100; // Default radius

// --- Variabel Global Halaman Ini ---
let html5QrcodeScanner;
let isProcessingScan = false; // Flag untuk mencegah scan ganda
let schoolConfigLoaded = false; // Flag status load konfigurasi

// --- FUNGSI INISIALISASI HALAMAN SCAN SISWA ---
async function initializeScanSiswaPage() {
    // 1. Verifikasi Peran & Tampilkan Info Siswa
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'siswa') {
        showToast('Akses ditolak. Silakan login sebagai siswa.', 'error');
        setTimeout(() => { window.location.href = 'login.html'; }, 1500);
        return; // Hentikan eksekusi
    }
    displayStudentInfo(user); // Tampilkan nama & kelas siswa

    // 2. Muat Konfigurasi Lokasi Sekolah dari Firestore
    await loadSchoolLocationConfig();

    // 3. Inisialisasi Scanner (tapi jangan langsung render)
    initializeScanner();

    // 4. Tambahkan Event Listener ke Tombol Start
    const startScanBtn = document.getElementById('start-scan-btn');
    if (startScanBtn) {
        startScanBtn.addEventListener('click', startScanningProcess);
    } else {
        console.error("Tombol 'start-scan-btn' tidak ditemukan.");
    }

    // 5. Cek status absensi hari ini (opsional, bisa dipanggil di sini atau saat tombol ditekan)
    checkTodayAttendance(user.nis); // Cek apakah sudah absen hari ini
}

// --- DAFTARKAN FUNGSI INISIALISASI KE OBJEK GLOBAL ---
window.pageInitializers = window.pageInitializers || {};
window.pageInitializers['scan-siswa'] = initializeScanSiswaPage; // Nama file tanpa .html
// ---------------------------------------------------

/**
 * Menampilkan informasi siswa di header atau bagian info.
 * @param {object} user - Objek data pengguna siswa dari sessionStorage.
 */
function displayStudentInfo(user) {
    const studentNameEl = document.getElementById('student-name');
    const studentClassEl = document.getElementById('student-class');
    if (studentNameEl) studentNameEl.textContent = user.name || 'Nama Siswa';
    if (studentClassEl) studentClassEl.textContent = `${user.nis} - ${(user.kelas || 'Kelas ?').replace(/_/g, ' ')}`;
}

/**
 * Memuat konfigurasi lokasi sekolah (koordinat & radius) dari Firestore.
 */
async function loadSchoolLocationConfig() {
    const statusContainer = document.getElementById('status-container');
    updateStatus(statusContainer, "Memuat konfigurasi lokasi...", false);

    try {
        const docRef = db.collection('settings').doc('school_location');
        const doc = await docRef.get();
        if (doc.exists) {
            const config = doc.data();
            if (config.latitude && config.longitude && config.radius) {
                schoolCoordinates = {
                    latitude: config.latitude,
                    longitude: config.longitude
                };
                maxRadiusMeters = config.radius;
                schoolConfigLoaded = true;
                console.log("Konfigurasi lokasi sekolah berhasil dimuat:", schoolCoordinates, `Radius: ${maxRadiusMeters}m`);
                updateStatus(statusContainer, "Konfigurasi lokasi siap.", false);
            } else {
                throw new Error("Data konfigurasi lokasi tidak lengkap di Firestore.");
            }
        } else {
            throw new Error("Konfigurasi lokasi sekolah belum diatur oleh Admin.");
        }
    } catch (error) {
        console.error("Gagal memuat konfigurasi lokasi:", error);
        updateStatus(statusContainer, `Error: ${error.message} Silakan hubungi admin.`, true);
        // Nonaktifkan tombol scan jika konfigurasi gagal dimuat
        const startScanBtn = document.getElementById('start-scan-btn');
        if(startScanBtn) startScanBtn.disabled = true;
        schoolConfigLoaded = false;
    }
}


/**
 * Menginisialisasi instance Html5QrcodeScanner.
 */
function initializeScanner() {
    const qrReaderElement = document.getElementById("qr-reader");
    if (qrReaderElement && typeof Html5QrcodeScanner !== 'undefined') {
        try {
            // Konfigurasi scanner (preferensi kamera belakang)
            const config = {
                fps: 10,
                qrbox: { width: 250, height: 250 },
                // aspectRatio: 1.0, // Bisa dicoba jika rasio kamera bermasalah
                experimentalFeatures: {
                    useBarCodeDetectorIfSupported: true // Coba gunakan BarcodeDetector API jika ada
                },
                rememberLastUsedCamera: true, // Ingat kamera terakhir
                // Preferensi kamera belakang
                defaultCameraConstraints: {
                    facingMode: "environment"
                }
            };
            // Buat instance scanner tapi jangan langsung render
            html5QrcodeScanner = new Html5QrcodeScanner("qr-reader", config, /* verbose= */ false);
            console.log("Html5QrcodeScanner berhasil diinisialisasi.");
        } catch (error) {
            console.error("Gagal menginisialisasi Html5QrcodeScanner:", error);
            showToast("Gagal menyiapkan kamera scanner.", "error");
            const statusContainer = document.getElementById('status-container');
            updateStatus(statusContainer, "Gagal menginisialisasi scanner kamera.", true);
        }
    } else {
        console.error("Elemen 'qr-reader' atau library Html5QrcodeScanner tidak ditemukan.");
         const statusContainer = document.getElementById('status-container');
         updateStatus(statusContainer, "Komponen scanner tidak ditemukan.", true);
    }
}

/**
 * Memulai proses pemindaian setelah tombol ditekan.
 */
function startScanningProcess() {
    const scanContainer = document.getElementById('scan-container');
    const startScanBtn = document.getElementById('start-scan-btn');
    const statusContainer = document.getElementById('status-container');

    // 1. Cek lagi konfigurasi lokasi
    if (!schoolConfigLoaded) {
        showToast("Konfigurasi lokasi belum siap. Coba muat ulang halaman atau hubungi admin.", "error");
        return;
    }

    // 2. Cek apakah scanner sudah siap
    if (!html5QrcodeScanner) {
        showToast("Scanner kamera belum siap.", "error");
        initializeScanner(); // Coba inisialisasi ulang
        if (!html5QrcodeScanner) return; // Hentikan jika tetap gagal
    }

    // 3. Update UI
    if (scanContainer) scanContainer.style.display = 'block';
    if (startScanBtn) startScanBtn.style.display = 'none'; // Sembunyikan tombol start
    updateStatus(statusContainer, "Arahkan kamera ke QR Code sekolah...", false);

    // 4. Render (mulai) scanner
    try {
        // Cek state scanner sebelum render
        if (html5QrcodeScanner.getState() === Html5QrcodeScannerState.SCANNING) {
             console.log("Scanner sudah berjalan.");
        } else {
             html5QrcodeScanner.render(onScanSuccess, onScanFailure);
        }
    } catch (error) {
         console.error("Gagal memulai render scanner:", error);
         showToast("Gagal memulai kamera.", "error");
         updateStatus(statusContainer, "Gagal memulai kamera. Pastikan izin diberikan.", true);
         // Tampilkan kembali tombol jika render gagal
         if (scanContainer) scanContainer.style.display = 'none';
         if (startScanBtn) startScanBtn.style.display = 'block';
    }
}

/**
 * Callback jika pemindaian QR gagal (dipanggil terus menerus).
 * @param {string} error - Pesan error dari library scanner.
 */
function onScanFailure(error) {
    // Biasanya diabaikan, tapi bisa digunakan untuk debug jika perlu
    // console.warn(`QR scan error: ${error}`);
}

/**
 * Callback jika pemindaian QR berhasil.
 * @param {string} decodedText - Teks hasil pemindaian QR code.
 */
async function onScanSuccess(decodedText) {
    // Mencegah pemrosesan ganda jika scan terlalu cepat
    if (isProcessingScan) return;
    isProcessingScan = true;

    // Jeda scanner sementara memproses
    try {
        if (html5QrcodeScanner && html5QrcodeScanner.getState() === Html5QrcodeScannerState.SCANNING) {
            await html5QrcodeScanner.pause(true);
        }
    } catch (e) {
        console.warn("Gagal menjeda scanner:", e);
    }

    const statusContainer = document.getElementById('status-container');
    updateStatus(statusContainer, "QR Terdeteksi. Memproses...", false);

    try {
        // === Validasi 1: Konten QR Code ===
        if (decodedText !== SCHOOL_QR_CODE_CONTENT) { // Variabel dari main.js
            throw new Error("QR Code tidak valid. Pastikan Anda memindai QR absensi sekolah yang benar.");
        }
        updateStatus(statusContainer, "QR Code valid. Memeriksa status absensi...", false);

        // === Validasi 2: Cek Absensi Sebelumnya ===
        const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
        if (!user || !user.nis) throw new Error("Data pengguna tidak ditemukan."); // Seharusnya tidak terjadi
        const today = getLocalDateString(); // Fungsi dari main.js
        const attendanceRef = db.collection('absensi').doc(today).collection('data').doc(user.nis);
        const attendanceDoc = await attendanceRef.get();
        if (attendanceDoc.exists) {
            throw new Error(`Anda sudah melakukan absensi hari ini (${attendanceDoc.data().status || 'status ?'} pukul ${attendanceDoc.data().waktu || '?'}).`);
        }
        updateStatus(statusContainer, "Status absensi OK. Memvalidasi lokasi...", false);

        // === Validasi 3: Lokasi GPS ===
        if (!schoolConfigLoaded || !schoolCoordinates.latitude) {
             throw new Error("Konfigurasi lokasi sekolah tidak valid. Hubungi Admin.");
        }
        const currentLocation = await getCurrentLocation(); // Fungsi dari location.js
        const distance = calculateDistance(schoolCoordinates, currentLocation); // Fungsi dari location.js
        updateStatus(statusContainer, `Jarak Anda dari titik pusat: ${distance.toFixed(0)} meter.`, false);
        if (distance > maxRadiusMeters) {
            throw new Error(`Lokasi Anda (${distance.toFixed(0)}m) di luar radius absensi (${maxRadiusMeters}m). Absensi hanya bisa di area sekolah.`);
        }
        updateStatus(statusContainer, "Lokasi valid. Menyimpan data absensi...", false);

        // === Proses Penyimpanan Absensi ===
        const now = new Date();
        const lateThreshold = new Date();
        lateThreshold.setHours(6, 30, 0, 0); // Batas waktu telat
        const status = now > lateThreshold ? 'Hadir (Telat)' : 'Hadir';

        const attendanceRecord = {
            nis: user.nis,
            nama: user.name,
            kelas: user.kelas,
            status: status,
            waktu: now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            timestamp: firebase.firestore.FieldValue.serverTimestamp(), // Timestamp server
            metode: 'qr_siswa_gps',
            lokasi: { // Simpan data lokasi untuk audit
                latitude: currentLocation.latitude,
                longitude: currentLocation.longitude,
                jarak: Math.round(distance)
            }
            // Anda bisa menambahkan device fingerprint di sini jika perlu
            // deviceId: await getDeviceFingerprint() // dari location.js
        };

        // Simpan data ke Firestore
        await attendanceRef.set(attendanceRecord);

        // === Sukses ===
        updateStatus(statusContainer, `Absensi berhasil! Status: ${status}.`, false);
        showToast(`Absensi sebagai ${status} berhasil!`, "success");

        // Hentikan dan bersihkan scanner
        if (html5QrcodeScanner) {
             await html5QrcodeScanner.clear().catch(e => console.error("Gagal membersihkan scanner:", e));
        }
        const scanContainer = document.getElementById('scan-container');
        if (scanContainer) scanContainer.style.display = 'none';

        // Update tombol menjadi status berhasil
        const startScanBtn = document.getElementById('start-scan-btn');
        if (startScanBtn) {
            startScanBtn.textContent = `Absensi Berhasil (${status})`;
            startScanBtn.disabled = true; // Nonaktifkan tombol setelah berhasil
            startScanBtn.style.display = 'block'; // Tampilkan lagi tombolnya
            startScanBtn.style.backgroundColor = 'var(--success-color)';
            startScanBtn.style.borderColor = 'var(--success-color)';
        }

    } catch (error) {
        // === Penanganan Error ===
        console.error("Gagal melakukan absensi:", error);
        updateStatus(statusContainer, `Gagal: ${error.message}`, true);
        showToast(`Absensi Gagal: ${error.message}`, "error");

        // Beri jeda sebelum mengaktifkan scanner lagi
        setTimeout(async () => {
            // Coba resume scanner jika masih ada dan dalam state paused
            try {
                if (html5QrcodeScanner && html5QrcodeScanner.getState() === Html5QrcodeScannerState.PAUSED) {
                    await html5QrcodeScanner.resume();
                    updateStatus(statusContainer, "Silakan coba pindai lagi...", false);
                } else if (!html5QrcodeScanner || html5QrcodeScanner.getState() === Html5QrcodeScannerState.NOT_STARTED || html5QrcodeScanner.getState() === Html5QrcodeScannerState.STOPPED) {
                     // Jika scanner berhenti total, tampilkan tombol start lagi
                     const scanContainer = document.getElementById('scan-container');
                     const startScanBtn = document.getElementById('start-scan-btn');
                     if (scanContainer) scanContainer.style.display = 'none';
                     if (startScanBtn) {
                         startScanBtn.style.display = 'block';
                         startScanBtn.disabled = false;
                         startScanBtn.textContent = 'Mulai Scan Absensi';
                         startScanBtn.style.backgroundColor = ''; // Reset warna
                         startScanBtn.style.borderColor = '';
                         updateStatus(statusContainer, "Gagal. Klik tombol untuk coba lagi.", true);
                     }
                } else {
                     updateStatus(statusContainer, "Silakan coba pindai lagi...", false);
                }
            } catch(resumeError) {
                 console.error("Gagal me-resume scanner:", resumeError);
                 updateStatus(statusContainer, "Gagal mengaktifkan ulang scanner.", true);
                 // Tampilkan tombol start sebagai fallback
                 const scanContainer = document.getElementById('scan-container');
                 const startScanBtn = document.getElementById('start-scan-btn');
                 if (scanContainer) scanContainer.style.display = 'none';
                 if (startScanBtn) {
                     startScanBtn.style.display = 'block';
                     startScanBtn.disabled = false;
                     startScanBtn.textContent = 'Mulai Scan Absensi';
                     startScanBtn.style.backgroundColor = '';
                     startScanBtn.style.borderColor = '';
                 }
            }
            isProcessingScan = false; // Izinkan scan berikutnya
        }, 4000); // Jeda 4 detik

    }
}

/**
 * Memperbarui teks status di UI.
 * @param {HTMLElement|null} container - Elemen container status.
 * @param {string} message - Pesan yang ditampilkan.
 * @param {boolean} isError - Apakah pesan ini adalah error.
 */
function updateStatus(container, message, isError) {
    if (container) {
        // Gunakan kelas CSS untuk styling error
        container.innerHTML = `<p class="status-text ${isError ? 'error' : ''}">${message}</p>`;
    } else {
        console.log(`Status: ${message} (Error: ${isError})`);
    }
}


/**
 * Memeriksa apakah siswa sudah absen hari ini dan memperbarui UI tombol scan.
 * @param {string} nis - NIS Siswa.
 */
async function checkTodayAttendance(nis) {
    const today = getLocalDateString();
    const startScanBtn = document.getElementById('start-scan-btn');
    const statusContainer = document.getElementById('status-container');

    if (!startScanBtn || !statusContainer) return; // Elemen tidak ditemukan

    try {
        const attendanceRef = db.collection('absensi').doc(today).collection('data').doc(nis);
        const doc = await attendanceRef.get();

        if (doc.exists) {
            const data = doc.data();
            const status = data.status || 'Status ?';
            const waktu = data.waktu || '?';
            updateStatus(statusContainer, `Anda sudah absen hari ini: ${status} pukul ${waktu}.`, false);

            startScanBtn.textContent = `Sudah Absen (${status})`;
            startScanBtn.disabled = true;
            // Beri warna sesuai status
            if (status.includes('Telat')) {
                 startScanBtn.style.backgroundColor = 'var(--warning-color)';
                 startScanBtn.style.borderColor = 'var(--warning-color)';
                 startScanBtn.style.color = 'var(--text-dark)'; // Agar teks terbaca di bg kuning
            } else {
                 startScanBtn.style.backgroundColor = 'var(--success-color)';
                 startScanBtn.style.borderColor = 'var(--success-color)';
                 startScanBtn.style.color = 'white';
            }
        } else {
            // Jika belum absen, pastikan tombol aktif dan status default
            updateStatus(statusContainer, "Anda belum melakukan absensi hari ini.", false);
            startScanBtn.disabled = false;
            startScanBtn.textContent = 'Mulai Scan Absensi';
            startScanBtn.style.backgroundColor = ''; // Reset warna
            startScanBtn.style.borderColor = '';
            startScanBtn.style.color = '';
        }
    } catch (error) {
        console.error("Gagal memeriksa status absensi:", error);
        updateStatus(statusContainer, "Gagal memeriksa status absensi. Coba muat ulang.", true);
        startScanBtn.disabled = true; // Nonaktifkan jika gagal cek
    }
}


// Asumsi fungsi getCurrentLocation dan calculateDistance ada di location.js
// Asumsi fungsi showToast dan getLocalDateString ada di main.js
// Asumsi variabel SCHOOL_QR_CODE_CONTENT ada di main.js
