// File ini diperlukan untuk membuat aplikasi bisa di-install (PWA)
// Untuk saat ini, isinya bisa sederhana

self.addEventListener('install', (event) => {
  console.log('Service Worker: Install');
});

self.addEventListener('fetch', (event) => {
  // Biarkan request jaringan berjalan seperti biasa
  event.respondWith(fetch(event.request));
});

