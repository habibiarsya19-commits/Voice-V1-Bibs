@echo off
title Ruang Baca - Server Lokal PC
cd /d "%~dp0"

if not exist ".env" (
  if exist ".env.example" (
    copy ".env.example" ".env" >nul
    echo File .env telah dibuat dari .env.example.
    echo Silakan buka file .env, isi GEMINI_API_KEY Anda, lalu jalankan ulang file ini.
    pause
    exit /b 1
  )
)

if not exist "node_modules" (
  echo Memasang dependensi pertama kali...
  call npm install
  if errorlevel 1 pause & exit /b 1
)

if not exist "dist" (
  echo Membangun versi produksi Ruang Baca...
  call npm run build
  if errorlevel 1 pause & exit /b 1
)

echo Menjalankan server Ruang Baca...
call npm run start:pc
pause
