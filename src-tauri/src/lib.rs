mod audio;

use audio::AudioManager;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::State;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AudioSession {
    id: String,
    name: String,
    icon: String,
    volume: u32,
    muted: bool,
    #[serde(rename = "peakLevel")]
    peak_level: f32,
    color: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DeviceInfo {
    #[serde(rename = "sampleRate")]
    sample_rate: String,
    #[serde(rename = "bitDepth")]
    bit_depth: String,
    format: String,
}

struct AppState {
    audio_manager: Mutex<AudioManager>,
}

#[tauri::command]
fn get_device_info(state: State<AppState>) -> Result<DeviceInfo, String> {
    let manager = state.audio_manager.lock().map_err(|e| e.to_string())?;
    manager.get_device_info()
}

#[tauri::command]
fn get_audio_sessions(state: State<AppState>) -> Result<Vec<AudioSession>, String> {
    let manager = state.audio_manager.lock().map_err(|e| e.to_string())?;
    manager.get_sessions()
}

#[tauri::command]
fn set_volume(state: State<AppState>, session_id: String, volume: u32) -> Result<(), String> {
    let manager = state.audio_manager.lock().map_err(|e| e.to_string())?;
    manager.set_session_volume(&session_id, volume)
}

#[tauri::command]
fn set_mute(state: State<AppState>, session_id: String, muted: bool) -> Result<(), String> {
    let manager = state.audio_manager.lock().map_err(|e| e.to_string())?;
    manager.set_session_mute(&session_id, muted)
}

#[tauri::command]
fn set_master_volume(state: State<AppState>, volume: u32) -> Result<(), String> {
    let manager = state.audio_manager.lock().map_err(|e| e.to_string())?;
    manager.set_master_volume(volume)
}

#[tauri::command]
fn set_master_mute(state: State<AppState>, muted: bool) -> Result<(), String> {
    let manager = state.audio_manager.lock().map_err(|e| e.to_string())?;
    manager.set_master_mute(muted)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let audio_manager = AudioManager::new();

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState {
            audio_manager: Mutex::new(audio_manager),
        })
        .invoke_handler(tauri::generate_handler![
            get_device_info,
            get_audio_sessions,
            set_volume,
            set_mute,
            set_master_volume,
            set_master_mute,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
