/*
 * Nama File: rekap.js
 * Proyek: Redesign Aplikasi Absensi SMK Widya Utama
 * Deskripsi: Logika untuk halaman Laporan Rekap Kehadiran dengan deteksi hari libur nasional otomatis.
 * Versi: 4.1 (Menambahkan Initializer Function)
*/

// Variabel global untuk menyimpan data rekap terakhir
let currentRekapData = null;
let rekapChartInstance = null; // Variabel global untuk instance Chart

// --- FUNGSI INISIALISASI HALAMAN REKAP ---
function initializeRekapPage() {
    // Verifikasi peran (asumsi hanya admin yang bisa akses, sesuaikan jika perlu)
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'admin') { // Sesuaikan peran jika perlu
        showToast("Akses ditolak.", "error");
        // Redirect ke halaman login atau dashboard yang sesuai
        // window.location.href = 'login.html';
        // return; // Hentikan eksekusi jika akses ditolak
    }

    initializeRecapFilters(); // Inisialisasi dropdown filter

    // Tambahkan event listener untuk tombol
    const lihatRekapBtn = document.getElementById('lihat-rekap-btn');
    if (lihatRekapBtn) {
        lihatRekapBtn.addEventListener('click', loadRecap);
    }

    const downloadBtn = document.getElementById('download-excel-btn');
    if (downloadBtn) {
        downloadBtn.addEventListener('click', downloadRekapExcel);
    }
}

// --- DAFTARKAN FUNGSI INISIALISASI KE OBJEK GLOBAL ---
window.pageInitializers = window.pageInitializers || {};
window.pageInitializers.rekap = initializeRekapPage;
// ---------------------------------------------------


// === FUNGSI MANAJEMEN HARI LIBUR NASIONAL ===

/**
 * Mengambil daftar hari libur nasional untuk tahun tertentu,
 * dengan sistem caching di localStorage untuk efisiensi.
 * @param {string|number} year - Tahun yang akan diperiksa.
 * @returns {Promise<string[]>} - Promise yang resolve dengan array tanggal libur (format YYYY-MM-DD).
 */
async function getNationalHolidays(year) {
    const cacheKey = `holidays_${year}`;
    const cachedData = localStorage.getItem(cacheKey);

    // 1. Cek cache
    if (cachedData) {
        try {
            const holidays = JSON.parse(cachedData);
            if (Array.isArray(holidays)) {
                 console.log(`[Cache] Menggunakan data hari libur dari cache untuk tahun ${year}.`);
                 return holidays;
            } else {
                 console.warn("Data cache hari libur tidak valid, mengambil ulang...");
                 localStorage.removeItem(cacheKey); // Hapus cache rusak
            }
        } catch(e) {
             console.error("Gagal parse cache hari libur:", e);
             localStorage.removeItem(cacheKey); // Hapus cache rusak
        }
    }

    // 2. Ambil dari API jika tidak ada di cache atau cache rusak
    console.log(`[API] Mengambil data hari libur dari internet untuk tahun ${year}...`);
    const apiUrl = `https://api-harilibur.vercel.app/api?year=${year}`;

    try {
        const response = await fetch(apiUrl);
        if (!response.ok) {
            throw new Error(`Gagal mengambil data dari API (Status: ${response.status})`);
        }
        const data = await response.json();

        // 3. Proses data dan format ke YYYY-MM-DD
        const holidays = data
            .filter(item => item && item.is_national_holiday && item.holiday_date) // Tambah validasi
            .map(item => item.holiday_date.split('T')[0]); // Ambil tanggal saja

        // 4. Simpan ke cache
        localStorage.setItem(cacheKey, JSON.stringify(holidays));
        console.log(`[Cache] Berhasil menyimpan ${holidays.length} hari libur untuk tahun ${year}.`);

        return holidays;
    } catch (error) {
        console.error("Gagal mengambil data hari libur:", error);
        showToast("Gagal mengambil data hari libur. Cek koneksi internet.", "error");
        return []; // Kembalikan array kosong jika gagal
    }
}

// === FUNGSI UNTUK HALAMAN REKAP ===

function initializeRecapFilters() {
    const periodeFilter = document.getElementById('rekap-periode-filter');
    const bulanContainer = document.getElementById('bulan-filter-container');
    const tahunFilter = document.getElementById('rekap-tahun-filter');
    const bulanFilter = document.getElementById('rekap-bulan-filter');
    const kelasFilter = document.getElementById('rekap-kelas-filter');

    // Pastikan semua elemen filter ada
    if (!periodeFilter || !bulanContainer || !tahunFilter || !bulanFilter || !kelasFilter) {
         console.error("Satu atau lebih elemen filter tidak ditemukan di halaman rekap.");
         return;
    }

    // Populate dropdowns (fungsi dari main.js)
    populateTahunDropdown('rekap-tahun-filter');
    populateBulanDropdown('rekap-bulan-filter');
    populateKelasDropdown('rekap-kelas-filter');

    // Set default values
    const now = new Date();
    tahunFilter.value = now.getFullYear();
    bulanFilter.value = String(now.getMonth() + 1).padStart(2, '0');
    periodeFilter.value = 'bulanan'; // Default ke bulanan
    bulanContainer.style.display = 'block'; // Tampilkan filter bulan

    // Event listener untuk mengubah tampilan filter bulan
    periodeFilter.addEventListener('change', () => {
        bulanContainer.style.display = (periodeFilter.value === 'tahunan') ? 'none' : 'block';
    });
}

async function loadRecap() {
    const periode = document.getElementById('rekap-periode-filter')?.value;
    const tahun = document.getElementById('rekap-tahun-filter')?.value;
    const bulan = document.getElementById('rekap-bulan-filter')?.value;
    const kelasSelect = document.getElementById('rekap-kelas-filter');
    const kelas = kelasSelect?.value;
    const kelasNama = kelasSelect?.options[kelasSelect.selectedIndex]?.text || kelas; // Ambil teks opsi

    const hasilContainer = document.getElementById('hasil-rekap-container');
    const placeholder = document.getElementById('rekap-placeholder');
    const tableBody = document.getElementById('rekap-table-body');
    const downloadBtn = document.getElementById('download-excel-btn');

    // Validasi input
    if (!kelas) {
        showToast("Silakan pilih kelas terlebih dahulu.", "error");
        return;
    }
    if (!tahun || (periode === 'bulanan' && !bulan)) {
        showToast("Silakan pilih periode (tahun dan bulan jika bulanan).", "error");
        return;
    }

    // Reset UI
    if (hasilContainer) hasilContainer.style.display = 'none';
    if (placeholder) placeholder.style.display = 'block'; // Tampilkan placeholder loading
    if (tableBody) tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center;">Memuat data absensi & hari libur...</td></tr>';
    if (downloadBtn) downloadBtn.disabled = true; // Nonaktifkan tombol download saat loading
    currentRekapData = null; // Reset data sebelumnya

    // Tampilkan pesan loading
    showToast("Memuat laporan...", "info");

    try {
        // --- Ambil hari libur ---
        const holidays = await getNationalHolidays(tahun);

        // --- Ambil daftar siswa di kelas terpilih ---
        const siswaSnapshot = await db.collection('siswa').doc(kelas).collection('data').get();
        if (siswaSnapshot.empty) {
            if (tableBody) tableBody.innerHTML = `<tr><td colspan="7" style="text-align:center;">Tidak ada data siswa ditemukan untuk kelas ${kelasNama}.</td></tr>`;
            if (placeholder) placeholder.style.display = 'none'; // Sembunyikan loading
            showToast("Tidak ada siswa di kelas ini.", "warning");
            return;
        }

        let rekapData = {};
        let siswaList = []; // Untuk mengurutkan sesuai NIS nanti
        siswaSnapshot.forEach(doc => {
            const siswa = doc.data();
            // Inisialisasi data rekap untuk setiap siswa
            if (siswa.nis && siswa.nama) {
                 rekapData[siswa.nis] = { nama: siswa.nama, hadir: 0, telat: 0, sakitIzin: 0, alpha: 0, persentase: '0.0' };
                 siswaList.push(siswa.nis); // Simpan NIS untuk sorting
            }
        });
        siswaList.sort(); // Urutkan NIS

        // --- Ambil data absensi ---
        // Query berdasarkan periode
        let query = db.collectionGroup('data').where('kelas', '==', kelas);

        // Filter berdasarkan tahun dan bulan (jika bulanan)
        const startDate = (periode === 'bulanan') ? new Date(tahun, bulan - 1, 1) : new Date(tahun, 0, 1);
        const endDate = (periode === 'bulanan') ? new Date(tahun, bulan, 0, 23, 59, 59) : new Date(tahun, 11, 31, 23, 59, 59);

        // Konversi ke Firestore Timestamp
        const startTimestamp = firebase.firestore.Timestamp.fromDate(startDate);
        const endTimestamp = firebase.firestore.Timestamp.fromDate(endDate);

        query = query.where('timestamp', '>=', startTimestamp).where('timestamp', '<=', endTimestamp);

        const absensiSnapshot = await query.get();

        absensiSnapshot.forEach(doc => {
            const absensi = doc.data();
            // Pastikan data absensi valid dan untuk siswa yang ada di rekapData
            if (absensi.nis && rekapData[absensi.nis] && absensi.status) {
                if (absensi.status === 'Hadir') {
                    rekapData[absensi.nis].hadir++;
                } else if (absensi.status === 'Hadir (Telat)') {
                    rekapData[absensi.nis].hadir++; // Tetap dihitung hadir
                    rekapData[absensi.nis].telat++;
                } else if (absensi.status === 'Sakit' || absensi.status === 'Izin') {
                    rekapData[absensi.nis].sakitIzin++;
                } else if (absensi.status === 'Alpha') {
                    rekapData[absensi.nis].alpha++;
                }
            }
        });

        // --- Hitung persentase ---
        const totalHariSekolah = hitungHariSekolah(tahun, bulan, kelas, periode, holidays);
        console.log(`Total hari sekolah efektif (${periode}) untuk kelas ${kelasNama} tahun ${tahun}${periode === 'bulanan' ? ` bulan ${bulan}`:''}: ${totalHariSekolah}`);

        Object.keys(rekapData).forEach(nis => {
            const data = rekapData[nis];
            if (totalHariSekolah > 0) {
                // Persentase dihitung dari (Total Hadir / Total Hari Sekolah Efektif)
                data.persentase = ((data.hadir / totalHariSekolah) * 100).toFixed(1);
            } else {
                data.persentase = 'N/A'; // Jika tidak ada hari sekolah
            }
        });

        currentRekapData = rekapData; // Simpan data untuk download
        renderRekapTable(rekapData, siswaList); // Kirim list NIS yang sudah diurutkan
        renderRekapChart(rekapData, siswaList); // Kirim list NIS yang sudah diurutkan

        // Tampilkan hasil
        if (placeholder) placeholder.style.display = 'none';
        if (hasilContainer) hasilContainer.style.display = 'block';
        if (downloadBtn) downloadBtn.disabled = false; // Aktifkan tombol download
        showToast("Laporan berhasil dimuat.", "success");

    } catch (error) {
        console.error("Gagal memuat rekap:", error);
        if (tableBody) tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center;">Terjadi kesalahan saat memuat laporan. Cek konsol.</td></tr>';
        if (placeholder) placeholder.style.display = 'none'; // Sembunyikan loading
        showToast("Gagal memuat rekap. Cek konsol.", "error");
    }
}

/**
 * Merender tabel rekapitulasi kehadiran.
 * @param {object} rekapData - Objek data rekap per NIS.
 * @param {string[]} sortedNisList - Array NIS siswa yang sudah diurutkan.
 */
function renderRekapTable(rekapData, sortedNisList) {
    const tableBody = document.getElementById('rekap-table-body');
    if (!tableBody) return;

    tableBody.innerHTML = ''; // Kosongkan tabel

    if (sortedNisList.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center;">Tidak ada data siswa untuk ditampilkan.</td></tr>';
        return;
    }

    sortedNisList.forEach(nis => {
        const data = rekapData[nis];
        if (!data) return; // Lewati jika data tidak ada (seharusnya tidak terjadi)

        // Buat link ke halaman profil siswa
        const namaSiswaHTML = `<a href="profil.html?nis=${nis}" class="nama-link" target="_blank">${data.nama}</a>`; // Tambah target="_blank"

        tableBody.innerHTML += `
            <tr>
                <td>${nis}</td>
                <td>${namaSiswaHTML}</td>
                <td style="text-align:center;">${data.hadir}</td>
                <td style="text-align:center;">${data.telat}</td>
                <td style="text-align:center;">${data.sakitIzin}</td>
                <td style="text-align:center;">${data.alpha}</td>
                <td style="text-align:center;">${data.persentase !== 'N/A' ? data.persentase + '%' : 'N/A'}</td>
            </tr>
        `;
    });
}

/**
 * Menghitung jumlah hari sekolah efektif dalam periode tertentu,
 * tidak termasuk Sabtu/Minggu dan hari libur nasional.
 * @param {string|number} tahun - Tahun.
 * @param {string|number|null} bulan - Bulan (1-12) atau null jika tahunan.
 * @param {string} kelas - Kode kelas (untuk menentukan hari Sabtu).
 * @param {string} periode - 'bulanan' atau 'tahunan'.
 * @param {string[]} holidays - Array tanggal libur nasional (YYYY-MM-DD).
 * @returns {number} - Jumlah hari sekolah efektif.
 */
function hitungHariSekolah(tahun, bulan, kelas, periode, holidays) {
    // Kelas X masuk hari Sabtu, kelas lain tidak
    const isKelasX = kelas.startsWith('X_');
    // Hari kerja: Senin-Jumat (1-5), plus Sabtu (6) jika kelas X
    const workDays = isKelasX ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];
    const holidaysSet = new Set(holidays); // Gunakan Set untuk pencarian O(1)

    let totalEffectiveDays = 0;
    const yearNum = parseInt(tahun);

    // Fungsi helper untuk format tanggal ke YYYY-MM-DD
    const formatDate = (d) => {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    };

    if (periode === 'tahunan') {
        // Loop melalui setiap hari dalam setahun
        for (let m = 0; m < 12; m++) {
            const daysInMonth = new Date(yearNum, m + 1, 0).getDate();
            for (let d = 1; d <= daysInMonth; d++) {
                const currentDate = new Date(yearNum, m, d);
                const dayOfWeek = currentDate.getDay(); // 0 = Minggu, 6 = Sabtu
                const formattedDate = formatDate(currentDate);

                // Cek apakah hari ini adalah hari kerja DAN bukan hari libur
                if (workDays.includes(dayOfWeek) && !holidaysSet.has(formattedDate)) {
                    totalEffectiveDays++;
                }
            }
        }
    } else { // Asumsi 'bulanan'
        if (!bulan) return 0; // Bulan harus ada
        const monthNum = parseInt(bulan) - 1; // Konversi ke index bulan (0-11)
        const daysInMonth = new Date(yearNum, monthNum + 1, 0).getDate();

        // Loop melalui setiap hari dalam bulan
        for (let d = 1; d <= daysInMonth; d++) {
            const currentDate = new Date(yearNum, monthNum, d);
            const dayOfWeek = currentDate.getDay();
            const formattedDate = formatDate(currentDate);

            // Cek apakah hari ini adalah hari kerja DAN bukan hari libur
            if (workDays.includes(dayOfWeek) && !holidaysSet.has(formattedDate)) {
                totalEffectiveDays++;
            }
        }
    }
    return totalEffectiveDays;
}

/**
 * Merender grafik persentase kehadiran menggunakan Chart.js.
 * @param {object} rekapData - Objek data rekap per NIS.
 * @param {string[]} sortedNisList - Array NIS siswa yang sudah diurutkan.
 */
function renderRekapChart(rekapData, sortedNisList) {
    const ctx = document.getElementById('rekapChart')?.getContext('2d');
    if (!ctx) {
        console.error("Canvas element 'rekapChart' tidak ditemukan.");
        return;
    }

    // Hancurkan chart sebelumnya jika ada
    if (rekapChartInstance) {
        rekapChartInstance.destroy();
    }

    // Siapkan data untuk chart
    const labels = sortedNisList.map(nis => rekapData[nis]?.nama || nis); // Gunakan NIS jika nama tidak ada
    const dataPoints = sortedNisList.map(nis => parseFloat(rekapData[nis]?.persentase) || 0); // Ambil persentase, default 0 jika N/A

    rekapChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Persentase Kehadiran (%)',
                data: dataPoints,
                backgroundColor: 'rgba(106, 90, 224, 0.7)', // Warna ungu
                borderColor: 'rgba(106, 90, 224, 1)',
                borderWidth: 1,
                borderRadius: 5, // Sudut bar sedikit melengkung
                barPercentage: 0.7, // Lebar bar
                categoryPercentage: 0.8
            }]
        },
        options: {
            scales: {
                y: {
                    beginAtZero: true,
                    max: 100, // Skala Y dari 0 hingga 100
                    ticks: {
                        callback: function(value) { return value + "%" } // Tambah % di label Y
                    }
                },
                x: {
                     ticks: {
                         autoSkip: false, // Jangan skip label nama
                         maxRotation: 70, // Rotasi label jika terlalu panjang
                         minRotation: 45
                     }
                }
            },
            responsive: true,
            maintainAspectRatio: false, // Penting agar chart bisa diatur tingginya
            plugins: {
                legend: {
                    display: false // Sembunyikan legenda dataset
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            let label = context.dataset.label || '';
                            if (label) {
                                label += ': ';
                            }
                            if (context.parsed.y !== null) {
                                label += context.parsed.y + '%'; // Format tooltip
                            }
                            return label;
                        }
                    }
                }
            }
        }
    });
}

/**
 * Mengunduh data rekapitulasi ke dalam file Excel.
 */
function downloadRekapExcel() {
    if (!currentRekapData) {
        showToast("Tidak ada data rekap untuk diunduh. Tampilkan laporan terlebih dahulu.", "error");
        return;
    }

    const kelasSelect = document.getElementById('rekap-kelas-filter');
    const periode = document.getElementById('rekap-periode-filter')?.value;
    const bulanSelect = document.getElementById('rekap-bulan-filter');
    const tahun = document.getElementById('rekap-tahun-filter')?.value;

    // Ambil nama dari elemen UI
    const kelasNama = kelasSelect?.options[kelasSelect.selectedIndex]?.text || 'Kelas Tidak Diketahui';
    const bulanNama = bulanSelect?.options[bulanSelect.selectedIndex]?.text || '';

    // Buat header dinamis
    const headerTitle = `REKAPITULASI KEHADIRAN SISWA - ${kelasNama}`;
    const headerPeriode = `Periode: ${periode === 'bulanan' ? `${bulanNama} ${tahun}` : `Tahun ${tahun}`}`;
    const headerCols = ["NIS", "Nama Siswa", "Hadir", "Telat", "Sakit/Izin", "Alpha", "Kehadiran (%)"];

    // Siapkan data array untuk SheetJS
    const dataForSheet = [
        [headerTitle], // Baris 1: Judul
        [headerPeriode], // Baris 2: Periode
        [], // Baris 3: Kosong
        headerCols // Baris 4: Nama kolom
    ];

    // Ambil data dari currentRekapData dan urutkan berdasarkan NIS
    Object.keys(currentRekapData)
        .sort()
        .forEach(nis => {
            const d = currentRekapData[nis];
            dataForSheet.push([
                nis,
                d.nama,
                d.hadir,
                d.telat,
                d.sakitIzin,
                d.alpha,
                d.persentase !== 'N/A' ? `${d.persentase}%` : 'N/A' // Format persentase
            ]);
        });

    // Buat worksheet
    const worksheet = XLSX.utils.aoa_to_sheet(dataForSheet);

    // Pengaturan tambahan (optional): merge cell untuk judul, format, lebar kolom
    worksheet['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: headerCols.length - 1 } }, // Merge judul
        { s: { r: 1, c: 0 }, e: { r: 1, c: headerCols.length - 1 } }  // Merge periode
    ];
    // Atur lebar kolom (perkiraan)
    worksheet['!cols'] = [
        { wch: 15 }, // NIS
        { wch: 35 }, // Nama
        { wch: 10 }, // Hadir
        { wch: 10 }, // Telat
        { wch: 12 }, // Sakit/Izin
        { wch: 10 }, // Alpha
        { wch: 15 }  // Kehadiran (%)
    ];
     // Styling sederhana (misal: bold header) - perlu eksplorasi lebih lanjut jika butuh style kompleks
    for (let C = 0; C < headerCols.length; ++C) {
        const cellAddress = XLSX.utils.encode_cell({ r: 3, c: C }); // Baris ke-4 (index 3) adalah header kolom
        if (worksheet[cellAddress]) {
            worksheet[cellAddress].s = { font: { bold: true }, alignment: { horizontal: "center" } };
        }
    }
     worksheet[XLSX.utils.encode_cell({r:0, c:0})].s = { font: { bold: true, sz: 14 }, alignment: { horizontal: "center" } }; // Style Judul
     worksheet[XLSX.utils.encode_cell({r:1, c:0})].s = { alignment: { horizontal: "center" } }; // Style Periode


    // Buat workbook dan tambahkan worksheet
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, kelasNama.replace(/ /g, '_')); // Nama sheet

    // Buat nama file dinamis
    const fileName = `Rekap_Absensi_${kelasNama.replace(/ /g, '_')}_${periode === 'bulanan' ? bulanNama.substring(0,3) : ''}_${tahun}.xlsx`;

    // Unduh file
    try {
        XLSX.writeFile(workbook, fileName);
        showToast("File Excel berhasil diunduh.", "success");
    } catch (error) {
         console.error("Gagal mengunduh Excel:", error);
         showToast("Gagal mengunduh file Excel.", "error");
    }
}
