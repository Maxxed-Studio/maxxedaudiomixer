use crate::{AudioSession, DeviceInfo};

#[cfg(windows)]
mod win_audio;

pub struct AudioManager {
    #[cfg(windows)]
    inner: Option<win_audio::WinAudioManager>,
}

impl AudioManager {
    pub fn new() -> Self {
        #[cfg(windows)]
        {
            match win_audio::WinAudioManager::new() {
                Ok(mgr) => AudioManager { inner: Some(mgr) },
                Err(e) => {
                    eprintln!("Failed to init Windows audio: {}", e);
                    AudioManager { inner: None }
                }
            }
        }
        #[cfg(not(windows))]
        {
            AudioManager {}
        }
    }

    pub fn get_device_info(&self) -> Result<DeviceInfo, String> {
        #[cfg(windows)]
        if let Some(ref mgr) = self.inner {
            return mgr.get_device_info();
        }
        Ok(DeviceInfo {
            sample_rate: "48000".into(),
            bit_depth: "24".into(),
            format: "PCM".into(),
        })
    }

    pub fn get_sessions(&self) -> Result<Vec<AudioSession>, String> {
        #[cfg(windows)]
        if let Some(ref mgr) = self.inner {
            return mgr.get_sessions();
        }
        Ok(vec![])
    }

    pub fn set_session_volume(&self, session_id: &str, volume: u32) -> Result<(), String> {
        #[cfg(windows)]
        if let Some(ref mgr) = self.inner {
            return mgr.set_session_volume(session_id, volume);
        }
        let _ = (session_id, volume);
        Ok(())
    }

    pub fn set_session_mute(&self, session_id: &str, muted: bool) -> Result<(), String> {
        #[cfg(windows)]
        if let Some(ref mgr) = self.inner {
            return mgr.set_session_mute(session_id, muted);
        }
        let _ = (session_id, muted);
        Ok(())
    }

    pub fn set_master_volume(&self, volume: u32) -> Result<(), String> {
        #[cfg(windows)]
        if let Some(ref mgr) = self.inner {
            return mgr.set_master_volume(volume);
        }
        let _ = volume;
        Ok(())
    }

    pub fn set_master_mute(&self, muted: bool) -> Result<(), String> {
        #[cfg(windows)]
        if let Some(ref mgr) = self.inner {
            return mgr.set_master_mute(muted);
        }
        let _ = muted;
        Ok(())
    }
}
