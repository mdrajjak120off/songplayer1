@echo off
setlocal enabledelayedexpansion

REM ============================================================================
REM  SonicTube — Automated Windows Android APK Builder
REM  Runs from inside android-apk/ and keeps the main React web app separate.
REM  Final APK output:
REM    android-apk\android\app\build\outputs\apk\debug\app-debug.apk
REM ============================================================================

set "APK_DIR=%~dp0"
if "%APK_DIR:~-1%"=="\" set "APK_DIR=%APK_DIR:~0,-1%"
for %%I in ("%APK_DIR%\..") do set "ROOT_DIR=%%~fI"

echo.
echo ============================================================================
echo  SonicTube Android Debug APK Build
echo  Project Root : %ROOT_DIR%
echo  APK Folder   : %APK_DIR%
echo ============================================================================
echo.

REM ----------------------------------------------------------------------------
REM  1. Build the main web app in project root (outputs to ..\dist)
REM ----------------------------------------------------------------------------
echo [1/5] Building web app (npm run build)...
pushd "%ROOT_DIR%"
if not exist "node_modules" (
  echo Installing root web app dependencies...
  call npm install
  if errorlevel 1 (
    echo ERROR: Failed to install root web app dependencies.
    popd
    exit /b 1
  )
)
call npm run build
if errorlevel 1 (
  echo ERROR: Web app build failed.
  popd
  exit /b 1
)
popd

if not exist "%ROOT_DIR%\dist\index.html" (
  echo ERROR: Expected build output at "%ROOT_DIR%\dist\index.html" was not found.
  exit /b 1
)

REM ----------------------------------------------------------------------------
REM  2. Copy compiled dist/ snapshot into android-apk\dist (for inspection)
REM     Note: capacitor.config.ts also points directly to ../dist.
REM ----------------------------------------------------------------------------
echo.
echo [2/5] Copying dist\ snapshot to android-apk\dist\...
if exist "%APK_DIR%\dist" rmdir /s /q "%APK_DIR%\dist"
xcopy "%ROOT_DIR%\dist" "%APK_DIR%\dist\" /E /I /Y /Q >nul
if errorlevel 1 (
  echo ERROR: Failed to copy dist\ directory.
  exit /b 1
)

REM ----------------------------------------------------------------------------
REM  3. Install Capacitor dependencies inside android-apk\
REM ----------------------------------------------------------------------------
echo.
echo [3/5] Installing Capacitor dependencies in android-apk\...
pushd "%APK_DIR%"
if not exist "node_modules" (
  call npm install
  if errorlevel 1 (
    echo ERROR: Failed to install Capacitor dependencies in android-apk\.
    popd
    exit /b 1
  )
)

REM ----------------------------------------------------------------------------
REM  4. Create Android project if missing, then sync web build into Capacitor
REM ----------------------------------------------------------------------------
echo.
echo [4/5] Syncing web build with Capacitor Android...
if not exist "android" (
  echo Android project not found yet — running "npx cap add android"...
  call npx cap add android
  if errorlevel 1 (
    echo ERROR: Failed to add Capacitor Android platform.
    popd
    exit /b 1
  )
)
call npx cap sync android
if errorlevel 1 (
  echo ERROR: Failed to sync Capacitor Android.
  popd
  exit /b 1
)

REM ----------------------------------------------------------------------------
REM  5. Build Debug APK with Gradle
REM ----------------------------------------------------------------------------
echo.
echo [5/5] Running Gradle assembleDebug...
pushd "%APK_DIR%\android"
if not exist "gradlew.bat" (
  echo ERROR: gradlew.bat not found inside "%APK_DIR%\android".
  popd
  popd
  exit /b 1
)
call gradlew.bat assembleDebug
if errorlevel 1 (
  echo ERROR: Gradle assembleDebug failed. Ensure JDK 17 and Android SDK are configured.
  popd
  popd
  exit /b 1
)
popd
popd

set "APK_OUTPUT=%APK_DIR%\android\app\build\outputs\apk\debug\app-debug.apk"
echo.
echo ============================================================================
if exist "%APK_OUTPUT%" (
  echo  SUCCESS! SonicTube Debug APK is ready:
  echo  %APK_OUTPUT%
) else (
  echo  Build finished, but APK was not found at:
  echo  %APK_OUTPUT%
)
echo ============================================================================
echo.
endlocal
