import React, { useRef, useMemo, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';
import { DegradationState, computeDegradationState } from '../../physics/degradation';
import { SimulationContainer, temperatureToColor } from './common';

export type DegradationViewMode =
  | 'cutaway'
  | 'exploded'
  | 'sei_inspect'
  | 'crack_inspect'
  | 'heatmap'
  | 'comparison';

export interface Degradation3DProps {
  cycles: number;
  cyclesPerDay: number;
  loadC: number;
  chargeC: number;
  dodPct: number;
  socAvgPct: number;
  operatingTemp: number;
  sohPct: number;
  totalLossPct: number;
  cyclingLossPct: number;
  calendarLossPct: number;
  degState?: DegradationState;
}

// -------------------------------------------------------------
// Deterministic Micro-Crack Generator (seeded once, never random)
// -------------------------------------------------------------
interface CrackData {
  angle: number;
  y: number;
  length: number;
  rotZ: number;
  severityThreshold: number; // 0 to 1; crack only visible when severity >= threshold
}

function generateDeterministicCracks(count = 45): CrackData[] {
  const list: CrackData[] = [];
  for (let i = 0; i < count; i++) {
    // Deterministic pseudo-random sequence using golden ratio & trigonometric seeds
    const s1 = Math.sin(i * 12.9898 + 78.233);
    const s2 = Math.cos(i * 4.898 + 32.145);
    const s3 = Math.sin(i * 9.123 + 45.678);

    const angle = (Math.abs(s1) * Math.PI * 1.5); // span across 270 deg cutaway
    const y = -1.35 + Math.abs(s2) * 2.7;
    const length = 0.12 + Math.abs(s3) * 0.32;
    const rotZ = (s1 - 0.5) * 0.75;
    const severityThreshold = (i / count) * 0.85; // progressively unlock as damage increases

    list.push({ angle, y, length, rotZ, severityThreshold });
  }
  return list;
}

const DETERMINISTIC_CRACKS = generateDeterministicCracks(45);

// -------------------------------------------------------------
// Component Metadata for Layer Inspection
// -------------------------------------------------------------
export interface LayerMeta {
  id: string;
  name: string;
  formula: string;
  role: string;
  degradationMechanism: string;
}

const LAYER_DETAILS: Record<string, LayerMeta> = {
  canister: {
    id: 'canister',
    name: 'Outer Steel Canister',
    formula: 'Ni-plated DC04 Steel (0.35 mm)',
    role: 'Structural containment, hermetic seal, and thermal sink.',
    degradationMechanism:
      'Gaseous electrolyte by-products (CO2, C2H4) and SEI phase growth exert internal hoop stress, causing measurable irreversible radial swelling and fatigue strain on the bottom vent disc.',
  },
  sei: {
    id: 'sei',
    name: 'Solid Electrolyte Interphase (SEI)',
    formula: 'Li2CO3 / LiF / (CH2OCO2Li)2 film',
    role: 'Passivates graphite electrode to prevent continuous solvent decomposition.',
    degradationMechanism:
      'Continuously thickens as electron tunneling and crack exposure consume cyclable lithium ions (LLI). Causes capacity fade and drives significant internal impedance increase (R_ct & R_sei).',
  },
  anode: {
    id: 'anode',
    name: 'Graphite Anode Active Layer',
    formula: 'LixC6 (Intercalated Carbon)',
    role: 'Negative active material hosting reversible lithium intercalation.',
    degradationMechanism:
      'Anisotropic 10% lattice volume swings induce chemo-mechanical micro-cracking and particle isolation (Loss of Active Material - LAM). High C-rates trigger metallic Li plating.',
  },
  separator: {
    id: 'separator',
    name: 'Microporous Polymer Separator',
    formula: 'Ceramic-coated PE/PP (16 µm)',
    role: 'Electronic isolation between positive and negative electrodes with Li+ permeability.',
    degradationMechanism:
      'Submicron pore clogging by transition metal dissolution products and mechanical puncture hazard from lithium plating dendrites.',
  },
  cathode: {
    id: 'cathode',
    name: 'NMC811 Cathode Active Layer',
    formula: 'LiNi0.8Mn0.1Co0.1O2',
    role: 'High-voltage positive intercalation electrode.',
    degradationMechanism:
      'Intergranular fracture along primary grain boundaries, transition metal dissolution (Mn/Ni migration), and surface reconstruction into inactive rock-salt phase.',
  },
  mandrel: {
    id: 'mandrel',
    name: 'Central Core Mandrel Pin',
    formula: 'Stainless Steel Pin (Ø 4.4 mm)',
    role: 'Winding core supporting electrode jelly-roll tension and axial heat dissipation.',
    degradationMechanism:
      'Under cell swelling, inner winding pressure exerts high compressive mechanical stress on the core.',
  },
};

// -------------------------------------------------------------
// Single Cylindrical Battery Model (Rendered for Live or Fresh)
// -------------------------------------------------------------
interface BatteryModelProps {
  deg: DegradationState;
  isFresh?: boolean;
  viewMode: DegradationViewMode;
  explodedProgress: number; // 0 (closed) to 1 (fully exploded)
  swellingExaggeration: number; // 1 (real) or 4 (magnified)
  selectedLayer: string | null;
  onSelectLayer: (layerId: string) => void;
  hoveredLayer: string | null;
  onHoverLayer: (layerId: string | null) => void;
  position?: [number, number, number];
}

function BatteryCellModel({
  deg,
  isFresh = false,
  viewMode,
  explodedProgress,
  swellingExaggeration,
  selectedLayer,
  onSelectLayer,
  hoveredLayer,
  onHoverLayer,
  position = [0, 0, 0],
}: BatteryModelProps) {
  // Severity index 0.0 to 1.0
  const severity = isFresh ? 0.02 : Math.min(1.0, deg.totalLoss / 30.0);
  const crackFraction = isFresh ? 0.0 : deg.crackDensityPct / 35.0;

  // Real vs Exaggerated Canister Swelling
  const swellingMultiplier = isFresh ? 0 : (deg.swellingPct / 100.0) * swellingExaggeration;
  const canisterScale = 1.0 + swellingMultiplier;

  // Physical SEI Layer thickness rendering (pristine 15 nm up to 250 nm)
  // In 3D units: pristine ~0.035, expands to ~0.16
  const baseSeiMeshThick = isFresh ? 0.035 : 0.035 + (deg.seiThicknessNm - 15.0) * 0.00065;

  // Active Material Color (Fresh: deep graphite/NMC; Degraded: faded grey/loss of material)
  const anodeColor = useMemo(() => {
    if (viewMode === 'heatmap') {
      const coreT = deg.deltaTCelsius + 25;
      return temperatureToColor(coreT + 12, 20, 60);
    }
    if (viewMode === 'crack_inspect') {
      return new THREE.Color('#161c24'); // dark background to accentuate cracks
    }
    const t = severity;
    // Fades from deep carbon slate into oxidized dull grey
    return new THREE.Color().setRGB(0.24 - 0.08 * t, 0.30 - 0.1 * t, 0.38 - 0.15 * t);
  }, [severity, viewMode, deg.deltaTCelsius]);

  // Canister Color
  const canisterColor = useMemo(() => {
    if (viewMode === 'heatmap') {
      return temperatureToColor(25, 20, 60);
    }
    if (isFresh) return new THREE.Color('#385675'); // pristine blue-steel
    if (severity > 0.7) return new THREE.Color('#7a5246'); // fatigued oxidized
    if (severity > 0.35) return new THREE.Color('#546475');
    return new THREE.Color('#385675');
  }, [isFresh, severity, viewMode]);

  // SEI Material Color & Emissive
  const seiColor = useMemo(() => {
    if (viewMode === 'sei_inspect') return new THREE.Color('#ffaa00');
    return isFresh ? new THREE.Color('#e0b04a') : new THREE.Color('#ff9820');
  }, [viewMode, isFresh]);

  // Concentric Radial & Axial Spacing when Exploded
  // Layers from inside out:
  // 0: Mandrel (r=0.22)
  // 1: Anode (r=0.75)
  // 2: SEI (r=1.05)
  // 3: Separator (r=1.35)
  // 4: Cathode (r=1.65)
  // 5: Canister (r=2.0)
  const expR = explodedProgress * 0.45;
  const expY = explodedProgress * 0.55;

  const isLayerSelected = (id: string) => selectedLayer === id;
  const isLayerHovered = (id: string) => hoveredLayer === id;

  const getEmissive = (id: string, defaultEmissive: THREE.Color, defaultIntensity = 0.05) => {
    if (isLayerSelected(id)) return { color: new THREE.Color('#35d6ff'), intensity: 0.8 };
    if (isLayerHovered(id)) return { color: new THREE.Color('#ffb43a'), intensity: 0.5 };
    if (viewMode === 'sei_inspect' && id === 'sei') return { color: new THREE.Color('#ffaa00'), intensity: 0.7 };
    return { color: defaultEmissive, intensity: defaultIntensity };
  };

  // Cylinder cutaway opening angle: 270 degrees (Math.PI * 1.52)
  const cutawayAngle = Math.PI * 1.55;

  return (
    <group position={position}>
      {/* ----------------- 0. CENTRAL CORE MANDREL PIN ----------------- */}
      <group position={[0, -expY * 1.5, 0]}>
        <mesh
          onClick={e => {
            e.stopPropagation();
            onSelectLayer('mandrel');
          }}
          onPointerOver={e => {
            e.stopPropagation();
            onHoverLayer('mandrel');
          }}
          onPointerOut={() => onHoverLayer(null)}
        >
          <cylinderGeometry args={[0.22, 0.22, 3.2, 24]} />
          <meshStandardMaterial
            color="#2a3848"
            metalness={0.9}
            roughness={0.2}
            emissive={getEmissive('mandrel', new THREE.Color('#000000')).color}
            emissiveIntensity={getEmissive('mandrel', new THREE.Color('#000000')).intensity}
          />
        </mesh>
      </group>

      {/* ----------------- 1. GRAPHITE ANODE ACTIVE LAYER ----------------- */}
      <group position={[0, -expY * 0.8, 0]}>
        <mesh
          onClick={e => {
            e.stopPropagation();
            onSelectLayer('anode');
          }}
          onPointerOver={e => {
            e.stopPropagation();
            onHoverLayer('anode');
          }}
          onPointerOut={() => onHoverLayer(null)}
          scale={[1 + expR * 0.2, 1, 1 + expR * 0.2]}
        >
          <cylinderGeometry args={[0.75, 0.75, 3.1, 36, 1, true, 0, cutawayAngle]} />
          <meshStandardMaterial
            color={anodeColor}
            side={THREE.DoubleSide}
            roughness={0.4 + severity * 0.35}
            metalness={0.3}
            emissive={getEmissive('anode', anodeColor, viewMode === 'heatmap' ? 0.3 : 0.05).color}
            emissiveIntensity={getEmissive('anode', anodeColor, viewMode === 'heatmap' ? 0.3 : 0.05).intensity}
          />
        </mesh>

        {/* Micro-Cracks Mesh System on Anode */}
        {!isFresh && deg.crackDensityPct > 1.0 && (
          <group scale={[1 + expR * 0.2, 1, 1 + expR * 0.2]}>
            {DETERMINISTIC_CRACKS.map((c, i) => {
              if (c.severityThreshold > crackFraction) return null;
              const r = 0.76;
              const x = Math.cos(c.angle) * r;
              const z = Math.sin(c.angle) * r;
              const crackScale = (0.5 + crackFraction * 0.8);
              const crackColor = viewMode === 'crack_inspect' ? '#ff3344' : '#140c0a';

              return (
                <mesh key={i} position={[x, c.y, z]} rotation={[0, -c.angle, c.rotZ]}>
                  <boxGeometry
                    args={[
                      0.02 * (1 + crackFraction),
                      c.length * crackScale,
                      0.06 * (1 + crackFraction),
                    ]}
                  />
                  <meshStandardMaterial
                    color={crackColor}
                    emissive={viewMode === 'crack_inspect' ? '#ff2233' : '#000000'}
                    emissiveIntensity={viewMode === 'crack_inspect' ? 0.8 : 0}
                  />
                </mesh>
              );
            })}
          </group>
        )}
      </group>

      {/* ----------------- 2. SEI INTERPHASE LAYER ----------------- */}
      <group position={[0, -expY * 0.2, 0]}>
        {/* Pristine SEI Boundary (Dashed Reference Guide in Inspection / Exploded modes) */}
        {(viewMode === 'sei_inspect' || viewMode === 'exploded' || selectedLayer === 'sei') && (
          <mesh scale={[1 + expR * 0.5, 1, 1 + expR * 0.5]}>
            <cylinderGeometry args={[1.05, 1.05, 3.12, 36, 1, true, 0, cutawayAngle]} />
            <meshBasicMaterial
              color="#35d6ff"
              wireframe
              transparent
              opacity={0.35}
              side={THREE.DoubleSide}
            />
          </mesh>
        )}

        {/* Actual SEI Layer Cylinder */}
        <mesh
          onClick={e => {
            e.stopPropagation();
            onSelectLayer('sei');
          }}
          onPointerOver={e => {
            e.stopPropagation();
            onHoverLayer('sei');
          }}
          onPointerOut={() => onHoverLayer(null)}
          scale={[1 + expR * 0.5 + baseSeiMeshThick, 1, 1 + expR * 0.5 + baseSeiMeshThick]}
        >
          <cylinderGeometry args={[1.05, 1.05, 3.1, 36, 1, true, 0, cutawayAngle]} />
          <meshStandardMaterial
            color={seiColor}
            side={THREE.DoubleSide}
            roughness={0.65}
            metalness={0.2}
            transparent={isFresh}
            opacity={isFresh ? 0.75 : 0.95}
            emissive={getEmissive('sei', seiColor, viewMode === 'sei_inspect' ? 0.6 : 0.1).color}
            emissiveIntensity={getEmissive('sei', seiColor, viewMode === 'sei_inspect' ? 0.6 : 0.1).intensity}
          />
        </mesh>
      </group>

      {/* ----------------- 3. POROUS POLYMER SEPARATOR ----------------- */}
      <group position={[0, expY * 0.3, 0]}>
        <mesh
          onClick={e => {
            e.stopPropagation();
            onSelectLayer('separator');
          }}
          onPointerOver={e => {
            e.stopPropagation();
            onHoverLayer('separator');
          }}
          onPointerOut={() => onHoverLayer(null)}
          scale={[1 + expR * 0.8, 1, 1 + expR * 0.8]}
        >
          <cylinderGeometry args={[1.38, 1.38, 3.15, 36, 1, true, 0, cutawayAngle]} />
          <meshStandardMaterial
            color="#e2e8f0"
            side={THREE.DoubleSide}
            transparent
            opacity={0.7}
            roughness={0.6}
            emissive={getEmissive('separator', new THREE.Color('#000000')).color}
            emissiveIntensity={getEmissive('separator', new THREE.Color('#000000')).intensity}
          />
        </mesh>
      </group>

      {/* ----------------- 4. NMC811 CATHODE ACTIVE LAYER ----------------- */}
      <group position={[0, expY * 0.7, 0]}>
        <mesh
          onClick={e => {
            e.stopPropagation();
            onSelectLayer('cathode');
          }}
          onPointerOver={e => {
            e.stopPropagation();
            onHoverLayer('cathode');
          }}
          onPointerOut={() => onHoverLayer(null)}
          scale={[1 + expR * 1.1, 1, 1 + expR * 1.1]}
        >
          <cylinderGeometry args={[1.68, 1.68, 3.1, 36, 1, true, 0, cutawayAngle]} />
          <meshStandardMaterial
            color={viewMode === 'heatmap' ? temperatureToColor(25 + deg.deltaTCelsius * 0.4, 20, 60) : '#3a4a58'}
            side={THREE.DoubleSide}
            roughness={0.45}
            metalness={0.5}
            emissive={getEmissive('cathode', new THREE.Color('#000000')).color}
            emissiveIntensity={getEmissive('cathode', new THREE.Color('#000000')).intensity}
          />
        </mesh>
      </group>

      {/* ----------------- 5. OUTER STEEL CANISTER (With Radial Swelling) ----------------- */}
      <group
        position={[0, expY * 1.2, 0]}
        scale={[canisterScale * (1 + expR * 1.4), 1, canisterScale * (1 + expR * 1.4)]}
      >
        {/* Canister Wall Cutaway */}
        <mesh
          onClick={e => {
            e.stopPropagation();
            onSelectLayer('canister');
          }}
          onPointerOver={e => {
            e.stopPropagation();
            onHoverLayer('canister');
          }}
          onPointerOut={() => onHoverLayer(null)}
        >
          <cylinderGeometry args={[2.02, 2.02, 3.4, 40, 1, true, 0, cutawayAngle]} />
          <meshStandardMaterial
            color={canisterColor}
            side={THREE.DoubleSide}
            metalness={0.8}
            roughness={0.3}
            emissive={getEmissive('canister', canisterColor, 0.05).color}
            emissiveIntensity={getEmissive('canister', canisterColor, 0.05).intensity}
          />
        </mesh>

        {/* Bottom Safety Vent Disc */}
        <mesh position={[0, -1.7, 0]}>
          <cylinderGeometry args={[2.02, 2.02, 0.1, 40]} />
          <meshStandardMaterial color="#8898a8" metalness={0.85} roughness={0.25} />
        </mesh>

        {/* Top Rim Header */}
        <mesh position={[0, 1.7, 0]}>
          <cylinderGeometry args={[2.02, 2.02, 0.1, 40]} />
          <meshStandardMaterial color="#8898a8" metalness={0.85} roughness={0.25} />
        </mesh>

        {/* Positive Terminal Post */}
        <mesh position={[0, 1.82, 0]}>
          <cylinderGeometry args={[0.42, 0.42, 0.2, 24]} />
          <meshStandardMaterial color="#ffaa00" metalness={0.85} roughness={0.2} />
        </mesh>
      </group>

      {/* Floating 3D Title Badge for Comparison Mode */}
      {viewMode === 'comparison' && (
        <Html position={[0, 2.4, 0]} center>
          <div
            style={{
              background: isFresh ? 'rgba(53, 214, 255, 0.2)' : 'rgba(255, 84, 104, 0.2)',
              border: `1px solid ${isFresh ? 'var(--cy)' : 'var(--red)'}`,
              padding: '3px 8px',
              borderRadius: 4,
              fontSize: 10,
              fontFamily: 'var(--mono)',
              fontWeight: 700,
              color: '#fff',
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
              boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
            }}
          >
            {isFresh ? '✨ FRESH REFERENCE (100 CYC)' : `⚠️ LIVE AGED (${deg.soh.toFixed(1)}% SOH)`}
          </div>
        </Html>
      )}
    </group>
  );
}

// -------------------------------------------------------------
// Main Degradation3D Component
// -------------------------------------------------------------
export function Degradation3D({
  cycles,
  cyclesPerDay,
  loadC,
  chargeC,
  dodPct,
  socAvgPct,
  operatingTemp,
  sohPct,
  totalLossPct,
  cyclingLossPct,
  calendarLossPct,
  degState,
}: Degradation3DProps) {
  const [playing, setPlaying] = useState(true);
  const [viewMode, setViewMode] = useState<DegradationViewMode>('cutaway');
  const [explodedDist, setExplodedDist] = useState(0.8);
  const [swellingExaggeration, setSwellingExaggeration] = useState(4); // 4x for visible educational deformation
  const [selectedLayer, setSelectedLayer] = useState<string | null>('sei');
  const [hoveredLayer, setHoveredLayer] = useState<string | null>(null);

  const controlsRef = useRef<any>(null);

  // Compute live degradation state using the existing physics model
  const liveDeg = useMemo(() => {
    if (degState) return degState;
    const d = {
      tempC: operatingTemp,
      cRate: (loadC + chargeC) / 2,
      dod: dodPct / 100,
      socAvg: socAvgPct,
      cyclesPerDay,
    };
    return computeDegradationState(cycles, d);
  }, [degState, operatingTemp, loadC, chargeC, dodPct, socAvgPct, cyclesPerDay, cycles]);

  // Baseline pristine state for comparison (100 cycles reference)
  const freshDeg = useMemo(() => {
    return computeDegradationState(100, {
      tempC: 25,
      cRate: 0.5,
      dod: 0.2,
      socAvg: 50,
      cyclesPerDay: 1,
    });
  }, []);

  const resetCamera = () => {
    if (controlsRef.current) {
      controlsRef.current.reset();
    }
    setViewMode('cutaway');
    setSelectedLayer('sei');
  };

  // Status message formatted with precise live engineering metrics
  const statusMsg = useMemo(() => {
    if (viewMode === 'comparison') {
      return `DUAL COMPARISON: Pristine (15nm SEI, 0% swell) vs Aged (${liveDeg.seiThicknessNm.toFixed(0)}nm SEI, +${liveDeg.swellingPct.toFixed(2)}% swell)`;
    }
    if (viewMode === 'sei_inspect') {
      return `SEI INTERPHASE INSPECT: Thickness ${liveDeg.seiThicknessNm.toFixed(1)} nm (${liveDeg.seiGrowthRatio.toFixed(1)}x pristine baseline)`;
    }
    if (viewMode === 'crack_inspect') {
      return `ELECTRODE FRACTURE: Crack Density ${liveDeg.crackDensityPct.toFixed(1)}% | LAM Loss: ${liveDeg.lamFractionPct.toFixed(1)}%`;
    }
    if (viewMode === 'heatmap') {
      return `THERMAL HEATMAP: Core ΔT +${liveDeg.deltaTCelsius.toFixed(1)} °C (Joule Heating R0 = ${liveDeg.r0MilliOhm.toFixed(2)} mΩ)`;
    }
    return `SOH ${liveDeg.soh.toFixed(1)}% | SEI: ${liveDeg.seiThicknessNm.toFixed(0)}nm | Swelling: +${liveDeg.swellingPct.toFixed(2)}% | R0: +${liveDeg.r0IncreasePct.toFixed(1)}%`;
  }, [viewMode, liveDeg]);

  const activeMeta = selectedLayer ? LAYER_DETAILS[selectedLayer] : null;

  return (
    <SimulationContainer
      title="3D BATTERY INTERNAL DEGRADATION & DAMAGE SIMULATION"
      subtitle="Interactive multi-layer cutaway modeling SEI passivation growth, chemo-mechanical micro-cracks, and casing deformation"
      badge="AGING DYNAMICS 3D"
      playing={playing}
      onTogglePlay={() => setPlaying(p => !p)}
      onResetCamera={resetCamera}
      statusText={statusMsg}
      legend={[
        { label: 'Outer Canister', color: '#546475' },
        { label: 'SEI Film (Thickens)', color: '#ffaa00' },
        { label: 'Graphite Anode', color: '#2a3542' },
        { label: 'Micro-Cracks', color: '#ff3344' },
        { label: 'Separator', color: '#e2e8f0' },
        { label: 'Cathode NMC', color: '#3a4a58' },
      ]}
      fallbackContent={
        <div style={{ padding: 16 }}>
          <div>Cycles: {cycles} | SOH: {liveDeg.soh.toFixed(1)}% | Calculated SEI: {liveDeg.seiThicknessNm.toFixed(1)} nm</div>
          <div>Canister Swelling: +{liveDeg.swellingPct.toFixed(2)}% | Crack Coverage: {liveDeg.crackDensityPct.toFixed(1)}%</div>
          <div>Internal Resistance: {liveDeg.r0MilliOhm.toFixed(2)} mΩ (+{liveDeg.r0IncreasePct.toFixed(1)}%)</div>
        </div>
      }
      height={520}
    >
      {/* ---------------- 3D Mode & Tooling Bar ---------------- */}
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
        {/* Mode Selector Buttons */}
        <div style={{ display: 'flex', gap: 4, background: 'rgba(9, 13, 20, 0.85)', padding: '3px 6px', borderRadius: 6, border: '1px solid var(--line)', pointerEvents: 'auto' }}>
          {[
            { id: 'cutaway', label: 'Cutaway' },
            { id: 'exploded', label: 'Exploded' },
            { id: 'sei_inspect', label: 'SEI Layer' },
            { id: 'crack_inspect', label: 'Micro-Cracks' },
            { id: 'heatmap', label: 'Heatmap' },
            { id: 'comparison', label: 'Fresh vs Aged' },
          ].map(m => (
            <button
              key={m.id}
              onClick={() => setViewMode(m.id as DegradationViewMode)}
              style={{
                background: viewMode === m.id ? 'var(--cy)' : 'transparent',
                color: viewMode === m.id ? '#000' : 'var(--txt)',
                border: 'none',
                padding: '4px 8px',
                borderRadius: 4,
                fontSize: 10,
                fontFamily: 'var(--mono)',
                fontWeight: viewMode === m.id ? 700 : 500,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Swelling Visual Magnification & Explosion Slider Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, pointerEvents: 'auto' }}>
          {viewMode === 'exploded' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(9, 13, 20, 0.85)', padding: '3px 8px', borderRadius: 6, border: '1px solid var(--line)' }}>
              <span style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--mut)' }}>EXPLODE:</span>
              <input
                type="range"
                min="0.1"
                max="1.5"
                step="0.05"
                value={explodedDist}
                onChange={e => setExplodedDist(parseFloat(e.target.value))}
                style={{ width: 65, cursor: 'pointer' }}
              />
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'rgba(9, 13, 20, 0.85)', padding: '3px 6px', borderRadius: 6, border: '1px solid var(--line)' }}>
            <span style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--mut)', marginRight: 2 }}>SWELLING:</span>
            <button
              onClick={() => setSwellingExaggeration(1)}
              style={{
                background: swellingExaggeration === 1 ? 'var(--line2)' : 'transparent',
                color: swellingExaggeration === 1 ? '#fff' : 'var(--mut)',
                border: 'none',
                padding: '2px 6px',
                borderRadius: 3,
                fontSize: 9,
                fontFamily: 'var(--mono)',
                cursor: 'pointer',
              }}
            >
              1x Real (+{liveDeg.swellingPct.toFixed(1)}%)
            </button>
            <button
              onClick={() => setSwellingExaggeration(4)}
              style={{
                background: swellingExaggeration === 4 ? 'var(--org)' : 'transparent',
                color: swellingExaggeration === 4 ? '#000' : 'var(--mut)',
                border: 'none',
                padding: '2px 6px',
                borderRadius: 3,
                fontSize: 9,
                fontFamily: 'var(--mono)',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              4x Magnified
            </button>
          </div>
        </div>
      </div>

      {/* ---------------- 3D Canvas ---------------- */}
      <Canvas
        camera={{
          position: viewMode === 'comparison' ? [0, 3.2, 9.5] : [0, 2.0, 6.2],
          fov: viewMode === 'comparison' ? 44 : 40,
        }}
      >
        <color attach="background" args={['#05080e']} />
        <ambientLight intensity={0.75} />
        <directionalLight position={[6, 9, 6]} intensity={1.4} />
        <directionalLight position={[-6, 4, -5]} intensity={0.6} color="#35d6ff" />
        <pointLight position={[0, -2, 2]} intensity={0.4} color="#ffaa00" />

        <gridHelper args={[16, 16, '#1c2a3d', '#0d1520']} position={[0, -2.1, 0]} />

        {viewMode === 'comparison' ? (
          <>
            {/* Left Model: Fresh Reference */}
            <BatteryCellModel
              deg={freshDeg}
              isFresh={true}
              viewMode={viewMode}
              explodedProgress={0}
              swellingExaggeration={1}
              selectedLayer={selectedLayer}
              onSelectLayer={setSelectedLayer}
              hoveredLayer={hoveredLayer}
              onHoverLayer={setHoveredLayer}
              position={[-2.7, 0, 0]}
            />
            {/* Right Model: Current Aged State */}
            <BatteryCellModel
              deg={liveDeg}
              isFresh={false}
              viewMode={viewMode}
              explodedProgress={0}
              swellingExaggeration={swellingExaggeration}
              selectedLayer={selectedLayer}
              onSelectLayer={setSelectedLayer}
              hoveredLayer={hoveredLayer}
              onHoverLayer={setHoveredLayer}
              position={[2.7, 0, 0]}
            />
          </>
        ) : (
          <BatteryCellModel
            deg={liveDeg}
            isFresh={false}
            viewMode={viewMode}
            explodedProgress={viewMode === 'exploded' ? explodedDist : 0}
            swellingExaggeration={swellingExaggeration}
            selectedLayer={selectedLayer}
            onSelectLayer={setSelectedLayer}
            hoveredLayer={hoveredLayer}
            onHoverLayer={setHoveredLayer}
            position={[0, 0, 0]}
          />
        )}

        <OrbitControls
          ref={controlsRef}
          enableDamping
          autoRotate={playing}
          autoRotateSpeed={0.5}
          minDistance={3.0}
          maxDistance={18}
        />
      </Canvas>

      {/* ---------------- Interactive Layer Inspection HUD Overlay ---------------- */}
      {activeMeta && (
        <div
          style={{
            position: 'absolute',
            bottom: 12,
            left: 12,
            maxWidth: 380,
            background: 'rgba(10, 15, 23, 0.94)',
            backdropFilter: 'blur(8px)',
            border: '1px solid var(--line2)',
            borderRadius: 8,
            padding: '10px 14px',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.6)',
            zIndex: 10,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
            <div>
              <span className="q-pill-cyan" style={{ fontSize: 9, padding: '1px 6px', marginRight: 6 }}>
                INSPECTOR
              </span>
              <span style={{ fontSize: 12, fontFamily: 'var(--mono)', fontWeight: 700, color: '#fff' }}>
                {activeMeta.name}
              </span>
            </div>
            <button
              onClick={() => setSelectedLayer(null)}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--mut)',
                cursor: 'pointer',
                fontSize: 14,
                padding: '0 4px',
              }}
            >
              ×
            </button>
          </div>

          <div style={{ fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--cy)', marginBottom: 6 }}>
            {activeMeta.formula}
          </div>

          {/* Live Specific Metric for this Selected Layer */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, 1fr)',
              gap: 6,
              background: 'rgba(255, 255, 255, 0.03)',
              padding: '6px 8px',
              borderRadius: 4,
              border: '1px solid var(--line)',
              marginBottom: 8,
              fontSize: 10,
              fontFamily: 'var(--mono)',
            }}
          >
            {selectedLayer === 'sei' && (
              <>
                <div>
                  <span style={{ color: 'var(--mut)' }}>Thickness:</span>{' '}
                  <strong style={{ color: 'var(--org)' }}>{liveDeg.seiThicknessNm.toFixed(1)} nm</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--mut)' }}>Growth:</span>{' '}
                  <strong style={{ color: '#fff' }}>+{((liveDeg.seiGrowthRatio - 1) * 100).toFixed(0)}%</strong>
                </div>
              </>
            )}
            {selectedLayer === 'anode' && (
              <>
                <div>
                  <span style={{ color: 'var(--mut)' }}>Crack Density:</span>{' '}
                  <strong style={{ color: 'var(--red)' }}>{liveDeg.crackDensityPct.toFixed(1)}%</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--mut)' }}>Active LAM:</span>{' '}
                  <strong style={{ color: 'var(--org)' }}>-{liveDeg.lamFractionPct.toFixed(1)}%</strong>
                </div>
              </>
            )}
            {selectedLayer === 'canister' && (
              <>
                <div>
                  <span style={{ color: 'var(--mut)' }}>Real Swelling:</span>{' '}
                  <strong style={{ color: 'var(--org)' }}>+{liveDeg.swellingPct.toFixed(2)}%</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--mut)' }}>Wall Stress:</span>{' '}
                  <strong style={{ color: '#fff' }}>{(liveDeg.swellingPct * 42).toFixed(0)} MPa</strong>
                </div>
              </>
            )}
            {selectedLayer === 'cathode' && (
              <>
                <div>
                  <span style={{ color: 'var(--mut)' }}>Impedance Δ:</span>{' '}
                  <strong style={{ color: 'var(--cy)' }}>+{liveDeg.r0IncreasePct.toFixed(1)}%</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--mut)' }}>Phase Drift:</span>{' '}
                  <strong style={{ color: '#fff' }}>Rock-salt layer</strong>
                </div>
              </>
            )}
            {selectedLayer === 'separator' && (
              <>
                <div>
                  <span style={{ color: 'var(--mut)' }}>Porosity:</span>{' '}
                  <strong style={{ color: '#fff' }}>{(40 - liveDeg.totalLoss * 0.35).toFixed(1)}%</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--mut)' }}>Tortuosity:</span>{' '}
                  <strong style={{ color: 'var(--cy)' }}>{(2.2 + liveDeg.totalLoss * 0.04).toFixed(2)}</strong>
                </div>
              </>
            )}
            {selectedLayer === 'mandrel' && (
              <>
                <div>
                  <span style={{ color: 'var(--mut)' }}>Core Temp:</span>{' '}
                  <strong style={{ color: 'var(--org)' }}>
                    {(operatingTemp + liveDeg.deltaTCelsius).toFixed(1)} °C
                  </strong>
                </div>
                <div>
                  <span style={{ color: 'var(--mut)' }}>Joule Heat:</span>{' '}
                  <strong style={{ color: '#fff' }}>
                    +{(liveDeg.deltaTCelsius).toFixed(1)} °C
                  </strong>
                </div>
              </>
            )}
          </div>

          <div style={{ fontSize: 11, color: 'var(--txt)', lineHeight: 1.4 }}>
            {activeMeta.degradationMechanism}
          </div>
        </div>
      )}
    </SimulationContainer>
  );
}
