import React, { ReactNode, useState, useEffect } from 'react';
import * as THREE from 'three';

export const isWebGLAvailable = (): boolean => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
};

export function temperatureToColor(tempC: number, minT = 20, maxT = 120): THREE.Color {
  const t = Math.max(0, Math.min(1, (tempC - minT) / (maxT - minT || 1)));
  // Color stops: Blue (0.0) -> Cyan (0.2) -> Green (0.4) -> Yellow (0.6) -> Orange (0.8) -> Red (1.0)
  if (t < 0.2) {
    const f = t / 0.2;
    return new THREE.Color().setRGB(0.1 + 0.1 * f, 0.4 + 0.4 * f, 0.95);
  } else if (t < 0.4) {
    const f = (t - 0.2) / 0.2;
    return new THREE.Color().setRGB(0.2, 0.8 + 0.15 * f, 0.95 - 0.65 * f);
  } else if (t < 0.6) {
    const f = (t - 0.4) / 0.2;
    return new THREE.Color().setRGB(0.2 + 0.8 * f, 0.95, 0.3 - 0.2 * f);
  } else if (t < 0.8) {
    const f = (t - 0.6) / 0.2;
    return new THREE.Color().setRGB(1.0, 0.95 - 0.45 * f, 0.1);
  } else {
    const f = (t - 0.8) / 0.2;
    return new THREE.Color().setRGB(1.0, 0.5 - 0.4 * f, 0.1);
  }
}

export function coldToHotColor(tempC: number): THREE.Color {
  // -35°C (deep blue) -> 0°C (cyan) -> 25°C (green) -> 45°C (amber) -> 60°C (red)
  if (tempC < 0) {
    const f = Math.max(0, (tempC + 35) / 35);
    return new THREE.Color().setRGB(0.05 + 0.15 * f, 0.2 + 0.6 * f, 0.95);
  } else if (tempC < 25) {
    const f = tempC / 25;
    return new THREE.Color().setRGB(0.2 + 0.15 * f, 0.8 + 0.15 * f, 0.95 - 0.6 * f);
  } else if (tempC < 45) {
    const f = (tempC - 25) / 20;
    return new THREE.Color().setRGB(0.35 + 0.65 * f, 0.95 - 0.25 * f, 0.2 - 0.1 * f);
  } else {
    const f = Math.min(1, (tempC - 45) / 20);
    return new THREE.Color().setRGB(1.0, 0.7 - 0.5 * f, 0.1);
  }
}

export interface SimulationContainerProps {
  title: string;
  subtitle?: string;
  badge?: string;
  playing: boolean;
  onTogglePlay: () => void;
  onResetCamera?: () => void;
  statusText?: string;
  legend?: { label: string; color: string }[];
  children: ReactNode;
  fallbackContent?: ReactNode;
  height?: number;
}

export function SimulationContainer({
  title,
  subtitle,
  badge = '3D SIMULATION',
  playing,
  onTogglePlay,
  onResetCamera,
  statusText,
  legend,
  children,
  fallbackContent,
  height = 440,
}: SimulationContainerProps) {
  const [canRender3D, setCanRender3D] = useState(false);

  useEffect(() => {
    setCanRender3D(isWebGLAvailable());
  }, []);

  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden', position: 'relative', marginBottom: 12 }}>
      {/* 3D Header Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '10px 14px',
          background: 'var(--panel2)',
          borderBottom: '1px solid var(--line)',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="q-pill-orange">{badge}</span>
          <div>
            <div style={{ fontFamily: 'var(--mono)', fontSize: 12, fontWeight: 700, color: '#fff' }}>
              {title}
            </div>
            {subtitle && <div style={{ fontSize: 11, color: 'var(--mut)' }}>{subtitle}</div>}
          </div>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {statusText && (
            <span style={{ fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--cy)', marginRight: 6 }}>
              {statusText}
            </span>
          )}
          <button
            className="btn"
            style={{ margin: 0, padding: '4px 10px', fontSize: 11 }}
            onClick={onTogglePlay}
            aria-label={playing ? 'Pause 3D Simulation' : 'Play 3D Simulation'}
          >
            {playing ? '⏸ Pause' : '▶ Play'}
          </button>
          {onResetCamera && (
            <button
              className="btn"
              style={{ margin: 0, padding: '4px 10px', fontSize: 11 }}
              onClick={onResetCamera}
              aria-label="Reset 3D Camera"
            >
              ⟲ Reset Camera
            </button>
          )}
        </div>
      </div>

      {/* 3D Viewport or Fallback */}
      <div style={{ position: 'relative', width: '100%', height, background: '#05080e' }}>
        {canRender3D ? (
          children
        ) : (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              height: '100%',
              padding: 20,
              textAlign: 'center',
              color: 'var(--mut)',
              fontFamily: 'var(--mono)',
            }}
          >
            <div style={{ color: 'var(--cy)', fontSize: 14, fontWeight: 700, marginBottom: 6 }}>
              {title}
            </div>
            <div style={{ fontSize: 12, maxWidth: 500, marginBottom: 12 }}>
              {statusText || 'Interactive 3D simulation active. Drag to rotate, scroll to zoom.'}
            </div>
            {fallbackContent}
          </div>
        )}

        {/* Viewport Overlay Controls Guide */}
        <div
          style={{
            position: 'absolute',
            left: 12,
            bottom: 10,
            fontSize: 10.5,
            fontFamily: 'var(--mono)',
            color: 'var(--mut)',
            pointerEvents: 'none',
            lineHeight: 1.5,
            background: 'rgba(5, 8, 14, 0.75)',
            padding: '4px 8px',
            borderRadius: 4,
            border: '1px solid var(--line)',
          }}
        >
          Drag to rotate · Scroll to zoom · Click to inspect
        </div>

        {/* Interactive Legend Overlay */}
        {legend && legend.length > 0 && (
          <div
            style={{
              position: 'absolute',
              right: 12,
              bottom: 10,
              display: 'flex',
              gap: 10,
              fontSize: 10.5,
              fontFamily: 'var(--mono)',
              background: 'rgba(5, 8, 14, 0.85)',
              padding: '4px 10px',
              borderRadius: 4,
              border: '1px solid var(--line)',
            }}
          >
            {legend.map((item, idx) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <span
                  style={{
                    display: 'inline-block',
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: item.color,
                  }}
                />
                <span style={{ color: 'var(--tx)' }}>{item.label}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
