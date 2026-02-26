@echo off
title Maxxed Studio Audio Mixer
cd /d "%~dp0"

if exist "src-tauri\target\release\maxxed-mixer.exe" (
    start "" "src-tauri\target\release\maxxed-mixer.exe"
) else if exist "src-tauri\target\debug\maxxed-mixer.exe" (
    start "" "src-tauri\target\debug\maxxed-mixer.exe"
) else (
    echo.
    echo  Maxxed Studio Audio Mixer has not been built yet.
    echo  Building now... this may take a few minutes on first run.
    echo.
    set PATH=%USERPROFILE%\.cargo\bin;%PATH%
    call npm run tauri build -- --debug
    if exist "src-tauri\target\debug\maxxed-mixer.exe" (
        start "" "src-tauri\target\debug\maxxed-mixer.exe"
    ) else (
        echo  Build failed. Make sure Rust and Node.js are installed.
        pause
    )
)
