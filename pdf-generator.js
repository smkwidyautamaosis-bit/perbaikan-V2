/**
 * File: pdf-generator.js
 * Deskripsi: Modul untuk mengambil data siswa dan membuat PDF berisi kartu QR.
 * Versi: 2.1 (Menghapus pembuatan QR on-the-fly, mengandalkan data dari Firestore)
 */

/**
 * Fungsi utama yang dipanggil oleh tombol di halaman `siswa.html`.
 */
async function downloadAllStudentQRCards() {
    const statusEl = document.getElementById('process-status'); // Asumsi ada elemen ini di siswa.html
    const downloadBtn = document.getElementById('download-qr-pdf-btn'); // Asumsi ID tombol ini ada

    // Periksa apakah elemen ada sebelum digunakan
    const updateStatus = (msg) => {
        if (statusEl) statusEl.textContent = msg;
        else console.log("Status:", msg); // Fallback ke console jika elemen tidak ada
    };

    if (!downloadBtn) {
        showToast("Tombol download PDF tidak ditemukan.", "error");
        return;
    }

    try {
        downloadBtn.disabled = true;
        downloadBtn.textContent = 'Memproses...';
        updateStatus('Mulai mengambil data semua siswa...');

        const allStudents = await fetchAllStudentsWithQR(updateStatus); // Gunakan fungsi baru

        if (allStudents.length === 0) {
            showToast("Tidak ada data siswa (atau data QR) untuk diproses.", "warning");
            updateStatus('');
            return;
        }

        updateStatus(`Membuat PDF untuk ${allStudents.length} siswa... Mohon tunggu...`);
        // Beri sedikit waktu agar UI update (opsional)
        await new Promise(resolve => setTimeout(resolve, 50));

        await generateStudentCardsPDF(allStudents);

        updateStatus('Selesai!');
        showToast("PDF Kartu QR berhasil dibuat dan diunduh.", "success");
        setTimeout(() => updateStatus(''), 3000); // Hapus status setelah 3 detik

    } catch (error) {
        console.error("Gagal membuat PDF kartu QR:", error);
        showToast("Terjadi kesalahan saat membuat PDF. Lihat konsol.", "error");
        updateStatus(`Gagal membuat PDF: ${error.message}. Cek konsol (F12).`);
    } finally {
        downloadBtn.disabled = false;
        // Menggunakan innerHTML agar ikon bisa ditambahkan jika ada
        downloadBtn.innerHTML = 'Download Semua Kartu QR (PDF)';
    }
}


/**
 * Membuat PDF untuk satu kartu siswa saja.
 * @param {object} student - Objek data siswa tunggal (harus ada qrcodeBase64).
 */
async function generateSingleStudentCardPDF(student) {
    // Validasi input
    if (!student || !student.nama || !student.nis || !student.kelas || !student.qrcodeBase64) {
        showToast("Data siswa tidak lengkap atau QR code belum ada.", "error");
        console.error("Data siswa tidak lengkap:", student);
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: [54, 85.6] // Ukuran kartu kredit (CR80)
    });

    let logoBase64 = null;
    try {
        // Asumsi logo ada di path ini, atau gunakan URL jika online
        logoBase64 = await imageToBase64('assets/img/logo.png'); // Pastikan path benar
    } catch (e) {
        console.warn("Gagal memuat logo sekolah. Pastikan file 'assets/img/logo.png' ada. PDF dibuat tanpa logo.");
        showToast("Logo sekolah tidak ditemukan.", "warning");
    }

    const cardWidth = 54;
    const cardHeight = 85.6;

    // Gambar kartu ke dokumen PDF
    drawStudentCard(doc, 0, 0, cardWidth, cardHeight, student, logoBase64);

    // Simpan file PDF
    doc.save(`Kartu_QR_${student.nama.replace(/[^a-zA-Z0-9]/g, '_')}_${student.nis}.pdf`);
     showToast(`PDF untuk ${student.nama} berhasil dibuat.`, "success");
}


/**
 * Mengambil data semua siswa DENGAN QR CODE BASE64 dari semua kelas aktif.
 * Melewati siswa yang belum memiliki data qrcodeBase64.
 * @param {Function} updateStatus - Callback untuk memperbarui pesan status di UI.
 * @returns {Promise<Array>} - Promise yang resolve dengan array berisi data siswa yang valid.
 */
async function fetchAllStudentsWithQR(updateStatus) {
    updateStatus('Menyiapkan pengambilan data siswa...');
    const activeKelasList = window.KELAS_LIST || window.MASTER_KELAS_LIST; // Gunakan kelas aktif
    if (!activeKelasList || activeKelasList.length === 0) {
        throw new Error("Daftar kelas aktif tidak ditemukan.");
    }

    let allStudents = [];
    let missingQrCount = 0;

    for (const kelas of activeKelasList) {
        updateStatus(`Mengambil data dari kelas ${kelas.replace(/_/g, ' ')}...`);
        try {
            const snapshot = await db.collection('siswa').doc(kelas).collection('data').get();
            if (snapshot.empty) continue;

            snapshot.forEach(doc => {
                const siswa = doc.data();
                // --- PENTING: Hanya masukkan siswa yang SUDAH punya qrcodeBase64 ---
                if (siswa.qrcodeBase64 && siswa.qrcodeBase64.startsWith('data:image/png;base64,')) {
                    allStudents.push(siswa);
                } else {
                    console.warn(`Siswa ${siswa.nama} (${siswa.nis}) dilewati karena tidak memiliki QR code.`);
                    missingQrCount++;
                }
            });
        } catch (error) {
             console.error(`Gagal mengambil data untuk kelas ${kelas}:`, error);
             // Lanjutkan ke kelas berikutnya jika satu kelas gagal
        }
    }

    if (missingQrCount > 0) {
        showToast(`${missingQrCount} siswa dilewati karena belum memiliki QR code.`, "warning");
    }
    updateStatus('Data siswa berhasil diambil. Mengurutkan...');

    // Urutkan berdasarkan kelas (sesuai urutan KELAS_LIST), lalu nama
    allStudents.sort((a, b) => {
        const indexA = activeKelasList.indexOf(a.kelas);
        const indexB = activeKelasList.indexOf(b.kelas);
        if (indexA !== -1 && indexB !== -1 && indexA !== indexB) {
            return indexA - indexB;
        }
        // Fallback jika kelas tidak ada di list atau sama
        if (a.kelas < b.kelas) return -1;
        if (a.kelas > b.kelas) return 1;
        return a.nama.localeCompare(b.nama); // Urutkan nama dalam kelas yang sama
    });

    return allStudents;
}

/**
 * Membuat file PDF dari data siswa yang diberikan.
 * @param {Array} students - Array data siswa (semua harus memiliki qrcodeBase64).
 */
async function generateStudentCardsPDF(students) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4' // Ukuran kertas A4
    });

    let logoBase64 = null;
    try {
        logoBase64 = await imageToBase64('assets/img/logo.png'); // Pastikan path benar
    } catch (e) {
        console.warn("Gagal memuat logo sekolah. PDF dibuat tanpa logo.");
        // Tidak perlu toast di sini karena sudah ada di fungsi pemanggil
    }

    // Pengaturan layout kartu di halaman A4
    const cardWidth = 54;     // Lebar kartu (mm)
    const cardHeight = 85.6;  // Tinggi kartu (mm)
    const marginX = 10;       // Margin kiri/kanan halaman (mm)
    const marginY = 10;       // Margin atas/bawah halaman (mm)
    const cardsPerRow = 3;
    const cardsPerCol = 3;    // Biasanya 3x3 = 9 kartu per A4 portrait
    const cardsPerPage = cardsPerRow * cardsPerCol;

    // Hitung jarak antar kartu agar terdistribusi rata
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight(); // Tidak digunakan di sini tapi bagus untuk diketahui
    const totalCardWidth = cardsPerRow * cardWidth;
    const gapX = (pageWidth - (2 * marginX) - totalCardWidth) / (cardsPerRow - 1); // Jarak horizontal antar kartu
    const totalCardHeight = cardsPerCol * cardHeight;
    const gapY = 15; // Jarak vertikal antar kartu (bisa disesuaikan)

    let studentIndex = 0;
    let pageCount = 0;

    while (studentIndex < students.length) {
        // Tambah halaman baru jika bukan halaman pertama
        if (pageCount > 0) {
            doc.addPage();
        }
        pageCount++;

        // Loop untuk menempatkan kartu di halaman saat ini
        for (let i = 0; i < cardsPerPage; i++) {
            if (studentIndex >= students.length) break; // Berhenti jika semua siswa sudah diproses

            const student = students[studentIndex];
            const row = Math.floor(i / cardsPerRow); // Baris ke- (0, 1, 2)
            const col = i % cardsPerRow;             // Kolom ke- (0, 1, 2)

            // Hitung posisi X dan Y untuk kartu saat ini
            const x = marginX + (col * (cardWidth + gapX));
            const y = marginY + (row * (cardHeight + gapY));

            // Gambar kartu siswa
            drawStudentCard(doc, x, y, cardWidth, cardHeight, student, logoBase64);

            studentIndex++; // Pindah ke siswa berikutnya
        }
    }

    // Simpan file PDF
    doc.save('Kartu_QR_Siswa_SMK_Widya_Utama.pdf');
}

/**
 * Menggambar satu kartu siswa pada dokumen PDF.
 * @param {jsPDF} doc - Instance jsPDF.
 * @param {number} x - Posisi X kartu (pojok kiri atas).
 * @param {number} y - Posisi Y kartu (pojok kiri atas).
 * @param {number} w - Lebar kartu.
 * @param {number} h - Tinggi kartu.
 * @param {object} student - Data siswa (harus ada qrcodeBase64).
 * @param {string|null} logoBase64 - Data base64 logo, bisa null.
 */
function drawStudentCard(doc, x, y, w, h, student, logoBase64) {
    // Gambar border kartu (opsional)
    doc.setDrawColor(200, 200, 200); // Warna abu-abu muda
    doc.setLineWidth(0.2);
    doc.roundedRect(x, y, w, h, 2, 2, 'D'); // 'D' = Draw border only

    // Tambahkan logo jika ada
    if (logoBase64) {
        try {
            const logoHeight = 10; // Ukuran tinggi logo (mm)
            const aspectRatio = 1; // Asumsi logo persegi, sesuaikan jika perlu
            const logoWidth = logoHeight * aspectRatio;
            doc.addImage(logoBase64, 'PNG', x + (w - logoWidth) / 2, y + 4, logoWidth, logoHeight);
        } catch (logoError) {
             console.error("Gagal menambahkan logo ke kartu PDF:", logoError);
             // Tidak perlu menampilkan error di kartu, cukup di konsol
        }
    }

    // Tambahkan teks Header
    const headerY = logoBase64 ? y + 18 : y + 8; // Posisi Y header tergantung ada logo atau tidak
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(30, 30, 30);
    doc.text('KARTU ABSENSI SISWA', x + w / 2, headerY, { align: 'center' });
    doc.setFontSize(6);
    doc.text('SMK WIDYA UTAMA', x + w / 2, headerY + 3, { align: 'center' });

    // Tambahkan QR Code
    if (student.qrcodeBase64 && student.qrcodeBase64.startsWith('data:image/png;base64,')) {
        try {
            const qrSize = 35; // Ukuran QR code (mm)
            const qrY = headerY + 7; // Posisi Y QR code
            doc.addImage(student.qrcodeBase64, 'PNG', x + (w - qrSize) / 2, qrY, qrSize, qrSize);
        } catch (imgError) {
             console.error(`Error adding QR for ${student.nama}:`, imgError);
             // Tampilkan pesan error di kartu jika QR gagal dimuat
             doc.setFontSize(8);
             doc.setTextColor(255, 0, 0); // Merah
             doc.text('QR Error', x + w / 2, headerY + 24, { align: 'center' });
        }
    } else {
        // Jika qrcodeBase64 tidak ada atau tidak valid
        doc.setFontSize(8);
        doc.setTextColor(255, 0, 0); // Merah
        doc.text('QR Belum Dibuat', x + w / 2, headerY + 24, { align: 'center' });
    }

    // Tambahkan Nama, NIS, Kelas
    const detailY = headerY + 48; // Posisi Y untuk detail teks (setelah QR)
    doc.setTextColor(30, 30, 30);
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(8); // Ukuran font nama sedikit lebih besar
    // Potong nama jika terlalu panjang
    doc.text(truncateText(student.nama, 28), x + w / 2, detailY, { align: 'center' });

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7); // Ukuran font lebih kecil untuk NIS dan Kelas
    doc.text(`NIS: ${student.nis}`, x + w / 2, detailY + 4, { align: 'center' });
    doc.text(`Kelas: ${student.kelas.replace(/_/g, ' ')}`, x + w / 2, detailY + 7, { align: 'center' });
}

/**
 * Helper untuk mengubah URL/path gambar menjadi format Base64.
 * @param {string} url - URL atau path lokal gambar.
 * @returns {Promise<string>} - Promise yang resolve dengan data base64.
 */
function imageToBase64(url) {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.onload = function() {
            if (xhr.status === 200) {
                const reader = new FileReader();
                reader.onloadend = function() {
                    resolve(reader.result);
                };
                reader.onerror = (e) => reject(new Error("Gagal membaca blob gambar: " + e));
                reader.readAsDataURL(xhr.response);
            } else {
                reject(new Error(`Gagal memuat gambar '${url}': Status ${xhr.status}`));
            }
        };
        xhr.onerror = (e) => reject(new Error(`Kesalahan jaringan saat memuat gambar '${url}'. Pastikan path/URL benar.`));
        xhr.open('GET', url);
        xhr.responseType = 'blob';
        xhr.send();
    });
}

/**
 * Memotong teks jika terlalu panjang dan menambahkan elipsis (...).
 * @param {string} text - Teks input.
 * @param {number} maxLength - Panjang maksimum karakter.
 * @returns {string} - Teks yang sudah dipotong jika perlu.
 */
function truncateText(text, maxLength) {
    if (!text) return '';
    if (text.length <= maxLength) return text;
    return text.substr(0, maxLength - 3) + '...';
}
