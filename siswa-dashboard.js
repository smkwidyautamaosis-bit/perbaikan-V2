/*
 * Nama File: siswa-dashboard.js
 * Deskripsi: Logika untuk halaman dasbor siswa, termasuk absensi berbasis lokasi.
*/

document.addEventListener('DOMContentLoaded', () => {
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'siswa') {
        window.location.href = 'login.html';
        return;
    }

    displayStudentInfo(user);
    checkAttendanceStatus(user.username); // username siswa adalah NIS

    const scanBtn = document.getElementById('scan-btn');
    if (scanBtn) {
        scanBtn.addEventListener('click', startAttendanceProcess);
    }
});

function displayStudentInfo(user) {
    document.getElementById('siswa-name').textContent = user.name;
    document.getElementById('siswa-details').textContent = `${user.username} - ${user.kelas.replace(/_/g, ' ')}`;
}

async function checkAttendanceStatus(nis) {
    const today = getLocalDateString();
    const statusText = document.getElementById('status-text');
    const scanBtn = document.getElementById('scan-btn');

    try {
        const attendanceRef = db.collection('absensi').doc(today).collection('data').doc(nis);
        const doc = await attendanceRef.get();

        if (doc.exists) {
            const data = doc.data();
            const statusClass = data.status === 'Hadir (Telat)' ? 'status-telat' : 'status-hadir';
            statusText.innerHTML = `Anda sudah absen hari ini: <span class="status ${statusClass}">${data.status}</span> pukul ${data.waktu}`;
            scanBtn.disabled = true;
            scanBtn.textContent = "Sudah Absen";
        } else {
            statusText.textContent = "Anda belum melakukan absensi hari ini.";
            scanBtn.disabled = false;
        }
    } catch (error) {
        console.error("Gagal memeriksa status absensi:", error);
        statusText.textContent = "Gagal memeriksa status. Coba muat ulang.";
    }
}

async function startAttendanceProcess() {
    const scanBtn = document.getElementById('scan-btn');
    scanBtn.disabled = true;
    scanBtn.textContent = "Memvalidasi Lokasi...";

    try {
        const schoolConfig = await getSchoolConfig();
        if (!schoolConfig.latitude || !schoolConfig.longitude) {
            throw new Error("Konfigurasi lokasi sekolah belum diatur oleh Admin.");
        }

        const userPosition = await getCurrentPosition();
        const distance = calculateDistance(
            userPosition.coords.latitude,
            userPosition.coords.longitude,
            schoolConfig.latitude,
            schoolConfig.longitude
        );

        if (distance <= schoolConfig.radius) {
            showToast("Lokasi valid. Silakan pindai QR Code.", "success");
            scanBtn.textContent = "Pindai QR Code";
            startQrScanner();
        } else {
            throw new Error(`Anda berada ${distance.toFixed(0)} meter dari sekolah. Anda harus berada di dalam area sekolah untuk absen.`);
        }
    } catch (error) {
        showToast(error.message, "error");
        scanBtn.disabled = false;
        scanBtn.textContent = "Pindai untuk Absen";
    }
}

async function getSchoolConfig() {
    const docRef = db.collection('settings').doc('school_location');
    const doc = await docRef.get();
    if (doc.exists) {
        return doc.data();
    }
    return {};
}

function getCurrentPosition() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error("Browser Anda tidak mendukung Geolocation."));
            return;
        }
        navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
        });
    });
}

function calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371e3; // meter
    const φ1 = lat1 * Math.PI / 180;
    const φ2 = lat2 * Math.PI / 180;
    const Δφ = (lat2 - lat1) * Math.PI / 180;
    const Δλ = (lon2 - lon1) * Math.PI / 180;

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
              Math.cos(φ1) * Math.cos(φ2) *
              Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
}

function startQrScanner() {
    const qrReaderEl = document.getElementById('qr-reader');
    qrReaderEl.style.display = 'block';

    const html5QrCode = new Html5Qrcode("qr-reader");
    html5QrCode.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: 250 },
        async (decodedText) => {
            html5QrCode.stop();
            qrReaderEl.style.display = 'none';
            await handleQrCodeSuccess(decodedText);
        },
        (errorMessage) => {
            // Abaikan, ini berjalan terus menerus
        }
    ).catch(err => {
        showToast("Gagal memulai kamera. Pastikan Anda memberikan izin.", "error");
    });
}

async function handleQrCodeSuccess(decodedText) {
    const scanBtn = document.getElementById('scan-btn');
    scanBtn.textContent = "Memproses Absensi...";

    try {
        // Validasi QR Code (bisa disesuaikan)
        if (decodedText !== "SMKWU_ABSENSI_STATIS") {
            throw new Error("QR Code tidak valid.");
        }
        
        // Cek ID perangkat untuk mencegah titip absen
        let deviceId = localStorage.getItem('attendanceDeviceId');
        if (!deviceId) {
            deviceId = 'dev_' + Math.random().toString(36).substr(2, 9);
            localStorage.setItem('attendanceDeviceId', deviceId);
        }

        const today = getLocalDateString();
        const deviceCheckRef = db.collection('absensi').doc(today).collection('devices').doc(deviceId);
        const deviceDoc = await deviceCheckRef.get();
        if (deviceDoc.exists) {
            throw new Error("Perangkat ini sudah digunakan untuk absen hari ini.");
        }

        // Lanjutkan proses absensi
        const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
        const attendanceRef = db.collection('absensi').doc(today).collection('data').doc(user.username);

        const now = new Date();
        const lateThreshold = new Date();
        lateThreshold.setHours(6, 30, 0, 0);
        const status = now > lateThreshold ? 'Hadir (Telat)' : 'Hadir';

        const attendanceRecord = {
            nis: user.username,
            nama: user.name,
            kelas: user.kelas,
            status: status,
            waktu: now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            timestamp: serverTimestamp(),
            metode: 'mandiri_siswa'
        };

        const batch = db.batch();
        batch.set(attendanceRef, attendanceRecord);
        batch.set(deviceCheckRef, { nis: user.username, timestamp: serverTimestamp() });
        
        await batch.commit();

        showToast("Absensi berhasil!", "success");
        checkAttendanceStatus(user.username); // Perbarui UI

    } catch (error) {
        showToast(error.message, "error");
        scanBtn.disabled = false;
        scanBtn.textContent = "Pindai untuk Absen";
    }
}

