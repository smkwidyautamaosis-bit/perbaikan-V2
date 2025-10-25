/**
 * File: login.js
 * Deskripsi: Logika untuk halaman login, termasuk penguncian perangkat.
 * Versi: 3.1 (Perbaikan Promise pada Pendaftaran Perangkat)
 */

// --- FUNGSI UTILITAS LOKAL ---
function showToast(message, type = 'success') {
    const toastElement = document.getElementById('toast');
    if (!toastElement) {
        console.error("Toast Error:", message);
        alert(message);
        return;
    }
    toastElement.textContent = message;
    toastElement.className = `toast show ${type}`;
    setTimeout(() => { toastElement.className = toastElement.className.replace('show', '') }, 4000);
}

// --- EVENT LISTENER UTAMA ---
document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('login-form');
    const loader = document.getElementById('loader-container');
    const formContainer = document.getElementById('form-container');

    if (loader) loader.style.display = 'flex';
    if (formContainer) formContainer.style.display = 'none';

    const unsubscribe = auth.onAuthStateChanged(user => {
        unsubscribe();
        if (user) {
            console.log("Pengguna sudah login, mengambil data...");
            fetchUserDataAndRedirect(user.uid);
        } else {
            if (loader) loader.style.display = 'none';
            if (formContainer) formContainer.style.display = 'block';
        }
    });

    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }
});

// --- FUNGSI-FUNGSI LOGIKA ---

async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('email-input').value;
    const password = document.getElementById('password-input').value;

    try {
        const userCredential = await auth.signInWithEmailAndPassword(email, password);
        await fetchUserDataAndRedirect(userCredential.user.uid);
    } catch (error) {
        console.error("Error saat login:", error);
        let errorMessage = "Email atau password salah. Coba lagi.";
        if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password') {
            errorMessage = "Email atau password yang Anda masukkan salah.";
        } else if (error.code === 'auth/too-many-requests') {
            errorMessage = "Terlalu banyak percobaan gagal. Coba lagi nanti.";
        }
        showToast(errorMessage, 'error');
    }
}

async function fetchUserDataAndRedirect(uid) {
    try {
        const userDocRef = db.collection('users').doc(uid);
        const userDoc = await userDocRef.get();

        if (!userDoc.exists) {
            throw new Error("Data pengguna tidak ditemukan di database.");
        }

        const userData = userDoc.data();
        if (!userData.role) {
            throw new Error("Peran pengguna tidak ditemukan di database.");
        }
        
        // --- LOGIKA KUNCI PERANGKAT ---
        if (userData.role === 'siswa') {
            // PERBAIKAN DI SINI: Gunakan 'await' untuk mendapatkan hasil dari Promise
            const currentDeviceId = await getDeviceFingerprint();

            if (!userData.registeredDeviceId) {
                // Perangkat belum terdaftar, daftarkan sekarang
                await userDocRef.update({ registeredDeviceId: currentDeviceId });
                userData.registeredDeviceId = currentDeviceId; // Update data lokal
            } else if (userData.registeredDeviceId !== currentDeviceId) {
                // Perangkat tidak cocok
                throw new Error("Akun ini sudah terikat pada perangkat lain. Hubungi admin untuk reset.");
            }
        }
        // --- AKHIR LOGIKA KUNCI PERANGKAT ---

        sessionStorage.setItem('loggedInUser', JSON.stringify(userData));
        
        let destination = 'login.html';
        if (userData.role === 'admin' || userData.role === 'guru_piket' || userData.role === 'osis') {
            destination = 'admin.html';
        } else if (userData.role === 'wali_kelas') {
            destination = 'walikelas.html';
        } else if (userData.role === 'siswa') {
            destination = 'scan-siswa.html';
        } else {
            throw new Error("Peran pengguna tidak dikenali.");
        }

        showToast("Login berhasil!", "success");
        setTimeout(() => {
            window.location.href = destination;
        }, 1000);

    } catch (error) {
        console.error("Gagal memproses data pengguna:", error);
        showToast(error.message, 'error');
        await auth.signOut();
        const loader = document.getElementById('loader-container');
        const formContainer = document.getElementById('form-container');
        if (loader) loader.style.display = 'none';
        if (formContainer) formContainer.style.display = 'block';
    }
}
