/*
 * Nama File: tahun-ajaran.js
 * Deskripsi: Logika untuk halaman Manajemen Tahun Ajaran (Kelulusan, Kenaikan, Impor Siswa Baru).
 * Versi: 2.1 (Menambahkan Initializer Function)
*/

// --- Variabel Global Halaman Ini ---
let newStudentDataFromFile = null; // Menyimpan data siswa dari file Excel/CSV yang diunggah

// --- FUNGSI INISIALISASI HALAMAN TAHUN AJARAN ---
function initializeTahunAjaranPage() {
    // Keamanan: Pastikan hanya admin yang bisa mengakses
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'admin') {
        showToast('Akses ditolak.', 'error');
        setTimeout(() => { window.location.href = 'login.html'; }, 1500);
        return; // Hentikan eksekusi
    }

    // --- Tambahkan Event Listeners ---
    // Tombol Aksi Utama
    const graduateBtn = document.getElementById('graduate-btn');
    const promoteBtn = document.getElementById('promote-btn');
    const importNewBtn = document.getElementById('import-new-btn');
    const downloadTemplateBtn = document.getElementById('download-template-btn');

    if (graduateBtn) graduateBtn.addEventListener('click', handleGraduation);
    else console.error("Tombol 'graduate-btn' tidak ditemukan.");

    if (promoteBtn) promoteBtn.addEventListener('click', handlePromotion);
    else console.error("Tombol 'promote-btn' tidak ditemukan.");

    if (importNewBtn) importNewBtn.addEventListener('click', handleNewStudentImport);
    else console.error("Tombol 'import-new-btn' tidak ditemukan.");

    if (downloadTemplateBtn) downloadTemplateBtn.addEventListener('click', generateAndDownloadTemplate);
    else console.error("Tombol 'download-template-btn' tidak ditemukan.");


    // Area Upload File (Drag & Drop, Klik)
    const uploadArea = document.getElementById('upload-area');
    const fileInput = document.getElementById('file-input');

    if (uploadArea && fileInput) {
        uploadArea.addEventListener('click', () => fileInput.click()); // Klik area picu input file

        // Event listener saat file dipilih via klik
        fileInput.addEventListener('change', (event) => {
            const file = event.target.files?.[0]; // Ambil file pertama
            if (file) {
                handleFile(file);
            }
             // Reset input file agar bisa pilih file yang sama lagi
             event.target.value = null;
        });

        // Event listener untuk Drag Over
        uploadArea.addEventListener('dragover', (event) => {
            event.preventDefault(); // Cegah default browser (membuka file)
            uploadArea.style.backgroundColor = 'var(--background-light)'; // Feedback visual
            uploadArea.style.borderColor = 'var(--primary-purple-dark)';
        });

        // Event listener untuk Drag Leave
        uploadArea.addEventListener('dragleave', () => {
            uploadArea.style.backgroundColor = ''; // Kembalikan style
            uploadArea.style.borderColor = '';
        });

        // Event listener untuk Drop
        uploadArea.addEventListener('drop', (event) => {
            event.preventDefault(); // Cegah default browser
            uploadArea.style.backgroundColor = ''; // Kembalikan style
            uploadArea.style.borderColor = '';

            const file = event.dataTransfer?.files?.[0]; // Ambil file pertama dari drop
            if (file) {
                handleFile(file);
            } else {
                 showToast("Gagal mendapatkan file dari drop.", "error");
            }
        });
    } else {
        console.error("Elemen 'upload-area' atau 'file-input' tidak ditemukan.");
    }
}

// --- DAFTARKAN FUNGSI INISIALISASI KE OBJEK GLOBAL ---
window.pageInitializers = window.pageInitializers || {};
window.pageInitializers['tahun-ajaran'] = initializeTahunAjaranPage; // Nama file tanpa .html
// ---------------------------------------------------

/**
 * Membuat dan mengunduh template file Excel untuk impor siswa baru.
 * @param {Event} event - Event klik tombol.
 */
function generateAndDownloadTemplate(event) {
    event.preventDefault(); // Mencegah link default

    // Data header dan contoh
    const headers = [["nis", "nama", "kelas"]];
    const exampleData = [
        ["262710001", "Nama Siswa Contoh A", "X_AP"], // Pastikan contoh kelas valid
        ["262710002", "Nama Siswa Contoh B", "X_KULINER"],
        ["262710003", "Nama Siswa Contoh C", "X_BANK"]
        // Tambahkan contoh lain jika perlu
    ];

    try {
        // Buat worksheet dari array data
        const worksheet = XLSX.utils.aoa_to_sheet([...headers, ...exampleData]);

        // Atur lebar kolom (opsional, untuk tampilan lebih baik)
        worksheet['!cols'] = [
            { wch: 15 }, // nis
            { wch: 30 }, // nama
            { wch: 15 }  // kelas
        ];

        // Buat workbook baru dan tambahkan worksheet
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Data Siswa Baru");

        // Picu unduhan file
        XLSX.writeFile(workbook, "template_impor_siswa_baru.xlsx");
        showToast("Template Excel berhasil diunduh.", "success");

    } catch (error) {
         console.error("Gagal membuat template Excel:", error);
         showToast("Gagal membuat template. Cek konsol.", "error");
    }
}

/**
 * Memproses file Excel/CSV yang diunggah pengguna.
 * Membaca data, memvalidasi header, dan menyimpan hasilnya ke variabel global.
 * @param {File} file - Objek file yang diunggah.
 */
function handleFile(file) {
    const statusEl = document.getElementById('import-status');
    const importBtn = document.getElementById('import-new-btn');
    const uploadAreaText = document.querySelector('#upload-area p'); // Elemen teks di area upload

    if (!statusEl || !importBtn || !uploadAreaText) {
         console.error("Elemen UI untuk upload file tidak lengkap.");
         return;
    }

    // Reset status sebelumnya
    newStudentDataFromFile = null;
    importBtn.style.display = 'none';
    statusEl.textContent = 'Memproses file...';
    uploadAreaText.textContent = `Memproses: ${file.name}...`; // Tampilkan nama file

    const reader = new FileReader();

    reader.onload = function(e) {
        try {
            const data = new Uint8Array(e.target.result);
            // Baca data dari file Excel/CSV
            const workbook = XLSX.read(data, { type: 'array' });
            const firstSheetName = workbook.SheetNames[0];
            if (!firstSheetName) throw new Error("File Excel/CSV tidak memiliki sheet.");
            const worksheet = workbook.Sheets[firstSheetName];
            // Konversi sheet ke array of arrays (header di baris pertama)
            const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" }); // defval untuk sel kosong

            if (jsonData.length < 2) throw new Error("File tidak memiliki data siswa (minimal 1 baris data setelah header).");

            // Validasi Header (harus ada 'nis', 'nama', 'kelas')
            const headers = jsonData[0].map(h => String(h).toLowerCase().trim());
            const nisIndex = headers.indexOf('nis');
            const namaIndex = headers.indexOf('nama');
            const kelasIndex = headers.indexOf('kelas');

            if (nisIndex === -1 || namaIndex === -1 || kelasIndex === -1) {
                throw new Error("Header kolom tidak valid. Pastikan file memiliki kolom 'nis', 'nama', dan 'kelas'.");
            }

            // Proses data siswa (mulai dari baris kedua)
            const students = jsonData.slice(1)
                .map((row, rowIndex) => {
                    const nis = String(row[nisIndex]).trim();
                    const nama = String(row[namaIndex]).trim();
                    let kelas = String(row[kelasIndex]).trim().toUpperCase().replace(/ /g, '_'); // Format kelas: X_AP

                    // Validasi dasar per baris
                    if (!nis || !nama || !kelas) {
                        console.warn(`Baris ${rowIndex + 2}: Data tidak lengkap (NIS/Nama/Kelas kosong), baris dilewati.`);
                        return null; // Lewati baris ini
                    }
                    // Validasi format kelas (harus diawali 'X_')
                    if (!kelas.startsWith('X_')) {
                         console.warn(`Baris ${rowIndex + 2}: Format kelas "${kelas}" tidak valid (harus diawali X_), baris dilewati.`);
                         return null; // Lewati baris ini
                    }
                    // Validasi kelas ada di MASTER_KELAS_LIST
                    if (!window.MASTER_KELAS_LIST.includes(kelas)) {
                        console.warn(`Baris ${rowIndex + 2}: Kelas "${kelas}" tidak terdaftar dalam MASTER_KELAS_LIST, baris dilewati.`);
                        return null; // Lewati baris ini
                    }

                    return { nis, nama, kelas };
                })
                .filter(s => s !== null); // Hapus baris yang dilewati (null)

            if (students.length === 0) {
                throw new Error("Tidak ada data siswa yang valid ditemukan dalam file setelah validasi.");
            }

            // Simpan data valid ke variabel global
            newStudentDataFromFile = students;
            statusEl.textContent = `File "${file.name}" berhasil dibaca. Ditemukan ${students.length} data siswa valid. Klik tombol "Mulai Impor" untuk melanjutkan.`;
            statusEl.className = 'status-text'; // Reset style error jika ada
            uploadAreaText.textContent = `File terpilih: ${file.name}. Siap impor.`; // Update teks area upload
            importBtn.style.display = 'inline-block'; // Tampilkan tombol impor

        } catch (error) {
            console.error("Error saat memproses file:", error);
            statusEl.textContent = `Error: ${error.message}`;
            statusEl.className = 'status-text log-error'; // Tambah kelas error
            showToast(`Gagal memproses file: ${error.message}`, "error");
            newStudentDataFromFile = null; // Reset data
            importBtn.style.display = 'none'; // Sembunyikan tombol
            uploadAreaText.textContent = "Gagal memproses file. Coba lagi."; // Update teks area upload
        }
    };

    reader.onerror = function(e) {
        console.error("Gagal membaca file:", e);
        statusEl.textContent = "Gagal membaca file. Pastikan format file benar (.xlsx atau .csv).";
        statusEl.className = 'status-text log-error';
        showToast("Gagal membaca file.", "error");
        newStudentDataFromFile = null;
        importBtn.style.display = 'none';
        uploadAreaText.textContent = "Gagal membaca file. Coba lagi.";
    };

    // Mulai membaca file
    reader.readAsArrayBuffer(file);
}

/**
 * Menangani proses kelulusan siswa kelas XII.
 * Mengarsipkan data absensi dan menghapus data siswa dari koleksi 'siswa'.
 */
async function handleGraduation() {
    if (!confirm("PERINGATAN! Anda akan MENGARSIPKAN SEMUA riwayat absensi siswa KELAS XII dan MENGHAPUS data profil siswa mereka dari daftar aktif. Aksi ini TIDAK DAPAT DIBATALKAN. Lanjutkan?")) return;

    const statusEl = document.getElementById('graduate-status');
    const btn = document.getElementById('graduate-btn');

    if(!statusEl || !btn) {
        console.error("Elemen UI untuk proses kelulusan tidak ditemukan.");
        return;
    }

    btn.disabled = true;
    statusEl.textContent = 'Memulai proses kelulusan... Mengambil daftar siswa kelas XII...';
    statusEl.className = 'status-text log-info'; // Style info

    try {
        // Ambil daftar kelas XII dari MASTER_KELAS_LIST
        const graduatingClasses = window.MASTER_KELAS_LIST.filter(k => k.startsWith('XII_'));
        if (graduatingClasses.length === 0) {
            throw new Error("Tidak ada kelas XII yang terdaftar di MASTER_KELAS_LIST.");
        }
        console.log("Kelas yang akan diluluskan:", graduatingClasses);

        let totalStudentsProcessed = 0;
        let totalAttendanceArchived = 0;
        let totalStudentsDeleted = 0;

        for (const kelas of graduatingClasses) {
            statusEl.textContent = `Memproses kelas ${kelas.replace(/_/g, ' ')}...`;
            const siswaSnapshot = await db.collection('siswa').doc(kelas).collection('data').get();

            if (siswaSnapshot.empty) {
                 logMessage(`Tidak ada siswa ditemukan di kelas ${kelas}.`, 'warning');
                 continue; // Lanjut ke kelas berikutnya
            }

            logMessage(`Ditemukan ${siswaSnapshot.size} siswa di kelas ${kelas}. Memulai pengarsipan...`, 'info');

            // Proses setiap siswa di kelas ini
            for (const siswaDoc of siswaSnapshot.docs) {
                totalStudentsProcessed++;
                const siswa = siswaDoc.data();
                if (!siswa.nis) {
                     logMessage(`[PERINGATAN] Siswa dengan ID ${siswaDoc.id} di kelas ${kelas} tidak memiliki NIS, dilewati.`, 'warning');
                     continue;
                }

                statusEl.textContent = `Mengarsipkan absensi untuk ${siswa.nama} (${siswa.nis})...`;

                // 1. Ambil semua data absensi siswa ini dari collectionGroup
                const attendanceSnapshot = await db.collectionGroup('data')
                                                   .where('nis', '==', siswa.nis)
                                                   .get();

                if (!attendanceSnapshot.empty) {
                    // Buat batch untuk memindahkan data absensi ke arsip
                    const archiveBatch = db.batch();
                    let countInBatch = 0;
                    attendanceSnapshot.forEach(attDoc => {
                        // Tentukan path arsip: /arsip_absensi/{nis}/riwayat/{tanggal}_{metode atau ID unik}
                        // Kita bisa gunakan ID dokumen absensi asli sebagai ID di arsip agar unik
                        const archiveDocId = attDoc.id;
                        const newArchiveRef = db.collection('arsip_absensi').doc(siswa.nis)
                                                .collection('riwayat').doc(archiveDocId);
                        archiveBatch.set(newArchiveRef, attDoc.data()); // Pindahkan data
                        countInBatch++;
                        // Firestore batch limit adalah 500 operasi
                        // Jika lebih dari itu, commit batch dan buat baru (jarang terjadi per siswa)
                    });

                    await archiveBatch.commit();
                    totalAttendanceArchived += countInBatch;
                    logMessage(`Berhasil mengarsipkan ${countInBatch} data absensi untuk ${siswa.nama}.`, 'success');
                } else {
                    logMessage(`Tidak ada data absensi ditemukan untuk diarsipkan bagi ${siswa.nama}.`, 'info');
                }

                // 2. Hapus data siswa dari koleksi 'siswa' aktif
                statusEl.textContent = `Menghapus profil siswa ${siswa.nama}...`;
                await db.collection('siswa').doc(kelas).collection('data').doc(siswa.nis).delete();
                totalStudentsDeleted++;
                logMessage(`Profil siswa ${siswa.nama} (${siswa.nis}) berhasil dihapus dari daftar aktif.`, 'success');

                 // Beri jeda sedikit antar siswa jika perlu
                 // await new Promise(resolve => setTimeout(resolve, 50));
            }
        }

        statusEl.textContent = `Proses kelulusan selesai! Total ${totalStudentsDeleted} siswa dari ${totalStudentsProcessed} diproses berhasil diluluskan. ${totalAttendanceArchived} catatan absensi diarsipkan.`;
        statusEl.className = 'status-text log-success'; // Style success
        showToast('Proses kelulusan selesai!', 'success');
        logMessage(`PROSES KELULUSAN SELESAI. Siswa: ${totalStudentsDeleted}, Arsip Absensi: ${totalAttendanceArchived}`, 'success');

    } catch (error) {
        console.error("Gagal menjalankan proses kelulusan:", error);
        statusEl.textContent = `Terjadi kesalahan: ${error.message}. Lihat konsol (F12) untuk detail.`;
        statusEl.className = 'status-text log-error'; // Style error
        showToast('Proses kelulusan gagal. Cek konsol.', 'error');
        logMessage(`ERROR KELULUSAN: ${error.message}`, 'error');
    } finally {
        // Selalu aktifkan kembali tombol
        btn.disabled = false;
    }
}

/**
 * Menangani proses kenaikan tingkat siswa (X -> XI, XI -> XII).
 * Memindahkan data siswa antar koleksi kelas di Firestore.
 */
async function handlePromotion() {
    if (!confirm("PENTING! Anda akan memindahkan data siswa: Kelas X -> XI dan Kelas XI -> XII. Pastikan proses KELULUSAN kelas XII sudah SELESAI dijalankan SEBELUMNYA. Aksi ini mengubah data permanen. Lanjutkan?")) return;

    const statusEl = document.getElementById('promote-status');
    const btn = document.getElementById('promote-btn');

    if(!statusEl || !btn) {
        console.error("Elemen UI untuk proses kenaikan kelas tidak ditemukan.");
        return;
    }

    btn.disabled = true;
    statusEl.textContent = 'Memulai proses kenaikan kelas...';
    statusEl.className = 'status-text log-info'; // Style info

    // Definisikan pemetaan kenaikan kelas (Sumber -> Target)
    // Sesuaikan ini dengan struktur kelas di sekolah Anda
    const promotionMap = {
        // Kelas XI -> XII
        'XI_AP_1': 'XII_AP_1',
        'XI_AP_2': 'XII_AP_2',
        'XI_KULINER': 'XII_KULINER_1', // Asumsi XI KULINER naik ke XII KULINER 1
        // 'XI_KULINER': 'XII_KULINER_2', // Jika ada pembagian kelas XII
        'XI_BANK': 'XII_BANK',
        'XI_ULP': 'XII_ULP',
        // Kelas X -> XI
        'X_AP': 'XI_AP_1', // Asumsi X AP naik ke XI AP 1
        // 'X_AP': 'XI_AP_2', // Jika ada pembagian kelas XI
        'X_KULINER': 'XI_KULINER',
        'X_BANK': 'XI_BANK',
        'X_ULP': 'XI_ULP'
        // Tambahkan pemetaan lain jika ada
    };

    // Tentukan urutan proses (dari tingkat tertinggi dulu untuk menghindari penimpaan)
    const promotionOrder = [
        // Proses kelas XI ke XII dulu
        'XI_AP_1', 'XI_AP_2', 'XI_KULINER', 'XI_BANK', 'XI_ULP',
        // Baru proses kelas X ke XI
        'X_AP', 'X_KULINER', 'X_BANK', 'X_ULP'
    ].filter(kelas => window.MASTER_KELAS_LIST.includes(kelas)); // Hanya proses kelas yang ada di master list

    if (promotionOrder.length === 0) {
        showToast("Tidak ada kelas sumber yang valid ditemukan untuk kenaikan kelas.", "warning");
        statusEl.textContent = 'Tidak ada kelas yang perlu diproses.';
         btn.disabled = false;
        return;
    }

    let totalMoved = 0;
    let errorsOccurred = false;

    try {
        logMessage("Memulai kenaikan kelas...", 'info');
        for (const sourceClass of promotionOrder) {
            const targetClass = promotionMap[sourceClass];
            // Lewati jika tidak ada target atau target tidak ada di master list
            if (!targetClass || !window.MASTER_KELAS_LIST.includes(targetClass)) {
                 logMessage(`Pemetaan untuk ${sourceClass} tidak ditemukan atau target ${targetClass} tidak valid. Dilewati.`, 'warning');
                 continue;
            }

            statusEl.textContent = `Memindahkan siswa dari ${sourceClass.replace(/_/g,' ')} ke ${targetClass.replace(/_/g,' ')}...`;
            logMessage(`Memproses: ${sourceClass} -> ${targetClass}`, 'info');

            const siswaSnapshot = await db.collection('siswa').doc(sourceClass).collection('data').get();

            if (siswaSnapshot.empty) {
                logMessage(`Tidak ada siswa di kelas ${sourceClass}. Dilewati.`, 'info');
                continue; // Lanjut ke kelas berikutnya
            }

            // Gunakan batch untuk memindahkan siswa
            const batch = db.batch();
            let countInClass = 0;
            siswaSnapshot.forEach(doc => {
                const siswaData = doc.data();
                if (siswaData.nis) { // Pastikan NIS ada
                     // Path dokumen baru di kelas target
                    const newSiswaRef = db.collection('siswa').doc(targetClass).collection('data').doc(siswaData.nis);
                    // Update data siswa dengan kelas baru
                    const updatedSiswaData = { ...siswaData, kelas: targetClass };
                    // Set data di lokasi baru
                    batch.set(newSiswaRef, updatedSiswaData);
                    // Hapus data dari lokasi lama
                    batch.delete(doc.ref);
                    countInClass++;
                } else {
                     logMessage(`[PERINGATAN] Siswa ${doc.id} di ${sourceClass} tanpa NIS dilewati.`, 'warning');
                }
            });

            // Commit batch untuk kelas ini
            if (countInClass > 0) {
                 await batch.commit();
                 totalMoved += countInClass;
                 logMessage(`Berhasil memindahkan ${countInClass} siswa dari ${sourceClass} ke ${targetClass}.`, 'success');
            } else {
                 logMessage(`Tidak ada siswa valid untuk dipindahkan dari ${sourceClass}.`, 'info');
            }
             // Jeda singkat
             // await new Promise(resolve => setTimeout(resolve, 100));
        }

        statusEl.textContent = `Proses kenaikan kelas berhasil diselesaikan! Total ${totalMoved} siswa dipindahkan.`;
        statusEl.className = 'status-text log-success';
        showToast('Kenaikan kelas selesai!', 'success');
        logMessage(`KENAIKAN KELAS SELESAI. Total siswa dipindahkan: ${totalMoved}`, 'success');

    } catch (error) {
        console.error("Gagal menjalankan kenaikan kelas:", error);
        statusEl.textContent = `Terjadi kesalahan saat kenaikan kelas: ${error.message}. Cek konsol.`;
        statusEl.className = 'status-text log-error';
        showToast('Kenaikan kelas gagal. Cek konsol.', 'error');
        logMessage(`ERROR KENAIKAN KELAS: ${error.message}`, 'error');
        errorsOccurred = true;
    } finally {
        // Selalu aktifkan kembali tombol
        btn.disabled = false;
         // Refresh daftar kelas aktif jika proses berhasil sebagian atau seluruhnya
        if (!errorsOccurred && typeof window.loadActiveKelasList === 'function') {
             await window.loadActiveKelasList();
             logMessage("Daftar kelas aktif di-refresh.", 'info');
        }
    }
}


/**
 * Mengambil semua NIS yang ada dari siswa kelas aktif (non-X) untuk validasi duplikat.
 * @returns {Promise<Map<string, string>>} - Promise yang resolve dengan Map { nis => "nama (Kelas)" }.
 */
async function getAllExistingNis() {
    const existingNis = new Map(); // Gunakan Map untuk menyimpan info tambahan
    // Ambil kelas aktif dari window, filter hanya XI dan XII
    const activeClasses = (window.KELAS_LIST || []).filter(k => k.startsWith('XI_') || k.startsWith('XII_'));
    logMessage(`Memeriksa NIS yang ada di kelas: ${activeClasses.join(', ')}`, 'info');

    try {
        const fetchPromises = activeClasses.map(kelas =>
            db.collection('siswa').doc(kelas).collection('data').get()
        );
        const snapshots = await Promise.all(fetchPromises);

        snapshots.forEach(snapshot => {
            snapshot.forEach(doc => {
                const siswa = doc.data();
                if (siswa.nis && !existingNis.has(siswa.nis)) { // Hanya tambahkan jika belum ada
                    existingNis.set(siswa.nis, `${siswa.nama || '?'} (Kelas ${siswa.kelas?.replace(/_/g, ' ') || '?'})`);
                }
                 // Jika NIS sudah ada, tidak perlu ditimpa (NIS harus unik)
            });
        });
        logMessage(`Ditemukan ${existingNis.size} NIS unik di kelas XI dan XII.`, 'info');
        return existingNis;
    } catch (error) {
        logMessage(`Gagal mengambil data NIS yang ada: ${error.message}`, 'error');
        throw error; // Lemparkan error agar proses impor berhenti
    }
}


/**
 * Menangani proses impor data siswa baru (Kelas X) dari file yang sudah diproses.
 * Termasuk validasi duplikasi NIS dengan data siswa kelas XI & XII yang ada.
 */
async function handleNewStudentImport() {
    // Validasi data dari file
    if (!newStudentDataFromFile || newStudentDataFromFile.length === 0) {
        showToast("Tidak ada data siswa dari file untuk diimpor. Silakan unggah file Excel/CSV terlebih dahulu.", "error");
        return;
    }
    if (!confirm(`Anda akan mengimpor ${newStudentDataFromFile.length} data siswa baru (Kelas X). Sistem akan memeriksa duplikasi NIS dengan siswa kelas XI & XII yang sudah ada. Lanjutkan?`)) return;

    const statusEl = document.getElementById('import-status');
    const btn = document.getElementById('import-new-btn');
    const uploadAreaText = document.querySelector('#upload-area p');

     if (!statusEl || !btn || !uploadAreaText) {
         console.error("Elemen UI untuk impor siswa baru tidak lengkap.");
         return;
     }

    btn.disabled = true;
    statusEl.textContent = 'Memulai validasi duplikasi NIS... Mengambil data siswa kelas XI & XII...';
    statusEl.className = 'status-text log-info';
    logMessage("Memulai impor siswa baru...", 'info');

    try {
        // 1. Ambil semua NIS yang sudah ada di kelas XI & XII
        const existingNisMap = await getAllExistingNis();
        statusEl.textContent = `Ditemukan ${existingNisMap.size} siswa aktif di kelas XI/XII. Memeriksa duplikasi...`;

        // 2. Periksa duplikasi NIS antara data baru dan data yang ada
        const duplicates = [];
        const nisInNewData = new Set(); // Cek duplikat dalam file itu sendiri
        const validStudentsToImport = [];

        for (const siswaBaru of newStudentDataFromFile) {
            // Cek duplikat dalam file yang sama
            if (nisInNewData.has(siswaBaru.nis)) {
                 duplicates.push(`NIS ${siswaBaru.nis} (${siswaBaru.nama}) duplikat DALAM FILE.`);
                 continue; // Jangan proses duplikat internal
            }
            nisInNewData.add(siswaBaru.nis);

            // Cek duplikat dengan data kelas XI/XII
            if (existingNisMap.has(siswaBaru.nis)) {
                duplicates.push(`NIS ${siswaBaru.nis} (${siswaBaru.nama}) sudah digunakan oleh ${existingNisMap.get(siswaBaru.nis)}.`);
            } else {
                 // Hanya tambahkan siswa yang NIS-nya unik
                 validStudentsToImport.push(siswaBaru);
            }
        }

        // 3. Jika ada duplikat, hentikan proses dan tampilkan error
        if (duplicates.length > 0) {
            const errorMessage = `Impor Dibatalkan! Ditemukan ${duplicates.length} masalah NIS:\n- ${duplicates.join('\n- ')}\n\nPerbaiki file Excel/CSV Anda dan unggah ulang.`;
            alert(errorMessage); // Tampilkan alert agar mudah dibaca oleh admin
            logMessage(`Impor dibatalkan karena duplikasi NIS:\n- ${duplicates.join('\n- ')}`, 'error');
            throw new Error(`Ditemukan ${duplicates.length} duplikasi/masalah NIS.`);
        }

        // 4. Jika tidak ada duplikat, lanjutkan proses impor
        if (validStudentsToImport.length === 0) {
             throw new Error("Tidak ada data siswa baru yang valid untuk diimpor setelah validasi.");
        }

        statusEl.textContent = `Validasi NIS berhasil. Tidak ada duplikasi. Memulai impor ${validStudentsToImport.length} siswa baru...`;
        logMessage(`Validasi NIS berhasil. Siap mengimpor ${validStudentsToImport.length} siswa baru...`, 'info');

        // Gunakan batch untuk efisiensi
        const batch = db.batch();
        let totalImported = 0;

        // Kelompokkan berdasarkan kelas untuk logging (opsional)
        const groupedByClass = validStudentsToImport.reduce((acc, siswa) => {
            acc[siswa.kelas] = acc[siswa.kelas] || [];
            acc[siswa.kelas].push(siswa);
            return acc;
        }, {});

        for (const [kelas, daftarSiswa] of Object.entries(groupedByClass)) {
            logMessage(`Mengimpor ${daftarSiswa.length} siswa ke kelas ${kelas}...`, 'info');
            for (const siswa of daftarSiswa) {
                 // Path dokumen siswa baru
                const siswaRef = db.collection('siswa').doc(kelas).collection('data').doc(siswa.nis);
                // Data yang disimpan (NIS, Nama, Kelas)
                // qrcodeBase64 akan dibuat nanti jika diperlukan
                batch.set(siswaRef, { nis: siswa.nis, nama: siswa.nama, kelas: kelas });
                totalImported++;
            }
        }

        // Commit batch
        await batch.commit();

        statusEl.textContent = `Impor selesai! Berhasil menambahkan ${totalImported} siswa baru ke kelas X.`;
        statusEl.className = 'status-text log-success';
        showToast('Impor siswa baru berhasil!', 'success');
        logMessage(`IMPOR SISWA BARU SELESAI. Total diimpor: ${totalImported}`, 'success');

        // Reset state upload setelah berhasil
        newStudentDataFromFile = null;
        btn.style.display = 'none'; // Sembunyikan tombol impor lagi
        uploadAreaText.textContent = "Unggah file Excel/CSV baru jika perlu.";


    } catch (error) {
        console.error('Gagal mengimpor siswa baru:', error);
        statusEl.textContent = `Error Impor: ${error.message}`;
        statusEl.className = 'status-text log-error';
        showToast(`Impor Gagal: ${error.message}`, 'error');
        logMessage(`ERROR IMPOR SISWA BARU: ${error.message}`, 'error');
        // Jangan reset newStudentDataFromFile agar user tidak perlu upload ulang jika hanya error saat commit
    } finally {
        // Selalu aktifkan kembali tombol jika masih terlihat
        if (btn.style.display !== 'none') {
             btn.disabled = false;
        }
    }
}


// Asumsi fungsi showToast dan logMessage ada (atau dari main.js)
// Asumsi variabel global db dan MASTER_KELAS_LIST ada (dari firebase.js dan main.js)
// Asumsi library XLSX sudah dimuat di HTML
