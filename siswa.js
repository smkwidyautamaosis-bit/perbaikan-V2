// Variabel global untuk menyimpan listener Firestore
let unsubscribe;

// --- FUNGSI INISIALISASI HALAMAN SISWA ---
function initializeSiswaPage() {
    // Pastikan hanya admin yang bisa akses (dobel verifikasi)
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'admin') {
        window.location.href = 'login.html';
        return;
    }

    // Menghubungkan tombol dengan fungsi
    document.getElementById('import-btn')?.addEventListener('click', importSiswaFromJSON);
    document.getElementById('delete-all-btn')?.addEventListener('click', deleteAllSiswa);
    document.getElementById('download-accounts-btn')?.addEventListener('click', downloadAccountDataForCanva);
    // Listener untuk tombol download PDF QR dihapus

    // Mengisi dan mengatur filter kelas
    const kelasFilterSelect = document.getElementById('kelas-filter-select');
    if (kelasFilterSelect) {
        window.populateKelasDropdown('kelas-filter-select'); // Fungsi dari main.js

        // Pilih kelas pertama sebagai default jika daftar kelas tersedia
        if (window.KELAS_LIST && window.KELAS_LIST.length > 0) {
            kelasFilterSelect.value = window.KELAS_LIST[0];
            loadSiswaByKelas(window.KELAS_LIST[0]);
        } else {
            // Jika KELAS_LIST belum terload, coba load dari master list
            if (window.MASTER_KELAS_LIST && window.MASTER_KELAS_LIST.length > 0) {
                 kelasFilterSelect.value = window.MASTER_KELAS_LIST[0];
                 loadSiswaByKelas(window.MASTER_KELAS_LIST[0]);
            } else {
                 console.warn("Tidak ada daftar kelas yang bisa ditampilkan.");
                 tableBody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Daftar kelas tidak tersedia.</td></tr>';
            }
        }

        kelasFilterSelect.addEventListener('change', (e) => {
            loadSiswaByKelas(e.target.value);
        });
    } else {
         console.error("Elemen select filter kelas tidak ditemukan.");
         // Mungkin tampilkan pesan error di UI
    }
}

// --- DAFTARKAN FUNGSI INISIALISASI KE OBJEK GLOBAL ---
window.pageInitializers = window.pageInitializers || {}; // Pastikan objek ada
window.pageInitializers.siswa = initializeSiswaPage;


// --- FUNGSI EXPORT DATA AKUN KE EXCEL ---
/**
 * Mengambil semua data siswa dari koleksi 'siswa' dan mengekspornya ke file Excel
 * dengan format yang sesuai untuk Canva Bulk Create.
 */
async function downloadAccountDataForCanva() {
    const statusEl = document.getElementById('process-status');
    const updateStatus = (msg) => { if (statusEl) statusEl.textContent = msg; };
    const downloadBtn = document.getElementById('download-accounts-btn');

    if(downloadBtn) downloadBtn.disabled = true; // Nonaktifkan tombol selama proses
    updateStatus('Mengumpulkan data semua siswa...');
    showToast("Mempersiapkan data untuk diunduh...", "info");

    try {
        let allStudents = [];
        // Gunakan MASTER_KELAS_LIST untuk memastikan semua data terambil
        const kelasListToFetch = window.MASTER_KELAS_LIST || [];
        if (kelasListToFetch.length === 0) {
            throw new Error("Daftar kelas master tidak ditemukan. Cek main.js");
        }

        for (const kelas of kelasListToFetch) {
            updateStatus(`Mengambil data dari kelas ${kelas.replace(/_/g, ' ')}...`);
            const snapshot = await db.collection('siswa').doc(kelas).collection('data').get();
            snapshot.forEach(doc => {
                const data = doc.data();
                 // Pastikan data siswa valid sebelum ditambahkan
                if(data.nis && data.nama && data.kelas) {
                    allStudents.push(data);
                } else {
                     console.warn(`Data siswa tidak lengkap dilewati: ${doc.id} di kelas ${kelas}`);
                }
            });
        }

        if (allStudents.length === 0) {
            throw new Error("Tidak ada data siswa ditemukan di database.");
        }

        // Urutkan data
        allStudents.sort((a, b) => {
            const indexA = kelasListToFetch.indexOf(a.kelas);
            const indexB = kelasListToFetch.indexOf(b.kelas);
            if (indexA !== -1 && indexB !== -1 && indexA !== indexB) return indexA - indexB;
            if (a.kelas < b.kelas) return -1;
            if (a.kelas > b.kelas) return 1;
            return a.nama.localeCompare(b.nama);
        });

        updateStatus(`Ditemukan ${allStudents.length} siswa. Membuat file Excel...`);

        // Siapkan data untuk Excel
        const dataForExcel = [
            ['nama', 'nis', 'kelas', 'email', 'password'] // Header
        ];

        allStudents.forEach(siswa => {
            const email = `${siswa.nis}@smkwu.sch.id`;
            const password = 'smkwu2025'; // Password default
            const kelasFormatted = siswa.kelas.replace(/_/g, ' ');
            dataForExcel.push([siswa.nama, siswa.nis, kelasFormatted, email, password]);
        });

        // Buat workbook dan worksheet
        const worksheet = XLSX.utils.aoa_to_sheet(dataForExcel);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Data Akun Siswa');

        // Atur lebar kolom
        worksheet['!cols'] = [ { wch: 30 }, { wch: 15 }, { wch: 15 }, { wch: 30 }, { wch: 15 } ];

        // Picu unduhan
        XLSX.writeFile(workbook, 'Data_Akun_Siswa_untuk_Canva.xlsx');

        updateStatus('');
        showToast("File Excel berhasil diunduh!", "success");

    } catch (error) {
        console.error("Gagal mengunduh data akun:", error);
        updateStatus(`Error: ${error.message}`);
        showToast(error.message, "error");
    } finally {
         if(downloadBtn) downloadBtn.disabled = false; // Aktifkan kembali tombol
    }
}


/**
 * Memuat dan menampilkan data siswa dari Firebase berdasarkan kelas yang dipilih.
 * @param {string} kelas - Nama kelas yang akan dimuat.
 */
function loadSiswaByKelas(kelas) {
    const tableBody = document.getElementById('siswa-table-body');
    if (!tableBody) {
        console.error("Elemen tbody tabel siswa tidak ditemukan.");
        return;
    }

    if (!kelas) {
        tableBody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Silakan pilih kelas untuk menampilkan data.</td></tr>';
        return;
    }

    // Hentikan listener sebelumnya
    if (unsubscribe) unsubscribe();

    const siswaRef = db.collection('siswa').doc(kelas).collection('data');
    tableBody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Memuat data...</td></tr>';

    unsubscribe = siswaRef.onSnapshot(snapshot => {
        tableBody.innerHTML = ''; // Kosongkan tabel
        if (snapshot.empty) {
            tableBody.innerHTML = `<tr><td colspan="4" style="text-align:center;">Belum ada data siswa untuk kelas ${kelas.replace(/_/g, ' ')}.</td></tr>`;
            return;
        }

        let siswaDocs = [];
        snapshot.forEach(doc => {
            const data = doc.data();
            // Validasi data sebelum dimasukkan ke array
            if(data.nis && data.nama && data.kelas) {
                siswaDocs.push(data);
            } else {
                 console.warn(`Data siswa tidak lengkap ditemukan: ${doc.id} di kelas ${kelas}`);
            }
        });

        // Urutkan berdasarkan NIS
        siswaDocs.sort((a, b) => a.nis.localeCompare(b.nis));

        siswaDocs.forEach(siswa => {
            const namaSiswaHTML = `<a href="profil.html?nis=${siswa.nis}" class="nama-link">${siswa.nama}</a>`;
            const emailAkun = `${siswa.nis}@smkwu.sch.id`; // Asumsi format email

            const row = `
                <tr>
                    <td>${siswa.nis}</td>
                    <td>${namaSiswaHTML}</td>
                    <td>${siswa.kelas.replace(/_/g, ' ')}</td>
                    <td>${emailAkun}</td>
                </tr>
            `;
            tableBody.innerHTML += row;
        });
    }, error => {
        console.error("Error memuat data siswa:", error);
        tableBody.innerHTML = `<tr><td colspan="4" style="text-align:center;">Gagal memuat data. Cek konsol.</td></tr>`;
        showToast("Gagal memuat data siswa.", "error");
    });
}


/**
 * Mengimpor data siswa dari file JSON ke Firestore.
 * Logika QR Code telah dihapus.
 */
async function importSiswaFromJSON() {
    const statusEl = document.getElementById('process-status');
    const updateStatus = (msg) => { if (statusEl) statusEl.textContent = msg; };
    const importBtn = document.getElementById('import-btn');

    if (!confirm("Aksi ini akan menambahkan data siswa dari file 'data/siswa.json'. Data yang sudah ada dengan NIS yang sama akan DITIMPA. Lanjutkan?")) {
        return;
    }

    if(importBtn) importBtn.disabled = true; // Nonaktifkan tombol selama proses
    updateStatus('Memulai proses impor...');

    try {
        // Ambil data dari file JSON
        const response = await fetch('data/siswa.json?cache_bust=' + new Date().getTime());
        if (!response.ok) throw new Error(`Gagal memuat file siswa.json (Status: ${response.status}). Pastikan file ada di folder 'data'.`);

        const siswaData = await response.json();
        if (typeof siswaData !== 'object' || siswaData === null || Object.keys(siswaData).length === 0) {
            throw new Error('File siswa.json kosong atau format tidak valid (harus objek JSON).');
        }

        // Validasi duplikat NIS dalam file JSON
        const nisTracker = {};
        let duplicatesInFile = [];
        let totalSiswaInJson = 0;
        for (const [kelas, daftarSiswa] of Object.entries(siswaData)) {
            if (!Array.isArray(daftarSiswa)) {
                console.warn(`Data untuk kelas ${kelas} dalam siswa.json bukan array, dilewati.`);
                continue;
            }
            totalSiswaInJson += daftarSiswa.length;
            for (const siswa of daftarSiswa) {
                if (!siswa.nis) continue;
                const nisStr = String(siswa.nis);
                if (!nisTracker[nisStr]) nisTracker[nisStr] = [];
                nisTracker[nisStr].push(`${siswa.nama} (Kelas ${kelas.replace(/_/g, ' ')})`);
            }
        }
        for (const nis in nisTracker) {
            if (nisTracker[nis].length > 1) {
                duplicatesInFile.push(`NIS ${nis} duplikat dalam file: ${nisTracker[nis].join(' dan ')}`);
            }
        }
        if (duplicatesInFile.length > 0) {
            throw new Error(`Ditemukan NIS duplikat dalam file siswa.json! Impor dibatalkan.\n\n${duplicatesInFile.join('\n')}`);
        }

        if (totalSiswaInJson === 0) {
             throw new Error("Tidak ada data siswa yang valid ditemukan dalam file siswa.json.");
        }

        updateStatus(`Ditemukan ${totalSiswaInJson} total siswa dalam file. Memulai penyimpanan data...`);

        const batch = db.batch();
        let count = 0;

        for (const [kelas, daftarSiswa] of Object.entries(siswaData)) {
             if (!Array.isArray(daftarSiswa)) continue; // Lewati jika bukan array

            for (const siswa of daftarSiswa) {
                if (!siswa.nis || !siswa.nama) {
                     console.warn(`Data siswa tidak lengkap dilewati: ${JSON.stringify(siswa)} di kelas ${kelas}`);
                     continue; // Lewati data tidak lengkap
                }

                const nisStr = String(siswa.nis);
                const siswaRef = db.collection('siswa').doc(kelas).collection('data').doc(nisStr);

                // Data yang disimpan (tanpa QR code)
                batch.set(siswaRef, {
                    nis: nisStr,
                    nama: siswa.nama,
                    kelas: kelas
                });
                count++;
                updateStatus(`(${count}/${totalSiswaInJson}) Memproses ${siswa.nama}...`);
            }
        }

        if (count === 0) {
            throw new Error("Tidak ada data siswa yang valid untuk diimpor dari file.");
        }

        updateStatus(`Menyimpan ${count} data siswa ke database...`);
        await batch.commit();

        updateStatus('');
        showToast(`Impor ${count} data siswa berhasil!`, 'success');

        // Reload data di tabel jika kelas yang ditampilkan diubah
        const currentKelas = document.getElementById('kelas-filter-select')?.value;
        if (currentKelas && siswaData[currentKelas]) {
            loadSiswaByKelas(currentKelas);
        }

    } catch (error) {
        console.error('Gagal mengimpor siswa:', error);
        updateStatus(`Error: ${error.message}`);
        showToast(error.message, 'error');
    } finally {
        if(importBtn) importBtn.disabled = false; // Aktifkan kembali tombol
    }
}


/**
 * Menghapus semua data siswa dari koleksi 'siswa' di Firestore.
 */
async function deleteAllSiswa() {
    if (!confirm("PERINGATAN: Aksi ini akan menghapus SEMUA data siswa dari SEMUA kelas di koleksi 'siswa'. Ini TIDAK menghapus akun login atau riwayat absensi. Lanjutkan?")) return;

    const statusEl = document.getElementById('process-status');
    const updateStatus = (msg) => { if (statusEl) statusEl.textContent = msg; };
    const deleteBtn = document.getElementById('delete-all-btn');

    if(deleteBtn) deleteBtn.disabled = true; // Nonaktifkan tombol
    updateStatus('Memulai proses penghapusan data siswa...');
    let totalDeleted = 0;
    const kelasListToDelete = window.MASTER_KELAS_LIST || []; // Gunakan master list
     if (kelasListToDelete.length === 0) {
         showToast("Daftar kelas master tidak ditemukan. Cek main.js", "error");
         updateStatus("Gagal: Daftar kelas tidak ditemukan.");
         if(deleteBtn) deleteBtn.disabled = false;
         return;
     }

    try {
        for(const kelas of kelasListToDelete) {
            updateStatus(`Memeriksa kelas ${kelas.replace(/_/g, ' ')}...`);
            // Ambil semua dokumen dalam subkoleksi 'data' untuk kelas ini
            const snapshot = await db.collection('siswa').doc(kelas).collection('data').get();
            if (snapshot.empty) continue; // Lanjut jika kelas kosong

            updateStatus(`Menghapus ${snapshot.size} data dari kelas ${kelas.replace(/_/g, ' ')}...`);
            // Buat batch untuk menghapus semua dokumen dalam subkoleksi
            const batch = db.batch();
            snapshot.docs.forEach(doc => batch.delete(doc.ref));
            await batch.commit();
            totalDeleted += snapshot.size;
        }
        updateStatus('');
        showToast(`Semua ${totalDeleted} data siswa telah berhasil dihapus dari koleksi 'siswa'.`, 'success');

        // Reload tabel jika sedang menampilkan data
        const currentKelas = document.getElementById('kelas-filter-select')?.value;
        if (currentKelas) {
            loadSiswaByKelas(currentKelas); // Tampilkan pesan "tidak ada data"
        }

    } catch (error) {
        console.error('Gagal menghapus data siswa:', error);
        updateStatus('Proses penghapusan gagal. Sebagian data mungkin masih tersisa.');
        showToast('Gagal menghapus data. Cek konsol.', 'error');
    } finally {
         if(deleteBtn) deleteBtn.disabled = false; // Aktifkan kembali tombol
    }
}

