@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title Actualizar Carga Masiva Bluexpress

echo ==========================================
echo  Actualizar Carga Masiva Bluexpress
echo ==========================================
echo.

where git >nul 2>&1
if errorlevel 1 (
  echo [ERROR] No se encontro Git instalado en este equipo.
  echo Instalalo desde https://git-scm.com/download/win y vuelve a ejecutar este archivo.
  echo.
  pause
  exit /b 1
)

if not exist ".git" (
  echo [ERROR] Esta carpeta no es un repositorio Git, por lo que no se puede actualizar sola.
  echo.
  echo Para que funcione, clona el repositorio una vez con:
  echo   git clone https://github.com/Kukax/bluexpress-carga-masiva.git
  echo y luego usa "Actualizar-Carga-Masiva.bat" dentro de esa carpeta.
  echo.
  pause
  exit /b 1
)

echo Buscando actualizaciones en GitHub...
echo.
git pull --ff-only
if errorlevel 1 (
  echo.
  echo [ERROR] No se pudo actualizar automaticamente.
  echo Revisa el mensaje de arriba. Si editaste archivos de la aplicacion,
  echo guarda tus cambios o pide ayuda antes de volver a intentar.
  echo.
  pause
  exit /b 1
)

echo.
echo ==========================================
echo  Listo. La interfaz esta actualizada.
echo ==========================================
echo Abriendo Carga Masiva...
start "" "%~dp0index.html"
endlocal
