/*
 * Nama File: osis.js
 * Deskripsi: Logika untuk Dasbor OSIS, termasuk jadwal, laporan insiden, dan absen darurat.
 * Versi: 3.2 (Menambahkan Initializer Function)
*/

// Variabel global untuk menyimpan data semua siswa untuk pencarian
let allStudentsCache = [];

// --- FUNGSI INISIALISASI HALAMAN OSIS ---
function initializeOsisPage() {
    // Verifikasi peran
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'osis') {
        window.location.href = 'login.html';
        return;
    }

    // Memuat data dasbor
    loadOsisDashboard();
    displaySchedule();
    loadAllStudentsForSearch(); // Muat data siswa untuk fitur pencarian

    // === Event Listeners ===

    // 1. Lapor Insiden
    const laporInsidenBtn = document.getElementById('lapor-insiden-btn');
    const insidenModal = document.getElementById('insiden-modal');
    const insidenForm = document.getElementById('insiden-form');
    const batalInsidenBtn = document.getElementById('batal-insiden-btn');

    if (laporInsidenBtn) laporInsidenBtn.addEventListener('click', () => insidenModal.classList.add('show'));
    if (batalInsidenBtn) batalInsidenBtn.addEventListener('click', () => insidenModal.classList.remove('show'));
    if (insidenForm) insidenForm.addEventListener('submit', (e) => handleIncidentReport(e, user.name || user.username)); // Gunakan nama jika ada

    // 2. Pencarian Siswa & Absen Darurat
    const searchInput = document.getElementById('search-siswa-input');
    if (searchInput) searchInput.addEventListener('keyup', handleSearch);

    const searchResults = document.getElementById('search-results');
    if (searchResults) searchResults.addEventListener('click', handleEmergencyAttendance);

    // Logika Inisialisasi Scanner sudah dihapus sebelumnya
}

// --- DAFTARKAN FUNGSI INISIALISASI KE OBJEK GLOBAL ---
// Pastikan objek window.pageInitializers sudah ada (dibuat di main.js)
window.pageInitializers = window.pageInitializers || {};
window.pageInitializers.osis = initializeOsisPage;
// ---------------------------------------------------

// Fungsi Jadwal Piket (Tidak Berubah)
const JADWAL_PIKET = {
    minggu_1: { 1: ["Khumaira", "Khatar", "Alif"], 2: ["Kamel", "Andika", "Nisa"], 3: ["Rais", "Meysa"], 4: ["Fajar", "Asty C"], 5: ["Irma"], 6: ["Pramuka"] },
    minggu_2: { 1: ["Audita", "Adi"], 2: ["Sandi", "Nurfitri", "Tiwi"], 3: ["Eki", "Asty N"], 4: ["Fadelya", "Irfan"], 5: ["Irma"], 6: ["Pramuka"] }
};
function displaySchedule() {
    const today = new Date();
    const dayOfWeek = today.getDay(); // 0 = Minggu, 1 = Senin, ...
    const scheduleInfoEl = document.getElementById('schedule-info');
    const scheduleListEl = document.getElementById('schedule-list');
    const scheduleDayEl = document.getElementById('schedule-day');

    // Asumsi libur Sabtu & Minggu
    if (dayOfWeek === 0 || dayOfWeek === 6) {
        if(scheduleInfoEl) scheduleInfoEl.textContent = "Tidak ada jadwal piket hari ini.";
        if(scheduleListEl) scheduleListEl.innerHTML = '<li>Libur</li>';
        if(scheduleDayEl) scheduleDayEl.textContent = "Jadwal Piket";
        return;
    }
    const weekOfMonth = Math.ceil(today.getDate() / 7);
    // Tentukan minggu ganjil atau genap (minggu_1 atau minggu_2)
    const jadwalMingguIni = (weekOfMonth % 2 !== 0) ? JADWAL_PIKET.minggu_1 : JADWAL_PIKET.minggu_2;
    const petugasHariIni = jadwalMingguIni[dayOfWeek] || []; // Ambil jadwal untuk hari ini
    const dayNames = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

    if(scheduleDayEl) scheduleDayEl.textContent = `Petugas Hari ${dayNames[dayOfWeek]}`;
    if(scheduleInfoEl) scheduleInfoEl.textContent = `Jadwal untuk minggu ke-${weekOfMonth}`;

    if(scheduleListEl) {
        scheduleListEl.innerHTML = ''; // Kosongkan daftar
        if (petugasHariIni.length > 0) {
            petugasHariIni.forEach(nama => {
                const li = document.createElement('li');
                li.textContent = nama;
                scheduleListEl.appendChild(li);
            });
        } else {
            scheduleListEl.innerHTML = '<li>Tidak ada data jadwal</li>';
        }
    }
}


/**
 * Mengirim laporan insiden ke Firestore.
 * @param {Event} e - Event submit form.
 * @param {string} username - Nama atau username OSIS yang melapor.
 */
async function handleIncidentReport(e, username) {
    e.preventDefault();
    const deskripsiInput = document.getElementById('insiden-deskripsi');
    const deskripsi = deskripsiInput.value.trim();
    const insidenModal = document.getElementById('insiden-modal');

    if (!deskripsi) {
        showToast("Deskripsi insiden tidak boleh kosong.", "error");
        return;
    }

    const report = {
        deskripsi: deskripsi,
        pelapor: username || 'OSIS User', // Fallback
        tanggal: getLocalDateString(), // Fungsi dari main.js
        waktu: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        timestamp: serverTimestamp() // Variabel global dari firebase.js
    };

    try {
        await db.collection('insiden').add(report);
        showToast("Laporan insiden berhasil dikirim.", "success");
        e.target.reset(); // Reset form
        if(insidenModal) insidenModal.classList.remove('show'); // Tutup modal
    } catch (error) {
        console.error("Gagal mengirim laporan insiden:", error);
        showToast("Gagal mengirim laporan. Cek konsol.", "error");
    }
}


/**
 * Memuat semua data siswa dari semua kelas aktif ke dalam cache (sessionStorage).
 */
async function loadAllStudentsForSearch() {
    // Cek cache dulu
    const cachedSiswa = sessionStorage.getItem('allStudentsCache');
    if (cachedSiswa) {
        try {
            allStudentsCache = JSON.parse(cachedSiswa);
            if (Array.isArray(allStudentsCache)) {
                 console.log("Memuat data siswa dari cache sessionStorage untuk pencarian.");
                 return; // Gunakan data cache jika valid
            }
            else allStudentsCache = []; // Reset jika format cache salah
        } catch (e) {
             console.error("Gagal parse cache siswa:", e);
             allStudentsCache = []; // Reset jika parse gagal
        }
    }

    console.log("Mengambil data semua siswa dari Firestore untuk pencarian...");
    showToast("Memuat daftar siswa...", "info"); // Beri feedback ke user
    try {
        const activeKelasList = window.KELAS_LIST || []; // Ambil kelas aktif dari main.js
        if(activeKelasList.length === 0) {
             console.warn("Daftar kelas aktif kosong. Menggunakan MASTER_KELAS_LIST sebagai fallback.");
             // Fallback ke master list jika kelas aktif kosong (misal saat load pertama kali)
             activeKelasList.push(...(window.MASTER_KELAS_LIST || []));
             if (activeKelasList.length === 0) {
                 throw new Error("Tidak ada daftar kelas ditemukan.");
             }
        }

        let students = [];
        // Gunakan Promise.all untuk mengambil data paralel (lebih cepat)
        const fetchPromises = activeKelasList.map(kelas =>
            db.collection('siswa').doc(kelas).collection('data').get()
        );
        const snapshots = await Promise.all(fetchPromises);

        snapshots.forEach(snapshot => {
            snapshot.forEach(doc => {
                const data = doc.data();
                // Hanya tambahkan data yang valid
                if (data.nama && data.nis && data.kelas) {
                    students.push({
                        nis: data.nis,
                        nama: data.nama,
                        kelas: data.kelas
                    });
                } else {
                    console.warn(`Data siswa tidak lengkap dilewati: ${doc.id} (kelas ${data.kelas || 'tidak diketahui'})`);
                }
            });
        });

        allStudentsCache = students;
        // Simpan ke session storage
        try {
            sessionStorage.setItem('allStudentsCache', JSON.stringify(allStudentsCache));
        } catch (e) {
            console.error("Gagal menyimpan cache siswa ke sessionStorage:", e);
        }
        console.log(`Berhasil memuat ${allStudentsCache.length} data siswa untuk pencarian.`);
    } catch (error) {
        console.error("Gagal memuat data siswa untuk pencarian:", error);
        showToast("Gagal memuat daftar siswa untuk pencarian.", "error");
    }
}


/**
 * Menangani input pada kolom pencarian dan menampilkan hasilnya.
 */
function handleSearch(e) {
    const searchTerm = e.target.value.toLowerCase().trim();
    const resultsContainer = document.getElementById('search-results');

    if (!resultsContainer) return;

    if (searchTerm.length < 3) {
        resultsContainer.innerHTML = '<p style="text-align:center; color: var(--text-light);">Ketik minimal 3 huruf nama atau NIS...</p>';
        return;
    }

    // Filter dari cache
    const filteredStudents = allStudentsCache.filter(siswa =>
        (siswa.nama && siswa.nama.toLowerCase().includes(searchTerm)) ||
        (siswa.nis && siswa.nis.includes(searchTerm))
    );

    if (filteredStudents.length === 0) {
        resultsContainer.innerHTML = '<p style="text-align:center; color: var(--text-light);">Siswa tidak ditemukan.</p>';
        return;
    }

    resultsContainer.innerHTML = ''; // Kosongkan hasil sebelumnya
    // Batasi jumlah hasil (misal, 10)
    filteredStudents.slice(0, 10).forEach(siswa => {
        const item = document.createElement('div');
        item.className = 'search-result-item';
        item.innerHTML = `
            <div>
                <p class="nama">${siswa.nama}</p>
                <p class="kelas">${siswa.nis} - ${siswa.kelas.replace(/_/g, ' ')}</p>
            </div>
            <button class="btn btn-secondary btn-sm btn-absen-darurat"
                    data-nis="${siswa.nis}"
                    data-nama="${siswa.nama}"
                    data-kelas="${siswa.kelas}">
                Absenkan
            </button>
        `;
        resultsContainer.appendChild(item);
    });
}


/**
 * Menangani klik pada tombol "Absenkan" di hasil pencarian.
 */
async function handleEmergencyAttendance(e) {
    // Pastikan yang diklik adalah tombol absen darurat
    if (!e.target.classList.contains('btn-absen-darurat')) return;

    const button = e.target;
    const { nis, nama, kelas } = button.dataset;

    if (!nis || !nama || !kelas) {
        showToast("Data siswa tidak lengkap pada tombol.", "error");
        return;
    }

    if (!confirm(`Anda yakin ingin mengabsenkan ${nama} (${nis}) secara manual (darurat)?`)) return;

    const today = getLocalDateString();
    const attendanceRef = db.collection('absensi').doc(today).collection('data').doc(nis);
    const searchInput = document.getElementById('search-siswa-input');
    const searchResults = document.getElementById('search-results');

    button.disabled = true; // Nonaktifkan tombol
    button.textContent = 'Memproses...';

    try {
        const attDoc = await attendanceRef.get();
        if (attDoc.exists) {
            showToast(`${nama} sudah tercatat absen hari ini (${attDoc.data().status || 'status tidak diketahui'}).`, 'warning');
            // Reset tombol setelah pesan warning
            button.disabled = false;
            button.textContent = 'Absenkan';
            return;
        }

        // Tentukan status hadir/telat
        const now = new Date();
        const lateThreshold = new Date();
        lateThreshold.setHours(6, 30, 0, 0); // Batas telat
        const status = now > lateThreshold ? 'Hadir (Telat)' : 'Hadir';

        const attendanceRecord = {
            nis,
            nama,
            kelas,
            status,
            waktu: now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            timestamp: serverTimestamp(),
            metode: 'manual_osis' // Metode khusus
        };

        // Simpan data absensi
        await attendanceRef.set(attendanceRecord);

        // Tampilkan popup sukses
        showSuccessPopup("Absen Darurat Berhasil", `${nama} (${status}) telah berhasil diabsenkan.`);

        // Reset tampilan pencarian
        if(searchInput) searchInput.value = '';
        if(searchResults) searchResults.innerHTML = '<p style="text-align:center; color: var(--text-light);">Hasil pencarian akan muncul di sini.</p>';

    } catch (error) {
        console.error("Gagal melakukan absen darurat:", error);
        showToast("Gagal menyimpan absensi darurat. Cek konsol.", "error");
        button.disabled = false; // Aktifkan kembali jika gagal
        button.textContent = 'Absenkan';
    }
}


/**
 * Memuat data ringkasan kehadiran (Total Hadir & Total Telat) untuk hari ini.
 */
function loadOsisDashboard() {
    const today = getLocalDateString();
    const totalHadirEl = document.getElementById('total-hadir');
    const totalTelatEl = document.getElementById('total-telat');

    // Listener real-time untuk data absensi hari ini
    db.collection('absensi').doc(today).collection('data')
      .onSnapshot(snapshot => {
        let hadirCount = 0;
        let telatCount = 0;
        snapshot.forEach(doc => {
            const data = doc.data();
            // Hanya hitung yang statusnya mengandung 'Hadir'
            if (data.status && data.status.includes('Hadir')) {
                hadirCount++;
                if (data.status === 'Hadir (Telat)') {
                    telatCount++;
                }
            }
        });
        // Update UI
        if(totalHadirEl) totalHadirEl.textContent = hadirCount;
        if(totalTelatEl) totalTelatEl.textContent = telatCount;
    }, error => {
         console.error("Gagal memuat ringkasan kehadiran OSIS:", error);
         if(totalHadirEl) totalHadirEl.textContent = 'Err'; // Tanda Error
         if(totalTelatEl) totalTelatEl.textContent = 'Err'; // Tanda Error
         showToast("Gagal memuat ringkasan kehadiran.", "error");
    });
}

