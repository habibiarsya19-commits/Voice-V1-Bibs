#!/usr/bin/env bash
set -e

cd "$(dirname "$0")"

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp .env.example .env
  echo "File .env telah dibuat dari .env.example."
  echo "Silakan isi GEMINI_API_KEY di dalam file .env, lalu jalankan ulang skrip ini."
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "Memasang dependensi pertama kali..."
  npm install
fi

if [ ! -d "dist" ]; then
  echo "Membangun versi produksi Ruang Baca..."
  npm run build
fi

echo "Menjalankan server Ruang Baca..."
exec npm run start:pc
