/*
 * Nama File: statistik.js
 * Proyek: Redesign Aplikasi Absensi SMK Widya Utama
 * Deskripsi: Logika untuk halaman Statistik Absensi Bulanan.
 * Versi: 2.2 (Menambahkan Initializer Function)
*/

// --- FUNGSI INISIALISASI HALAMAN STATISTIK ---
function initializeStatistikPage() {
     // Verifikasi peran (asumsi hanya admin yang bisa akses, sesuaikan jika perlu)
     const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
     // Izinkan admin atau peran lain yang relevan
     const allowedRoles = ['admin'];
     if (!user || !allowedRoles.includes(user.role)) {
         showToast('Akses ditolak.', 'error');
         setTimeout(() => { window.location.href = 'login.html'; }, 1500);
         return; // Hentikan eksekusi
     }

    initializeStatsFilters(); // Inisialisasi dropdown filter

    // Tambahkan event listener ke tombol 'Tampilkan Statistik'
    const lihatStatistikBtn = document.getElementById('lihat-statistik-btn');
    if (lihatStatistikBtn) {
        lihatStatistikBtn.addEventListener('click', loadMonthlyStats);
    } else {
        console.error("Tombol 'lihat-statistik-btn' tidak ditemukan.");
    }

    // Mungkin panggil loadMonthlyStats() sekali saat load dengan filter default?
    // loadMonthlyStats(); // Uncomment jika ingin data tampil saat halaman dibuka
}

// --- DAFTARKAN FUNGSI INISIALISASI KE OBJEK GLOBAL ---
window.pageInitializers = window.pageInitializers || {};
window.pageInitializers.statistik = initializeStatistikPage;
// ---------------------------------------------------


/**
 * Menginisialisasi dropdown filter (tahun, bulan, kelas) pada halaman statistik.
 */
function initializeStatsFilters() {
    const tahunSelect = document.getElementById('stats-tahun-filter');
    const bulanSelect = document.getElementById('stats-bulan-filter');
    const kelasSelect = document.getElementById('stats-kelas-filter');

    // Pastikan elemen select ada
    if (!tahunSelect || !bulanSelect || !kelasSelect) {
         console.error("Satu atau lebih elemen dropdown filter statistik tidak ditemukan.");
         return;
    }

    // Populate dropdowns (menggunakan fungsi global dari main.js)
    populateTahunDropdown('stats-tahun-filter');
    populateBulanDropdown('stats-bulan-filter');
    populateKelasDropdown('stats-kelas-filter');

    // Set nilai default ke bulan dan tahun saat ini
    const now = new Date();
    tahunSelect.value = now.getFullYear();
    bulanSelect.value = String(now.getMonth() + 1).padStart(2, '0');
    // Untuk kelas, mungkin tidak perlu default, biarkan user memilih
}

/**
 * Memuat data absensi bulanan berdasarkan filter yang dipilih,
 * lalu menghitung dan merender statistik (tercepat & terlambat).
 */
async function loadMonthlyStats() {
    const tahun = document.getElementById('stats-tahun-filter')?.value;
    const bulan = document.getElementById('stats-bulan-filter')?.value;
    const kelasSelect = document.getElementById('stats-kelas-filter');
    const kelas = kelasSelect?.value;
    const kelasNama = kelasSelect?.options[kelasSelect.selectedIndex]?.text || kelas; // Ambil nama kelas dari opsi

    const hasilContainer = document.getElementById('hasil-statistik-container');
    const fastestList = document.getElementById('fastest-list');
    const mostLateList = document.getElementById('most-late-list');
    const fastestSubtitle = document.getElementById('fastest-list-subtitle');
    const mostLateSubtitle = document.getElementById('most-late-subtitle');

    // Validasi input filter
    if (!kelas) {
        showToast("Silakan pilih kelas terlebih dahulu.", "error");
        return;
    }
    if (!tahun || !bulan) {
         showToast("Silakan pilih tahun dan bulan.", "error");
         return;
    }

    // Update UI - proses loading
    showToast("Memuat data statistik...", "info");
    if (hasilContainer) hasilContainer.style.display = 'none'; // Sembunyikan hasil lama
    // Tampilkan pesan loading di list
    if (fastestList) fastestList.innerHTML = `<li style="text-align: center; color: var(--text-light); padding: 1rem;">Memuat data...</li>`;
    if (mostLateList) mostLateList.innerHTML = `<li style="text-align: center; color: var(--text-light); padding: 1rem;">Memuat data...</li>`;

    try {
        // Query data absensi berdasarkan kelas, tahun, dan bulan
        const startDate = new Date(tahun, bulan - 1, 1);
        const endDate = new Date(tahun, bulan, 0, 23, 59, 59);
        const startTimestamp = firebase.firestore.Timestamp.fromDate(startDate);
        const endTimestamp = firebase.firestore.Timestamp.fromDate(endDate);

        const absensiSnapshot = await db.collectionGroup('data')
            .where('kelas', '==', kelas)
            .where('timestamp', '>=', startTimestamp)
            .where('timestamp', '<=', endTimestamp)
            .get();

        const monthlyData = [];
        absensiSnapshot.forEach(doc => {
            const data = doc.data();
            // Validasi tambahan sebelum dimasukkan ke array
            if (data.timestamp && data.timestamp.toDate && data.nis && data.nama && data.status && data.waktu) {
                 monthlyData.push(data);
            } else {
                 console.warn(`Data absensi tidak lengkap dilewati: ${doc.id}`);
            }
        });

        // Update subtitle dengan kelas yang dipilih
        if (fastestSubtitle) fastestSubtitle.textContent = `Kelas: ${kelasNama}`;
        if (mostLateSubtitle) mostLateSubtitle.textContent = `Kelas: ${kelasNama}`;

        // Jika tidak ada data absensi
        if (monthlyData.length === 0) {
            showToast("Tidak ada data absensi ditemukan untuk periode dan kelas ini.", "warning");
            if (fastestList) fastestList.innerHTML = `<li style="text-align: center; color: var(--text-light); padding: 1rem;">Tidak ada data.</li>`;
            if (mostLateList) mostLateList.innerHTML = `<li style="text-align: center; color: var(--text-light); padding: 1rem;">Tidak ada data.</li>`;
            if (hasilContainer) hasilContainer.style.display = 'block'; // Tampilkan container kosong
            return;
        }

        // Hitung dan render statistik
        renderFastestMonthly(monthlyData, fastestList);
        renderMostLateMonthly(monthlyData, mostLateList);

        if (hasilContainer) hasilContainer.style.display = 'block'; // Tampilkan hasil
        showToast("Statistik berhasil dimuat.", "success");

    } catch (error) {
        console.error("Gagal memuat statistik bulanan:", error);
        showToast("Gagal memuat data statistik. Cek konsol.", "error");
        // Tampilkan pesan error di list
        if (fastestList) fastestList.innerHTML = `<li style="text-align: center; color: var(--error-color); padding: 1rem;">Gagal memuat data.</li>`;
        if (mostLateList) mostLateList.innerHTML = `<li style="text-align: center; color: var(--error-color); padding: 1rem;">Gagal memuat data.</li>`;
         if (hasilContainer) hasilContainer.style.display = 'block'; // Tampilkan container error
    }
}

/**
 * Merender peringkat siswa tercepat berdasarkan rekor waktu terbaik masing-masing siswa dalam sebulan.
 * @param {Array<object>} data - Array data absensi bulanan.
 * @param {HTMLElement} listElement - Elemen <ul> untuk menampilkan daftar.
 */
function renderFastestMonthly(data, listElement) {
    if (!listElement) return;

    // 1. Temukan waktu tercepat untuk SETIAP siswa
    const fastestByStudent = data
        // Filter hanya yang status 'Hadir' atau 'Hadir (Telat)' dan punya waktu valid ('HH:MM')
        .filter(att => att.status.includes('Hadir') && att.waktu && att.waktu !== '-' && att.waktu.includes(':'))
        .reduce((acc, curr) => {
            const nis = curr.nis;
            const currentTime = curr.waktu; // Format 'HH:MM'
            const currentDate = curr.timestamp.toDate().getDate(); // Tanggal (1-31)

            // Jika siswa belum ada, atau waktu saat ini lebih cepat dari waktu tersimpan
            // Bandingkan string 'HH:MM' secara leksikografis (sudah benar untuk format ini)
            if (!acc[nis] || currentTime < acc[nis].waktu) {
                acc[nis] = {
                    nama: curr.nama,
                    waktu: currentTime,
                    tanggal: currentDate // Simpan tanggal rekor tercepatnya
                };
            }
            return acc;
        }, {});

    // 2. Ubah objek menjadi array dan urutkan berdasarkan waktu
    const sortedStudents = Object.values(fastestByStudent)
        .sort((a, b) => a.waktu.localeCompare(b.waktu)); // Urutkan string 'HH:MM'

    // 3. Ambil 5 siswa teratas
    const topFive = sortedStudents.slice(0, 5);
    const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣']; // Emoji untuk peringkat

    listElement.innerHTML = ''; // Kosongkan daftar

    if (topFive.length === 0) {
        listElement.innerHTML = `<li style="color: var(--text-light); padding: 1rem; text-align:center;">Tidak ada data kehadiran valid untuk peringkat tercepat.</li>`;
        return;
    }

    // Tampilkan 5 siswa teratas
    topFive.forEach((siswa, index) => {
        const li = document.createElement('li');
        li.className = `leaderboard-item rank-${index + 1}`; // Kelas CSS untuk styling
        li.innerHTML = `
            <div class="leaderboard-rank medal">${medals[index] || '🔹'}</div>
            <div class="leaderboard-info">
                <div class="name">${siswa.nama || 'Nama ?'}</div>
                <div class="detail">Rekor tercepat tgl ${siswa.tanggal}</div>
            </div>
            <div class="leaderboard-time">${siswa.waktu}</div>
        `;
        listElement.appendChild(li);
    });
}


/**
 * Merender daftar siswa yang paling sering terlambat dalam sebulan.
 * @param {Array<object>} data - Array data absensi bulanan.
 * @param {HTMLElement} listElement - Elemen <ul> untuk menampilkan daftar.
 */
function renderMostLateMonthly(data, listElement) {
    if (!listElement) return;

    // 1. Hitung jumlah keterlambatan per siswa
    const lateCountsByNis = data
        .filter(att => att.status === 'Hadir (Telat)') // Filter hanya yang telat
        .reduce((acc, curr) => {
            if (!acc[curr.nis]) {
                // Inisialisasi jika siswa belum ada di accumulator
                acc[curr.nis] = { nama: curr.nama, count: 0 };
            }
            acc[curr.nis].count += 1; // Tambah jumlah keterlambatan
            return acc;
        }, {});

    // 2. Ubah objek menjadi array dan urutkan berdasarkan jumlah keterlambatan (terbanyak dulu)
    const sortedLate = Object.values(lateCountsByNis)
        .sort((a, b) => b.count - a.count); // Urutkan descending

    // 3. Ambil 5 siswa teratas
    const topFive = sortedLate.slice(0, 5);

    listElement.innerHTML = ''; // Kosongkan daftar

    if (topFive.length === 0) {
        listElement.innerHTML = `<li style="color: var(--text-light); padding: 1rem; text-align:center;">Tidak ada siswa yang terlambat pada periode ini.</li>`;
        return;
    }

    // Tampilkan 5 siswa teratas
    topFive.forEach((siswa) => {
        const li = document.createElement('li');
        li.className = 'stats-item'; // Kelas CSS untuk styling
        li.innerHTML = `
             <svg class="stats-icon" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
            <div class="leaderboard-info">
                <div class="name">${siswa.nama || 'Nama ?'}</div>
            </div>
            <div class="leaderboard-time">${siswa.count} kali</div>
        `;
        listElement.appendChild(li);
    });
}
