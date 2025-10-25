/**
 * File: profil.js
 * Deskripsi: Logika untuk halaman detail profil absensi siswa, termasuk fitur reset perangkat.
 * Versi: 2.2 (Mencoba inferensi tanggal jika timestamp invalid, warning dihilangkan)
 */

// Variabel global
let currentNis = null;
let currentUid = null; // Menyimpan UID siswa
let studentData = null;
let attendanceData = {};
let currentDisplayDate = new Date();

// --- DAFTARKAN FUNGSI INISIALISASI ---
window.pageInitializers.profil = initializeProfilPage;

function initializeProfilPage() {
    const urlParams = new URLSearchParams(window.location.search);
    currentNis = urlParams.get('nis');

    if (!currentNis) {
        document.body.innerHTML = "<h1>NIS Siswa tidak ditemukan di URL.</h1>";
        return;
    }

    loadAllData();

    document.getElementById('prev-month-btn')?.addEventListener('click', () => changeMonth(-1));
    document.getElementById('next-month-btn')?.addEventListener('click', () => changeMonth(1));
}


async function loadAllData() {
    try {
        // Cari UID siswa berdasarkan NIS
        const userSnapshot = await db.collection('users').where('nis', '==', currentNis).limit(1).get();
        if (userSnapshot.empty) {
            throw new Error("Tidak dapat menemukan data pengguna (akun) untuk NIS ini.");
        }

        currentUid = userSnapshot.docs[0].id; // Dapatkan UID
        studentData = userSnapshot.docs[0].data(); // Dapatkan data pengguna (termasuk deviceId)

        displayStudentInfo();
        checkAdminAndShowResetButton(); // Tampilkan tombol reset jika admin

        attendanceData = {}; // Reset data absensi sebelum memuat ulang
        const attendanceSnapshot = await db.collectionGroup('data').where('nis', '==', currentNis).get();
        attendanceSnapshot.forEach(doc => {
            const data = doc.data();
            let dateKey = null;

            // --- PERBAIKAN DIMULAI DI SINI ---
            // 1. Coba gunakan timestamp jika valid
            if (data.timestamp && typeof data.timestamp.toDate === 'function') {
                try {
                    const dateObj = data.timestamp.toDate();
                    dateKey = formatDateToYYYYMMDD(dateObj);
                } catch (e) {
                    // Tangani jika toDate() gagal (meskipun jarang terjadi jika typeof check lolos)
                    console.error(`Error converting timestamp for doc ${doc.id}:`, e);
                    dateKey = null; // Pastikan dateKey null jika konversi gagal
                }
            }

            // 2. Jika timestamp tidak valid/tidak ada, coba inferensi dari ID dokumen
            if (!dateKey) {
                // Asumsi format ID: YYYY-MM-DD_... atau hanya YYYY-MM-DD
                const docIdParts = doc.id.split('_');
                const potentialDate = docIdParts[0]; // Ambil bagian pertama
                // Validasi sederhana format YYYY-MM-DD
                if (potentialDate && /^\d{4}-\d{2}-\d{2}$/.test(potentialDate)) {
                    // Coba buat objek Date untuk memastikan tanggal valid
                    const dateParts = potentialDate.split('-').map(Number);
                    const inferredDate = new Date(dateParts[0], dateParts[1] - 1, dateParts[2]);
                    // Cek apakah tanggal valid (misal, tidak membuat tanggal 31 Feb)
                    if (inferredDate && inferredDate.getFullYear() === dateParts[0] && (inferredDate.getMonth() + 1) === dateParts[1] && inferredDate.getDate() === dateParts[2]) {
                         dateKey = potentialDate; // Gunakan tanggal dari ID
                         // Optional: Log bahwa kita menggunakan inferensi
                         // console.log(`Used inferred date ${dateKey} for doc ${doc.id}`);
                    }
                }
            }
            // --- AKHIR PERBAIKAN ---

            // 3. Jika dateKey berhasil didapatkan (dari timestamp atau inferensi), simpan datanya
            if (dateKey && data.status) { // Pastikan status juga ada
                 attendanceData[dateKey] = data.status;
            } else {
                 // Jika tidak ada timestamp valid dan tidak bisa inferensi, data dilewati secara diam-diam.
                 // Peringatan sebelumnya sudah dihapus.
            }
        });

        renderCalendar();
        calculateMonthlyStats();

    } catch (error) {
        console.error("Gagal memuat data profil:", error);
        showToast(error.message || "Gagal memuat data profil.", "error"); // Tampilkan pesan error spesifik jika ada
    }
}

// --- FUNGSI BARU UNTUK ADMIN ---
function checkAdminAndShowResetButton() {
    const loggedInUser = JSON.parse(sessionStorage.getItem('loggedInUser'));
    const resetButtonContainer = document.getElementById('admin-actions-container');

    if (loggedInUser && loggedInUser.role === 'admin' && resetButtonContainer) {
        resetButtonContainer.style.display = 'block';

        const resetButton = document.getElementById('reset-device-btn');
         // Pastikan event listener hanya ditambahkan sekali
        if (resetButton && !resetButton.hasAttribute('data-listener-added')) {
            resetButton.addEventListener('click', handleResetDevice);
            resetButton.setAttribute('data-listener-added', 'true');
        }
    }
}

async function handleResetDevice() {
    if (!currentUid) {
        showToast("UID siswa tidak ditemukan.", "error");
        return;
    }

    if (!confirm(`Anda yakin ingin mereset perangkat terdaftar untuk siswa ${studentData?.name || currentNis}? Siswa akan diminta mendaftarkan perangkatnya lagi saat login berikutnya.`)) {
        return;
    }

    const resetButton = document.getElementById('reset-device-btn');
    if (!resetButton) return; // Tambah pengecekan
    resetButton.disabled = true;
    resetButton.textContent = 'Mereset...';

    try {
        const userRef = db.collection('users').doc(currentUid);
        // Gunakan FieldValue.delete() untuk menghapus field
        await userRef.update({
            registeredDeviceId: firebase.firestore.FieldValue.delete()
        });
        showToast("Perangkat berhasil direset.", "success");
        // Perbarui tampilan info perangkat
        const deviceInfoEl = document.getElementById('device-id-info');
        if (deviceInfoEl) {
            deviceInfoEl.textContent = 'Belum ada perangkat terdaftar.';
        }
        // Update data lokal juga jika perlu
        if (studentData) {
            delete studentData.registeredDeviceId;
        }

    } catch (error) {
        console.error("Gagal mereset perangkat:", error);
        showToast("Gagal mereset perangkat. Cek konsol.", "error");
    } finally {
        resetButton.disabled = false;
        resetButton.textContent = 'Reset Perangkat Terdaftar';
    }
}


function displayStudentInfo() {
    if (!studentData) return;
    document.getElementById('nama-siswa-header').textContent = studentData.name || 'Nama Siswa';
    document.getElementById('kelas-siswa-header').textContent = `${(studentData.kelas || 'Kelas').replace(/_/g, ' ')} - ${studentData.nis || currentNis}`;

    // Tampilkan info perangkat terdaftar
    const deviceInfoEl = document.getElementById('device-id-info');
    if (deviceInfoEl) {
        deviceInfoEl.textContent = studentData.registeredDeviceId || 'Belum ada perangkat terdaftar.';
    }
}

function renderCalendar() {
    const calendarContainer = document.getElementById('calendar-container');
    if (!calendarContainer) return; // Tambah pengecekan
    calendarContainer.innerHTML = '';
    const year = currentDisplayDate.getFullYear();
    const month = currentDisplayDate.getMonth();

    const calendarHeaderEl = document.getElementById('calendar-month-year');
    if (calendarHeaderEl) {
         calendarHeaderEl.textContent = `${currentDisplayDate.toLocaleString('id-ID', { month: 'long', year: 'numeric' })}`;
    }

    const firstDayOfMonth = new Date(year, month, 1);
    const firstDayWeekday = firstDayOfMonth.getDay(); // 0 = Minggu, 1 = Senin, ...
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

    days.forEach(day => {
        const headerEl = document.createElement('div');
        headerEl.className = 'calendar-header';
        headerEl.textContent = day;
        calendarContainer.appendChild(headerEl);
    });
    for (let i = 0; i < firstDayWeekday; i++) {
        const emptyCell = document.createElement('div');
        emptyCell.className = 'calendar-day empty';
        calendarContainer.appendChild(emptyCell);
    }
    for (let i = 1; i <= daysInMonth; i++) {
        const dayCell = document.createElement('div');
        dayCell.className = 'calendar-day';
        dayCell.textContent = i;
        const dateKey = formatDateToYYYYMMDD(new Date(year, month, i));
        const status = attendanceData[dateKey];
        if (status) {
            const dot = document.createElement('div');
            dot.className = 'status-dot';
            if (status === 'Hadir') dot.classList.add('dot-hadir');
            else if (status === 'Hadir (Telat)') dot.classList.add('dot-telat');
            else if (status === 'Alpha') dot.classList.add('dot-alpha');
            else if (status === 'Sakit' || status === 'Izin') dot.classList.add('dot-izin');
            dayCell.appendChild(dot);
        }
        calendarContainer.appendChild(dayCell);
    }
}
function calculateMonthlyStats() {
    let hadir = 0, telat = 0, izin = 0, alpha = 0;
    const year = currentDisplayDate.getFullYear();
    const month = currentDisplayDate.getMonth();
    for (const dateKey in attendanceData) {
        const dateParts = dateKey.split('-').map(Number);
        // Pastikan format dateKey benar sebelum membuat Date
        if (dateParts.length === 3 && !isNaN(dateParts[0]) && !isNaN(dateParts[1]) && !isNaN(dateParts[2])) {
            // Coba buat objek Date untuk memastikan tanggal valid
            const date = new Date(dateParts[0], dateParts[1] - 1, dateParts[2]);
            // Cek apakah tanggal valid dan sesuai bulan/tahun yang ditampilkan
            if (date && date.getFullYear() === year && date.getMonth() === month && date.getDate() === dateParts[2]) {
                const status = attendanceData[dateKey];
                if (status === 'Hadir') {
                    hadir++;
                } else if (status === 'Hadir (Telat)') {
                    hadir++; // Tetap dihitung hadir
                    telat++;
                } else if (status === 'Sakit' || status === 'Izin') {
                    izin++;
                } else if (status === 'Alpha') {
                    alpha++;
                }
            }
        }
    }
    document.getElementById('total-hadir').textContent = hadir;
    document.getElementById('total-telat').textContent = telat;
    document.getElementById('total-izin').textContent = izin;
    document.getElementById('total-alpha').textContent = alpha;
}
function changeMonth(direction) {
    currentDisplayDate.setMonth(currentDisplayDate.getMonth() + direction);
    renderCalendar();
    calculateMonthlyStats();
}
// Fungsi formatDateToYYYYMMDD (dari main.js, pastikan tersedia atau salin ke sini jika perlu)
// Diasumsikan sudah ada dari main.js
// function formatDateToYYYYMMDD(date) { ... }

