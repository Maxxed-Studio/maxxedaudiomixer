use crate::{AudioSession, DeviceInfo};
use windows::core::Interface;
use windows::Win32::Media::Audio::*;
use windows::Win32::Media::Audio::Endpoints::*;
use windows::Win32::System::Com::*;

const CHANNEL_COLORS: &[&str] = &[
    "#3deb7c", "#b07cff", "#4dc9f6", "#f67019",
    "#f53794", "#acc236", "#166a8f", "#00a950",
    "#58595b", "#8549ba",
];

pub struct WinAudioManager {
    enumerator: IMMDeviceEnumerator,
}

unsafe impl Send for WinAudioManager {}
unsafe impl Sync for WinAudioManager {}

impl WinAudioManager {
    pub fn new() -> Result<Self, String> {
        unsafe {
            CoInitializeEx(None, COINIT_MULTITHREADED)
                .ok()
                .map_err(|e| format!("COM init failed: {}", e))?;

            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                    .map_err(|e| format!("Failed to create device enumerator: {}", e))?;

            Ok(WinAudioManager { enumerator })
        }
    }

    fn get_default_device(&self) -> Result<IMMDevice, String> {
        unsafe {
            self.enumerator
                .GetDefaultAudioEndpoint(eRender, eConsole)
                .map_err(|e| format!("Failed to get default device: {}", e))
        }
    }

    pub fn get_device_info(&self) -> Result<DeviceInfo, String> {
        unsafe {
            let device = self.get_default_device()?;
            let audio_client: IAudioClient = device
                .Activate(CLSCTX_ALL, None)
                .map_err(|e| format!("Failed to activate audio client: {}", e))?;

            let mix_format = audio_client
                .GetMixFormat()
                .map_err(|e| format!("Failed to get mix format: {}", e))?;

            let wfx = &*mix_format;

            // Copy packed fields to local variables to avoid unaligned access
            let samples_per_sec = wfx.nSamplesPerSec;
            let bits_per_sample = wfx.wBitsPerSample;
            let format_tag = wfx.wFormatTag;

            let sample_rate = samples_per_sec.to_string();
            let bit_depth = bits_per_sample.to_string();

            let format = if format_tag == 1 {
                "PCM".to_string()
            } else if format_tag == 3 {
                "IEEE Float".to_string()
            } else if format_tag == 0xFFFE {
                "PCM".to_string()
            } else {
                format!("0x{:04X}", format_tag)
            };

            CoTaskMemFree(Some(mix_format as *const _ as *const _));

            Ok(DeviceInfo {
                sample_rate,
                bit_depth,
                format,
            })
        }
    }

    pub fn get_sessions(&self) -> Result<Vec<AudioSession>, String> {
        unsafe {
            let device = self.get_default_device()?;

            let session_manager: IAudioSessionManager2 = device
                .Activate(CLSCTX_ALL, None)
                .map_err(|e| format!("Failed to get session manager: {}", e))?;

            let session_enum = session_manager
                .GetSessionEnumerator()
                .map_err(|e| format!("Failed to get session enumerator: {}", e))?;

            let count = session_enum
                .GetCount()
                .map_err(|e| format!("Failed to get session count: {}", e))?;

            let mut sessions = Vec::new();

            for i in 0..count {
                let session_control: IAudioSessionControl = match session_enum.GetSession(i) {
                    Ok(s) => s,
                    Err(_) => continue,
                };

                let session2: IAudioSessionControl2 = match session_control.cast() {
                    Ok(s) => s,
                    Err(_) => continue,
                };

                let is_system = session2.IsSystemSoundsSession().is_ok();

                let pid = match session2.GetProcessId() {
                    Ok(p) => p,
                    Err(_) => continue,
                };

                let display_name = match session2.GetDisplayName() {
                    Ok(pwstr) => {
                        let name_str = pwstr.to_string().unwrap_or_default();
                        if name_str.is_empty() {
                            get_process_name(pid)
                        } else {
                            name_str
                        }
                    }
                    Err(_) => get_process_name(pid),
                };

                if display_name.is_empty() && !is_system {
                    continue;
                }

                let name = if is_system {
                    "System".to_string()
                } else {
                    display_name
                };

                let volume: ISimpleAudioVolume = match session_control.cast() {
                    Ok(v) => v,
                    Err(_) => continue,
                };

                let vol_level = volume.GetMasterVolume().unwrap_or(1.0);
                let is_muted = volume
                    .GetMute()
                    .unwrap_or(windows::Win32::Foundation::BOOL(0))
                    .as_bool();

                let peak_level = match session_control.cast::<IAudioMeterInformation>() {
                    Ok(meter) => meter.GetPeakValue().unwrap_or(0.0),
                    Err(_) => 0.0,
                };

                let icon = get_app_icon(&name);
                let color_idx = sessions.len() % CHANNEL_COLORS.len();

                sessions.push(AudioSession {
                    id: format!("{}_{}", pid, i),
                    name,
                    icon,
                    volume: (vol_level * 100.0).round() as u32,
                    muted: is_muted,
                    peak_level,
                    color: CHANNEL_COLORS[color_idx].to_string(),
                });
            }

            Ok(sessions)
        }
    }

    pub fn set_session_volume(&self, session_id: &str, volume: u32) -> Result<(), String> {
        unsafe {
            let device = self.get_default_device()?;
            let session_manager: IAudioSessionManager2 = device
                .Activate(CLSCTX_ALL, None)
                .map_err(|e| format!("Activate failed: {}", e))?;

            let session_enum = session_manager
                .GetSessionEnumerator()
                .map_err(|e| format!("Enum failed: {}", e))?;

            let count = session_enum.GetCount().unwrap_or(0);
            let vol_f = (volume as f32) / 100.0;

            for i in 0..count {
                let session: IAudioSessionControl = match session_enum.GetSession(i) {
                    Ok(s) => s,
                    Err(_) => continue,
                };

                let session2: IAudioSessionControl2 = match session.cast() {
                    Ok(s) => s,
                    Err(_) => continue,
                };

                let pid = session2.GetProcessId().unwrap_or(0);
                let expected_id = format!("{}_{}", pid, i);

                if expected_id == session_id {
                    let volume_ctrl: ISimpleAudioVolume = session
                        .cast()
                        .map_err(|e| format!("Cast failed: {}", e))?;
                    volume_ctrl
                        .SetMasterVolume(vol_f, std::ptr::null())
                        .map_err(|e| format!("SetMasterVolume failed: {}", e))?;
                    return Ok(());
                }
            }

            Err("Session not found".into())
        }
    }

    pub fn set_session_mute(&self, session_id: &str, muted: bool) -> Result<(), String> {
        unsafe {
            let device = self.get_default_device()?;
            let session_manager: IAudioSessionManager2 = device
                .Activate(CLSCTX_ALL, None)
                .map_err(|e| format!("Activate failed: {}", e))?;

            let session_enum = session_manager
                .GetSessionEnumerator()
                .map_err(|e| format!("Enum failed: {}", e))?;

            let count = session_enum.GetCount().unwrap_or(0);

            for i in 0..count {
                let session: IAudioSessionControl = match session_enum.GetSession(i) {
                    Ok(s) => s,
                    Err(_) => continue,
                };

                let session2: IAudioSessionControl2 = match session.cast() {
                    Ok(s) => s,
                    Err(_) => continue,
                };

                let pid = session2.GetProcessId().unwrap_or(0);
                let expected_id = format!("{}_{}", pid, i);

                if expected_id == session_id {
                    let volume_ctrl: ISimpleAudioVolume = session
                        .cast()
                        .map_err(|e| format!("Cast failed: {}", e))?;
                    volume_ctrl
                        .SetMute(muted, std::ptr::null())
                        .map_err(|e| format!("SetMute failed: {}", e))?;
                    return Ok(());
                }
            }

            Err("Session not found".into())
        }
    }

    pub fn set_master_volume(&self, volume: u32) -> Result<(), String> {
        unsafe {
            let device = self.get_default_device()?;
            let endpoint_volume: IAudioEndpointVolume = device
                .Activate(CLSCTX_ALL, None)
                .map_err(|e| format!("Activate failed: {}", e))?;

            let vol_f = (volume as f32) / 100.0;
            endpoint_volume
                .SetMasterVolumeLevelScalar(vol_f, std::ptr::null())
                .map_err(|e| format!("SetMasterVolume failed: {}", e))?;

            Ok(())
        }
    }

    pub fn set_master_mute(&self, muted: bool) -> Result<(), String> {
        unsafe {
            let device = self.get_default_device()?;
            let endpoint_volume: IAudioEndpointVolume = device
                .Activate(CLSCTX_ALL, None)
                .map_err(|e| format!("Activate failed: {}", e))?;

            endpoint_volume
                .SetMute(muted, std::ptr::null())
                .map_err(|e| format!("SetMute failed: {}", e))?;

            Ok(())
        }
    }
}

fn get_process_name(pid: u32) -> String {
    use windows::Win32::Foundation::*;
    use windows::Win32::System::Threading::*;

    if pid == 0 {
        return "System".to_string();
    }

    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
        if let Ok(handle) = handle {
            let mut buf = [0u16; 260];
            let mut size = buf.len() as u32;
            let result = QueryFullProcessImageNameW(
                handle,
                PROCESS_NAME_WIN32,
                windows::core::PWSTR(buf.as_mut_ptr()),
                &mut size,
            );
            let _ = CloseHandle(handle);
            if result.is_ok() {
                let path = String::from_utf16_lossy(&buf[..size as usize]);
                if let Some(name) = path.rsplit('\\').next() {
                    return name.trim_end_matches(".exe").to_string();
                }
            }
        }
    }

    format!("PID {}", pid)
}

fn get_app_icon(name: &str) -> String {
    let lower = name.to_lowercase();
    if lower.contains("chrome") { return "\u{1F310}".into(); }
    if lower.contains("firefox") { return "\u{1F525}".into(); }
    if lower.contains("edge") { return "\u{1F310}".into(); }
    if lower.contains("spotify") { return "\u{1F3B5}".into(); }
    if lower.contains("discord") { return "\u{1F4AC}".into(); }
    if lower.contains("steam") { return "\u{1F3AE}".into(); }
    if lower.contains("game") { return "\u{1F3AE}".into(); }
    if lower.contains("vlc") { return "\u{1F3AC}".into(); }
    if lower.contains("obs") { return "\u{1F4F9}".into(); }
    if lower.contains("zoom") { return "\u{1F4DE}".into(); }
    if lower.contains("teams") { return "\u{1F4BC}".into(); }
    if lower.contains("slack") { return "\u{1F4E8}".into(); }
    if lower.contains("system") { return "\u{1F514}".into(); }
    if lower.contains("camera") { return "\u{1F4F7}".into(); }
    "\u{1F50A}".into()
}
