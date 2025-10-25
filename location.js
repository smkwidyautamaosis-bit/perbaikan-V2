/*
 * Nama File: location.js
 * Deskripsi: Helper untuk fungsi terkait geolokasi dan identifikasi perangkat.
 * Versi: 2.0 (Penambahan getDeviceFingerprint)
*/

/**
 * Membuat "sidik jari" digital yang unik untuk browser pengguna.
 * Ini menggabungkan beberapa atribut browser untuk membuat hash yang konsisten.
 * @returns {Promise<string>} Promise yang resolve dengan hash SHA-256 dari fingerprint.
 */
async function getDeviceFingerprint() {
    const components = {
        // 1. User Agent: Informasi dasar tentang browser dan OS
        userAgent: navigator.userAgent,
        // 2. Resolusi Layar: Ukuran layar pengguna
        screenResolution: `${screen.width}x${screen.height}x${screen.colorDepth}`,
        // 3. Zona Waktu: Perbedaan waktu dari UTC
        timezoneOffset: new Date().getTimezoneOffset(),
        // 4. Properti Browser Unik
        platform: navigator.platform,
        // 5. Daftar Font (jika didukung): Bisa memberikan entropi yang tinggi
        fonts: await getAvailableFonts()
    };

    // Gabungkan semua komponen menjadi satu string
    const fingerprintString = JSON.stringify(components);

    // Gunakan SubtleCrypto API untuk membuat hash yang aman (SHA-256)
    const encoder = new TextEncoder();
    const data = encoder.encode(fingerprintString);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);

    // Konversi buffer hash menjadi string heksadesimal
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

    return hashHex;
}

/**
 * Helper untuk mendeteksi font yang tersedia di browser.
 * Cek ini bersifat heuristik dan mungkin tidak 100% akurat di semua browser.
 * @returns {Promise<string[]>} Daftar font yang kemungkinan terpasang.
 */
function getAvailableFonts() {
    return new Promise(resolve => {
        // Daftar font umum untuk diperiksa
        const fontList = [
            'Arial', 'Verdana', 'Helvetica', 'Times New Roman', 'Courier New', 'Georgia',
            'Poppins', 'Roboto', 'Open Sans', 'Lato', 'Montserrat'
        ];
        
        const availableFonts = fontList.filter(font => document.fonts.check(`12px "${font}"`));
        resolve(availableFonts);
    });
}


/**
 * Mendapatkan koordinat GPS pengguna saat ini.
 * @returns {Promise<{latitude: number, longitude: number}>} Promise yang resolve dengan objek koordinat.
 */
function getCurrentLocation() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error('Geolocation tidak didukung oleh browser Anda.'));
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                resolve({
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude
                });
            },
            (error) => {
                let errorMessage = 'Gagal mendapatkan lokasi. ';
                switch (error.code) {
                    case error.PERMISSION_DENIED:
                        errorMessage += 'Anda menolak izin lokasi.';
                        break;
                    case error.POSITION_UNAVAILABLE:
                        errorMessage += 'Informasi lokasi tidak tersedia.';
                        break;
                    case error.TIMEOUT:
                        errorMessage += 'Waktu permintaan lokasi habis.';
                        break;
                    default:
                        errorMessage += 'Terjadi kesalahan tidak diketahui.';
                        break;
                }
                reject(new Error(errorMessage));
            },
            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 0
            }
        );
    });
}

/**
 * Menghitung jarak antara dua titik koordinat GPS dalam meter menggunakan formula Haversine.
 * @param {{latitude: number, longitude: number}} coords1 - Koordinat titik pertama.
 * @param {{latitude: number, longitude: number}} coords2 - Koordinat titik kedua.
 * @returns {number} Jarak dalam meter.
 */
function calculateDistance(coords1, coords2) {
    const R = 6371e3; // Radius bumi dalam meter
    const φ1 = coords1.latitude * Math.PI / 180;
    const φ2 = coords2.latitude * Math.PI / 180;
    const Δφ = (coords2.latitude - coords1.latitude) * Math.PI / 180;
    const Δλ = (coords2.longitude - coords1.longitude) * Math.PI / 180;

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
              Math.cos(φ1) * Math.cos(φ2) *
              Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c; // Jarak dalam meter
}
