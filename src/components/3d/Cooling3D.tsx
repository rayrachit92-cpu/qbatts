import React, { useRef, useMemo, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';
import { COLS, ROWS, N } from '../../physics/core';
import { temperatureToColor, SimulationContainer } from './common';

export interface Cooling3DProps {
  flowPct: number;
  mode: 'liquid' | 'air' | 'immersion';
  coolantTemp: number;
  peakTemp: number;
  deltaT: number;
  pumpPower: number;
  cop: number;
}

// -------------------------------------------------------------
// Coolant Stream Particles Along Longitudinal Channels
// -------------------------------------------------------------
function CoolantStreamParticles({
  flowPct,
  playing,
  mode,
}: {
  flowPct: number;
  playing: boolean;
  mode: 'liquid' | 'air' | 'immersion';
}) {
  const particleCount = mode === 'immersion' ? 120 : 80;
  const meshRefs = useRef<(THREE.Mesh | null)[]>([]);

  // 4 parallel cooling lanes
  const particles = useMemo(() => {
    return Array.from({ length: particleCount }, () => ({
      lane: Math.floor(Math.random() * 4),
      u: Math.random(), // 0.0 (inlet) to 1.0 (outlet)
      offsetY: (Math.random() - 0.5) * 0.15,
      offsetZ: (Math.random() - 0.5) * 0.22,
      baseSpeed: 0.8 + Math.random() * 0.4,
    }));
  }, [particleCount]);

  useFrame((_, delta) => {
    if (!playing) return;
    // Coolant particle speed directly governed by flow percentage!
    const velocity = (0.2 + (flowPct / 100) * 1.8);

    meshRefs.current.forEach((m, idx) => {
      if (!m) return;
      const pt = particles[idx];
      pt.u = (pt.u + delta * velocity * pt.baseSpeed) % 1.0;

      // X: moves from inlet (-3.6) to outlet (+3.6)
      const x = -3.6 + pt.u * 7.2;
      // Z: longitudinal channel lane spacing
      const z = (pt.lane - 1.5) * 1.15 + pt.offsetZ;
      // Y: below cells in cold plate, or between cells in immersion
      const y = mode === 'immersion' ? -0.8 + pt.u * 1.6 : -1.25 + pt.offsetY;

      m.position.set(x, y, z);

      // Color shifts as coolant absorbs heat: cold blue at inlet -> warm cyan/green near outlet
      const col = pt.u < 0.5
        ? new THREE.Color().setRGB(0.1 + 0.1 * pt.u, 0.5 + 0.4 * pt.u, 1.0)
        : new THREE.Color().setRGB(0.2 + 0.6 * (pt.u - 0.5), 0.9, 0.8 - 0.5 * (pt.u - 0.5));

      (m.material as THREE.MeshBasicMaterial).color = col;
    });
  });

  const particleSize = mode === 'air' ? 0.09 : 0.065;

  return (
    <group>
      {particles.map((_, idx) => (
        <mesh
          key={idx}
          ref={el => {
            meshRefs.current[idx] = el;
          }}
          position={[-3.6, -1.25, 0]}
        >
          <sphereGeometry args={[particleSize, 8, 8]} />
          <meshBasicMaterial color="#35d6ff" />
        </mesh>
      ))}
    </group>
  );
}

// -------------------------------------------------------------
// Heat Extraction Conduction Flux Vectors (From Cells to Coolant)
// -------------------------------------------------------------
function HeatTransferVectors({ playing, flowPct }: { playing: boolean; flowPct: number }) {
  const count = 12;
  const vectors = useMemo(() => {
    return Array.from({ length: count }, (_, i) => ({
      x: ((i % 6) - 2.5) * 1.15,
      z: (Math.floor(i / 6) - 0.5) * 1.8,
      phase: i * 0.5,
    }));
  }, [count]);

  const groupRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!playing || !groupRef.current) return;
    const t = clock.getElapsedTime() * (1 + (flowPct / 100) * 1.5);
    groupRef.current.children.forEach((child, i) => {
      const v = vectors[i];
      const yOffset = -0.95 - 0.2 * ((t + v.phase) % 1.0);
      child.position.set(v.x, yOffset, v.z);
    });
  });

  return (
    <group ref={groupRef}>
      {vectors.map((v, i) => (
        <mesh key={i} position={[v.x, -1.05, v.z]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.06, 0.18, 8]} />
          <meshBasicMaterial color="#ffb43a" />
        </mesh>
      ))}
    </group>
  );
}

// -------------------------------------------------------------
// Individual Cooling Cell Component
// -------------------------------------------------------------
function CoolingCell({
  index,
  tempC,
  mode,
  isSelected,
  onClick,
}: {
  index: number;
  tempC: number;
  mode: string;
  isSelected: boolean;
  onClick: () => void;
}) {
  const r = Math.floor(index / COLS);
  const c = index % COLS;
  const x = (c - (COLS - 1) / 2) * 1.15;
  const z = (r - (ROWS - 1) / 2) * 1.15;

  const color = useMemo(() => temperatureToColor(tempC, 25, 60), [tempC]);

  return (
    <group position={[x, 0, z]}>
      <mesh onClick={e => { e.stopPropagation(); onClick(); }}>
        <cylinderGeometry args={[0.44, 0.44, 2.0, 24]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={tempC > 45 ? 0.35 : 0.08}
          metalness={0.4}
          roughness={0.4}
        />
      </mesh>
      {/* Cell Cap */}
      <mesh position={[0, 1.05, 0]}>
        <cylinderGeometry args={[0.18, 0.18, 0.1, 16]} />
        <meshStandardMaterial color="#c0c8d4" metalness={0.8} roughness={0.2} />
      </mesh>

      {/* Selected Indicator Ring */}
      {isSelected && (
        <mesh position={[0, 1.15, 0]}>
          <ringGeometry args={[0.28, 0.45, 20]} />
          <meshBasicMaterial color="#35d6ff" side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}

// -------------------------------------------------------------
// Main Cooling3D Component
// -------------------------------------------------------------
export function Cooling3D({
  flowPct,
  mode,
  coolantTemp,
  peakTemp,
  deltaT,
  pumpPower,
  cop,
}: Cooling3DProps) {
  const [playing, setPlaying] = useState(true);
  const [transparentPlate, setTransparentPlate] = useState(true);
  const [selectedCell, setSelectedCell] = useState(14);
  const controlsRef = useRef<any>(null);

  const resetCamera = () => {
    if (controlsRef.current) {
      controlsRef.current.reset();
    }
    setSelectedCell(14);
  };

  // Derive cell temperatures according to flow rate and thermal accumulation:
  // Coolant warms along the 6 columns from inlet (left, col 0) to outlet (right, col 5)
  const cellTemps = useMemo(() => {
    const temps: number[] = [];
    const flowEffectiveness = Math.max(0.1, flowPct / 100);
    const baseRise = Math.max(2, 26 * (1 - Math.pow(flowEffectiveness, 0.45)));

    for (let i = 0; i < N; i++) {
      const c = i % COLS;
      const r = Math.floor(i / COLS);
      // Thermal accumulation along the fluid trajectory
      const laneWarming = (c / (COLS - 1)) * (deltaT || 4.2);
      const cellT = coolantTemp + baseRise + laneWarming;
      temps.push(Number(cellT.toFixed(1)));
    }
    return temps;
  }, [flowPct, coolantTemp, deltaT]);

  // Hydraulic pressure drop scaling (~ flow^2)
  const pressureDropKPa = useMemo(() => {
    const v = flowPct / 100;
    const baseDrop = mode === 'liquid' ? 24.0 : mode === 'immersion' ? 38.0 : 8.5;
    return Number((baseDrop * Math.pow(v, 1.85) + 1.2).toFixed(1));
  }, [flowPct, mode]);

  const outletTemp = coolantTemp + (deltaT || 4.2);

  const statusMsg =
    mode === 'liquid'
      ? `💧 LIQUID COLD PLATE: Flow ${flowPct}% (${pumpPower.toFixed(0)}W Pump, ΔP ${pressureDropKPa} kPa) · Hottest ${peakTemp.toFixed(1)}°C`
      : mode === 'air'
      ? `💨 FORCED AIR CONVECTION: Air Blower Active · Spread ΔT ${deltaT.toFixed(1)}K`
      : `🌊 DIELECTRIC IMMERSION: Direct Fluid Enclosure · COP ${cop.toFixed(1)} W/W`;

  const selectedTemp = cellTemps[selectedCell];
  const selectedRow = Math.floor(selectedCell / COLS) + 1;
  const selectedCol = (selectedCell % COLS) + 1;

  return (
    <SimulationContainer
      title="3D LIQUID COOLING SYSTEM & DYNAMIC FLUID FLOW"
      subtitle="Visualizing coolant velocity vectors, microchannel heat transfer, and inlet-to-outlet temperature rise"
      badge="COOLING SYSTEM 3D"
      playing={playing}
      onTogglePlay={() => setPlaying(p => !p)}
      onResetCamera={resetCamera}
      statusText={statusMsg}
      legend={[
        { label: 'Inlet Fluid (<28°C)', color: '#35d6ff' },
        { label: 'Warmed Outlet', color: '#3ddc97' },
        { label: 'Elevated Cell', color: '#ffb43a' },
        { label: 'Hottest Cell (>45°C)', color: '#ff5468' },
      ]}
      fallbackContent={
        <div style={{ padding: 16 }}>
          <div>Mode: {mode.toUpperCase()} | Flow: {flowPct}% | Pump Power: {pumpPower.toFixed(0)}W | ΔP: {pressureDropKPa} kPa</div>
          <div>Peak Temp: {peakTemp.toFixed(1)}°C | Spread ΔT: {deltaT.toFixed(1)}K | COP: {cop.toFixed(1)}</div>
        </div>
      }
      height={520}
    >
      {/* ----------------- Top 3D Control Bar & Channel Transparency ----------------- */}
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
        {/* Transparency & View Controls */}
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
          <button
            onClick={() => setTransparentPlate(t => !t)}
            style={{
              background: transparentPlate ? 'var(--cy)' : 'transparent',
              color: transparentPlate ? '#000' : 'var(--txt)',
              border: 'none',
              padding: '3px 8px',
              borderRadius: 4,
              fontSize: 10,
              fontFamily: 'var(--mono)',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {transparentPlate ? 'CHANNEL CUTAWAY: ON' : 'CHANNEL CUTAWAY: OFF'}
          </button>
        </div>

        {/* Hydraulic Pressure & Pump Readout */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'rgba(10, 15, 23, 0.9)',
            padding: '4px 8px',
            borderRadius: 6,
            border: '1px solid var(--line)',
            pointerEvents: 'auto',
          }}
        >
          <span style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--mut)' }}>
            PRESSURE DROP:
          </span>
          <strong style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--org)' }}>
            {pressureDropKPa} kPa
          </strong>
          <span style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--mut)', marginLeft: 4 }}>
            PUMP:
          </span>
          <strong style={{ fontSize: 10, fontFamily: 'var(--mono)', color: '#35d6ff' }}>
            {pumpPower.toFixed(0)} W
          </strong>
        </div>
      </div>

      {/* ----------------- 3D WebGL Canvas ----------------- */}
      <Canvas camera={{ position: [5.8, 6.2, 7.8], fov: 44 }}>
        <color attach="background" args={['#05080e']} />
        <ambientLight intensity={0.7} />
        <directionalLight position={[7, 10, 6]} intensity={1.3} />
        <pointLight position={[-6, 3, -5]} intensity={0.5} color="#35d6ff" />

        <gridHelper args={[16, 16, '#1c2a3d', '#0d1520']} position={[0, -1.5, 0]} />

        {/* ===================== BATTERY CELLS ===================== */}
        {cellTemps.map((temp, i) => (
          <CoolingCell
            key={i}
            index={i}
            tempC={temp}
            mode={mode}
            isSelected={i === selectedCell}
            onClick={() => setSelectedCell(i)}
          />
        ))}

        {/* Heat Transfer Conduction Vectors */}
        <HeatTransferVectors playing={playing} flowPct={flowPct} />

        {/* ===================== COLD PLATE & CHANNELS ===================== */}
        {mode !== 'immersion' && (
          <group position={[0, -1.25, 0]}>
            {/* Main Extruded Aluminum Cooling Plate */}
            <mesh position={[0, 0, 0]}>
              <boxGeometry args={[COLS * 1.15 + 0.6, 0.22, ROWS * 1.15 + 0.4]} />
              <meshStandardMaterial
                color="#1e3a5f"
                transparent={transparentPlate}
                opacity={transparentPlate ? 0.35 : 0.85}
                metalness={0.8}
                roughness={0.2}
              />
            </mesh>

            {/* 4 Microchannel Grooves */}
            {Array.from({ length: 4 }, (_, idx) => (
              <mesh key={idx} position={[0, 0.08, (idx - 1.5) * 1.15]}>
                <boxGeometry args={[COLS * 1.15 + 0.4, 0.06, 0.35]} />
                <meshStandardMaterial color="#0c1b2c" metalness={0.9} roughness={0.1} />
              </mesh>
            ))}
          </group>
        )}

        {/* Immersion Tank Container */}
        {mode === 'immersion' && (
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[COLS * 1.15 + 0.8, 2.6, ROWS * 1.15 + 0.8]} />
            <meshStandardMaterial
              color="#0d3b66"
              transparent
              opacity={0.22}
              roughness={0.1}
            />
          </mesh>
        )}

        {/* ===================== INLET & OUTLET MANIFOLD PIPES ===================== */}
        {/* Inlet Manifold (Left, Chilled Blue) */}
        <group position={[-3.6, -1.25, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.2, 0.2, ROWS * 1.15 + 0.6, 16]} />
            <meshStandardMaterial color="#247ba0" metalness={0.85} roughness={0.25} />
          </mesh>
          {/* Inlet Feed Pipe */}
          <mesh position={[-0.4, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.16, 0.16, 0.8, 16]} />
            <meshStandardMaterial color="#35d6ff" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>

        {/* Outlet Manifold (Right, Warmed Green) */}
        <group position={[3.6, -1.25, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.2, 0.2, ROWS * 1.15 + 0.6, 16]} />
            <meshStandardMaterial color="#2a8b75" metalness={0.85} roughness={0.25} />
          </mesh>
          {/* Outlet Drain Pipe */}
          <mesh position={[0.4, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.16, 0.16, 0.8, 16]} />
            <meshStandardMaterial color="#3ddc97" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>

        {/* Circulation Pump Cylindrical Housing */}
        <mesh position={[-4.3, -1.25, 0]}>
          <cylinderGeometry args={[0.35, 0.35, 0.45, 20]} />
          <meshStandardMaterial color="#ffb43a" metalness={0.9} roughness={0.2} />
        </mesh>

        {/* ===================== ANIMATED COOLANT PARTICLES ===================== */}
        <CoolantStreamParticles flowPct={flowPct} playing={playing} mode={mode} />

        <OrbitControls
          ref={controlsRef}
          enableDamping
          autoRotate={playing}
          autoRotateSpeed={0.35}
          minDistance={4}
          maxDistance={22}
        />
      </Canvas>

      {/* ----------------- Selected Component Inspection HUD Overlay ----------------- */}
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
            <span className="q-pill-cyan" style={{ fontSize: 9, padding: '1px 6px', marginRight: 6 }}>
              COOLING NODE
            </span>
            <span style={{ fontSize: 12, fontFamily: 'var(--mono)', fontWeight: 700, color: '#fff' }}>
              Cell #{selectedCell + 1} (R{selectedRow}, C{selectedCol})
            </span>
          </div>
          <span style={{ fontSize: 12, fontFamily: 'var(--mono)', fontWeight: 700, color: selectedTemp > 45 ? 'var(--org)' : 'var(--cy)' }}>
            {selectedTemp.toFixed(1)} °C
          </span>
        </div>

        <div style={{ fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--mut)', marginBottom: 6 }}>
          Trajectory: <strong style={{ color: '#fff' }}>Column {selectedCol} of 6 (Fluid warming along path)</strong>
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
            <span style={{ color: 'var(--mut)' }}>Inlet Temp:</span>{' '}
            <strong style={{ color: '#35d6ff' }}>{coolantTemp.toFixed(1)} °C</strong>
          </div>
          <div>
            <span style={{ color: 'var(--mut)' }}>Outlet Temp:</span>{' '}
            <strong style={{ color: '#3ddc97' }}>{outletTemp.toFixed(1)} °C</strong>
          </div>
          <div>
            <span style={{ color: 'var(--mut)' }}>Conductance (h):</span>{' '}
            <strong style={{ color: '#fff' }}>{(0.8 + (flowPct / 100) * 2.4).toFixed(2)} W/K</strong>
          </div>
          <div>
            <span style={{ color: 'var(--mut)' }}>Heat Flux:</span>{' '}
            <strong style={{ color: 'var(--org)' }}>{((selectedTemp - coolantTemp) * 1.8).toFixed(1)} W</strong>
          </div>
        </div>
      </div>
    </SimulationContainer>
  );
}
