/*
 * Nama File: walikelas.js
 * Deskripsi: Logika untuk dasbor Wali Kelas (Pemantauan Kehadiran & Input Manual).
 * Versi: 3.1 (Menambahkan Initializer Function)
*/

// --- FUNGSI INISIALISASI HALAMAN WALI KELAS ---
function initializeWaliKelasPage() {
    // 1. Verifikasi Peran Wali Kelas
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'wali_kelas' || !user.class) { // Pastikan juga ada data 'class'
        showToast('Akses ditolak atau data tidak lengkap.', 'error');
        setTimeout(() => { window.location.href = 'login.html'; }, 1500);
        return; // Hentikan eksekusi
    }

    // 2. Perbarui Tampilan Header
    const headerTitle = document.getElementById('header-title');
    const headerSubtitle = document.getElementById('header-subtitle');
    if (headerTitle) headerTitle.textContent = user.name || 'Dasbor Wali Kelas';
    if (headerSubtitle) headerSubtitle.textContent = `Manajemen Kelas: ${user.class.replace(/_/g, ' ')}`;

    // 3. Atur Tanggal Default untuk Form Manual
    const tanggalInput = document.getElementById('tanggal-input');
    if (tanggalInput) {
        try {
            tanggalInput.valueAsDate = new Date(); // Set ke hari ini
        } catch (e) {
             console.error("Gagal mengatur tanggal default:", e);
             tanggalInput.value = getLocalDateString(); // Fallback ke YYYY-MM-DD
        }
    } else {
        console.error("Elemen 'tanggal-input' tidak ditemukan.");
    }

    // 4. Muat Daftar Siswa ke Dropdown Form Manual
    loadSiswaDropdown(user.class);

    // 5. Tambahkan Event Listener untuk Form Manual
    const form = document.getElementById('izin-sakit-form');
    if (form) {
        form.addEventListener('submit', (e) => handleIzinSakitSubmit(e, user));
    } else {
        console.error("Form 'izin-sakit-form' tidak ditemukan.");
    }

    // 6. Muat Status Kehadiran Real-time untuk Seluruh Kelas
    loadFullClassStatus(user.class);
}

// --- DAFTARKAN FUNGSI INISIALISASI KE OBJEK GLOBAL ---
window.pageInitializers = window.pageInitializers || {};
window.pageInitializers.walikelas = initializeWaliKelasPage;
// ---------------------------------------------------


// --- Variabel Global untuk Listener Firestore ---
let unsubscribeClassStatus = null; // Untuk menghentikan listener saat halaman ditutup/navigasi

/**
 * Memuat status kehadiran real-time untuk SEMUA siswa di kelas wali kelas.
 * @param {string} kelas - Nama kelas yang diajar (e.g., 'XI_AP_1').
 */
function loadFullClassStatus(kelas) {
    const today = getLocalDateString(); // Fungsi dari main.js
    const tableBody = document.getElementById('rekap-walikelas-tbody'); // ID tbody tabel rekap

    if (!tableBody) {
        console.error("Elemen tbody 'rekap-walikelas-tbody' tidak ditemukan.");
        return;
    }

    tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center; padding: 1rem; color: var(--text-light);">Memuat data kehadiran kelas...</td></tr>';

    // Hentikan listener sebelumnya jika ada (mencegah duplikasi)
    if (unsubscribeClassStatus) {
        unsubscribeClassStatus();
        console.log("Listener status kelas sebelumnya dihentikan.");
    }

    // Listener real-time untuk data absensi HARI INI di kelas ini
    unsubscribeClassStatus = db.collection('absensi').doc(today).collection('data')
      .where('kelas', '==', kelas)
      .onSnapshot(async (absensiSnapshot) => { // Gunakan async untuk menunggu data siswa

        console.log(`Snapshot diterima untuk kelas ${kelas} pada ${new Date().toLocaleTimeString()}`);
        tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center; padding: 1rem; color: var(--text-light);">Memperbarui data...</td></tr>';

        try {
            // 1. Ambil daftar lengkap siswa dari koleksi 'siswa' untuk kelas ini
            const siswaSnapshot = await db.collection('siswa').doc(kelas).collection('data').get();

            if (siswaSnapshot.empty) {
                 tableBody.innerHTML = `<tr><td colspan="3" style="text-align:center; padding: 1rem; color: var(--warning-color);">Data siswa untuk kelas ${kelas.replace(/_/g, ' ')} belum ada di database.</td></tr>`;
                 return;
            }

            const semuaSiswaMap = new Map(); // Gunakan Map untuk akses cepat {nis => dataSiswa}
            siswaSnapshot.forEach(doc => {
                const siswaData = doc.data();
                if(siswaData.nis && siswaData.nama) { // Validasi data siswa
                     semuaSiswaMap.set(siswaData.nis, siswaData);
                }
            });

            // Urutkan NIS untuk tampilan yang konsisten
            const sortedNis = Array.from(semuaSiswaMap.keys()).sort();

            // 2. Buat Map data absensi hari ini dari snapshot listener
            const absensiHariIni = new Map();
            absensiSnapshot.forEach(doc => {
                const data = doc.data();
                if(data.nis) { // Pastikan NIS ada di data absensi
                     absensiHariIni.set(data.nis, data);
                }
            });

            // 3. Gabungkan data siswa dan absensi, lalu render tabel
            tableBody.innerHTML = ''; // Kosongkan tabel sebelum mengisi ulang
            if (sortedNis.length === 0) {
                 tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center; padding: 1rem; color: var(--text-light);">Tidak ada siswa terdaftar di kelas ini.</td></tr>';
                 return;
            }

            sortedNis.forEach(nis => {
                const siswa = semuaSiswaMap.get(nis);
                if (!siswa) return; // Seharusnya tidak terjadi jika data konsisten

                const absensi = absensiHariIni.get(nis);
                let statusText, statusClass, waktuText;

                if (absensi) {
                    // Jika ada data absensi
                    statusText = absensi.status || 'Status Tidak Valid';
                    waktuText = absensi.waktu || '-';
                    // Tentukan kelas CSS berdasarkan status
                    if (statusText === 'Hadir (Telat)') statusClass = 'status-telat';
                    else if (statusText === 'Alpha') statusClass = 'status-alpha';
                    else if (statusText === 'Sakit' || statusText === 'Izin') statusClass = 'status-izin'; // Perlu style .status-izin di CSS
                    else if (statusText === 'Hadir') statusClass = 'status-hadir';
                    else statusClass = 'status-lain'; // Fallback
                } else {
                    // Jika belum ada data absensi hari ini
                    statusText = 'Belum Ada Keterangan';
                    waktuText = '-';
                    statusClass = 'status-belum'; // Perlu style .status-belum di CSS (misal abu-abu)
                }

                // Tambahkan baris ke tabel
                tableBody.innerHTML += `
                    <tr>
                        <td>${siswa.nama}</td>
                        <td><span class="status ${statusClass}">${statusText}</span></td>
                        <td>${waktuText}</td>
                    </tr>
                `;
            });

        } catch (error) {
            console.error("Gagal memuat atau memproses rekap kelas:", error);
            tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center; padding: 1rem; color: var(--error-color);">Gagal memuat data kehadiran. Cek konsol.</td></tr>';
            showToast("Gagal memuat data kelas.", "error");
        }
    }, error => { // Error handler untuk listener onSnapshot
        console.error("Error pada listener status kelas:", error);
        tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center; padding: 1rem; color: var(--error-color);">Koneksi ke database terputus atau error.</td></tr>';
        showToast("Gagal mendapatkan update real-time.", "error");
        // Pertimbangkan untuk mencoba reconnect atau memberi tahu user
    });

    console.log(`Listener status kelas ${kelas} aktif.`);
}


/**
 * Memuat daftar siswa untuk kelas spesifik ke dalam dropdown <select>.
 * @param {string} kelas - Nama kelas (e.g., 'XI_AP_1').
 */
async function loadSiswaDropdown(kelas) {
    const siswaSelect = document.getElementById('siswa-select');
    if (!siswaSelect) {
        console.error("Elemen dropdown 'siswa-select' tidak ditemukan.");
        return;
    }

    siswaSelect.innerHTML = '<option value="">-- Memuat Daftar Siswa... --</option>';
    siswaSelect.disabled = true; // Nonaktifkan saat loading

    try {
        const snapshot = await db.collection('siswa').doc(kelas).collection('data').get();

        if (snapshot.empty) {
            siswaSelect.innerHTML = `<option value="">Tidak ada siswa di kelas ${kelas.replace(/_/g, ' ')}</option>`;
            // Biarkan disabled jika tidak ada siswa
            return;
        }

        // Kosongkan opsi dan tambahkan placeholder
        siswaSelect.innerHTML = '<option value="">-- Pilih Siswa --</option>';
        let siswaList = [];
        snapshot.forEach(doc => {
             const data = doc.data();
             if (data.nis && data.nama) { // Validasi data
                 siswaList.push(data);
             }
        });

        // Urutkan berdasarkan nama
        siswaList.sort((a, b) => a.nama.localeCompare(b.nama));

        // Tambahkan siswa ke dropdown
        siswaList.forEach(siswa => {
            const option = document.createElement('option');
            option.value = siswa.nis;
            option.textContent = `${siswa.nama} (${siswa.nis})`;
            // Simpan nama di dataset untuk digunakan saat submit form
            option.dataset.nama = siswa.nama;
            siswaSelect.appendChild(option);
        });

        siswaSelect.disabled = false; // Aktifkan dropdown

    } catch (error) {
        console.error("Gagal memuat daftar siswa untuk dropdown:", error);
        siswaSelect.innerHTML = '<option value="">Gagal memuat data siswa</option>';
        showToast("Gagal memuat daftar siswa.", "error");
        // Biarkan disabled jika gagal
    }
}

/**
 * Menangani logika saat formulir input izin/sakit manual disubmit.
 * @param {Event} e - Event submit form.
 * @param {object} user - Data pengguna wali kelas yang sedang login.
 */
async function handleIzinSakitSubmit(e, user) {
    e.preventDefault(); // Mencegah reload halaman

    const siswaSelect = document.getElementById('siswa-select');
    const tanggalInput = document.getElementById('tanggal-input');
    const statusSelect = document.getElementById('status-select');
    const keteranganInput = document.getElementById('keterangan-input');
    const submitButton = e.target.querySelector('button[type="submit"]');

    // Ambil nilai dari form
    const nis = siswaSelect?.value;
    const selectedOption = siswaSelect?.selectedOptions[0];
    const nama = selectedOption?.dataset.nama; // Ambil nama dari dataset
    const tanggal = tanggalInput?.value; // Format YYYY-MM-DD
    const status = statusSelect?.value; // 'Sakit' atau 'Izin'
    const keterangan = keteranganInput?.value.trim();

    // Validasi input
    if (!nis || !nama) {
        showToast("Silakan pilih siswa terlebih dahulu.", "error");
        return;
    }
    if (!tanggal) {
        showToast("Silakan pilih tanggal.", "error");
        return;
    }
    if (!status) {
        showToast("Silakan pilih status (Sakit/Izin).", "error");
        return;
    }
    if (!keterangan) {
        showToast("Keterangan wajib diisi.", "error");
        return;
    }
    if (!user.class) { // Validasi tambahan
         showToast("Data kelas wali kelas tidak ditemukan.", "error");
         return;
    }

    // Update UI tombol
    if(submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = 'Menyimpan...';
    }

    try {
        // Cek apakah sudah ada absensi pada tanggal tersebut untuk siswa ini
        const attendanceRef = db.collection('absensi').doc(tanggal).collection('data').doc(nis);
        const doc = await attendanceRef.get();

        if (doc.exists) {
            // Jika sudah ada, beri peringatan dan jangan timpa (atau beri opsi update)
            showToast(`Siswa ${nama} sudah memiliki catatan absensi (${doc.data().status || '?'}) pada tanggal ${tanggal}. Input manual dibatalkan.`, "warning");
        } else {
            // Jika belum ada, buat record baru
            const attendanceRecord = {
                nis: nis,
                nama: nama,
                kelas: user.class, // Ambil kelas dari data wali kelas
                status: status, // 'Sakit' atau 'Izin'
                waktu: '-', // Tidak ada waktu spesifik untuk Sakit/Izin manual
                timestamp: serverTimestamp(), // Gunakan timestamp server
                metode: `manual_wk_${user.username || 'wali_kelas'}`, // Penanda input manual oleh WK
                keterangan: keterangan // Simpan keterangan
            };

            // Simpan ke Firestore
            await attendanceRef.set(attendanceRecord);
            showToast(`Status ${status} untuk ${nama} pada ${tanggal} berhasil disimpan.`, "success");

            // Reset form setelah berhasil
            e.target.reset();
            // Kembalikan tanggal ke hari ini
            if(tanggalInput) {
                 try { tanggalInput.valueAsDate = new Date(); }
                 catch(e) { tanggalInput.value = getLocalDateString(); }
            }
        }
    } catch (error) {
        console.error("Gagal menyimpan absensi manual:", error);
        showToast("Gagal menyimpan data absensi manual. Cek konsol.", "error");
    } finally {
        // Selalu aktifkan kembali tombol
        if(submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = 'Simpan Absensi';
        }
    }
}


// Asumsi fungsi showToast, getLocalDateString, dan variabel global db & serverTimestamp ada
