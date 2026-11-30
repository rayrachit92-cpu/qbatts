import React, { useRef, useMemo, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';
import { COLS, ROWS, N } from '../../physics/core';
import { coldToHotColor, SimulationContainer } from './common';

export interface Extreme3DProps {
  ambientTemp: number;
  coolantTemp: number;
  avgTemp: number;
  maxTemp: number;
  minTemp: number;
  usableCapacityPct: number;
  peakPowerPct: number;
  loadC: number;
}

// -------------------------------------------------------------
// Individual Extreme Temperature Cell
// -------------------------------------------------------------
function ExtremeCell({
  index,
  tempC,
  stressExpansion,
  isSelected,
  onClick,
}: {
  index: number;
  tempC: number;
  stressExpansion: number;
  isSelected: boolean;
  onClick: () => void;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const r = Math.floor(index / COLS);
  const c = index % COLS;
  const baseSpacing = 1.15;
  const x = (c - (COLS - 1) / 2) * baseSpacing * (1 + stressExpansion * 0.04);
  const z = (r - (ROWS - 1) / 2) * baseSpacing * (1 + stressExpansion * 0.04);

  const cellColor = useMemo(() => coldToHotColor(tempC), [tempC]);
  const isFrost = tempC < 0;
  const isOverheat = tempC > 48;

  return (
    <group position={[x, 0, z]}>
      <mesh
        ref={meshRef}
        onClick={e => {
          e.stopPropagation();
          onClick();
        }}
        scale={[1 + stressExpansion * 0.06, 1, 1 + stressExpansion * 0.06]}
      >
        <cylinderGeometry args={[0.45, 0.45, 2.1, 24]} />
        <meshStandardMaterial
          color={cellColor}
          emissive={isOverheat ? new THREE.Color('#ff3311') : isFrost ? new THREE.Color('#35d6ff') : cellColor}
          emissiveIntensity={isOverheat ? 0.45 : isFrost ? 0.2 : 0.05}
          metalness={0.4}
          roughness={0.4}
        />
      </mesh>

      {/* Terminal Cap */}
      <mesh position={[0, 1.1, 0]}>
        <cylinderGeometry args={[0.18, 0.18, 0.1, 16]} />
        <meshStandardMaterial color="#c0c8d4" metalness={0.85} roughness={0.2} />
      </mesh>

      {/* Extreme Cold Frost Wireframe Overlay (< 0°C) */}
      {isFrost && (
        <mesh position={[0, 0, 0]}>
          <cylinderGeometry args={[0.47, 0.47, 2.12, 16]} />
          <meshBasicMaterial
            color="#a8e6ff"
            transparent
            opacity={Math.min(0.45, Math.abs(tempC) / 45)}
            wireframe
          />
        </mesh>
      )}

      {/* Selected Indicator Ring */}
      {isSelected && (
        <mesh position={[0, 1.2, 0]}>
          <ringGeometry args={[0.3, 0.46, 20]} />
          <meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}

// -------------------------------------------------------------
// Structural Compression Frame & Thermal Stress Struts
// -------------------------------------------------------------
function ThermalStressFrame({
  expansion,
  tempC,
}: {
  expansion: number;
  tempC: number;
}) {
  const frameColor = tempC < 0 ? '#1b3248' : tempC > 45 ? '#5c281e' : '#1c2a3d';
  const width = COLS * 1.15 * (1 + expansion * 0.05) + 0.6;
  const depth = ROWS * 1.15 * (1 + expansion * 0.05) + 0.6;

  return (
    <group position={[0, 0, 0]}>
      {/* Outer Enclosure Frame */}
      <mesh position={[0, -1.15, 0]}>
        <boxGeometry args={[width, 0.12, depth]} />
        <meshStandardMaterial color={frameColor} metalness={0.75} roughness={0.3} />
      </mesh>

      {/* Structural Compression Tie-Rods */}
      <mesh position={[-width / 2, 0, 0]}>
        <boxGeometry args={[0.12, 2.2, depth]} />
        <meshStandardMaterial color="#26384f" metalness={0.85} roughness={0.25} />
      </mesh>
      <mesh position={[width / 2, 0, 0]}>
        <boxGeometry args={[0.12, 2.2, depth]} />
        <meshStandardMaterial color="#26384f" metalness={0.85} roughness={0.25} />
      </mesh>
    </group>
  );
}

// -------------------------------------------------------------
// Main Extreme3D Component
// -------------------------------------------------------------
export function Extreme3D({
  ambientTemp,
  coolantTemp,
  avgTemp,
  maxTemp,
  minTemp,
  usableCapacityPct,
  peakPowerPct,
  loadC,
}: Extreme3DProps) {
  const [playing, setPlaying] = useState(true);
  const [selected, setSelected] = useState(9); // Default to center core cell
  const [scenarioOverride, setScenarioOverride] = useState<'live' | 'arctic' | 'temp' | 'desert'>('live');
  const controlsRef = useRef<any>(null);

  const resetCamera = () => {
    if (controlsRef.current) {
      controlsRef.current.reset();
    }
    setScenarioOverride('live');
    setSelected(9);
  };

  // Active temperature settings (allowing quick scenario comparison without leaving page)
  const activeAmb = scenarioOverride === 'arctic' ? -30 : scenarioOverride === 'temp' ? 25 : scenarioOverride === 'desert' ? 52 : ambientTemp;
  const activeAvg = scenarioOverride === 'arctic' ? -22 : scenarioOverride === 'temp' ? 26 : scenarioOverride === 'desert' ? 54 : avgTemp;

  // Derive temperature gradient across 24 cells (interior core warms under load; edges reflect ambient)
  const cellTemps = useMemo(() => {
    const temps: number[] = [];
    const coreRise = loadC * 5.0;
    for (let i = 0; i < N; i++) {
      const r = Math.floor(i / COLS);
      const c = i % COLS;
      const isEdge = r === 0 || r === ROWS - 1 || c === 0 || c === COLS - 1;
      const t = isEdge
        ? activeAmb * 0.65 + activeAvg * 0.35
        : activeAvg + coreRise * (0.8 + 0.4 * Math.sin(i * 1.5));
      temps.push(Number(t.toFixed(1)));
    }
    return temps;
  }, [activeAmb, activeAvg, loadC]);

  // Thermal expansion coefficient (positive expansion in extreme heat; contraction stress in deep cold)
  const thermalExpansion = useMemo(() => {
    if (activeAvg > 25) {
      return (activeAvg - 25) / 32; // positive thermal expansion
    } else {
      return (activeAvg - 25) / 48; // negative (contraction stress)
    }
  }, [activeAvg]);

  const isArctic = activeAmb < 0;
  const isDesert = activeAmb > 40;

  const statusMsg = isArctic
    ? `❄️ ARCTIC CRYOGENIC STRESS (${activeAmb}°C): Power Limited to ${peakPowerPct.toFixed(0)}% (Sluggish Kinetics & Frost Strain)`
    : isDesert
    ? `🔥 DESERT THERMAL OVERLOAD (${activeAmb}°C): Core Hottest at ${maxTemp.toFixed(1)}°C (High Mechanical Expansion Strain)`
    : `✅ TEMPERATE COMFORT WINDOW (${activeAmb}°C): Full Usable Capacity (${usableCapacityPct.toFixed(0)}%)`;

  const selectedTemp = cellTemps[selected];
  const selectedRow = Math.floor(selected / COLS) + 1;
  const selectedCol = (selected % COLS) + 1;
  const isCore = selectedRow > 1 && selectedRow < ROWS && selectedCol > 1 && selectedCol < COLS;

  return (
    <SimulationContainer
      title="3D BATTERY THERMAL STRESS & CRYOGENIC / HEAT DYNAMICS"
      subtitle="Visualizing radial core-to-perimeter gradients, casing expansion deformation, and cold power derating"
      badge="EXTREME CLIMATE 3D"
      playing={playing}
      onTogglePlay={() => setPlaying(p => !p)}
      onResetCamera={resetCamera}
      statusText={statusMsg}
      legend={[
        { label: 'Arctic (<0°C)', color: '#1c7ed6' },
        { label: 'Temperate (25°C)', color: '#3ddc97' },
        { label: 'Elevated (45°C)', color: '#ffb43a' },
        { label: 'Severe Heat (>55°C)', color: '#ff5468' },
      ]}
      fallbackContent={
        <div style={{ padding: 16 }}>
          <div>Ambient: {activeAmb}°C | Avg Pack: {activeAvg.toFixed(1)}°C | Usable Capacity: {usableCapacityPct.toFixed(0)}%</div>
          <div>Peak Power: {peakPowerPct.toFixed(0)}% | Mechanical Strain: {(thermalExpansion * 100).toFixed(2)}%</div>
        </div>
      }
      height={520}
    >
      {/* ----------------- Top 3D Control Bar & Scenario Quick-Toggle ----------------- */}
      <div
        style={{
          position: 'absolute',
          top: 10,
          left: 12,
          right: 12,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
          zIndex: 10,
          pointerEvents: 'none',
        }}
      >
        {/* Scenario Comparison Buttons */}
        <div
          style={{
            display: 'flex',
            gap: 4,
            background: 'rgba(10, 15, 23, 0.9)',
            padding: '3px 6px',
            borderRadius: 6,
            border: '1px solid var(--line)',
            pointerEvents: 'auto',
          }}
        >
          {[
            { id: 'live', label: 'Live Setting' },
            { id: 'arctic', label: 'Arctic −30°C' },
            { id: 'temp', label: 'Temperate +25°C' },
            { id: 'desert', label: 'Desert +52°C' },
          ].map(m => (
            <button
              key={m.id}
              onClick={() => setScenarioOverride(m.id as any)}
              style={{
                background: scenarioOverride === m.id ? 'var(--cy)' : 'transparent',
                color: scenarioOverride === m.id ? '#000' : 'var(--txt)',
                border: 'none',
                padding: '4px 8px',
                borderRadius: 4,
                fontSize: 10,
                fontFamily: 'var(--mono)',
                fontWeight: scenarioOverride === m.id ? 700 : 500,
                cursor: 'pointer',
              }}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Thermal Strain Indicator */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            background: 'rgba(10, 15, 23, 0.9)',
            padding: '4px 8px',
            borderRadius: 6,
            border: '1px solid var(--line)',
            pointerEvents: 'auto',
          }}
        >
          <span style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--mut)' }}>
            EXPANSION STRAIN:
          </span>
          <strong
            style={{
              fontSize: 10,
              fontFamily: 'var(--mono)',
              color: thermalExpansion > 0 ? 'var(--org)' : '#35d6ff',
            }}
          >
            {thermalExpansion >= 0 ? '+' : ''}
            {(thermalExpansion * 100).toFixed(1)}%
          </strong>
        </div>
      </div>

      {/* ----------------- 3D WebGL Canvas ----------------- */}
      <Canvas camera={{ position: [6.2, 5.6, 7.6], fov: 44 }}>
        <color attach="background" args={['#05080e']} />
        <ambientLight intensity={0.65} />
        <directionalLight position={[7, 10, 6]} intensity={1.3} />
        <pointLight
          position={[-6, 4, -5]}
          intensity={0.6}
          color={isArctic ? '#8ae0ff' : isDesert ? '#ff8a3a' : '#35d6ff'}
        />

        <gridHelper args={[16, 16, '#1c2a3d', '#0d1520']} position={[0, -1.2, 0]} />

        {/* Outer Enclosure Frame with Thermal Expansion */}
        <ThermalStressFrame expansion={thermalExpansion} tempC={activeAvg} />

        {/* 24 Cells with Individual Thermal States */}
        {cellTemps.map((temp, i) => (
          <ExtremeCell
            key={i}
            index={i}
            tempC={temp}
            stressExpansion={thermalExpansion}
            isSelected={i === selected}
            onClick={() => setSelected(i)}
          />
        ))}

        <OrbitControls
          ref={controlsRef}
          enableDamping
          autoRotate={playing}
          autoRotateSpeed={0.4}
          minDistance={4}
          maxDistance={20}
        />
      </Canvas>

      {/* ----------------- Selected Cell Inspection HUD Overlay ----------------- */}
      <div
        style={{
          position: 'absolute',
          bottom: 12,
          left: 12,
          maxWidth: 360,
          background: 'rgba(10, 15, 23, 0.94)',
          backdropFilter: 'blur(8px)',
          border: '1px solid var(--line2)',
          borderRadius: 8,
          padding: '10px 14px',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.6)',
          zIndex: 10,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <div>
            <span
              className={isCore ? 'q-pill-orange' : 'q-pill-cyan'}
              style={{ fontSize: 9, padding: '1px 6px', marginRight: 6 }}
            >
              {isCore ? 'CORE REGION' : 'PERIMETER REGION'}
            </span>
            <span style={{ fontSize: 12, fontFamily: 'var(--mono)', fontWeight: 700, color: '#fff' }}>
              Cell #{selected + 1} (R{selectedRow}, C{selectedCol})
            </span>
          </div>
          <span
            style={{
              fontSize: 12,
              fontFamily: 'var(--mono)',
              fontWeight: 700,
              color: selectedTemp > 45 ? 'var(--red)' : selectedTemp < 0 ? '#35d6ff' : 'var(--cy)',
            }}
          >
            {selectedTemp.toFixed(1)} °C
          </span>
        </div>

        <div style={{ fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--mut)', marginBottom: 6 }}>
          Condition:{' '}
          <strong style={{ color: '#fff' }}>
            {selectedTemp < 0
              ? 'Cryogenic Kinetic Sluggishness (High Internal Resistance)'
              : selectedTemp > 48
              ? 'Severe Thermal Stress (Accelerated Degradation)'
              : 'Nominal Operating Temperature'}
          </strong>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: 6,
            background: 'rgba(255, 255, 255, 0.03)',
            padding: '6px 8px',
            borderRadius: 4,
            border: '1px solid var(--line)',
            fontSize: 10,
            fontFamily: 'var(--mono)',
          }}
        >
          <div>
            <span style={{ color: 'var(--mut)' }}>Capacity Factor:</span>{' '}
            <strong style={{ color: '#fff' }}>
              {(Math.min(100, Math.max(30, usableCapacityPct + (selectedTemp - activeAvg) * 0.4))).toFixed(0)}%
            </strong>
          </div>
          <div>
            <span style={{ color: 'var(--mut)' }}>Power Delivery:</span>{' '}
            <strong style={{ color: peakPowerPct < 60 ? 'var(--red)' : '#3ddc97' }}>
              {(Math.min(100, Math.max(15, peakPowerPct + (selectedTemp - activeAvg) * 0.5))).toFixed(0)}%
            </strong>
          </div>
          <div>
            <span style={{ color: 'var(--mut)' }}>Radial Stress:</span>{' '}
            <strong style={{ color: thermalExpansion > 0 ? 'var(--org)' : '#35d6ff' }}>
              {(Math.abs(thermalExpansion) * 35).toFixed(1)} MPa
            </strong>
          </div>
          <div>
            <span style={{ color: 'var(--mut)' }}>Load Joule Heat:</span>{' '}
            <strong style={{ color: '#fff' }}>{(loadC * loadC * 2.8).toFixed(1)} W</strong>
          </div>
        </div>
      </div>
    </SimulationContainer>
  );
}
