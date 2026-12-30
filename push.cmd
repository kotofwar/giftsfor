@echo off
setlocal
cd /d "%~dp0"
title push vers GitHub

echo Ce script envoie le dossier vers TON depot GitHub (aucune limite de 100 fichiers).
echo.
set /p REPO=URL du depot (ex: https://github.com/mon-pseudo/part1.git) : 
if "%REPO%"=="" (echo URL vide & pause & exit /b 1)

set /p TOKEN=Token GitHub (fine-grained, droit Contents: Read and write) : 
if "%TOKEN%"=="" (echo Token vide & pause & exit /b 1)

set "AUTH=%REPO:https://=https://%TOKEN%@%"

git remote remove origin >nul 2>nul
git remote add origin "%REPO%"
echo.
echo Envoi en cours...
git push "%AUTH%" main:main --force
if errorlevel 1 (
  echo.
  echo Echec. Verifie : depot vide, droits Contents=Read/Write, token non expire.
  pause
  exit /b 1
)
git branch --set-upstream-to=origin/main main >nul 2>nul
echo.
echo OK : le code est sur GitHub. Sur Vercel : New Project, choisis ce depot, framework "Other".
pause
