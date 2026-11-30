import React, { useRef, useMemo, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';
import { COLS, ROWS, N, neighbors } from '../../physics/core';
import { temperatureToColor, SimulationContainer } from './common';

export interface Runaway3DProps {
  defectCell: number;
  defectSeverity: number;
  peakTemp: number;
  isRunaway: boolean;
  coolingConductance: number;
  ambientTemp: number;
  coolingFail: boolean;
  externalHeatW?: number;
  onSelectCell?: (cellIndex: number) => void;
  timeToRunaway?: number;
  onsetTemp?: number;
}

// -------------------------------------------------------------
// Individual Runaway Cell Component
// -------------------------------------------------------------
function RunawayCell({
  index,
  tempC,
  isFault,
  isRunaway,
  isSelected,
  onClick,
}: {
  index: number;
  tempC: number;
  isFault: boolean;
  isRunaway: boolean;
  isSelected: boolean;
  onClick: () => void;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const r = Math.floor(index / COLS);
  const c = index % COLS;
  const spacing = 1.15;
  const x = (c - (COLS - 1) / 2) * spacing;
  const z = (r - (ROWS - 1) / 2) * spacing;

  // Thermal state classification
  const isVenting = tempC >= 95;
  const isCritical = tempC >= 180 || (isFault && isRunaway);

  const cellColor = useMemo(() => {
    if (isCritical) {
      return new THREE.Color('#ff1800'); // Incandescent burning
    }
    return temperatureToColor(tempC, 25, 220);
  }, [tempC, isCritical]);

  useFrame(({ clock }) => {
    if (meshRef.current && (isFault || tempC > 90)) {
      const t = clock.getElapsedTime();
      // Physical vibration and pulsing due to internal pressure buildup
      const freq = isCritical ? 10 : 4;
      const amp = isCritical ? 0.08 : 0.03;
      const pulse = 1 + amp * Math.sin(t * freq);
      meshRef.current.scale.set(pulse, 1, pulse);
    }
  });

  return (
    <group position={[x, 0, z]}>
      <mesh
        ref={meshRef}
        onClick={e => {
          e.stopPropagation();
          onClick();
        }}
      >
        <cylinderGeometry args={[0.46, 0.46, 2.0, 24]} />
        <meshStandardMaterial
          color={cellColor}
          emissive={isCritical ? new THREE.Color('#ff3300') : isVenting ? new THREE.Color('#ff8800') : cellColor}
          emissiveIntensity={isCritical ? 0.95 : isVenting ? 0.5 : tempC > 55 ? 0.25 : 0.05}
          metalness={0.4}
          roughness={0.35}
        />
      </mesh>

      {/* Terminal Cap */}
      <mesh position={[0, 1.05, 0]}>
        <cylinderGeometry args={[0.2, 0.2, 0.1, 16]} />
        <meshStandardMaterial
          color={isCritical ? '#ffcc00' : isFault ? '#ffaa00' : '#c0c8d4'}
          metalness={0.85}
          roughness={0.2}
        />
      </mesh>

      {/* Burst Disc Rupture Visual Indicator */}
      {isVenting && (
        <mesh position={[0, 1.12, 0]}>
          <cylinderGeometry args={[0.08, 0.08, 0.05, 12]} />
          <meshBasicMaterial color="#111111" />
        </mesh>
      )}

      {/* Selection / Fault Highlight Ring */}
      {(isSelected || isFault) && (
        <mesh position={[0, 1.16, 0]}>
          <ringGeometry args={[0.3, 0.46, 24]} />
          <meshBasicMaterial
            color={isCritical ? '#ff1800' : isFault ? '#ff5468' : '#35d6ff'}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
    </group>
  );
}

// -------------------------------------------------------------
// High-Fidelity Venting Smoke & Ejection Sparks Particle System
// -------------------------------------------------------------
function VentingEjectionParticles({
  position,
  active,
  isCritical,
}: {
  position: [number, number, number];
  active: boolean;
  isCritical: boolean;
}) {
  const count = isCritical ? 60 : 32;
  const pointsRef = useRef<THREE.Points>(null);

  const [positions, velocities] = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 0.2;
      pos[i * 3 + 1] = Math.random() * 0.4;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 0.2;

      const spread = isCritical ? 0.7 : 0.35;
      vel[i * 3] = (Math.random() - 0.5) * spread;
      vel[i * 3 + 1] = isCritical ? 2.0 + Math.random() * 2.8 : 1.2 + Math.random() * 1.5;
      vel[i * 3 + 2] = (Math.random() - 0.5) * spread;
    }
    return [pos, vel];
  }, [count, isCritical]);

  useFrame((_, delta) => {
    if (!pointsRef.current || !active) return;
    const posAttr = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;

    for (let i = 0; i < count; i++) {
      arr[i * 3] += velocities[i * 3] * delta;
      arr[i * 3 + 1] += velocities[i * 3 + 1] * delta;
      arr[i * 3 + 2] += velocities[i * 3 + 2] * delta;

      // Reset when particle reaches top plume boundary
      if (arr[i * 3 + 1] > 3.2) {
        arr[i * 3] = (Math.random() - 0.5) * 0.25;
        arr[i * 3 + 1] = 0;
        arr[i * 3 + 2] = (Math.random() - 0.5) * 0.25;
      }
    }
    posAttr.needsUpdate = true;
  });

  if (!active) return null;

  return (
    <group position={position}>
      <points ref={pointsRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          size={isCritical ? 0.22 : 0.16}
          color={isCritical ? '#ff4400' : '#ff9933'}
          transparent
          opacity={0.8}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* Flame Cone for Full Runaway Ignition */}
      {isCritical && (
        <mesh position={[0, 0.8, 0]}>
          <coneGeometry args={[0.35, 1.4, 16]} />
          <meshBasicMaterial color="#ff2200" transparent opacity={0.65} wireframe />
        </mesh>
      )}
    </group>
  );
}

// -------------------------------------------------------------
// Main Runaway3D Component
// -------------------------------------------------------------
export function Runaway3D({
  defectCell,
  defectSeverity,
  peakTemp,
  isRunaway,
  coolingConductance,
  ambientTemp,
  coolingFail,
  externalHeatW = 0,
  onSelectCell,
  timeToRunaway,
  onsetTemp = 95,
}: Runaway3DProps) {
  const [playing, setPlaying] = useState(true);
  const [selected, setSelected] = useState(defectCell);
  const [timelineSec, setTimelineSec] = useState(100); // 0 to 100% time progression
  const controlsRef = useRef<any>(null);

  // Derive individual cell temperatures based on physical proximity, external heat, and cooling
  const cellTemps = useMemo(() => {
    const temps = new Array(N).fill(ambientTemp);
    const trigRow = Math.floor(defectCell / COLS);
    const trigCol = defectCell % COLS;

    // Timeline fraction multiplier for dynamic propagation replay
    const progress = timelineSec / 100;
    const currentPeak = ambientTemp + (peakTemp - ambientTemp) * Math.min(1.0, progress * 1.1);

    temps[defectCell] = Number(currentPeak.toFixed(1));

    // Conduction to neighbors governed by cooling conductance and cooling failure
    // When cooling fails (h ~ 0.12 W/K), heat retention is extreme and spread is rapid
    const baseSpread = coolingFail ? 0.72 : Math.max(0.12, 0.65 - coolingConductance * 0.22);
    // External heat flux adds baseline heat across the module
    const extHeatRise = (externalHeatW / 100) * 22;

    const nbs = neighbors(defectCell);

    nbs.forEach(nIdx => {
      const neighborRise = (currentPeak - ambientTemp) * baseSpread * Math.min(1.0, Math.max(0, progress * 1.3 - 0.15));
      temps[nIdx] = Number((ambientTemp + extHeatRise + neighborRise).toFixed(1));
    });

    // Second and higher-order neighbors in the 24-cell grid
    for (let i = 0; i < N; i++) {
      if (i !== defectCell && !nbs.includes(i)) {
        const r = Math.floor(i / COLS);
        const c = i % COLS;
        const dist = Math.hypot(r - trigRow, c - trigCol);
        const decaySpread = Math.pow(baseSpread, dist);
        const cellRise = (currentPeak - ambientTemp) * decaySpread * Math.min(1.0, Math.max(0, progress * 1.5 - 0.35));
        temps[i] = Number((ambientTemp + extHeatRise + cellRise).toFixed(1));
      }
    }
    return temps;
  }, [defectCell, peakTemp, ambientTemp, coolingConductance, coolingFail, externalHeatW, timelineSec]);

  // Position of venting gas directly above the defect trigger cell
  const trigRow = Math.floor(defectCell / COLS);
  const trigCol = defectCell % COLS;
  const gasPos: [number, number, number] = [
    (trigCol - (COLS - 1) / 2) * 1.15,
    1.1,
    (trigRow - (ROWS - 1) / 2) * 1.15,
  ];

  const currentFaultTemp = cellTemps[defectCell];
  const ventingActive = currentFaultTemp >= onsetTemp || (isRunaway && timelineSec > 35);
  const isCritical = currentFaultTemp >= 180 || (isRunaway && timelineSec > 60);

  const resetCamera = () => {
    if (controlsRef.current) {
      controlsRef.current.reset();
    }
    setSelected(defectCell);
    setTimelineSec(100);
  };

  const selectedTemp = cellTemps[selected];
  const selectedRow = Math.floor(selected / COLS) + 1;
  const selectedCol = (selected % COLS) + 1;
  const selectedState =
    selectedTemp >= 250
      ? 'Catastrophic Runaway Ignition'
      : selectedTemp >= 120
      ? 'Venting / Cathode Breakdown'
      : selectedTemp >= 80
      ? 'SEI Self-Heating Onset'
      : selectedTemp >= 50
      ? 'Elevated Thermal Stress'
      : 'Normal Operating Temperature';

  const statusMsg = isRunaway
    ? `🚨 PROPAGATION ACTIVE: Fault Cell #${defectCell + 1} at ${currentFaultTemp.toFixed(0)}°C (Gas Venting & Neighbor Spread)`
    : ventingActive
    ? `⚠️ SEI SELF-HEATING ONSET: ${currentFaultTemp.toFixed(0)}°C (Pressure Burst Active)`
    : `✅ THERMALLY CONTAINED: Fault Cell #${defectCell + 1} at ${currentFaultTemp.toFixed(1)}°C`;

  return (
    <SimulationContainer
      title="3D BATTERY THERMAL RUNAWAY & PROPAGATION SIMULATION"
      subtitle="Cell-to-cell conductive heat propagation with localized gas venting kinetics and timeline playback"
      badge="THERMAL ABUSE 3D"
      playing={playing}
      onTogglePlay={() => setPlaying(p => !p)}
      onResetCamera={resetCamera}
      statusText={statusMsg}
      legend={[
        { label: 'Normal (<50°C)', color: '#35d6ff' },
        { label: 'Self-Heating (80°C)', color: '#ffb43a' },
        { label: 'Critical / Venting (>120°C)', color: '#ff5468' },
        { label: 'Runaway Flame (>250°C)', color: '#ff1800' },
      ]}
      fallbackContent={
        <div style={{ padding: 16 }}>
          <div>Fault Cell #{defectCell + 1} | Peak Temp: {peakTemp.toFixed(1)}°C | Status: {isRunaway ? 'RUNAWAY' : 'Contained'}</div>
          <div>Cooling Conductance: {coolingConductance.toFixed(2)} W/K | External Heat: {externalHeatW} W</div>
        </div>
      }
      height={520}
    >
      {/* ----------------- Top 3D Control Bar & Timeline Scrubber ----------------- */}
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
        {/* Timeline Scrubber */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'rgba(10, 15, 23, 0.9)',
            padding: '4px 10px',
            borderRadius: 6,
            border: '1px solid var(--line)',
            pointerEvents: 'auto',
          }}
        >
          <span style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--cy)' }}>
            TIMELINE:
          </span>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={timelineSec}
            onChange={e => setTimelineSec(parseInt(e.target.value, 10))}
            style={{ width: 100, cursor: 'pointer' }}
          />
          <span style={{ fontSize: 10, fontFamily: 'var(--mono)', color: '#fff', minWidth: 38 }}>
            {timelineSec}%
          </span>
          <button
            onClick={() => setTimelineSec(100)}
            style={{
              background: 'transparent',
              border: '1px solid var(--line)',
              color: 'var(--mut)',
              fontSize: 9,
              fontFamily: 'var(--mono)',
              padding: '2px 5px',
              borderRadius: 3,
              cursor: 'pointer',
            }}
          >
            END
          </button>
        </div>

        {/* Quick Fault Origin Preset Selector */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            background: 'rgba(10, 15, 23, 0.9)',
            padding: '4px 8px',
            borderRadius: 6,
            border: '1px solid var(--line)',
            pointerEvents: 'auto',
          }}
        >
          <span style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--mut)', marginRight: 2 }}>
            FAULT CELL:
          </span>
          {[
            { id: 0, label: 'Corner #1' },
            { id: 9, label: 'Center #10' },
            { id: 23, label: 'Edge #24' },
          ].map(p => (
            <button
              key={p.id}
              onClick={() => {
                setSelected(p.id);
                onSelectCell?.(p.id);
              }}
              style={{
                background: defectCell === p.id ? 'var(--red)' : 'transparent',
                color: defectCell === p.id ? '#fff' : 'var(--txt)',
                border: 'none',
                padding: '2px 6px',
                borderRadius: 3,
                fontSize: 9,
                fontFamily: 'var(--mono)',
                fontWeight: defectCell === p.id ? 700 : 400,
                cursor: 'pointer',
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* ----------------- 3D WebGL Canvas ----------------- */}
      <Canvas camera={{ position: [6.8, 6.2, 7.8], fov: 44 }}>
        <color attach="background" args={['#05080e']} />
        <ambientLight intensity={0.65} />
        <directionalLight position={[8, 12, 6]} intensity={1.4} />
        <pointLight position={[-6, 4, -6]} intensity={0.5} color="#35d6ff" />

        {/* Hot dynamic point light emitting from runaway cell */}
        {ventingActive && (
          <pointLight
            position={gasPos}
            intensity={isCritical ? 3.5 : 1.8}
            distance={8}
            color={isCritical ? '#ff2200' : '#ff7700'}
          />
        )}

        <gridHelper args={[16, 16, '#1c2a3d', '#0f1824']} position={[0, -1.2, 0]} />

        {/* Base Cooling Plate with Thermal Degradation Color */}
        <mesh position={[0, -1.15, 0]}>
          <boxGeometry args={[COLS * 1.15 + 0.4, 0.12, ROWS * 1.15 + 0.4]} />
          <meshStandardMaterial
            color={coolingFail ? '#552222' : '#1c3452'}
            metalness={0.7}
            roughness={0.3}
          />
        </mesh>

        {/* 24 Cells in 4x6 Configuration */}
        {Array.from({ length: N }, (_, i) => (
          <RunawayCell
            key={i}
            index={i}
            tempC={cellTemps[i]}
            isFault={i === defectCell}
            isRunaway={isRunaway}
            isSelected={i === selected}
            onClick={() => {
              setSelected(i);
              onSelectCell?.(i);
            }}
          />
        ))}

        {/* Venting Gas Smoke Particles and Flame */}
        <VentingEjectionParticles
          position={gasPos}
          active={playing && ventingActive}
          isCritical={isCritical}
        />

        <OrbitControls
          ref={controlsRef}
          enableDamping
          autoRotate={playing && !isCritical}
          autoRotateSpeed={0.4}
          minDistance={4}
          maxDistance={22}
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
              className={selected === defectCell ? 'q-pill-orange' : 'q-pill-cyan'}
              style={{ fontSize: 9, padding: '1px 6px', marginRight: 6 }}
            >
              {selected === defectCell ? 'FAULT ORIGIN' : 'CELL SENSOR'}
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
              color: selectedTemp > 120 ? 'var(--red)' : selectedTemp > 60 ? 'var(--org)' : 'var(--cy)',
            }}
          >
            {selectedTemp.toFixed(1)} °C
          </span>
        </div>

        <div style={{ fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--mut)', marginBottom: 6 }}>
          Status: <strong style={{ color: '#fff' }}>{selectedState}</strong>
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
            <span style={{ color: 'var(--mut)' }}>Fault Distance:</span>{' '}
            <strong style={{ color: '#fff' }}>
              {Math.hypot(
                Math.floor(selected / COLS) - trigRow,
                (selected % COLS) - trigCol
              ).toFixed(1)}{' '}
              cells
            </strong>
          </div>
          <div>
            <span style={{ color: 'var(--mut)' }}>Cooling Link:</span>{' '}
            <strong style={{ color: coolingFail ? 'var(--red)' : 'var(--cy)' }}>
              {coolingFail ? 'FAILED (0.12 W/K)' : `${coolingConductance.toFixed(2)} W/K`}
            </strong>
          </div>
          <div>
            <span style={{ color: 'var(--mut)' }}>Venting Disc:</span>{' '}
            <strong style={{ color: selectedTemp >= 95 ? 'var(--red)' : '#3ddc97' }}>
              {selectedTemp >= 95 ? 'RUPTURED' : 'SEALED'}
            </strong>
          </div>
          <div>
            <span style={{ color: 'var(--mut)' }}>Ext. Heat Flux:</span>{' '}
            <strong style={{ color: '#fff' }}>{externalHeatW} W</strong>
          </div>
        </div>
      </div>
    </SimulationContainer>
  );
}
