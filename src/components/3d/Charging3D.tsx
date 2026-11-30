import React, { useRef, useMemo, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';
import { SimulationContainer, temperatureToColor } from './common';

export interface Charging3DProps {
  cRate: number;
  soc: number;
  ambientTemp: number;
  plateRisk: number;
  peakTemp: number;
  derating: boolean;
  protocol?: 'cccv' | 'stepped';
  t80Min?: number;
  tEndMin?: number;
}

// -------------------------------------------------------------
// Li-Ion Migration Particles Across Electrodes
// -------------------------------------------------------------
function LithiumIons({
  cRate,
  playing,
  plateRisk,
  stage,
}: {
  cRate: number;
  playing: boolean;
  plateRisk: number;
  stage: 'CC' | 'CV' | 'TAPER';
}) {
  const count = 55;
  const meshRefs = useRef<(THREE.Mesh | null)[]>([]);

  // X: from Cathode (+2.2) across Separator (0.0) to Anode (-2.2)
  const initialParticles = useMemo(() => {
    return Array.from({ length: count }, () => ({
      x: -2.0 + Math.random() * 4.0,
      y: -1.2 + Math.random() * 2.4,
      z: -0.6 + Math.random() * 1.2,
      speed: 0.6 + Math.random() * 0.8,
    }));
  }, [count]);

  useFrame((_, delta) => {
    if (!playing) return;
    // In CV or TAPER mode, ion migration slows down as current tapers
    const stageMultiplier = stage === 'CV' ? 0.45 : stage === 'TAPER' ? 0.3 : 1.0;
    const fluxVelocity = cRate * 1.6 * stageMultiplier;

    meshRefs.current.forEach((m, idx) => {
      if (!m) return;
      // Moving from Cathode (right, +X) to Anode (left, -X)
      m.position.x -= delta * fluxVelocity * initialParticles[idx].speed;

      // Wrap around back to cathode when intercalated
      if (m.position.x < -2.2) {
        m.position.x = 2.2;
        m.position.y = -1.2 + Math.random() * 2.4;
      }
    });
  });

  const ionColor = plateRisk > 0.3 ? new THREE.Color('#ff5468') : new THREE.Color('#35d6ff');

  return (
    <group>
      {initialParticles.map((pt, idx) => (
        <mesh
          key={idx}
          ref={el => {
            meshRefs.current[idx] = el;
          }}
          position={[pt.x, pt.y, pt.z]}
        >
          <sphereGeometry args={[0.075, 12, 12]} />
          <meshStandardMaterial
            color={ionColor}
            emissive={ionColor}
            emissiveIntensity={0.65}
            roughness={0.2}
          />
        </mesh>
      ))}
    </group>
  );
}

// -------------------------------------------------------------
// Metallic Lithium Plating & Dendrite Needles
// -------------------------------------------------------------
function MetallicPlatingLayer({
  visible,
  severity,
}: {
  visible: boolean;
  severity: number; // 0 to 1
}) {
  const dendriteCount = 22;
  const dendrites = useMemo(() => {
    return Array.from({ length: dendriteCount }, () => ({
      y: -1.2 + Math.random() * 2.4,
      z: -0.6 + Math.random() * 1.2,
      scaleX: 0.18 + Math.random() * 0.38,
      rotZ: (Math.random() - 0.5) * 0.65,
    }));
  }, [dendriteCount]);

  if (!visible || severity < 0.1) return null;

  return (
    <group position={[-2.1, 0, 0]}>
      {/* Plated surface mossy film */}
      <mesh position={[0.08, 0, 0]}>
        <boxGeometry args={[0.08 * (1 + severity * 2.5), 2.8, 1.6]} />
        <meshStandardMaterial
          color="#d2dee9"
          metalness={0.98}
          roughness={0.12}
          emissive="#9bb8d4"
          emissiveIntensity={0.4}
        />
      </mesh>

      {/* Needle dendrites protruding toward separator */}
      {dendrites.map((d, i) => (
        <mesh
          key={i}
          position={[0.15 + d.scaleX * severity * 0.6, d.y, d.z]}
          rotation={[0, 0, d.rotZ]}
        >
          <coneGeometry args={[0.045, d.scaleX * severity * 1.3, 8]} />
          <meshStandardMaterial color="#ffffff" metalness={0.99} roughness={0.08} />
        </mesh>
      ))}
    </group>
  );
}

// -------------------------------------------------------------
// Electron Current Flow Indicators on Current Collectors
// -------------------------------------------------------------
function CurrentFlowBeacons({ playing, cRate }: { playing: boolean; cRate: number }) {
  const count = 12;
  const beacons = useMemo(() => {
    return Array.from({ length: count }, (_, i) => ({
      offset: i / count,
      y: -1.2 + (i / count) * 2.4,
    }));
  }, [count]);

  const groupRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (!playing || !groupRef.current) return;
    const speed = cRate * 0.8;
    groupRef.current.children.forEach((child, i) => {
      const b = beacons[i];
      b.y -= delta * speed;
      if (b.y < -1.3) b.y = 1.3;
      child.position.y = b.y;
    });
  });

  return (
    <group ref={groupRef}>
      {beacons.map((b, i) => (
        <mesh key={i} position={[-2.45, b.y, 0]}>
          <sphereGeometry args={[0.04, 8, 8]} />
          <meshBasicMaterial color="#ffb43a" />
        </mesh>
      ))}
    </group>
  );
}

// -------------------------------------------------------------
// Main Charging3D Component
// -------------------------------------------------------------
export function Charging3D({
  cRate,
  soc,
  ambientTemp,
  plateRisk,
  peakTemp,
  derating,
  protocol = 'cccv',
  t80Min = 28,
  tEndMin = 45,
}: Charging3DProps) {
  const [playing, setPlaying] = useState(true);
  const [timelinePct, setTimelinePct] = useState(50);
  const [selectedComponent, setSelectedComponent] = useState<string | null>('anode');
  const controlsRef = useRef<any>(null);

  const resetCamera = () => {
    if (controlsRef.current) {
      controlsRef.current.reset();
    }
    setTimelinePct(50);
    setSelectedComponent('anode');
  };

  const isPlating = plateRisk > 0.3;

  // Determine active charging stage
  const effectiveSoc = Math.min(100, soc * (0.5 + timelinePct / 100));
  const currentStage: 'CC' | 'CV' | 'TAPER' =
    protocol === 'stepped'
      ? effectiveSoc > 80
        ? 'TAPER'
        : 'CC'
      : effectiveSoc > 75
      ? 'CV'
      : 'CC';

  // Lithiated graphite color transitions from dark carbon slate (C6) to golden bronze (LiC6)
  const anodeIntercalationColor = useMemo(() => {
    const t = effectiveSoc / 100;
    // C6 (graphite grey) -> Li0.5C6 (blueish grey) -> LiC6 (golden brass)
    return new THREE.Color().setRGB(0.18 + 0.62 * t, 0.18 + 0.48 * t, 0.22 + 0.08 * t);
  }, [effectiveSoc]);

  // Cathode active material color
  const cathodeColor = useMemo(() => {
    return new THREE.Color('#384655');
  }, []);

  // Cell shell thermal response color based on peak charging temperature
  const shellThermalColor = useMemo(() => {
    return temperatureToColor(peakTemp, 25, 60);
  }, [peakTemp]);

  const statusMsg = isPlating
    ? `⚠️ HIGH PLATING RISK (${(plateRisk * 100).toFixed(0)}%): Metallic Li Dendrite Formation Active`
    : currentStage === 'CV'
    ? `🔄 CV VOLTAGE TAPER (${effectiveSoc.toFixed(0)}% SOC): Current Derating Active`
    : `⚡ CC FAST CHARGING (${cRate.toFixed(1)}C): Rapid Li⁺ Migration (${effectiveSoc.toFixed(0)}% SOC)`;

  return (
    <SimulationContainer
      title="3D ELECTROCHEMICAL CELL CROSS-SECTION & LI-ION TRANSPORT"
      subtitle="Visualizing Li⁺ ion intercalation flux, CC-CV stage progression, and metallic plating risk"
      badge="ELECTROCHEMISTRY 3D"
      playing={playing}
      onTogglePlay={() => setPlaying(p => !p)}
      onResetCamera={resetCamera}
      statusText={statusMsg}
      legend={[
        { label: 'Anode (LixC6)', color: '#ffb43a' },
        { label: 'Separator', color: '#e2e8f0' },
        { label: 'Cathode (NMC)', color: '#384655' },
        { label: 'Li⁺ Ions', color: '#35d6ff' },
        { label: 'Metallic Plating', color: '#ffffff' },
      ]}
      fallbackContent={
        <div style={{ padding: 16 }}>
          <div>C-Rate: {cRate.toFixed(1)}C | SOC: {effectiveSoc.toFixed(1)}% | Plating Risk: {(plateRisk * 100).toFixed(0)}%</div>
          <div>Stage: {currentStage} | Protocol: {protocol.toUpperCase()} | Peak Temp: {peakTemp.toFixed(1)}°C</div>
        </div>
      }
      height={520}
    >
      {/* ----------------- Top 3D Control Bar & Stage Selector ----------------- */}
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
        {/* Stage Indicator & Timeline Scrubber */}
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
          <span
            style={{
              fontSize: 10,
              fontFamily: 'var(--mono)',
              padding: '2px 6px',
              borderRadius: 3,
              background: currentStage === 'CC' ? 'var(--cy)' : 'var(--org)',
              color: '#000',
              fontWeight: 700,
            }}
          >
            STAGE: {currentStage}
          </span>
          <span style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--mut)' }}>
            SESSION:
          </span>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={timelinePct}
            onChange={e => setTimelinePct(parseInt(e.target.value, 10))}
            style={{ width: 90, cursor: 'pointer' }}
          />
          <span style={{ fontSize: 10, fontFamily: 'var(--mono)', color: '#fff' }}>
            {effectiveSoc.toFixed(0)}% SOC
          </span>
        </div>

        {/* Protocol & Derating Status Badges */}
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
            PROTOCOL: <strong style={{ color: '#fff' }}>{protocol.toUpperCase()}</strong>
          </span>
          {derating && (
            <span
              style={{
                fontSize: 9,
                fontFamily: 'var(--mono)',
                padding: '2px 5px',
                borderRadius: 3,
                background: peakTemp > 45 ? 'rgba(255, 84, 104, 0.2)' : 'rgba(53, 214, 255, 0.15)',
                color: peakTemp > 45 ? 'var(--red)' : 'var(--cy)',
                border: `1px solid ${peakTemp > 45 ? 'var(--red)' : 'var(--cy)'}`,
              }}
            >
              {peakTemp > 45 ? 'DERATING ON' : 'DERATING READY'}
            </span>
          )}
        </div>
      </div>

      {/* ----------------- 3D WebGL Canvas ----------------- */}
      <Canvas camera={{ position: [0, 2.5, 6.8], fov: 42 }}>
        <color attach="background" args={['#05080e']} />
        <ambientLight intensity={0.7} />
        <directionalLight position={[6, 8, 6]} intensity={1.3} />
        <directionalLight position={[-6, 4, -4]} intensity={0.6} color="#35d6ff" />
        <pointLight position={[0, -2, 2]} intensity={0.4} color="#ffaa00" />

        <gridHelper args={[14, 14, '#1c2a3d', '#0d1520']} position={[0, -1.8, 0]} />

        {/* ===================== COPPER ANODE CURRENT COLLECTOR FOIL ===================== */}
        <group position={[-2.4, 0, 0]}>
          <mesh onClick={() => setSelectedComponent('copper')}>
            <boxGeometry args={[0.08, 3.2, 1.8]} />
            <meshStandardMaterial
              color="#c87d55"
              metalness={0.9}
              roughness={0.2}
              emissive={selectedComponent === 'copper' ? '#ff9955' : '#000000'}
              emissiveIntensity={selectedComponent === 'copper' ? 0.4 : 0}
            />
          </mesh>
          {/* Top Copper Tab Terminal */}
          <mesh position={[0, 1.8, 0]}>
            <boxGeometry args={[0.06, 0.4, 0.6]} />
            <meshStandardMaterial color="#c87d55" metalness={0.9} roughness={0.2} />
          </mesh>
        </group>

        {/* Current Flow Beacons on Anode Foil */}
        <CurrentFlowBeacons playing={playing} cRate={cRate} />

        {/* ===================== GRAPHITE ANODE ACTIVE MATERIAL ===================== */}
        <mesh
          position={[-1.75, 0, 0]}
          onClick={() => setSelectedComponent('anode')}
        >
          <boxGeometry args={[1.2, 3.0, 1.8]} />
          <meshStandardMaterial
            color={anodeIntercalationColor}
            metalness={0.35}
            roughness={0.45}
            emissive={selectedComponent === 'anode' ? '#ffaa00' : '#000000'}
            emissiveIntensity={selectedComponent === 'anode' ? 0.35 : 0}
          />
        </mesh>

        {/* ===================== METALLIC LITHIUM PLATING LAYER ===================== */}
        <MetallicPlatingLayer visible={isPlating} severity={plateRisk} />

        {/* ===================== POROUS POLYMER SEPARATOR ===================== */}
        <mesh
          position={[0, 0, 0]}
          onClick={() => setSelectedComponent('separator')}
        >
          <boxGeometry args={[0.25, 3.1, 1.9]} />
          <meshStandardMaterial
            color="#eef2f6"
            transparent
            opacity={0.65}
            roughness={0.6}
            metalness={0.1}
            emissive={selectedComponent === 'separator' ? '#35d6ff' : '#000000'}
            emissiveIntensity={selectedComponent === 'separator' ? 0.4 : 0}
          />
        </mesh>

        {/* ===================== NMC811 CATHODE ACTIVE MATERIAL ===================== */}
        <mesh
          position={[1.75, 0, 0]}
          onClick={() => setSelectedComponent('cathode')}
        >
          <boxGeometry args={[1.2, 3.0, 1.8]} />
          <meshStandardMaterial
            color={cathodeColor}
            metalness={0.45}
            roughness={0.4}
            emissive={selectedComponent === 'cathode' ? '#35d6ff' : '#000000'}
            emissiveIntensity={selectedComponent === 'cathode' ? 0.3 : 0}
          />
        </mesh>

        {/* ===================== ALUMINUM CATHODE COLLECTOR FOIL ===================== */}
        <group position={[2.4, 0, 0]}>
          <mesh onClick={() => setSelectedComponent('aluminum')}>
            <boxGeometry args={[0.08, 3.2, 1.8]} />
            <meshStandardMaterial
              color="#d8e2ec"
              metalness={0.92}
              roughness={0.18}
              emissive={selectedComponent === 'aluminum' ? '#35d6ff' : '#000000'}
              emissiveIntensity={selectedComponent === 'aluminum' ? 0.4 : 0}
            />
          </mesh>
          {/* Top Aluminum Tab Terminal */}
          <mesh position={[0, 1.8, 0]}>
            <boxGeometry args={[0.06, 0.4, 0.6]} />
            <meshStandardMaterial color="#d8e2ec" metalness={0.92} roughness={0.18} />
          </mesh>
        </group>

        {/* ===================== ANIMATED LI-ION PARTICLES ===================== */}
        <LithiumIons
          cRate={cRate}
          playing={playing}
          plateRisk={plateRisk}
          stage={currentStage}
        />

        {/* ===================== OUTER CELL CANISTER RIM (THERMAL GLOW) ===================== */}
        <mesh position={[0, -1.65, 0]}>
          <boxGeometry args={[5.2, 0.12, 2.1]} />
          <meshStandardMaterial
            color={shellThermalColor}
            emissive={shellThermalColor}
            emissiveIntensity={peakTemp > 45 ? 0.4 : 0.1}
            metalness={0.7}
            roughness={0.3}
          />
        </mesh>

        <OrbitControls
          ref={controlsRef}
          enableDamping
          autoRotate={playing}
          autoRotateSpeed={0.4}
          minDistance={3.5}
          maxDistance={16}
        />
      </Canvas>

      {/* ----------------- Component Inspection HUD Overlay ----------------- */}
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
              ELECTRODE
            </span>
            <span style={{ fontSize: 12, fontFamily: 'var(--mono)', fontWeight: 700, color: '#fff' }}>
              {selectedComponent === 'anode'
                ? 'Graphite Negative Electrode'
                : selectedComponent === 'cathode'
                ? 'NMC811 Positive Electrode'
                : selectedComponent === 'separator'
                ? 'Microporous PE Separator'
                : selectedComponent === 'copper'
                ? 'Anode Copper Substrate'
                : 'Cathode Aluminum Substrate'}
            </span>
          </div>
        </div>

        <div style={{ fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--cy)', marginBottom: 6 }}>
          {selectedComponent === 'anode'
            ? 'LixC6 Intercalation Compound'
            : selectedComponent === 'cathode'
            ? 'LiNi0.8Mn0.1Co0.1O2 Matrix'
            : '16 µm Ceramic-Coated Polymer'}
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
            <span style={{ color: 'var(--mut)' }}>C-Rate:</span>{' '}
            <strong style={{ color: '#fff' }}>{cRate.toFixed(1)}C</strong>
          </div>
          <div>
            <span style={{ color: 'var(--mut)' }}>Local SOC:</span>{' '}
            <strong style={{ color: 'var(--org)' }}>{effectiveSoc.toFixed(0)}%</strong>
          </div>
          <div>
            <span style={{ color: 'var(--mut)' }}>Plating Risk:</span>{' '}
            <strong style={{ color: isPlating ? 'var(--red)' : '#3ddc97' }}>
              {(plateRisk * 100).toFixed(0)}%
            </strong>
          </div>
          <div>
            <span style={{ color: 'var(--mut)' }}>Peak Temp:</span>{' '}
            <strong style={{ color: peakTemp > 45 ? 'var(--org)' : 'var(--cy)' }}>
              {peakTemp.toFixed(1)} °C
            </strong>
          </div>
        </div>
      </div>
    </SimulationContainer>
  );
}
