@echo off
setlocal
cd /d "%~dp0"
title Update GitHub Tic

set "REPO=https://github.com/galstd/tic.git"
set "BRANCH=main"

where git >nul 2>&1 || (echo Git belum terpasang: winget install Git.Git & goto selesai)
where npm >nul 2>&1 || (echo Node.js belum terpasang: winget install OpenJS.NodeJS.LTS & goto selesai)
where gh >nul 2>&1 || (echo GitHub CLI belum terpasang: winget install GitHub.cli & goto selesai)
gh auth status >nul 2>&1 || gh auth login
gh auth setup-git

if exist ".git" goto versi
echo Menghubungkan folder ini ke GitHub...
git init -b %BRANCH% || goto gagal
git remote add origin %REPO% || goto gagal
git fetch origin %BRANCH% || goto gagal
git reset origin/%BRANCH% >nul || goto gagal

:versi
echo.
findstr /c:"\"version\"" package.json
set "VER="
set /p "VER=Versi baru, misalnya 1.1.2 (Enter = tetap): "
if defined VER call npm version %VER% --no-git-tag-version --allow-same-version || goto gagal

git add -A || goto gagal
echo.
echo File yang akan di-upload:
git status --short
echo.
echo Periksa daftarnya. Huruf D artinya file akan DIHAPUS dari GitHub.
choice /c YN /m "Lanjut upload"
if errorlevel 2 goto selesai

git diff --cached --quiet && goto kirim
git commit -m "Update Tic %VER%" || goto gagal

:kirim
git pull --rebase origin %BRANCH% || goto gagal
git push -u origin %BRANCH% || goto gagal

choice /c YN /m "Build dan rilis sekarang"
if errorlevel 2 goto selesai
gh workflow run release.yml --ref %BRANCH% || goto gagal
echo Rilis dimulai. Pantau di https://github.com/galstd/tic/actions
goto selesai

:gagal
echo.
echo GAGAL. Baca pesan error di atas.

:selesai
echo.
pause
