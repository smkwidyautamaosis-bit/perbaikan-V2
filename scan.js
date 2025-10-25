/*
 * Nama File: scan.js
 * Deskripsi: Logika untuk pemindaian QR Code.
 * Versi: 6.6 (Tambahkan placeholder sendToGoogleSheet)
*/

let html5QrcodeScanner;
let isProcessingScan = false;

document.addEventListener('DOMContentLoaded', function() {
    const qrReaderElement = document.getElementById("qr-reader");
    if (qrReaderElement) {
        html5QrcodeScanner = new Html5QrcodeScanner(
            "qr-reader",
            { fps: 10, qrbox: { width: 250, height: 250 } },
            false
        );

        const startScanBtn = document.getElementById('start-scan-btn');
        if (startScanBtn) {
            startScanBtn.addEventListener('click', () => {
                const scanActions = document.getElementById('scan-actions');
                const scanResult = document.getElementById('scan-result');

                if(scanActions) scanActions.style.display = 'none';
                if(scanResult) scanResult.textContent = "Arahkan kamera ke QR code...";

                html5QrcodeScanner.render(onScanSuccess, onScanFailure);
            });
        }
    }
});

function onScanFailure(error) {
    // Fungsi ini bisa diabaikan
}

async function onScanSuccess(decodedText) {
    if (isProcessingScan) return;
    isProcessingScan = true;

    const resultElement = document.getElementById('scan-result');
    if (resultElement) resultElement.textContent = `Memproses...`;

    // Validasi format QR Code
    if (!decodedText || !decodedText.startsWith('smkwu_')) {
        handleScanError('QR Code tidak valid.');
        return;
    }

    // Ekstrak informasi dari QR Code
    const parts = decodedText.split('_');
    if (parts.length < 3) { // Minimal smkwu_{kelas}_{nis}
        handleScanError('Format QR Code tidak sesuai.');
        return;
    }
    const nis = parts[parts.length - 1];
    // Gabungkan bagian tengah untuk nama kelas (jika ada underscore di nama kelas)
    const kelas = parts.slice(1, -1).join('_');
    const today = getLocalDateString(); // Fungsi dari main.js

    try {
        const attendanceRef = db.collection('absensi').doc(today).collection('data').doc(nis);
        const siswaRef = db.collection('siswa').doc(kelas).collection('data').doc(nis);

        // Ambil data absensi dan data siswa secara bersamaan
        const [attDoc, siswaDoc] = await Promise.all([attendanceRef.get(), siswaRef.get()]);

        // Periksa apakah siswa sudah absen hari ini
        if (attDoc.exists) {
            handleScanError(`Siswa ini sudah absen hari ini.`, 'warning');
            return;
        }

        // Periksa apakah data siswa ditemukan
        if (!siswaDoc.exists) {
            handleScanError(`Data siswa dengan NIS ${nis} di kelas ${kelas.replace(/_/g, ' ')} tidak ditemukan.`);
            return;
        }

        const siswaData = siswaDoc.data();

        // Tentukan status kehadiran (Hadir / Hadir (Telat))
        const now = new Date();
        const lateThreshold = new Date();
        // --- PENTING: Sesuaikan jam batas telat di sini ---
        lateThreshold.setHours(6, 30, 0, 0); // Batas telat jam 06:30:00
        // ---------------------------------------------------
        const status = now > lateThreshold ? 'Hadir (Telat)' : 'Hadir';

        // Siapkan data untuk disimpan
        const attendanceRecord = {
            nis: siswaData.nis,
            nama: siswaData.nama,
            kelas: siswaData.kelas,
            status: status,
            waktu: now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            timestamp: serverTimestamp(), // Gunakan serverTimestamp dari firebase.js
            metode: 'qr' // Tandai metode absensi
        };

        // Simpan data absensi ke Firestore
        await attendanceRef.set(attendanceRecord);

        // Berikan umpan balik sukses
        handleScanSuccess(siswaData, status);

        // Kirim data ke Google Sheet (jika diperlukan)
        sendToGoogleSheet(attendanceRecord); // Panggil fungsi placeholder

    } catch (error) {
        console.error('Error saat proses absensi:', error);
        handleScanError('Gagal memproses absensi. Cek konsol.');
    }
}

function handleScanSuccess(siswaData, status) {
    // Ucapkan selamat datang (opsional)
    speakText(`Selamat datang di Smk Widya Utama, ${siswaData.nama}`);

    // Tampilkan popup sukses
    showSuccessPopup('Absensi Berhasil', `${siswaData.nama} (${status})`);

    const resultElement = document.getElementById('scan-result');
    if (resultElement) resultElement.textContent = `Berhasil: ${siswaData.nama} (${status})`;

    // Reset state setelah beberapa detik
    setTimeout(() => {
        isProcessingScan = false;
        if(resultElement) resultElement.textContent = "Arahkan kamera ke QR code";
    }, 2500);
}

function handleScanError(message, type = 'error') {
    showToast(message, type); // Tampilkan pesan toast
    const resultElement = document.getElementById('scan-result');
    if (resultElement) resultElement.textContent = message;

    // Reset state setelah beberapa detik
    setTimeout(() => {
        isProcessingScan = false;
        if(resultElement) resultElement.textContent = "Arahkan kamera ke QR code";
    }, 2500);
}

// --- FUNGSI PLACEHOLDER untuk Google Sheet ---
// Anda perlu mengganti ini dengan implementasi Anda sendiri
// menggunakan fetch API ke Google Apps Script.
function sendToGoogleSheet(data) {
    console.log("Placeholder: Mengirim data ke Google Sheet:", data);
    // showToast("Mengirim data ke Google Sheet...", "info"); // Uncomment jika ingin ada notif
    // const GOOGLE_SHEET_URL = "URL_APPS_SCRIPT_ANDA";
    // fetch(GOOGLE_SHEET_URL, {
    //     method: 'POST',
    //     mode: 'no-cors', // Atau 'cors' jika Apps Script dikonfigurasi
    //     cache: 'no-cache',
    //     headers: {
    //         'Content-Type': 'application/json'
    //     },
    //     body: JSON.stringify(data)
    // })
    // .then(() => console.log("Data mungkin terkirim ke Google Sheet."))
    // .catch(error => console.error('Error mengirim ke Google Sheet:', error));
}

// Helper function Text-to-Speech (jika ada di file lain, pastikan ini tersedia)
// Jika tidak digunakan, bisa dihapus.
function speakText(text, callback) {
    if (!('speechSynthesis' in window)) {
        if (callback) callback();
        return;
    }
    try {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'id-ID';
        utterance.rate = 0.95; // Sedikit lebih lambat agar jelas

        utterance.onend = () => {
            if (callback) callback();
        };
        utterance.onerror = (event) => {
            console.error('SpeechSynthesisUtterance.onerror', event);
            if (callback) callback(); // Tetap jalankan callback jika error
        };

        // Coba dapatkan suara Bahasa Indonesia
        const voices = window.speechSynthesis.getVoices();
        let selectedVoice = voices.find(voice => voice.lang === 'id-ID');
        if (selectedVoice) {
            utterance.voice = selectedVoice;
        } else {
             console.warn("Suara Bahasa Indonesia tidak ditemukan, menggunakan default.");
        }

        window.speechSynthesis.cancel(); // Batalkan ucapan sebelumnya jika ada
        window.speechSynthesis.speak(utterance);
    } catch (error) {
        console.error("Gagal menjalankan Text-to-Speech:", error);
        if (callback) callback(); // Jalankan callback jika TTS gagal
    }
}
