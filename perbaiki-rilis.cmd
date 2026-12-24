@echo off
setlocal
cd /d "%~dp0"
title Perbaiki Rilis Tic 1.1.1

if not exist ".git" (echo Taruh file ini di folder TicBrowser yang sudah dipakai update-github.cmd & goto selesai)

echo Meminta izin mengubah workflow (ikuti petunjuk di browser)...
gh auth refresh -h github.com -s workflow || goto gagal

git add .github/workflows/release.yml || goto gagal
git diff --cached --quiet && goto kirim
git commit -m "Perbaiki rilis ganda" || goto gagal

:kirim
git pull --rebase --autostash origin main || goto gagal
git push origin main || goto gagal

gh release view v1.1.1 -R galstd/tic --json assets --jq ".assets[].name" 2>nul | findstr /x "latest.yml" >nul && (echo Rilis 1.1.1 sudah lengkap, tidak ada yang perlu dihapus. & goto selesai)

echo.
echo Rilis 1.1.1 yang tidak lengkap akan dihapus lalu dibuat ulang.
choice /c YN /m "Lanjut"
if errorlevel 2 goto selesai
gh release delete v1.1.1 -R galstd/tic --cleanup-tag -y
gh workflow run release.yml -R galstd/tic --ref main || goto gagal
echo.
echo Rilis diulang. Tunggu sampai centang hijau di https://github.com/galstd/tic/actions
goto selesai

:gagal
echo.
echo GAGAL. Kirim pesan error di atas.

:selesai
echo.
pause
