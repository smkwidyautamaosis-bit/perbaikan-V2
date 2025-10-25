/*
 * Nama File: laporan-insiden.js
 * Deskripsi: Logika untuk halaman Laporan Insiden di sisi Admin.
 * Versi: 1.1 (Menambahkan Initializer Function)
*/

// --- FUNGSI INISIALISASI HALAMAN LAPORAN INSIDEN ---
function initializeLaporanInsidenPage() {
    // Pastikan hanya admin yang bisa mengakses
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    // Izinkan admin, guru piket, atau wali kelas (sesuaikan sesuai kebutuhan)
    const allowedRoles = ['admin', 'guru_piket', 'wali_kelas'];
    if (!user || !allowedRoles.includes(user.role)) {
        showToast('Akses ditolak.', 'error');
        setTimeout(() => { window.location.href = 'login.html'; }, 1500);
        return; // Hentikan eksekusi
    }

    loadIncidentReports(); // Memuat laporan insiden
}

// --- DAFTARKAN FUNGSI INISIALISASI KE OBJEK GLOBAL ---
window.pageInitializers = window.pageInitializers || {};
window.pageInitializers['laporan-insiden'] = initializeLaporanInsidenPage; // Gunakan nama file tanpa .html
// ---------------------------------------------------


/**
 * Memuat semua laporan insiden dari Firestore dan menampilkannya dalam tabel.
 */
function loadIncidentReports() {
    const tableBody = document.getElementById('insiden-table-body');
    if (!tableBody) {
        console.error("Elemen 'insiden-table-body' tidak ditemukan.");
        return;
    }

    tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">Memuat laporan insiden...</td></tr>';

    // Listener Firestore untuk perubahan data insiden
    db.collection('insiden')
      .orderBy('timestamp', 'desc') // Tampilkan yang terbaru di atas
      .onSnapshot(snapshot => {

        if (snapshot.empty) {
            tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">Belum ada laporan insiden yang tercatat.</td></tr>';
            return;
        }

        tableBody.innerHTML = ''; // Kosongkan tabel sebelum mengisi ulang
        snapshot.forEach(doc => {
            const data = doc.data();
            // Format timestamp jika ada, jika tidak, gunakan tanggal/waktu biasa
            let displayDate = data.tanggal || '';
            let displayTime = data.waktu || '';
            if (data.timestamp && data.timestamp.toDate) {
                const dateObj = data.timestamp.toDate();
                displayDate = dateObj.toLocaleDateString('id-ID', { year: 'numeric', month: 'short', day: 'numeric' });
                displayTime = dateObj.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
            }

            const row = `
                <tr>
                    <td>${displayDate} <br> <span style="color:var(--text-light); font-size: 0.8em;">${displayTime}</span></td>
                    <td>${data.pelapor || 'N/A'}</td>
                    <td style="white-space:normal; word-break: break-word;">${data.deskripsi || ''}</td>
                </tr>
            `;
            tableBody.innerHTML += row; // Lebih efisien daripada appendChild berulang
        });

      }, error => {
        console.error("Gagal memuat laporan insiden:", error);
        tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center; color: var(--error-color);">Gagal memuat data laporan. Cek konsol.</td></tr>';
        showToast("Gagal memuat laporan insiden.", "error");
      });
}
