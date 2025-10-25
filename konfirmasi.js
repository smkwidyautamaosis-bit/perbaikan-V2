/*
 * Nama File: konfirmasi.js
 * Deskripsi: Logika untuk halaman konfirmasi status siswa oleh Admin.
 * Versi: 2.1 (Menambahkan Initializer Function)
*/

// --- FUNGSI INISIALISASI HALAMAN KONFIRMASI ---
function initializeKonfirmasiPage() {
    // Pastikan hanya admin yang bisa mengakses
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'admin') {
        showToast('Akses ditolak.', 'error');
        setTimeout(() => { window.location.href = 'login.html'; }, 1500);
        return; // Hentikan eksekusi
    }

    loadPendingConfirmations(); // Memuat data yang perlu dikonfirmasi
}

// --- DAFTARKAN FUNGSI INISIALISASI KE OBJEK GLOBAL ---
window.pageInitializers = window.pageInitializers || {};
window.pageInitializers.konfirmasi = initializeKonfirmasiPage;
// ---------------------------------------------------


/**
 * Memuat daftar siswa yang statusnya 'pending' dari koleksi pending_confirmations.
 */
function loadPendingConfirmations() {
    const listContainer = document.getElementById('konfirmasi-list-container');
    if (!listContainer) {
        console.error("Elemen 'konfirmasi-list-container' tidak ditemukan.");
        return;
    }

    const today = getLocalDateString(); // Fungsi dari main.js

    // Listener Firestore untuk perubahan data pending
    db.collection('pending_confirmations')
      .where('tanggal', '==', today)
      .onSnapshot(snapshot => {

        if (snapshot.empty) {
            listContainer.innerHTML = '<p style="text-align: center; color: var(--text-light); padding: 1rem;">Tidak ada siswa yang perlu dikonfirmasi hari ini.</p>';
            return;
        }

        // Buat struktur tabel jika belum ada atau kosong
        if (!listContainer.querySelector('table')) {
            listContainer.innerHTML = `
                <table>
                    <thead>
                        <tr>
                            <th>Nama Siswa</th>
                            <th>Kelas</th>
                            <th>Ubah Status</th>
                            <th>Aksi</th>
                        </tr>
                    </thead>
                    <tbody id="pending-tbody"></tbody>
                </table>
            `;
        }
        const tbody = document.getElementById('pending-tbody');
        if (!tbody) return; // Guard clause

        tbody.innerHTML = ''; // Kosongkan isi tabel sebelum mengisi ulang

        // Urutkan berdasarkan kelas lalu nama
        const pendingDocs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        pendingDocs.sort((a, b) => {
            if (a.kelas < b.kelas) return -1;
            if (a.kelas > b.kelas) return 1;
            // Fallback jika nama null/undefined
            const nameA = a.nama || '';
            const nameB = b.nama || '';
            return nameA.localeCompare(nameB);
        });

        // Isi tabel dengan data
        pendingDocs.forEach(data => {
            const row = document.createElement('tr');
            row.dataset.docId = data.id; // Simpan doc id di elemen TR

            // Default ke Alpha, tapi pilih Sakit/Izin jika status awal memang itu
            const defaultStatus = (data.status === 'Sakit' || data.status === 'Izin') ? data.status : 'Alpha';

            row.innerHTML = `
                <td>${data.nama || 'Nama Tidak Ada'} (${data.nis || 'NIS Tidak Ada'})</td>
                <td>${(data.kelas || 'Kelas Tidak Ada').replace(/_/g, ' ')}</td>
                <td>
                    <select class="status-confirm-select">
                        <option value="Alpha" ${defaultStatus === 'Alpha' ? 'selected' : ''}>Alpha</option>
                        <option value="Sakit" ${defaultStatus === 'Sakit' ? 'selected' : ''}>Sakit</option>
                        <option value="Izin" ${defaultStatus === 'Izin' ? 'selected' : ''}>Izin</option>
                        <option value="Hadir">Hadir</option>
                    </select>
                </td>
                <td>
                    <button class="btn btn-secondary btn-sm btn-confirm">Simpan</button>
                </td>
            `;
            tbody.appendChild(row);
        });

        // Tambahkan event listener ke container (event delegation) jika belum ada
        if (!listContainer.dataset.listenerAttached) {
             listContainer.addEventListener('click', async e => {
                if (e.target.classList.contains('btn-confirm')) {
                    const button = e.target;
                    button.disabled = true;
                    button.textContent = 'Menyimpan...';

                    const row = button.closest('tr');
                    const docId = row?.dataset.docId;
                    const selectElement = row?.querySelector('.status-confirm-select');
                    const newStatus = selectElement?.value;

                    if (docId && newStatus) {
                         await handleAdminConfirmation(docId, newStatus);
                         // Tombol akan di-enable lagi di handleAdminConfirmation jika gagal
                    } else {
                        console.error("Gagal mendapatkan docId atau status baru.");
                        showToast("Gagal memproses, data tidak lengkap.", "error");
                        button.disabled = false; // Enable kembali
                        button.textContent = 'Simpan';
                    }
                }
            });
            listContainer.dataset.listenerAttached = 'true'; // Tandai bahwa listener sudah ditambahkan
        }

    }, error => {
        console.error("Gagal memuat daftar konfirmasi:", error);
        listContainer.innerHTML = '<p style="text-align: center; color: var(--error-color); padding: 1rem;">Gagal memuat data konfirmasi. Cek konsol browser.</p>';
        showToast("Gagal memuat data konfirmasi.", "error");
    });
}

/**
 * Menangani logika saat Admin menyimpan konfirmasi status siswa.
 * @param {string} docId - ID dokumen dari koleksi pending_confirmations.
 * @param {string} newStatus - Status baru yang dipilih ('Alpha', 'Sakit', 'Izin', 'Hadir').
 */
async function handleAdminConfirmation(docId, newStatus) {
    const pendingRef = db.collection('pending_confirmations').doc(docId);
    let button; // Definisikan di scope luar try-catch

    try {
        // Cari tombol yang sesuai untuk di-enable lagi jika error
        button = document.querySelector(`tr[data-doc-id="${docId}"] .btn-confirm`);

        const pendingDoc = await pendingRef.get();
        if (!pendingDoc.exists) {
            showToast("Data konfirmasi tidak ditemukan lagi (mungkin sudah diproses).", "warning");
            // Hapus baris dari tabel jika data sudah tidak ada
            const rowToRemove = document.querySelector(`tr[data-doc-id="${docId}"]`);
            rowToRemove?.remove();
            return;
        }

        const data = pendingDoc.data();
        // Pastikan data penting ada
        if (!data.nis || !data.tanggal || !data.nama || !data.kelas) {
            throw new Error(`Data tidak lengkap untuk dokumen pending ${docId}`);
        }

        const attendanceRef = db.collection('absensi').doc(data.tanggal).collection('data').doc(data.nis);

        // Tentukan status final dan waktu
        let finalStatus = newStatus;
        let waktu = '-'; // Default untuk Alpha, Sakit, Izin
        const now = new Date();

        if (newStatus === 'Hadir') {
            // Jika dikonfirmasi Hadir oleh admin, tentukan telat atau tidak
            const lateThreshold = new Date();
            lateThreshold.setHours(6, 30, 0, 0); // Batas telat
            finalStatus = now > lateThreshold ? 'Hadir (Telat)' : 'Hadir';
            // Catat waktu konfirmasi sebagai waktu hadir
            waktu = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        }

        const attendanceRecord = {
            nis: data.nis,
            nama: data.nama,
            kelas: data.kelas,
            status: finalStatus,
            waktu: waktu,
            timestamp: serverTimestamp(), // Gunakan server timestamp
            metode: 'konfirmasi_admin'
            // Tambahkan keterangan jika perlu, misal diambil dari input admin
            // keterangan: "Dikonfirmasi oleh Admin"
        };

        // Gunakan batch untuk atomicity (menulis ke absensi & menghapus dari pending)
        const batch = db.batch();
        batch.set(attendanceRef, attendanceRecord); // Set (overwrite jika ada) atau create
        batch.delete(pendingRef); // Hapus dari daftar pending

        await batch.commit();
        showToast(`Status untuk ${data.nama} berhasil dikonfirmasi sebagai ${finalStatus}.`, "success");
        // Baris akan otomatis hilang dari UI karena listener onSnapshot

    } catch (error) {
        console.error("Gagal memproses konfirmasi:", error);
        showToast("Gagal menyimpan konfirmasi. Cek konsol.", "error");
        // Kembalikan tombol ke state semula jika error DAN tombolnya ditemukan
        if (button) {
            button.disabled = false;
            button.textContent = 'Simpan';
        }
    }
}
