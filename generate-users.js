/*
 * Nama File: generate-users.js
 * Deskripsi: Logika untuk halaman generator akun siswa massal.
 * Versi: 2.0 (Menambahkan Initializer Function)
*/

// --- FUNGSI INISIALISASI HALAMAN GENERATE USERS ---
function initializeGenerateUsersPage() {
    // Keamanan: Pastikan hanya admin yang bisa mengakses halaman ini
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'admin') {
        showToast('Akses ditolak. Hanya admin yang dapat mengakses halaman ini.', 'error');
        // Sebaiknya redirect setelah toast tampil
        setTimeout(() => { window.location.href = 'login.html'; }, 1500);
        return; // Hentikan eksekusi lebih lanjut
    }

    // Tambahkan event listener ke tombol start
    const startBtn = document.getElementById('start-generation-btn');
    if (startBtn) {
        startBtn.addEventListener('click', startGenerationProcess);
    } else {
        console.error("Tombol 'start-generation-btn' tidak ditemukan.");
    }
}

// --- DAFTARKAN FUNGSI INISIALISASI KE OBJEK GLOBAL ---
window.pageInitializers = window.pageInitializers || {};
window.pageInitializers['generate-users'] = initializeGenerateUsersPage; // Gunakan nama file tanpa .html
// ---------------------------------------------------


// === Variabel Global untuk Halaman Ini ===
const logContainer = document.getElementById('log-container');
const progressBar = document.getElementById('progress-bar');
const progressStatus = document.getElementById('progress-status');
const progressContainer = document.getElementById('progress-container');

/**
 * Menampilkan pesan log di UI.
 * @param {string} message - Pesan yang akan ditampilkan.
 * @param {string} [type='info'] - Tipe log ('info', 'success', 'error').
 */
function logMessage(message, type = 'info') {
    if (logContainer) {
        // Buat elemen div baru untuk log
        const logEntry = document.createElement('div');
        logEntry.className = `log-${type}`;
        logEntry.textContent = `[${new Date().toLocaleTimeString()}] ${message}`; // Tambahkan timestamp
        logContainer.appendChild(logEntry);
        // Auto-scroll ke bawah
        logContainer.scrollTop = logContainer.scrollHeight;
    } else {
        // Fallback jika container log tidak ada
        console.log(`[${type.toUpperCase()}] ${message}`);
    }
}

/**
 * Memperbarui progress bar dan teks status di UI.
 * @param {number} processed - Jumlah item yang sudah diproses.
 * @param {number} total - Jumlah total item.
 */
function updateProgress(processed, total) {
    const percentage = total > 0 ? Math.round((processed / total) * 100) : 0;
    if (progressBar) {
        progressBar.style.width = `${percentage}%`;
        progressBar.textContent = `${percentage}%`;
    }
    if (progressStatus) {
        progressStatus.textContent = `Memproses ${processed} dari ${total} siswa...`;
    }
}

/**
 * Memulai proses pembuatan akun siswa secara massal.
 */
async function startGenerationProcess() {
    // Konfirmasi ulang sebelum memulai
    if (!confirm('Apakah Anda yakin ingin memulai proses pembuatan akun massal? Akun yang sudah ada TIDAK akan ditimpa. Proses ini mungkin memakan waktu.')) {
        return;
    }

    const startBtn = document.getElementById('start-generation-btn');
    const passwordInput = document.getElementById('default-password');
    const defaultPassword = passwordInput?.value; // Ambil password default

    // Validasi password
    if (!defaultPassword || defaultPassword.length < 6) {
        showToast('Password default harus diisi dan minimal 6 karakter.', 'error');
        return;
    }

    // Update UI - Proses dimulai
    if (startBtn) {
        startBtn.disabled = true;
        startBtn.textContent = 'Sedang Memproses...';
    }
    if (logContainer) {
        logContainer.innerHTML = ''; // Kosongkan log sebelumnya
        logContainer.style.display = 'block';
    }
    if (progressContainer) {
        progressContainer.style.display = 'block';
    }
    updateProgress(0, 0); // Reset progress bar

    let successCount = 0;
    let failCount = 0;
    let skippedCount = 0; // Untuk akun yang sudah ada

    try {
        // 1. Ambil data semua siswa dari koleksi 'siswa'
        logMessage('Membaca data siswa dari database...', 'info');
        const allSiswa = [];
        // Gunakan MASTER_KELAS_LIST untuk memastikan semua siswa terambil
        const kelasList = window.MASTER_KELAS_LIST || window.KELAS_LIST || [];
         if (kelasList.length === 0) {
             throw new Error("Daftar kelas tidak ditemukan. Tidak bisa mengambil data siswa.");
         }

        // Ambil data siswa secara paralel per kelas
        const fetchPromises = kelasList.map(kelas =>
            db.collection('siswa').doc(kelas).collection('data').get()
        );
        const snapshots = await Promise.all(fetchPromises);

        snapshots.forEach(snapshot => {
            snapshot.forEach(doc => {
                 const data = doc.data();
                 // Validasi data siswa sebelum ditambahkan
                 if (data.nis && data.nama && data.kelas) {
                     allSiswa.push(data);
                 } else {
                     logMessage(`[PERINGATAN] Data siswa tidak lengkap dilewati: ${doc.id} (kelas ${data.kelas || '?'})`, 'warning');
                 }
            });
        });

        if (allSiswa.length === 0) {
            throw new Error('Tidak ada data siswa valid ditemukan di koleksi "siswa". Impor data siswa terlebih dahulu.');
        }
        logMessage(`Ditemukan total ${allSiswa.length} data siswa valid.`, 'info');

        // 2. Ambil data pengguna (NIS) yang sudah ada di koleksi 'users' untuk cek duplikat
        logMessage('Memeriksa akun yang sudah terdaftar di koleksi "users"...', 'info');
        const existingUsersSnapshot = await db.collection('users').get();
        const existingNis = new Set();
        existingUsersSnapshot.forEach(doc => {
            const userData = doc.data();
            if (userData.nis) {
                existingNis.add(userData.nis);
            }
        });
        logMessage(`Ditemukan ${existingNis.size} akun dengan NIS di koleksi "users".`, 'info');

        // 3. Filter siswa yang belum punya akun di 'users'
        const siswaToCreate = allSiswa.filter(siswa => !existingNis.has(siswa.nis));
        const totalToCreate = siswaToCreate.length;
        skippedCount = allSiswa.length - totalToCreate;

        if (totalToCreate === 0) {
            logMessage('Semua siswa yang terdata sudah memiliki akun di koleksi "users". Tidak ada akun baru yang perlu dibuat.', 'success');
            updateProgress(1, 1); // Tandai selesai
            return; // Hentikan proses jika tidak ada yang perlu dibuat
        }
        logMessage(`Akan mencoba membuat ${totalToCreate} akun baru. ${skippedCount} siswa dilewati karena akun "users" sudah ada.`, 'info');
        updateProgress(0, totalToCreate); // Set total progress bar

        // 4. Mulai proses pembuatan akun
        for (let i = 0; i < totalToCreate; i++) {
            const siswa = siswaToCreate[i];
            const email = `${siswa.nis}@smkwu.sch.id`; // Format email
            updateProgress(i + 1, totalToCreate); // Update progress bar

            try {
                // Buat akun di Firebase Authentication
                logMessage(`Mencoba membuat akun Auth untuk ${siswa.nama} (${email})...`, 'info');
                const userCredential = await firebase.auth().createUserWithEmailAndPassword(email, defaultPassword);
                const uid = userCredential.user.uid;
                logMessage(`Akun Auth untuk ${siswa.nama} berhasil dibuat (UID: ${uid}).`, 'success');

                // Simpan data di koleksi 'users' Firestore
                logMessage(`Menyimpan data user ${siswa.nama} ke Firestore...`, 'info');
                await db.collection('users').doc(uid).set({
                    name: siswa.nama,
                    nis: siswa.nis,
                    kelas: siswa.kelas,
                    role: 'siswa' // Set peran default
                    // registeredDeviceId akan ditambahkan saat siswa login pertama kali
                });
                logMessage(`[OK] Data user ${siswa.nama} (${siswa.nis}) berhasil disimpan.`, 'success');
                successCount++;

            } catch (error) {
                let errorMessage = `[GAGAL] Gagal memproses ${siswa.nama} (${siswa.nis}). Alasan: `;
                if (error.code === 'auth/email-already-in-use') {
                    errorMessage += 'Email sudah terdaftar di Firebase Auth (mungkin akun dibuat manual sebelumnya?). Data di koleksi "users" tidak dibuat/diupdate.';
                } else if (error.code === 'auth/invalid-email') {
                    errorMessage += `Format email tidak valid (${email}).`;
                } else if (error.code === 'auth/weak-password') {
                     errorMessage += 'Password terlalu lemah (seharusnya tidak terjadi dengan password default).';
                } else {
                    errorMessage += error.message; // Tampilkan pesan error umum
                }
                logMessage(errorMessage, 'error');
                failCount++;
            }
            // Jeda singkat antar request untuk menghindari rate limit Firebase (misal 100ms)
            await new Promise(resolve => setTimeout(resolve, 100));
        }

        // 5. Tampilkan ringkasan hasil
        logMessage('------------------------------------', 'info');
        logMessage(`PROSES PEMBUATAN AKUN SELESAI`, 'success');
        logMessage(`Berhasil dibuat: ${successCount}`, 'success');
        logMessage(`Gagal dibuat: ${failCount}`, failCount > 0 ? 'error' : 'info');
        logMessage(`Dilewati (akun users sudah ada): ${skippedCount}`, 'info');
        showToast(`Proses selesai: ${successCount} berhasil, ${failCount} gagal.`, successCount > 0 ? 'success' : 'warning');

    } catch (error) {
        // Tangani error kritis yang mungkin terjadi di luar loop
        logMessage(`ERROR KRITIS: ${error.message}`, 'error');
        showToast(`Terjadi error: ${error.message}`, 'error');
    } finally {
        // Selalu aktifkan kembali tombol setelah selesai atau error
        if (startBtn) {
            startBtn.disabled = false;
            startBtn.textContent = 'Mulai Proses Pembuatan Akun';
        }
    }
}
