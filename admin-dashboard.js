/*
 * Nama File: admin-dashboard.js
 * Deskripsi: Logika spesifik untuk halaman dashboard admin (memuat data real-time, menangani selesai absensi, notifikasi).
 * Versi: 2.1 (Memperbaiki ID tombol download QR)
*/

// --- Catatan: Variabel 'isInitialLoad', 'notificationQueue', 'isNotifying' ---
// --- dideklarasikan secara global di main.js dan digunakan di sini ---

// --- FUNGSI INISIALISASI HALAMAN ADMIN ---
// Fungsi ini dipanggil oleh main.js melalui window.pageInitializers.admin
function initializeAdminDashboard() {
    // Pastikan user adalah admin (validasi tambahan)
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'admin') {
        showToast('Akses ditolak.', 'error');
        // Redirect jika perlu
        // setTimeout(() => { window.location.href = 'login.html'; }, 1500);
        return;
    }

    const today = getLocalDateString(); // Fungsi global dari main.js

    // --- Listener Real-time untuk Absensi Hari Ini ---
    db.collection('absensi').doc(today).collection('data')
      .orderBy('timestamp', 'desc') // Tampilkan yang terbaru di atas
      .onSnapshot(snapshot => {
        // Ambil semua dokumen sebagai array of objects
        let allDocs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        // Render tabel dengan data terbaru
        renderDailyRecapTable(allDocs);

        // --- Logika Notifikasi ---
        // Hanya proses notifikasi untuk data baru SETELAH load awal selesai
        // Variabel 'isInitialLoad' dikelola di main.js (atau seharusnya di sini jika tidak global)
        // Kita asumsikan 'isInitialLoad' adalah global dari main.js
        if (!isInitialLoad) {
            snapshot.docChanges().forEach(change => {
                // Hanya proses penambahan data baru
                if (change.type === 'added') {
                    // Tambahkan data baru ke antrian notifikasi (variabel global dari main.js)
                    notificationQueue.push(change.doc.data());
                    // Coba proses antrian (fungsi global dari main.js)
                    processNotificationQueue();
                }
                // Bisa tambahkan logika untuk 'modified' atau 'removed' jika perlu notifikasi lain
            });
        }
        // Tandai bahwa load awal selesai (variabel global dari main.js)
        // Sebenarnya lebih baik jika isInitialLoad dikelola per listener,
        // tapi mengikuti struktur saat ini, kita anggap diubah di main.js atau di sini setelah loop pertama
        isInitialLoad = false; // Tandai load awal selesai di sini agar notifikasi berjalan setelah render pertama

    }, error => {
        console.error("Gagal memuat data absensi real-time:", error);
        showToast('Gagal memuat data absensi harian. Cek konsol.', 'error');
        // Tampilkan pesan error di tabel
        const tableBody = document.getElementById('rekap-table-body');
        if (tableBody) {
             tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; color: var(--error-color);">Gagal memuat data.</td></tr>';
        }
    });

    // --- Event Listener untuk Tombol 'Selesai Absensi' ---
    const selesaiAbsensiBtn = document.getElementById('selesai-absensi-btn');
    if (selesaiAbsensiBtn) {
        selesaiAbsensiBtn.addEventListener('click', handleSelesaiAbsensi);
    } else {
        console.warn("Tombol 'selesai-absensi-btn' tidak ditemukan.");
    }

    // --- Event Listener untuk Tombol 'Download QR Sekolah' ---
    // PERBAIKAN: Menggunakan ID 'download-qr-btn' sesuai HTML
    const downloadQrBtn = document.getElementById('download-qr-btn'); // ID diperbarui
    if (downloadQrBtn) {
        downloadQrBtn.addEventListener('click', downloadSchoolQR); // Fungsi global dari main.js
    } else {
         // Pesan ini seharusnya tidak muncul lagi
         console.warn("Tombol 'download-qr-btn' tidak ditemukan.");
    }
}

// --- DAFTARKAN FUNGSI INISIALISASI KE OBJEK GLOBAL ---
// Pastikan ini ada dan menggunakan nama halaman yang benar
window.pageInitializers = window.pageInitializers || {};
window.pageInitializers.admin = initializeAdminDashboard;
// ---------------------------------------------------


/**
 * Merender tabel rekapitulasi kehadiran harian.
 * @param {Array<object>} docs - Array data absensi.
 */
function renderDailyRecapTable(docs) {
    const tableBody = document.getElementById('rekap-table-body');
    if (!tableBody) return; // Elemen tidak ditemukan

    tableBody.innerHTML = ''; // Kosongkan tabel
    if (docs.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; color: var(--text-light); padding: 1rem;">Belum ada data absensi hari ini.</td></tr>';
        return;
    }

    // Isi tabel dengan data
    docs.forEach(data => {
        // Tentukan kelas CSS berdasarkan status
        let statusClass = 'status-hadir'; // Default
        if (data.status === 'Hadir (Telat)') statusClass = 'status-telat';
        else if (data.status === 'Alpha') statusClass = 'status-alpha';
        else if (data.status === 'Sakit' || data.status === 'Izin') statusClass = 'status-izin'; // Perlu style .status-izin

        // Buat link ke halaman profil siswa
        // Tambahkan target="_blank" agar profil terbuka di tab baru (opsional)
        const namaLink = `<a href="profil.html?nis=${data.nis || ''}" class="nama-link" target="_blank" rel="noopener noreferrer">${data.nama || 'Nama ?'}</a>`;

        // Tambahkan baris ke tabel
        tableBody.innerHTML += `
            <tr>
                <td>${data.nis || '-'}</td>
                <td>${namaLink}</td>
                <td>${(data.kelas || 'Kelas ?').replace(/_/g, ' ')}</td>
                <td>${data.waktu || '-'}</td>
                <td><span class="status ${statusClass}">${data.status || 'Status ?'}</span></td>
            </tr>
        `;
    });
}


/**
 * Menangani logika saat tombol "Selesai Absensi" ditekan.
 * Memeriksa siswa yang belum absen dan mengirim mereka ke koleksi 'pending_confirmations'.
 */
async function handleSelesaiAbsensi() {
    // Konfirmasi admin
    if (!confirm("Apakah Anda yakin ingin menyelesaikan absensi hari ini? Siswa dari kelas aktif yang belum tercatat hadir/izin/sakit akan ditandai untuk dikonfirmasi statusnya (Alpha?).")) {
        return;
    }

    showToast("Memproses penyelesaian absensi...", "info");
    const today = getLocalDateString();
    const batch = db.batch(); // Gunakan batch untuk operasi Firestore
    let pendingCount = 0; // Hitung jumlah siswa yang dikirim ke pending

    try {
        // 1. Ambil NIS semua siswa yang SUDAH absen hari ini
        const attendedSnapshot = await db.collection('absensi').doc(today).collection('data').get();
        const attendedNis = new Set(attendedSnapshot.docs.map(doc => doc.id)); // doc.id adalah NIS
        console.log(`Ditemukan ${attendedNis.size} siswa yang sudah absen hari ini.`);

        // 2. Ambil NIS siswa yang SUDAH ADA di pending hari ini (agar tidak duplikat)
        const pendingSnapshot = await db.collection('pending_confirmations').where('tanggal', '==', today).get();
        const alreadyPendingNis = new Set(pendingSnapshot.docs.map(doc => doc.data().nis));
        console.log(`Ditemukan ${alreadyPendingNis.size} siswa yang sudah menunggu konfirmasi.`);

        // 3. Loop melalui KELAS YANG AKTIF saja (dari main.js)
        const activeKelasList = window.KELAS_LIST || window.MASTER_KELAS_LIST; // Fallback ke master list
        if (activeKelasList.length === 0) throw new Error("Tidak ada daftar kelas aktif.");

        console.log("Memeriksa siswa dari kelas aktif:", activeKelasList.join(', '));

        // Ambil data siswa per kelas secara paralel
        const classPromises = activeKelasList.map(kelas =>
            db.collection('siswa').doc(kelas).collection('data').get()
        );
        const classSnapshots = await Promise.all(classPromises);

        // Proses hasil query siswa
        classSnapshots.forEach((allSiswaSnapshot, index) => {
            const kelas = activeKelasList[index]; // Dapatkan nama kelas sesuai urutan promise
             allSiswaSnapshot.forEach(doc => {
                const siswa = doc.data();
                // Validasi data siswa
                if (!siswa.nis || !siswa.nama) {
                     console.warn(`Data siswa tidak lengkap di kelas ${kelas}, ID: ${doc.id}`);
                     return; // Lewati siswa tanpa NIS/Nama
                }

                // Cek apakah siswa BELUM absen DAN BELUM ada di pending
                if (!attendedNis.has(siswa.nis) && !alreadyPendingNis.has(siswa.nis)) {
                    // Buat record untuk pending_confirmations
                    const pendingRecord = {
                        nis: siswa.nis,
                        nama: siswa.nama,
                        kelas: siswa.kelas, // Ambil kelas dari data siswa
                        tanggal: today,
                        status: 'pending' // Status awal saat dikirim
                    };
                    // Gunakan ID dokumen yang unik dan mudah dicari: tanggal_NIS
                    const docRef = db.collection('pending_confirmations').doc(`${today}_${siswa.nis}`);
                    batch.set(docRef, pendingRecord); // Tambahkan ke batch
                    pendingCount++;
                    // console.log(`Siswa ${siswa.nama} (${siswa.nis}) dari kelas ${kelas} ditambahkan ke pending.`); // Log ini bisa jadi banyak
                }
            });
        });

        console.log(`Total ${pendingCount} siswa akan ditambahkan ke pending confirmations.`);

        // 4. Commit batch jika ada siswa yang ditambahkan ke pending
        if (pendingCount > 0) {
            await batch.commit();
            showToast(`${pendingCount} siswa berhasil dikirim ke halaman Konfirmasi.`, "success");
            console.log(`Batch commit berhasil: ${pendingCount} siswa dikirim ke konfirmasi.`);
        } else {
            showToast("Tidak ada siswa baru yang perlu dikonfirmasi (semua sudah absen atau sudah menunggu konfirmasi).", "info");
            console.log("Tidak ada siswa baru yang dikirim ke konfirmasi.");
        }
    } catch (error) {
        console.error("Gagal mengirim siswa untuk konfirmasi:", error);
        showToast("Terjadi kesalahan saat proses penyelesaian absensi. Cek konsol.", "error");
    }
}


// --- FUNGSI TERKAIT NOTIFIKASI REAL-TIME & TTS ---
// Fungsi processNotificationQueue dan showRealtimeNotification mungkin ada di main.js
// Jika tidak, perlu dipindahkan atau didefinisikan di sini.
// Kita asumsikan ada di main.js berdasarkan struktur sebelumnya.

// Jika fungsi speakText spesifik untuk admin dashboard, bisa tetap di sini.
/**
 * Mengucapkan teks menggunakan Web Speech API.
 * @param {string} text - Teks yang akan diucapkan.
 * @param {Function} [callback] - Fungsi yang dipanggil setelah selesai bicara.
 */
function speakText(text, callback) {
    // Cek dukungan browser
    if (!('speechSynthesis' in window)) {
        console.warn("Browser tidak mendukung Speech Synthesis.");
        if (callback) callback(); // Langsung callback jika tidak didukung
        return;
    }

    // Buat utterance (objek suara)
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'id-ID'; // Set bahasa ke Indonesia
    utterance.rate = 0.95; // Sedikit lebih lambat dari normal
    utterance.pitch = 1.0; // Normal pitch
    // utterance.volume = 1.0; // Volume maksimal

    // Tambahkan event listener untuk 'onend' (ketika selesai bicara)
    utterance.onend = () => {
        if (callback) callback(); // Panggil callback jika ada
    };

    // Tambahkan event listener untuk 'onerror'
    utterance.onerror = (event) => {
        console.error('SpeechSynthesis Error:', event.error);
        if (callback) callback(); // Panggil callback juga jika error
    };

    // Fungsi internal untuk memilih suara dan mulai bicara
    const speakNow = () => {
        try { // Tambahkan try-catch di sekitar getVoices
            const voices = window.speechSynthesis.getVoices();
            // Coba cari suara Bahasa Indonesia
            let selectedVoice = voices.find(voice => voice.lang === 'id-ID' && voice.name.includes('Google')); // Prioritaskan Google
            if (!selectedVoice) {
                selectedVoice = voices.find(voice => voice.lang === 'id-ID'); // Cari suara id-ID lain
            }
            // Jika suara id-ID ditemukan, gunakan
            if (selectedVoice) {
                utterance.voice = selectedVoice;
                console.log("Menggunakan suara:", selectedVoice.name);
            } else {
                console.warn("Suara Bahasa Indonesia (id-ID) tidak ditemukan, menggunakan suara default.");
            }

            // Hentikan suara sebelumnya jika masih ada (mencegah tumpang tindih)
            window.speechSynthesis.cancel();
            // Mulai bicara
            window.speechSynthesis.speak(utterance);
        } catch (e) {
             console.error("Error saat mengakses voices atau speak:", e);
             if(callback) callback(); // Tetap panggil callback jika error
        }
    };

    // Terkadang daftar suara perlu dimuat secara asynchronous
    // Gunakan try-catch juga di sini
    try {
        if (window.speechSynthesis.getVoices().length > 0) {
            speakNow();
        } else {
            // Jika daftar suara belum siap, tunggu event 'onvoiceschanged'
            window.speechSynthesis.onvoiceschanged = speakNow;
            // Panggil getVoices lagi setelah event untuk memastikan (beberapa browser butuh ini)
            window.speechSynthesis.getVoices();
        }
    } catch (e) {
         console.error("Error saat inisiasi getVoices:", e);
         if(callback) callback(); // Tetap panggil callback jika error
    }
}

// Asumsi fungsi showToast, getLocalDateString, downloadSchoolQR ada di main.js

