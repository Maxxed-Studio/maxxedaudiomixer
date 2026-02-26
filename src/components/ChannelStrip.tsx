import { useRef, useCallback, useEffect, useState } from "react";
import type { AudioSession } from "../App";

interface ChannelStripProps {
  session: AudioSession;
  isMaster?: boolean;
  onVolumeChange: (id: string, volume: number) => void;
  onMuteToggle: (id: string) => void;
}

const FADER_HEIGHT = 120;
const KNOB_DEAD_ZONE = 6; // padding top/bottom in the well

export function ChannelStrip({ session, isMaster, onVolumeChange, onMuteToggle }: ChannelStripProps) {
  const wellRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const [animatedPeak, setAnimatedPeak] = useState(session.peakLevel);

  // Animate peak meter
  useEffect(() => {
    const interval = setInterval(() => {
      // Simulate subtle peak movement in demo mode
      const jitter = (Math.random() - 0.5) * 0.08;
      const newPeak = Math.max(0, Math.min(1, session.peakLevel + jitter));
      setAnimatedPeak(newPeak);
    }, 100);
    return () => clearInterval(interval);
  }, [session.peakLevel]);

  const volumeToY = (vol: number): number => {
    const usable = FADER_HEIGHT - KNOB_DEAD_ZONE * 2;
    return FADER_HEIGHT - KNOB_DEAD_ZONE - (vol / 100) * usable;
  };

  const yToVolume = (clientY: number): number => {
    if (!wellRef.current) return session.volume;
    const rect = wellRef.current.getBoundingClientRect();
    const y = clientY - rect.top;
    const usable = FADER_HEIGHT - KNOB_DEAD_ZONE * 2;
    const clamped = Math.max(KNOB_DEAD_ZONE, Math.min(FADER_HEIGHT - KNOB_DEAD_ZONE, y));
    const vol = ((FADER_HEIGHT - KNOB_DEAD_ZONE - clamped) / usable) * 100;
    return Math.round(Math.max(0, Math.min(100, vol)));
  };

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    dragging.current = true;
    const vol = yToVolume(e.clientY);
    onVolumeChange(session.id, vol);

    const handleMove = (ev: MouseEvent) => {
      if (dragging.current) {
        onVolumeChange(session.id, yToVolume(ev.clientY));
      }
    };

    const handleUp = () => {
      dragging.current = false;
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
  }, [session.id, onVolumeChange]);

  const knobY = volumeToY(session.volume);
  const fillHeight = ((session.volume / 100) * (FADER_HEIGHT - KNOB_DEAD_ZONE * 2));
  const peakHeight = animatedPeak * FADER_HEIGHT;
  const effectiveVolume = session.muted ? 0 : session.volume;

  return (
    <div className={`channel-card${isMaster ? " master" : ""}`}>
      {/* App icon doubles as mute button */}
      <div
        className={`channel-icon${session.muted ? " muted" : ""}`}
        onClick={() => onMuteToggle(session.id)}
        title={session.muted ? "Unmute" : "Mute"}
      >
        {session.icon}
      </div>

      {/* Volume number */}
      <div className="channel-volume">{effectiveVolume}</div>

      {/* Fader + peak meter row */}
      <div className="fader-row">
        {/* Fader well */}
        <div
          className="fader-well"
          ref={wellRef}
          onMouseDown={handleMouseDown}
          style={{ height: FADER_HEIGHT }}
        >
          {/* Fill */}
          <div
            className="fader-fill"
            style={{
              height: fillHeight,
              background: `linear-gradient(0deg, ${session.color}88, ${session.color}33)`,
            }}
          />

          {/* Knob */}
          <div
            className="fader-knob"
            style={{ top: knobY }}
          >
            <div className="knob-grip">
              <span /><span /><span />
            </div>
          </div>
        </div>

        {/* Peak meter */}
        <div className="peak-meter" style={{ height: FADER_HEIGHT }}>
          <div
            className="peak-meter-fill"
            style={{
              height: session.muted ? 0 : peakHeight,
              background: `linear-gradient(0deg, ${session.color}, ${session.color}66)`,
            }}
          />
        </div>
      </div>

      {/* Channel label */}
      <div className="channel-label">{session.name}</div>
    </div>
  );
}
