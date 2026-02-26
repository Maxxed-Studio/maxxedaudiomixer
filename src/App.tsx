import { useState, useCallback, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { SpectrumAnalyzer } from "./components/SpectrumAnalyzer";
import { ChannelStrip } from "./components/ChannelStrip";
import { Titlebar } from "./components/Titlebar";
import "./App.css";

export interface AudioSession {
  id: string;
  name: string;
  icon: string;
  volume: number;
  muted: boolean;
  peakLevel: number;
  color: string;
}

const CHANNEL_COLORS = [
  "#3deb7c", "#b07cff", "#4dc9f6", "#f67019",
  "#f53794", "#acc236", "#166a8f", "#00a950",
  "#58595b", "#8549ba",
];

// Demo sessions for initial UI development
const DEMO_SESSIONS: AudioSession[] = [
  { id: "chrome", name: "Chrome", icon: "\uD83C\uDF10", volume: 27, muted: false, peakLevel: 0.35, color: CHANNEL_COLORS[0] },
  { id: "spotify", name: "Spotify", icon: "\uD83C\uDFB5", volume: 78, muted: false, peakLevel: 0.72, color: CHANNEL_COLORS[1] },
  { id: "discord", name: "Discord", icon: "\uD83D\uDCAC", volume: 45, muted: false, peakLevel: 0.15, color: CHANNEL_COLORS[2] },
  { id: "camera-hub", name: "Camera Hub", icon: "\uD83D\uDCF7", volume: 38, muted: false, peakLevel: 0.08, color: CHANNEL_COLORS[3] },
  { id: "game", name: "Game", icon: "\uD83C\uDFAE", volume: 65, muted: false, peakLevel: 0.55, color: CHANNEL_COLORS[4] },
  { id: "system", name: "System", icon: "\uD83D\uDD14", volume: 10, muted: false, peakLevel: 0.05, color: CHANNEL_COLORS[5] },
];

interface DeviceInfo {
  sampleRate: string;
  bitDepth: string;
  format: string;
}

function App() {
  const [sessions, setSessions] = useState<AudioSession[]>(DEMO_SESSIONS);
  const [masterVolume, setMasterVolume] = useState(80);
  const [masterMuted, setMasterMuted] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo>({
    sampleRate: "48000",
    bitDepth: "24",
    format: "PCM",
  });
  const [connected, setConnected] = useState(false);

  // Try to connect to the Rust backend on mount
  useEffect(() => {
    invoke<DeviceInfo>("get_device_info")
      .then((info) => {
        setDeviceInfo(info);
        setConnected(true);
      })
      .catch(() => {
        // Backend not available yet, use demo mode
        setConnected(false);
      });
  }, []);

  // Poll audio sessions from backend
  useEffect(() => {
    if (!connected) return;
    const interval = setInterval(async () => {
      try {
        const audioSessions = await invoke<AudioSession[]>("get_audio_sessions");
        if (audioSessions.length > 0) {
          setSessions(audioSessions.map((s, i) => ({
            ...s,
            color: CHANNEL_COLORS[i % CHANNEL_COLORS.length],
          })));
        }
      } catch {
        // silently fail
      }
    }, 1500);
    return () => clearInterval(interval);
  }, [connected]);

  const handleVolumeChange = useCallback(async (id: string, volume: number) => {
    setSessions(prev => prev.map(s =>
      s.id === id ? { ...s, volume } : s
    ));
    if (connected) {
      try {
        await invoke("set_volume", { sessionId: id, volume });
      } catch {
        // silently fail
      }
    }
  }, [connected]);

  const handleMuteToggle = useCallback(async (id: string) => {
    setSessions(prev => prev.map(s =>
      s.id === id ? { ...s, muted: !s.muted } : s
    ));
    if (connected) {
      try {
        const session = sessions.find(s => s.id === id);
        await invoke("set_mute", { sessionId: id, muted: !session?.muted });
      } catch {
        // silently fail
      }
    }
  }, [connected, sessions]);

  const handleMasterVolumeChange = useCallback(async (volume: number) => {
    setMasterVolume(volume);
    if (connected) {
      try {
        await invoke("set_master_volume", { volume });
      } catch {
        // silently fail
      }
    }
  }, [connected]);

  const handleMasterMuteToggle = useCallback(async () => {
    setMasterMuted(prev => !prev);
    if (connected) {
      try {
        await invoke("set_master_mute", { muted: !masterMuted });
      } catch {
        // silently fail
      }
    }
  }, [connected, masterMuted]);

  return (
    <div className="mixer-shell">
      <Titlebar />

      <SpectrumAnalyzer sessions={sessions} />

      <div className="fader-section">
        {sessions.map((session) => (
          <ChannelStrip
            key={session.id}
            session={session}
            onVolumeChange={handleVolumeChange}
            onMuteToggle={handleMuteToggle}
          />
        ))}

        {/* Master fader */}
        <ChannelStrip
          session={{
            id: "master",
            name: "Master",
            icon: "\uD83D\uDD0A",
            volume: masterVolume,
            muted: masterMuted,
            peakLevel: Math.max(...sessions.map(s => s.muted ? 0 : s.peakLevel * (s.volume / 100))) * (masterVolume / 100),
            color: "#b07cff",
          }}
          isMaster
          onVolumeChange={(_, vol) => handleMasterVolumeChange(vol)}
          onMuteToggle={() => handleMasterMuteToggle()}
        />
      </div>

      <div className="footer">
        <div className="footer-left">
          <div className="footer-dot" style={{ background: connected ? "var(--green)" : "#f5c542" }} />
          <span className="footer-tag" style={{ color: "var(--green)" }}>SVCL ENGINE</span>
          <span className="footer-tag" style={{ color: "var(--purple)" }}>
            {connected ? "CONNECTED" : "DEMO MODE"}
          </span>
        </div>
        <div className="footer-right">
          <span className="footer-tag" style={{ color: "var(--purple)" }}>FREQ</span>
          <span className="footer-tag" style={{ color: "var(--green)" }}>{deviceInfo.sampleRate} Hz</span>
          <span className="footer-tag" style={{ color: "var(--purple)" }}>BIT</span>
          <span className="footer-tag" style={{ color: "var(--green)" }}>{deviceInfo.bitDepth}-bit</span>
          <span className="footer-tag" style={{ color: "var(--purple)" }}>FMT</span>
          <span className="footer-tag" style={{ color: "var(--green)" }}>{deviceInfo.format}</span>
        </div>
      </div>
    </div>
  );
}

export default App;
