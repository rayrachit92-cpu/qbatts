import React, { useRef, useMemo, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';
import { SimulationContainer } from './common';

export interface Materials3DProps {
  graphiteVolPct: number;
  pcmVolPct: number;
  thicknessMm: number;
  effectiveK: number;
  massG: number;
  latentKj: number;
}

// -------------------------------------------------------------
// Animated Heat Flux Energy Transport Particles
// -------------------------------------------------------------
function HeatFluxParticles({
  effectiveK,
  playing,
  thicknessMm,
}: {
  effectiveK: number;
  playing: boolean;
  thicknessMm: number;
}) {
  const count = 40;
  const meshRefs = useRef<(THREE.Mesh | null)[]>([]);

  // Particles travel vertically from bottom (hot battery face, -Y) to top (cold plate face, +Y)
  const particles = useMemo(() => {
    return Array.from({ length: count }, () => ({
      x: -1.8 + Math.random() * 3.6,
      z: -1.2 + Math.random() * 2.4,
      u: Math.random(), // 0 to 1
      speed: 0.6 + Math.random() * 0.8,
    }));
  }, [count]);

  useFrame((_, delta) => {
    if (!playing) return;
    const fluxVelocity = Math.max(0.4, effectiveK * 0.48);
    const halfH = (thicknessMm / 2) * 0.4;

    meshRefs.current.forEach((m, idx) => {
      if (!m) return;
      const pt = particles[idx];
      pt.u = (pt.u + delta * fluxVelocity * pt.speed) % 1.0;

      // Bottom (-halfH) to top (+halfH)
      const y = -halfH + pt.u * (2 * halfH);
      m.position.set(pt.x, y, pt.z);

      // Color shifts from hot red/orange at entry to cooled cyan/green at exit
      const col = pt.u < 0.5
        ? new THREE.Color().setRGB(1.0, 0.4 + 0.6 * pt.u * 2, 0.1)
        : new THREE.Color().setRGB(1.0 - 0.7 * (pt.u - 0.5) * 2, 0.95, 0.4 + 0.6 * (pt.u - 0.5) * 2);

      (m.material as THREE.MeshBasicMaterial).color = col;
    });
  });

  return (
    <group>
      {particles.map((_, idx) => (
        <mesh
          key={idx}
          ref={el => {
            meshRefs.current[idx] = el;
          }}
          position={[0, 0, 0]}
        >
          <sphereGeometry args={[0.05, 8, 8]} />
          <meshBasicMaterial color="#ffaa00" />
        </mesh>
      ))}
    </group>
  );
}

// -------------------------------------------------------------
// Main Materials3D Component
// -------------------------------------------------------------
export function Materials3D({
  graphiteVolPct,
  pcmVolPct,
  thicknessMm,
  effectiveK,
  massG,
  latentKj,
}: Materials3DProps) {
  const [playing, setPlaying] = useState(true);
  const [exploded, setExploded] = useState(false);
  const [selectedComponent, setSelectedComponent] = useState<string | null>('graphite');
  const controlsRef = useRef<any>(null);

  const resetCamera = () => {
    if (controlsRef.current) {
      controlsRef.current.reset();
    }
    setExploded(false);
    setSelectedComponent('graphite');
  };

  // Slab height in 3D scene scales directly with physical interlayer thickness (1 to 6 mm)
  const slabHeight = thicknessMm * 0.42;
  const expY = exploded ? 0.9 : 0;

  // Number of graphite platelets scales with graphite vol% (0% to 40%)
  const graphiteCount = Math.round((graphiteVolPct / 40) * 85);
  const graphiteFlakes = useMemo(() => {
    return Array.from({ length: 95 }, () => ({
      x: -1.7 + Math.random() * 3.4,
      y: (Math.random() - 0.5) * 2.2,
      z: -1.1 + Math.random() * 2.2,
      rotX: (Math.random() - 0.5) * 0.6,
      rotY: Math.random() * Math.PI,
      rotZ: (Math.random() - 0.5) * 0.6,
      scaleX: 0.25 + Math.random() * 0.35,
      scaleZ: 0.15 + Math.random() * 0.25,
    }));
  }, []);

  // Number of PCM micro-capsules scales with PCM vol% (0% to 60%)
  const pcmCount = Math.round((pcmVolPct / 60) * 60);
  const pcmSpheres = useMemo(() => {
    return Array.from({ length: 70 }, () => ({
      x: -1.7 + Math.random() * 3.4,
      y: (Math.random() - 0.5) * 2.2,
      z: -1.1 + Math.random() * 2.2,
      radius: 0.08 + Math.random() * 0.08,
    }));
  }, []);

  const isPercolating = graphiteVolPct >= 8; // Percolation threshold ~8 vol%
  const statusMsg = isPercolating
    ? `⚡ PERCOLATING GRAPHITE NETWORK (k = ${effectiveK.toFixed(2)} W/mK): Continuous Heat Pathways Active`
    : `⚠️ SUB-PERCOLATION (k = ${effectiveK.toFixed(2)} W/mK): Polymer Thermal Barrier Dominated`;

  return (
    <SimulationContainer
      title="3D COMPOSITE INTERLAYER MICROSTRUCTURE & THERMAL TRANSPORT"
      subtitle="Visualizing graphite percolation pathways, PCM micro-capsules, interlayer thickness, and heat flux vectors"
      badge="MICROSTRUCTURE 3D"
      playing={playing}
      onTogglePlay={() => setPlaying(p => !p)}
      onResetCamera={resetCamera}
      statusText={statusMsg}
      legend={[
        { label: 'Graphite Platelets', color: '#151b22' },
        { label: 'PCM Capsules (200 J/g)', color: '#35d6ff' },
        { label: 'Polymer Matrix', color: '#223245' },
        { label: 'Thermal Flux Vectors', color: '#ffaa00' },
      ]}
      fallbackContent={
        <div style={{ padding: 16 }}>
          <div>Graphite: {graphiteVolPct}% | PCM: {pcmVolPct}% | Thickness: {thicknessMm} mm</div>
          <div>Effective Conductivity: {effectiveK.toFixed(2)} W/mK | Mass: {massG.toFixed(1)} g | Latent: {latentKj.toFixed(2)} kJ</div>
        </div>
      }
      height={520}
    >
      {/* ----------------- Top 3D Control Bar & Exploded Toggle ----------------- */}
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
        {/* Exploded View Toggle */}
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
            onClick={() => setExploded(e => !e)}
            style={{
              background: exploded ? 'var(--cy)' : 'transparent',
              color: exploded ? '#000' : 'var(--txt)',
              border: 'none',
              padding: '3px 8px',
              borderRadius: 4,
              fontSize: 10,
              fontFamily: 'var(--mono)',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {exploded ? 'EXPLODED LAYERS: ON' : 'EXPLODED LAYERS: OFF'}
          </button>
        </div>

        {/* Percolation Status Badge */}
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
            PERCOLATION:
          </span>
          <strong
            style={{
              fontSize: 10,
              fontFamily: 'var(--mono)',
              color: isPercolating ? '#3ddc97' : 'var(--org)',
            }}
          >
            {isPercolating ? 'CONTINUOUS NETWORK (φ ≥ 8%)' : 'ISOLATED (φ < 8%)'}
          </strong>
        </div>
      </div>

      {/* ----------------- 3D WebGL Canvas ----------------- */}
      <Canvas camera={{ position: [3.8, 3.4, 4.8], fov: 42 }}>
        <color attach="background" args={['#05080e']} />
        <ambientLight intensity={0.7} />
        <directionalLight position={[6, 8, 6]} intensity={1.3} />
        <pointLight position={[-4, 2, -4]} intensity={0.6} color="#35d6ff" />

        <gridHelper args={[12, 12, '#1c2a3d', '#0d1520']} position={[0, -1.8, 0]} />

        {/* ===================== HOT CELL INTERFACE (Bottom Plate) ===================== */}
        <group position={[0, -slabHeight / 2 - 0.1 - expY, 0]}>
          <mesh onClick={() => setSelectedComponent('hotface')}>
            <boxGeometry args={[4.0, 0.15, 2.8]} />
            <meshStandardMaterial
              color="#ff5468"
              emissive="#ff3322"
              emissiveIntensity={selectedComponent === 'hotface' ? 0.5 : 0.25}
              metalness={0.7}
              roughness={0.3}
            />
          </mesh>
        </group>

        {/* ===================== SEMI-TRANSPARENT POLYMER MATRIX SLAB ===================== */}
        <mesh
          position={[0, 0, 0]}
          onClick={() => setSelectedComponent('polymer')}
        >
          <boxGeometry args={[3.8, slabHeight, 2.6]} />
          <meshStandardMaterial
            color="#223245"
            transparent
            opacity={0.35}
            roughness={0.4}
            metalness={0.1}
            emissive={selectedComponent === 'polymer' ? '#35d6ff' : '#000000'}
            emissiveIntensity={selectedComponent === 'polymer' ? 0.2 : 0}
          />
        </mesh>

        {/* ===================== GRAPHITE FILLER PARTICLES (Platelets) ===================== */}
        <group>
          {graphiteFlakes.slice(0, graphiteCount).map((f, i) => {
            const clampedY = Math.max(
              -slabHeight / 2 + 0.08,
              Math.min(slabHeight / 2 - 0.08, f.y * (slabHeight / 2.2))
            );
            return (
              <mesh
                key={i}
                position={[f.x, clampedY, f.z]}
                rotation={[f.rotX, f.rotY, f.rotZ]}
                scale={[f.scaleX, 0.02, f.scaleZ]}
                onClick={() => setSelectedComponent('graphite')}
              >
                <boxGeometry args={[1, 1, 1]} />
                <meshStandardMaterial
                  color="#151b22"
                  metalness={0.9}
                  roughness={0.2}
                  emissive={isPercolating ? '#ffb43a' : '#000000'}
                  emissiveIntensity={isPercolating ? 0.35 : 0}
                />
              </mesh>
            );
          })}
        </group>

        {/* ===================== PCM (PHASE CHANGE MATERIAL) CAPSULES ===================== */}
        <group>
          {pcmSpheres.slice(0, pcmCount).map((p, i) => {
            const clampedY = Math.max(
              -slabHeight / 2 + p.radius,
              Math.min(slabHeight / 2 - p.radius, p.y * (slabHeight / 2.2))
            );
            return (
              <mesh
                key={i}
                position={[p.x, clampedY, p.z]}
                onClick={() => setSelectedComponent('pcm')}
              >
                <sphereGeometry args={[p.radius, 12, 12]} />
                <meshStandardMaterial
                  color="#35d6ff"
                  transparent
                  opacity={0.7}
                  roughness={0.2}
                  metalness={0.3}
                  emissive={selectedComponent === 'pcm' ? '#35d6ff' : '#000000'}
                  emissiveIntensity={selectedComponent === 'pcm' ? 0.4 : 0}
                />
              </mesh>
            );
          })}
        </group>

        {/* ===================== COLD PLATE INTERFACE (Top Plate) ===================== */}
        <group position={[0, slabHeight / 2 + 0.1 + expY, 0]}>
          <mesh onClick={() => setSelectedComponent('coldface')}>
            <boxGeometry args={[4.0, 0.15, 2.8]} />
            <meshStandardMaterial
              color="#35d6ff"
              emissive="#1a88bb"
              emissiveIntensity={selectedComponent === 'coldface' ? 0.5 : 0.25}
              metalness={0.8}
              roughness={0.25}
            />
          </mesh>
        </group>

        {/* ===================== ANIMATED HEAT FLUX TRANSPORT PARTICLES ===================== */}
        <HeatFluxParticles
          effectiveK={effectiveK}
          playing={playing}
          thicknessMm={thicknessMm}
        />

        <OrbitControls
          ref={controlsRef}
          enableDamping
          autoRotate={playing}
          autoRotateSpeed={0.4}
          minDistance={3.0}
          maxDistance={14}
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
              MATERIAL COMPONENT
            </span>
            <span style={{ fontSize: 12, fontFamily: 'var(--mono)', fontWeight: 700, color: '#fff' }}>
              {selectedComponent === 'graphite'
                ? 'Exfoliated Graphite Platelets'
                : selectedComponent === 'pcm'
                ? 'Paraffin PCM Micro-Capsules'
                : selectedComponent === 'polymer'
                ? 'Silicone Elastomer Matrix'
                : selectedComponent === 'hotface'
                ? 'Battery Cell Heat Source'
                : 'Liquid Cold Plate Sink'}
            </span>
          </div>
        </div>

        <div style={{ fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--cy)', marginBottom: 6 }}>
          {selectedComponent === 'graphite'
            ? `${graphiteVolPct} vol% Loading (Percolation Conduction)`
            : selectedComponent === 'pcm'
            ? `${pcmVolPct} vol% Loading (200 J/g Latent Heat Storage)`
            : `Slab Thickness: ${thicknessMm.toFixed(1)} mm`}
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
            <span style={{ color: 'var(--mut)' }}>Conductivity:</span>{' '}
            <strong style={{ color: isPercolating ? '#3ddc97' : 'var(--org)' }}>
              {effectiveK.toFixed(2)} W/mK
            </strong>
          </div>
          <div>
            <span style={{ color: 'var(--mut)' }}>PCM Latent Buffer:</span>{' '}
            <strong style={{ color: '#35d6ff' }}>{latentKj.toFixed(2)} kJ</strong>
          </div>
          <div>
            <span style={{ color: 'var(--mut)' }}>Mass per Cell:</span>{' '}
            <strong style={{ color: '#fff' }}>{massG.toFixed(0)} g</strong>
          </div>
          <div>
            <span style={{ color: 'var(--mut)' }}>Thickness:</span>{' '}
            <strong style={{ color: '#fff' }}>{thicknessMm.toFixed(1)} mm</strong>
          </div>
        </div>
      </div>
    </SimulationContainer>
  );
}
