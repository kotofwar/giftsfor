@echo off
title part1-node
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js est introuvable. Installe-le depuis https://nodejs.org/ ^(version 22 ou plus^).
  pause
  exit /b 1
)

if not exist node_modules (
  echo Installation des dependances...
  call npm install || (echo Echec de npm install & pause & exit /b 1)
)

if not exist config.json (
  echo Attention : config.json absent ^(copie de config.example.json^). Le token Telegram sera celui du kit, qui est invalide.
)

start "" http://localhost:8099/index.php
echo Serveur sur http://localhost:8099/  -  panneau : http://localhost:8099/checkout/hwk/
node tools\serve.js
pause
