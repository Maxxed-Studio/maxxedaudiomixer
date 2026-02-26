import { useRef, useEffect, useCallback } from "react";
import type { AudioSession } from "../App";

interface SpectrumAnalyzerProps {
  sessions: AudioSession[];
}

const BAR_COUNT = 64;
const GREEN = [61, 235, 124];  // #3deb7c
const PURPLE = [176, 124, 255]; // #b07cff

function lerpColor(t: number): string {
  const r = Math.round(GREEN[0] + (PURPLE[0] - GREEN[0]) * t);
  const g = Math.round(GREEN[1] + (PURPLE[1] - GREEN[1]) * t);
  const b = Math.round(GREEN[2] + (PURPLE[2] - GREEN[2]) * t);
  return `rgb(${r}, ${g}, ${b})`;
}

export function SpectrumAnalyzer({ sessions }: SpectrumAnalyzerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const barsRef = useRef<number[]>(new Array(BAR_COUNT).fill(0));
  const velocitiesRef = useRef<number[]>(new Array(BAR_COUNT).fill(0));
  const peaksRef = useRef<number[]>(new Array(BAR_COUNT).fill(0));
  const peakDecayRef = useRef<number[]>(new Array(BAR_COUNT).fill(0));
  const rafRef = useRef<number>(0);

  // Compute an "energy" value from active sessions
  const getEnergy = useCallback(() => {
    let total = 0;
    let count = 0;
    for (const s of sessions) {
      if (!s.muted) {
        total += s.peakLevel * (s.volume / 100);
        count++;
      }
    }
    return count > 0 ? total / count : 0;
  }, [sessions]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);
    };

    resize();
    window.addEventListener("resize", resize);

    const animate = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;

      ctx.clearRect(0, 0, w, h);

      const energy = getEnergy();
      const barWidth = (w - (BAR_COUNT - 1) * 1.5) / BAR_COUNT;
      const bars = barsRef.current;
      const velocities = velocitiesRef.current;
      const peaks = peaksRef.current;
      const peakDecay = peakDecayRef.current;

      for (let i = 0; i < BAR_COUNT; i++) {
        // Simulated frequency distribution — more energy in low/mid frequencies
        const freqFactor = 1 - (i / BAR_COUNT) * 0.6;
        const randomFactor = 0.4 + Math.random() * 0.6;
        const target = energy * freqFactor * randomFactor * h * 0.85;

        // Smooth spring-like approach
        velocities[i] += (target - bars[i]) * 0.15;
        velocities[i] *= 0.75;
        bars[i] += velocities[i];
        bars[i] = Math.max(2, bars[i]);

        // Peak hold
        if (bars[i] > peaks[i]) {
          peaks[i] = bars[i];
          peakDecay[i] = 0;
        } else {
          peakDecay[i] += 1;
          if (peakDecay[i] > 15) {
            peaks[i] -= 1.5;
            peaks[i] = Math.max(0, peaks[i]);
          }
        }

        const x = i * (barWidth + 1.5);
        const barH = bars[i];
        const t = i / BAR_COUNT;

        // Bar gradient
        const gradient = ctx.createLinearGradient(x, h, x, h - barH);
        gradient.addColorStop(0, lerpColor(t) + "cc");
        gradient.addColorStop(0.5, lerpColor(t) + "88");
        gradient.addColorStop(1, lerpColor(t) + "33");

        // Draw bar
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.roundRect(x, h - barH, barWidth, barH, [2, 2, 0, 0]);
        ctx.fill();

        // Draw reflection (subtle)
        const reflGradient = ctx.createLinearGradient(x, h, x, h + barH * 0.2);
        reflGradient.addColorStop(0, lerpColor(t) + "15");
        reflGradient.addColorStop(1, "transparent");
        ctx.fillStyle = reflGradient;
        ctx.fillRect(x, h, barWidth, barH * 0.2);

        // Peak indicator
        if (peaks[i] > 4) {
          ctx.fillStyle = lerpColor(t);
          ctx.fillRect(x, h - peaks[i] - 2, barWidth, 2);
        }
      }

      rafRef.current = requestAnimationFrame(animate);
    };

    rafRef.current = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener("resize", resize);
    };
  }, [getEnergy]);

  return (
    <div className="spectrum-section">
      <canvas ref={canvasRef} className="spectrum-canvas" />
      <div className="spectrum-overlay">
        <span className="spectrum-label" style={{ color: "var(--green)" }}>
          SPECTRUM ANALYZER
        </span>
        <div className="device-info">
          <span className="device-tag" style={{ color: "var(--purple)" }}>FFT 2048</span>
          <span className="device-tag" style={{ color: "var(--green)" }}>60 FPS</span>
        </div>
      </div>
    </div>
  );
}
