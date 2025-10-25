/*
 * Nama File: components.js
 * Deskripsi: Modul terpusat untuk membuat komponen UI yang dapat digunakan kembali.
 * Versi: 1.0 (Implementasi Awal)
*/

// Daftar menu untuk setiap peran
const navLinks = {
    admin: [
        { href: 'admin.html', icon: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', polyline: '9 22 9 12 15 12 15 22', label: 'Dashboard' },
        { href: 'laporan-insiden.html', icon: 'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z', line1: '12 9 12 13', line2: '12 17 12.01 17', label: 'Insiden' },
        { href: 'konfirmasi.html', icon: 'M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3', label: 'Konfirmasi' },
        { href: 'rekap.html', icon: 'M2 17l10 5 10-5', path1: 'M2 12l10 5 10-5', path2: 'M12 2L2 7l10 5 10-5-10-5z', label: 'Laporan' },
        { href: 'siswa.html', icon: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2', circle: '9 7 4', path: 'M23 21v-2a4 4 0 0 0-3-3.87', path2: 'M16 3.13a4 4 0 0 1 0 7.75', label: 'Siswa' },
        { href: 'pengaturan.html', circle: '12 12 3', icon: 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z', label: 'Pengaturan' },
        { href: 'tahun-ajaran.html', icon: 'M5 22h14', path1: 'M5 2h14', path2: 'M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22', path3: 'M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2', label: 'Tahun Ajaran' }
    ],
    osis: [
        // Untuk OSIS, nav-nya sangat spesifik dan digabung dengan fitur lain, jadi lebih baik tetap di file osis.html
    ],
    wali_kelas: [
        // Wali kelas tidak punya bottom nav
    ],
    guru_piket: [
       // Guru piket tidak punya bottom nav
    ]
};

/**
 * Membuat komponen header aplikasi.
 * @param {object} options - Opsi untuk header.
 * @param {string} options.title - Judul utama header.
 * @param {string} options.subtitle - Subjudul header.
 * @param {boolean} [options.showBackButton=false] - Tampilkan tombol kembali.
 * @returns {string} - String HTML untuk komponen header.
 */
function createHeader({ title = 'Dashboard', subtitle = 'Selamat Datang', showBackButton = false }) {
    const backButtonHTML = showBackButton
        ? `<a href="javascript:history.back()" class="header-logout-btn" style="margin-left: 0; margin-right: 16px;"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg></a>`
        : `<div class="header-logo-container"><img src="https://i.imgur.com/7nRTJ42.png" alt="Logo SMK Widya Utama" class="header-logo"></div>`;

    return `
        ${backButtonHTML}
        <div>
            <h1>${title}</h1>
            <p>${subtitle}</p>
        </div>
        <a href="#" class="logout-btn header-logout-btn">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
        </a>
    `;
}

/**
 * Membuat komponen navigasi bawah (bottom-nav) aplikasi.
 * @param {string} activePage - Nama file dari halaman yang sedang aktif.
 * @param {string} role - Peran pengguna.
 * @returns {string} - String HTML untuk komponen navigasi.
 */
function createBottomNav(activePage, role) {
    const links = navLinks[role];
    if (!links || links.length === 0) {
        return '';
    }

    return links.map(link => {
        let paths = `<path d="${link.icon}"/>`;
        if (link.polyline) paths += `<polyline points="${link.polyline}"/>`;
        if (link.line1) paths += `<line x1="${link.line1.split(' ')[0]}" y1="${link.line1.split(' ')[1]}" x2="${link.line1.split(' ')[2]}" y2="${link.line1.split(' ')[3]}"/>`;
        if (link.line2) paths += `<line x1="${link.line2.split(' ')[0]}" y1="${link.line2.split(' ')[1]}" x2="${link.line2.split(' ')[2]}" y2="${link.line2.split(' ')[3]}"/>`;
        if (link.circle) paths += `<circle cx="${link.circle.split(' ')[0]}" cy="${link.circle.split(' ')[1]}" r="${link.circle.split(' ')[2]}"/>`;
        if (link.path1) paths += `<path d="${link.path1}"/>`;
        if (link.path2) paths += `<path d="${link.path2}"/>`;
        if (link.path3) paths += `<path d="${link.path3}"/>`;
        
        return `
            <a href="${link.href}" class="nav-item ${activePage === link.href ? 'active' : ''}">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    ${paths}
                </svg>
                <span>${link.label}</span>
            </a>
        `;
    }).join('');
}

