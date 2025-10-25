/*
 * Nama File: piket.js
 * Deskripsi: Logika untuk dasbor Guru Piket.
 * Versi: 1.1 (Menambahkan Initializer Function)
*/

// --- FUNGSI INISIALISASI HALAMAN GURU PIKET ---
function initializePiketPage() {
    // Pastikan hanya guru piket yang bisa mengakses
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    // Izinkan juga admin mengakses halaman ini jika perlu
    const allowedRoles = ['guru_piket', 'admin'];
    if (!user || !allowedRoles.includes(user.role)) {
        showToast('Akses ditolak.', 'error');
        setTimeout(() => { window.location.href = 'login.html'; }, 1500);
        return; // Hentikan eksekusi
    }

    // Memuat data dasbor
    loadPiketDashboard();
}

// --- DAFTARKAN FUNGSI INISIALISASI KE OBJEK GLOBAL ---
window.pageInitializers = window.pageInitializers || {};
window.pageInitializers.piket = initializePiketPage;
// ---------------------------------------------------


/**
 * Memuat dan menampilkan data absensi real-time (fokus pada yang tidak hadir) untuk seluruh sekolah.
 */
function loadPiketDashboard() {
    const today = getLocalDateString(); // Fungsi dari main.js

    const totalAlphaEl = document.getElementById('total-alpha');
    const totalSakitEl = document.getElementById('total-sakit');
    const totalIzinEl = document.getElementById('total-izin');
    const tableBody = document.getElementById('piket-table-body');

    // Pastikan semua elemen UI ada
    if (!totalAlphaEl || !totalSakitEl || !totalIzinEl || !tableBody) {
        console.error("Satu atau lebih elemen UI untuk dashboard piket tidak ditemukan.");
        showToast("Gagal memuat komponen halaman.", "error");
        return;
    }

    // Listener Firestore untuk perubahan data absensi hari ini
    db.collection('absensi').doc(today).collection('data')
      .onSnapshot(snapshot => {
        let alphaCount = 0;
        let sakitCount = 0;
        let izinCount = 0;
        const nonPresentStudents = []; // Siswa yang Alpha, Sakit, atau Izin

        snapshot.forEach(doc => {
            const data = doc.data();
            // Hanya proses status non-hadir
            switch (data.status) {
                case 'Alpha':
                    alphaCount++;
                    nonPresentStudents.push(data);
                    break;
                case 'Sakit':
                    sakitCount++;
                    nonPresentStudents.push(data);
                    break;
                case 'Izin':
                    izinCount++;
                    nonPresentStudents.push(data);
                    break;
                // Status 'Hadir' dan 'Hadir (Telat)' diabaikan untuk tabel ini
            }
        });

        // Update ringkasan kartu
        totalAlphaEl.textContent = alphaCount;
        totalSakitEl.textContent = sakitCount;
        totalIzinEl.textContent = izinCount;

        // Urutkan siswa berdasarkan kelas, lalu nama
        nonPresentStudents.sort((a, b) => {
            const kelasA = a.kelas || '';
            const kelasB = b.kelas || '';
            const namaA = a.nama || '';
            const namaB = b.nama || '';

            if (kelasA < kelasB) return -1;
            if (kelasA > kelasB) return 1;
            return namaA.localeCompare(namaB); // Urutkan nama jika kelas sama
        });

        // Render tabel siswa yang tidak hadir
        renderPiketTable(nonPresentStudents);

      }, error => {
        console.error("Gagal memuat data piket:", error);
        showToast("Gagal memuat data absensi real-time.", "error");
        // Tampilkan pesan error di UI
        tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center; color: var(--error-color);">Gagal memuat data.</td></tr>';
        totalAlphaEl.textContent = '-';
        totalSakitEl.textContent = '-';
        totalIzinEl.textContent = '-';
      });
}

/**
 * Merender tabel siswa yang tidak hadir (Alpha, Sakit, Izin).
 * @param {Array<object>} students - Array data siswa yang tidak hadir.
 */
function renderPiketTable(students) {
    const tableBody = document.getElementById('piket-table-body');
    if (!tableBody) return; // Elemen tidak ditemukan

    tableBody.innerHTML = ''; // Kosongkan tabel

    if (students.length === 0) {
        // Jika tidak ada yang tidak hadir, tampilkan pesan
        tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center; color: var(--text-light); padding: 1rem;">Tidak ada siswa yang tercatat Alpha/Sakit/Izin hari ini.</td></tr>';
        return;
    }

    // Isi tabel dengan data siswa yang tidak hadir
    students.forEach(data => {
        let statusClass = '';
        // Tentukan kelas CSS berdasarkan status
        if (data.status === 'Alpha') statusClass = 'status-alpha';
        else if (data.status === 'Sakit') statusClass = 'status-telat'; // Menggunakan style 'telat' (kuning) untuk Sakit
        else if (data.status === 'Izin') statusClass = 'status-izin'; // Tambahkan style .status-izin di CSS jika perlu, atau gunakan 'status-hadir' (biru/hijau)
        else statusClass = 'status-hadir'; // Fallback atau untuk status lain jika ada

        const row = `
            <tr>
                <td>${data.nama || 'Nama Tidak Ada'}</td>
                <td>${(data.kelas || 'Kelas Tidak Ada').replace(/_/g, ' ')}</td>
                <td><span class="status ${statusClass}">${data.status || 'Status Tidak Diketahui'}</span></td>
            </tr>
        `;
        tableBody.innerHTML += row; // Tambahkan baris ke tabel
    });
}
