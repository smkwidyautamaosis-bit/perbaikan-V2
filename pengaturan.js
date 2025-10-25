/*
 * Nama File: pengaturan.js
 * Deskripsi: Logika untuk halaman Pengaturan Aplikasi (status kelas).
 * Versi: 1.1 (Menambahkan Initializer Function)
*/

// --- FUNGSI INISIALISASI HALAMAN PENGATURAN ---
function initializePengaturanPage() {
    // Pastikan hanya admin yang bisa mengakses
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'admin') {
        showToast('Akses ditolak.', 'error');
        setTimeout(() => { window.location.href = 'login.html'; }, 1500);
        return; // Hentikan eksekusi
    }

    loadKelasSettings(); // Memuat pengaturan status kelas

    // Tambahkan event listener ke tombol simpan
    const saveBtn = document.getElementById('save-settings-btn');
    if (saveBtn) {
        saveBtn.addEventListener('click', saveKelasSettings);
    } else {
        console.error("Tombol 'save-settings-btn' tidak ditemukan.");
    }
}

// --- DAFTARKAN FUNGSI INISIALISASI KE OBJEK GLOBAL ---
window.pageInitializers = window.pageInitializers || {};
window.pageInitializers.pengaturan = initializePengaturanPage;
// ---------------------------------------------------


/**
 * Memuat status kelas dari Firestore dan menampilkannya sebagai toggle switch.
 */
async function loadKelasSettings() {
    const container = document.getElementById('kelas-settings-container');
    if (!container) {
        console.error("Elemen 'kelas-settings-container' tidak ditemukan.");
        return;
    }
    container.innerHTML = '<p style="padding: 1rem; color: var(--text-light);">Memuat pengaturan status kelas...</p>';

    try {
        const settingsRef = db.collection('settings').doc('kelas_status');
        const doc = await settingsRef.get();
        // Default ke objek kosong jika dokumen belum ada
        const settings = doc.exists ? doc.data() : {};

        // Ambil daftar kelas master dari variabel global (didefinisikan di main.js)
        const masterList = window.MASTER_KELAS_LIST || [];
        if (masterList.length === 0) {
             container.innerHTML = '<p style="padding: 1rem; color: var(--error-color);">Daftar kelas master tidak ditemukan (MASTER_KELAS_LIST di main.js kosong).</p>';
             return;
        }

        container.innerHTML = ''; // Kosongkan container sebelum mengisi

        // Urutkan daftar kelas master sebelum ditampilkan
        masterList.sort().forEach(kelas => {
            // Default: kelas aktif (true) jika statusnya tidak secara eksplisit false di settings
            const isActive = settings[kelas] !== false;

            const item = document.createElement('div');
            item.className = 'setting-item';
            item.innerHTML = `
                <span>${kelas.replace(/_/g, ' ')}</span>
                <label class="toggle-switch">
                    <input type="checkbox" class="kelas-toggle-checkbox" data-kelas="${kelas}" ${isActive ? 'checked' : ''}>
                    <span class="slider"></span>
                </label>
            `;
            container.appendChild(item);
        });

    } catch (error) {
        console.error("Gagal memuat pengaturan status kelas:", error);
        container.innerHTML = '<p style="padding: 1rem; color: var(--error-color);">Gagal memuat pengaturan. Cek konsol browser.</p>';
        showToast("Gagal memuat pengaturan kelas.", "error");
    }
}

/**
 * Menyimpan status kelas yang baru (aktif/non-aktif) ke Firestore.
 */
async function saveKelasSettings() {
    const saveBtn = document.getElementById('save-settings-btn');
    if (!saveBtn) return; // Tombol tidak ditemukan

    saveBtn.disabled = true;
    saveBtn.textContent = 'Menyimpan...';

    const newSettings = {};
    const toggles = document.querySelectorAll('.kelas-toggle-checkbox');

    // Jika tidak ada toggle ditemukan, mungkin ada masalah UI
    if (toggles.length === 0) {
         console.warn("Tidak ada toggle status kelas yang ditemukan untuk disimpan.");
         showToast("Tidak ada pengaturan untuk disimpan.", "warning");
         saveBtn.disabled = false;
         saveBtn.textContent = 'Simpan Pengaturan';
         return;
    }

    toggles.forEach(toggle => {
        const kelas = toggle.dataset.kelas;
        if (kelas) { // Pastikan dataset 'kelas' ada
             newSettings[kelas] = toggle.checked; // Simpan true jika checked, false jika tidak
        }
    });

    try {
        const settingsRef = db.collection('settings').doc('kelas_status');
        // Gunakan set dengan { merge: true } untuk update atau create jika belum ada
        await settingsRef.set(newSettings, { merge: true });

        // Hapus cache daftar kelas aktif di sessionStorage agar halaman lain memuat ulang
        sessionStorage.removeItem('activeKelasList');
        // Refresh daftar kelas aktif global di window (opsional, tergantung alur aplikasi)
        // Jika fungsi loadActiveKelasList ada di global scope (main.js):
        if (typeof window.loadActiveKelasList === 'function') {
            await window.loadActiveKelasList(); // Muat ulang daftar kelas aktif
            console.log("Daftar kelas aktif di-refresh.");
        }

        showToast("Pengaturan status kelas berhasil disimpan.", "success");
    } catch (error) {
        console.error("Gagal menyimpan pengaturan status kelas:", error);
        showToast("Gagal menyimpan pengaturan. Cek konsol.", "error");
    } finally {
        // Selalu aktifkan kembali tombol
        saveBtn.disabled = false;
        saveBtn.textContent = 'Simpan Pengaturan';
    }
}
