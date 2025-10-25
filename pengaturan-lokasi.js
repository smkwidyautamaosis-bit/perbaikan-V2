/*
 * Nama File: pengaturan-lokasi.js
 * Deskripsi: Logika untuk halaman pengaturan lokasi sekolah oleh Admin.
 * Versi: 1.1 (Menambahkan Initializer Function)
*/

// --- FUNGSI INISIALISASI HALAMAN PENGATURAN LOKASI ---
function initializePengaturanLokasiPage() {
    // Pastikan hanya admin yang bisa mengakses
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'admin') {
        showToast('Akses ditolak.', 'error');
        setTimeout(() => { window.location.href = 'login.html'; }, 1500);
        return; // Hentikan eksekusi
    }

    loadCurrentLocationSettings(); // Muat pengaturan lokasi saat ini

    // Tambahkan event listener ke form
    const form = document.getElementById('location-form');
    if (form) {
        form.addEventListener('submit', saveLocationSettings);
    } else {
        console.error("Form 'location-form' tidak ditemukan.");
    }

    // Tambahkan event listener ke tombol 'Dapatkan Lokasi'
    const getLocationBtn = document.getElementById('get-location-btn');
    if (getLocationBtn) {
        getLocationBtn.addEventListener('click', autoFillLocation);
    } else {
        console.error("Tombol 'get-location-btn' tidak ditemukan.");
    }
}

// --- DAFTARKAN FUNGSI INISIALISASI KE OBJEK GLOBAL ---
window.pageInitializers = window.pageInitializers || {};
window.pageInitializers['pengaturan-lokasi'] = initializePengaturanLokasiPage; // Nama file tanpa .html
// ---------------------------------------------------


/**
 * Memuat pengaturan lokasi (latitude, longitude, radius) dari Firestore.
 */
async function loadCurrentLocationSettings() {
    const latInput = document.getElementById('latitude-input');
    const lonInput = document.getElementById('longitude-input');
    const radiusInput = document.getElementById('radius-input');

    // Pastikan elemen input ada
    if (!latInput || !lonInput || !radiusInput) {
         console.error("Elemen input latitude/longitude/radius tidak ditemukan.");
         showToast("Gagal memuat elemen UI.", "error");
         return;
    }

    try {
        const docRef = db.collection('settings').doc('school_location');
        const doc = await docRef.get();

        if (doc.exists) {
            const data = doc.data();
            latInput.value = data.latitude || ''; // Set nilai input
            lonInput.value = data.longitude || '';
            radiusInput.value = data.radius || 50; // Default radius 50 jika tidak ada
        } else {
            // Jika dokumen belum ada, biarkan input kosong atau set default
            radiusInput.value = 50; // Set default radius
            console.log("Dokumen pengaturan lokasi belum ada, gunakan nilai default.");
        }
    } catch (error) {
        console.error("Gagal memuat pengaturan lokasi saat ini:", error);
        showToast("Gagal memuat pengaturan lokasi. Cek konsol.", "error");
    }
}

/**
 * Menyimpan pengaturan lokasi baru ke Firestore.
 * @param {Event} e - Event submit form.
 */
async function saveLocationSettings(e) {
    e.preventDefault(); // Mencegah reload halaman

    const latInput = document.getElementById('latitude-input');
    const lonInput = document.getElementById('longitude-input');
    const radiusInput = document.getElementById('radius-input');
    const submitButton = e.target.querySelector('button[type="submit"]'); // Cari tombol submit di dalam form

    // Validasi input
    const latitude = parseFloat(latInput?.value);
    const longitude = parseFloat(lonInput?.value);
    const radius = parseInt(radiusInput?.value, 10);

    if (isNaN(latitude) || isNaN(longitude) || isNaN(radius) || radius <= 0) {
        showToast("Semua kolom (Latitude, Longitude, Radius) harus diisi dengan angka yang valid. Radius harus lebih besar dari 0.", "error");
        return;
    }

    // Update UI tombol
    if (submitButton) {
         submitButton.disabled = true;
         submitButton.textContent = 'Menyimpan...';
    }

    try {
        const docRef = db.collection('settings').doc('school_location');
        // Gunakan set (akan membuat dokumen jika belum ada, atau menimpa jika sudah ada)
        await docRef.set({
            latitude: latitude,
            longitude: longitude,
            radius: radius
        });
        showToast("Pengaturan lokasi berhasil disimpan!", "success");
    } catch (error) {
        console.error("Gagal menyimpan pengaturan lokasi:", error);
        showToast("Gagal menyimpan pengaturan. Cek konsol.", "error");
    } finally {
        // Selalu aktifkan kembali tombol
        if (submitButton) {
             submitButton.disabled = false;
             submitButton.textContent = 'Simpan Konfigurasi';
        }
    }
}

/**
 * Mengisi otomatis input latitude dan longitude menggunakan Geolocation API.
 */
function autoFillLocation() {
    const latInput = document.getElementById('latitude-input');
    const lonInput = document.getElementById('longitude-input');
    const getLocationBtn = document.getElementById('get-location-btn');

    if (!latInput || !lonInput) {
         console.error("Input latitude/longitude tidak ditemukan untuk auto-fill.");
         return;
    }

    if (!navigator.geolocation) {
        showToast("Browser Anda tidak mendukung fitur Geolocation.", "error");
        return;
    }

    // Update UI tombol
    if (getLocationBtn) {
        getLocationBtn.disabled = true;
        getLocationBtn.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Mendapatkan Lokasi...'; // Ganti teks + spinner jika ada
    }
    showToast("Mendapatkan lokasi Anda saat ini...", "info");

    navigator.geolocation.getCurrentPosition(
        (position) => {
            latInput.value = position.coords.latitude;
            lonInput.value = position.coords.longitude;
            showToast("Lokasi berhasil didapatkan!", "success");
             if (getLocationBtn) { // Kembalikan teks tombol
                  // Anda mungkin perlu menyesuaikan SVG atau ikon asli di sini
                 getLocationBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:8px;"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg> Dapatkan Lokasi Saat Ini`;
            }
        },
        (error) => {
            let message = "Gagal mendapatkan lokasi. ";
            switch(error.code) {
                case error.PERMISSION_DENIED:
                    message += "Anda menolak izin akses lokasi.";
                    break;
                case error.POSITION_UNAVAILABLE:
                    message += "Informasi lokasi tidak tersedia.";
                    break;
                case error.TIMEOUT:
                    message += "Waktu permintaan lokasi habis.";
                    break;
                default:
                    message += "Terjadi kesalahan tidak diketahui.";
                    break;
            }
            showToast(message, "error");
            if (getLocationBtn) { // Kembalikan teks tombol
                 getLocationBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:8px;"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg> Dapatkan Lokasi Saat Ini`;
            }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 } // Opsi untuk akurasi tinggi
    );

    // Aktifkan kembali tombol setelah beberapa saat (misal 5 detik),
    // karena getCurrentPosition mungkin tidak selalu memanggil callback error/success
    setTimeout(() => {
        if (getLocationBtn && getLocationBtn.disabled) {
             getLocationBtn.disabled = false;
             getLocationBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:8px;"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg> Dapatkan Lokasi Saat Ini`;
        }
    }, 10000); // Timeout 10 detik
}
