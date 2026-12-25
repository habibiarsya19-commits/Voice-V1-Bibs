# Ruang Baca — Panduan Menjadikan PC sebagai Server

Aplikasi **Ruang Baca** siap dijalankan langsung di PC (Windows, macOS, maupun Linux) sebagai server lokal yang bisa dibuka dari PC itu sendiri maupun perangkat lain dalam satu jaringan Wi-Fi/LAN.

## Persyaratan

- **Node.js 22.18 atau lebih baru** (disarankan Node.js 22 LTS terbaru)
- Kunci API Gemini (`GEMINI_API_KEY`) untuk menghasilkan suara narasi WAV

## Cara Cepat Menjalankan di PC

### 1. Siapkan Kunci API

Salin file `.env.example` menjadi `.env`, lalu isi `GEMINI_API_KEY` Anda:

```env
GEMINI_API_KEY="ISI_KUNCI_API_ANDA"
PORT=3000
HOST="0.0.0.0"
```

### 2. Jalankan Server

#### Windows (Paling Mudah)
Klik dua kali file **`start-server.bat`**. Skrip ini otomatis memasang dependensi (jika belum ada), membangun folder produksi `dist/`, dan menjalankan server.

#### Linux / macOS
```bash
chmod +x start-server.sh
./start-server.sh
```

#### Manual lewat Terminal
```bash
npm install
npm run build
npm run start:pc
```

Saat server aktif, terminal akan menampilkan alamat akses lokal dan jaringan LAN, misalnya:

```text
Ruang Baca aktif (mode server produksi)
  Lokal : http://localhost:3000
  LAN   : http://192.168.1.15:3000
```

## Membuka dari Perangkat Lain (Wi-Fi / LAN)

1. Pastikan PC server dan HP/laptop lain terhubung ke jaringan Wi-Fi/LAN yang sama.
2. Buka alamat **LAN** yang tampil di terminal (contoh: `http://192.168.1.15:3000`).
3. Jika tidak bisa terbuka di Windows, izinkan **Port 3000 (TCP)** pada **Windows Defender Firewall** (Inbound Rule).

## Memasang sebagai Aplikasi Desktop (PWA)

- Saat dibuka melalui `http://localhost:3000` di Chrome atau Edge pada PC server, Anda bisa langsung mengklik tombol **Instal Aplikasi Desktop** untuk membukanya dalam jendela terpisah seperti aplikasi desktop native.
- Untuk memasang PWA dari perangkat lain lewat jaringan LAN, browser mewajibkan koneksi HTTPS (misalnya dengan reverse proxy seperti Caddy, Nginx, atau Cloudflare Tunnel).

## Tips Jika Server Menyala Terus

- Gunakan **PM2** agar server otomatis menyala kembali bila PC di-restart:

```bash
npm install -g pm2
pm2 start "npm run start:pc" --name ruang-baca
pm2 save
pm2 startup
```

## Memperbarui Aplikasi

Setelah mengubah kode atau menarik pembaruan baru:

```bash
npm install
npm run build
```

Lalu restart server (atau `pm2 restart ruang-baca`).
