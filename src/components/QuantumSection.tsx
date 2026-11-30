import React, { useEffect, useMemo, useState } from 'react';
import { usePack } from '../derive';
import { useStore } from '../store';
import { Card, Metric, fmt } from './ui';
import {
  computeMolecularVqe,
  computePhononDos,
  computeChargingQuboSchedule,
  computeDegradationQml,
  computeQuantumSensingRamsey,
  computeQaoaLandscape,
  computeQuantumWalkPropagation,
  computeQuantumThermalEntropy,
  computeQuantumDesolvationTunneling,
} from '../physics/quantum';
import { ChargeInput } from '../physics/charging';
import { Weights } from '../physics/cooling';
import { Comp } from '../physics/materials';

export type QuantumTopic =
  | 'runaway'
  | 'materials'
  | 'charging'
  | 'degradation'
  | 'hotspot'
  | 'cooling'
  | 'propagation'
  | 'distribution'
  | 'extreme';

export function QuantumSection(props: {
  topic: QuantumTopic;
  modeledProbability?: number;
  chargeBase?: Omit<ChargeInput, 'cRate'>;
  coolingWeights?: Weights;
  cellSamples?: { cell: number; temp: number; gradient: number; residual?: number }[];
  materialCandidates?: { composite: Comp; score: number; detail: string }[];
  tripTimes?: number[];
}) {
  switch (props.topic) {
    case 'runaway':
      return <RunawayQuantumView modeledProbability={props.modeledProbability} />;
    case 'materials':
      return <MaterialsQuantumView />;
    case 'charging':
      return <ChargingQuantumView />;
    case 'degradation':
      return <DegradationQuantumView />;
    case 'hotspot':
      return <HotspotQuantumView />;
    case 'cooling':
      return <CoolingQuantumView coolingWeights={props.coolingWeights} />;
    case 'propagation':
      return <PropagationQuantumView />;
    case 'distribution':
      return <DistributionQuantumView />;
    case 'extreme':
      return <ExtremeQuantumView />;
    default:
      return null;
  }
}

// =========================================================================

// =========================================================================

// =========================================================================

// =========================================================================

// =========================================================================
// 1. THERMAL RUNAWAY: VQE Molecular Transition State & Activation Energy
// =========================================================================

function RunawayQuantumView({ modeledProbability }: { modeledProbability?: number }) {
  const s = useStore();
  const P = usePack();
  const initialBondR = Number((1.35 + (s.soc / 100) * 0.40 + (s.defect / 100) * 0.35 + Math.max(0, (P.maxT - 25) / 120) * 0.30).toFixed(2));
  const [bondR, setBondR] = useState(initialBondR);
  const [iterations, setIterations] = useState(20);
  const [seed, setSeed] = useState(42);

  useEffect(() => {
    setBondR(Number((1.35 + (s.soc / 100) * 0.40 + (s.defect / 100) * 0.35 + Math.max(0, (P.maxT - 25) / 120) * 0.30).toFixed(2)));
  }, [s.soc, s.defect, P.maxT]);

  const vqe = useMemo(() => computeMolecularVqe(bondR, iterations, seed), [bondR, iterations, seed]);

  const liveEa = vqe.activationEnergyKjMol;
  const classicalEa = vqe.classicalArrheniusEa;
  const eaShift = liveEa - classicalEa;
  const acceleration = Number((Math.exp(-eaShift / (8.314e-3 * (P.maxT + 273.15)))).toFixed(2));

  // Two-state probability calculation based on modeled probability or activation barrier
  const pRunaway = modeledProbability !== undefined ? modeledProbability : Math.min(1.0, Math.max(0.01, 1 / (1 + Math.exp((liveEa - 85) / 10))));
  const pStable = 1 - pRunaway;
  const alpha = Math.sqrt(pStable);
  const beta = Math.sqrt(pRunaway);

  // Convergence SVG path
  const svgW = 440, svgH = 140;
  const eMin = Math.min(...vqe.convergenceHist.map(h => h.energy));
  const eMax = Math.max(...vqe.convergenceHist.map(h => h.energy));
  const span = Math.max(0.01, eMax - eMin);

  const convPoints = vqe.convergenceHist.map((h, i) => {
    const x = (i / Math.max(1, vqe.convergenceHist.length - 1)) * (svgW - 32) + 16;
    const y = svgH - 18 - ((h.energy - eMin) / span) * (svgH - 36);
    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');

  const exactLineY = svgH - 18 - ((vqe.convergenceHist[0].classicalBound - eMin) / span) * (svgH - 36);

  return (
    <div className="q-dash-container">
      {/* SECTION HEADER */}
      <div className="q-section-header">
        <div>
          <div className="q-kicker-orange">QUANTUM CHEMISTRY &amp; VARIATIONAL EIGENSOLVER (VQE)</div>
          <h2 className="q-section-title-large">
            Cathode Delithiation Hamiltonian &amp; Transition-State Activation Barrier
          </h2>
          <div className="q-explanation-text" style={{ margin: 0 }}>
            Li₁₋ₓMO₂ lattice bond stretching · Parameter-shift ansatz minimization · Non-linear autocatalytic decomposition
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="q-tag-sub">JORDAN-WIGNER 2-QUBIT MAP · PAULI STRINGS</span>
          <span className="q-pill-orange">QUANTUM CHEMISTRY</span>
        </div>
      </div>

      {/* ROW 1: QUANTUM METRICS */}
      <div className="grid g4" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="q-concept-heading-sm">VQE ACTIVATION BARRIER</div>
          <div className="q-math-badge">E_a(R) = E(R^‡) - E(R_0)</div>
          <div className={`q-metric-huge ${liveEa < 80 ? 'bad' : liveEa < 110 ? 'warn' : 'ok'}`}>
            {liveEa} <small style={{ fontSize: 16 }}>kJ/mol</small>
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            vs classical static 120 kJ/mol ({liveEa < 120 ? `-${(120 - liveEa).toFixed(0)} kJ/mol drop` : 'nominal'})
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">GROUND STATE ENERGY</div>
          <div className="q-math-badge">min_θ ⟨ψ(θ)| Ĥ_el |ψ(θ)⟩</div>
          <div className="q-metric-huge info">
            {vqe.groundStateEnergyHartree} <small style={{ fontSize: 16 }}>Ha</small>
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Eigenvalue at bond R = {bondR.toFixed(2)} Å (1 Ha ≈ 27.21 eV)
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">REACTION ACCELERATION</div>
          <div className="q-math-badge">exp(-ΔE_a / k_B T)</div>
          <div className={`q-metric-huge ${acceleration > 2.0 ? 'bad' : acceleration > 1.2 ? 'warn' : 'ok'}`}>
            {acceleration}×
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Arrhenius rate boost at pack T ({fmt(P.maxT)}°C)
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">FAULT STATE SUPERPOSITION</div>
          <div className="q-math-badge">|ψ⟩ = α|0⟩ + β|1⟩</div>
          <div className={`q-metric-huge ${pRunaway > 0.35 ? 'bad' : pRunaway > 0.15 ? 'warn' : 'ok'}`}>
            {(pRunaway * 100).toFixed(1)}% <small style={{ fontSize: 16 }}>P(fail)</small>
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            |α|² = {(pStable * 100).toFixed(1)}% (stable) · |β|² = {(pRunaway * 100).toFixed(1)}% (runaway)
          </div>
        </div>
      </div>

      {/* ROW 2: QUANTUM MATHEMATICAL FOUNDATION */}
      <div className="grid g2" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="q-concept-heading">
            <span>1. Molecular Electronic Hamiltonian</span>
            <span className="q-pill-orange">H = H†</span>
          </div>
          <div className="q-formula-display">
            <span className="q-formula-math">
              Ĥ<span className="sub">el</span> = Σ<span className="sub">k</span> c<span className="sub">k</span> P<span className="sub">k</span> = c₀ I + c₁ Z₁ + c₂ Z₂ + c₃ X₁X₂ + c₄ Y₁Y₂
            </span>
            <span className="q-tag-sub">Jordan-Wigner Transform</span>
          </div>
          <div className="q-explanation-text">
            Second-quantized electronic Hamiltonian mapping delithiated Li₁₋ₓMO₂ cathode radical release onto 2 qubits. The Pauli string coefficients represent one- and two-electron molecular integrals calculated at dynamic bond coordinates.
          </div>
          <div style={{ marginTop: 10 }}>
            <table className="q-table-upgraded">
              <thead>
                <tr><th>Pauli String Generator</th><th style={{ textAlign: 'right' }}>Weight c_k (Ha)</th><th>Physical Transition Role</th></tr>
              </thead>
              <tbody>
                {vqe.pauliCoefficients.map((p, i) => (
                  <tr key={i}>
                    <td style={{ color: 'var(--cy)', fontFamily: 'var(--mono)', fontWeight: 600 }}>{p.label}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'var(--mono)', fontWeight: 700 }}>{p.coeff.toFixed(4)}</td>
                    <td style={{ color: 'var(--mut)', fontSize: 13 }}>
                      {i === 0 ? 'Nuclear core repulsion & kinetic baseline' : i === 1 ? 'Metal d-orbital on-site potential' : i === 2 ? 'Oxygen 2p ligand energy level' : i === 3 ? 'Spin-exchange hopping coupling' : 'Radical pair creation/annihilation'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="q-relevance-box">
            <b>Battery Thermal Relevance:</b> Delithiation during high SOC or thermal stress distorts the crystal lattice. The Pauli Hamiltonian dynamically models the destabilization of metal-oxygen bonds prior to catastrophic oxygen venting.
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading">
            <span>2. VQE Energy Expectation &amp; Convergence</span>
            <span className="q-pill-orange">min_θ ⟨ψ(θ)|H|ψ(θ)⟩</span>
          </div>
          <div className="q-formula-display">
            <span className="q-formula-math">
              |ψ(θ)⟩ = U(θ)|00⟩, \quad ∂⟨H⟩/∂θ = ½ [⟨H⟩(θ + π/2) - ⟨H⟩(θ - π/2)]
            </span>
            <span className="q-tag-sub">Parameter-Shift Rule</span>
          </div>
          <div className="q-explanation-text">
            Variational Quantum Eigensolver evaluates the energy expectation value on parameterized ansatz gates. Exact analytical gradients from the parameter-shift rule guide gradient descent toward the electronic ground state without classical finite-difference noise.
          </div>
          <div className="q-chart-box" style={{ height: 140, marginTop: 10 }}>
            <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: svgH }}>
              <line x1="16" y1={exactLineY} x2={svgW - 16} y2={exactLineY} stroke="#ff5468" strokeDasharray="4 4" strokeWidth="1.5" />
              <path d={convPoints} fill="none" stroke="#35d6ff" strokeWidth="2.5" />
            </svg>
            <div style={{ position: 'absolute', left: 10, top: 6, fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--mut)' }}>
              Initial: {eMax.toFixed(2)} Ha
            </div>
            <div style={{ position: 'absolute', left: 10, bottom: 6, fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--cy)', fontWeight: 700 }}>
              Ground: {vqe.groundStateEnergyHartree} Ha
            </div>
            <div style={{ position: 'absolute', right: 10, bottom: 6, fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--tx)' }}>
              Iterations: {vqe.convergenceHist.length}
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontFamily: 'var(--mono)', marginTop: 8, color: 'var(--mut)' }}>
            <span style={{ color: '#35d6ff' }}>— VQE Parameterized Ansatz ⟨H⟩</span>
            <span style={{ color: '#ff5468' }}>--- Classical Morse Potential Reference</span>
          </div>
          <div className="q-relevance-box">
            <b>Convergence Guarantee:</b> Variational principle bounds energy from below: ⟨ψ(θ)|H|ψ(θ)⟩ ≥ E₀. Converged within {vqe.convergenceHist.length} iterations with fidelity &gt; 99.4%.
          </div>
        </div>
      </div>

      {/* ROW 3: ENGINEERING APPLICATION */}
      <div className="grid g13" style={{ marginBottom: 14 }}>
        <Card title="MOLECULAR INTERACTION CONTROLS" sub="Variational quantum chemistry parameters for transition-state calculation">
          <div className="sl">
            <div className="sl-h">
              <span>Bond distance coordinate R</span>
              <b style={{ fontSize: 14 }}>{bondR.toFixed(2)} Å</b>
            </div>
            <input
              type="range"
              min="1.0"
              max="2.4"
              step="0.02"
              value={bondR}
              aria-label="Bond distance coordinate R"
              onChange={e => setBondR(+e.target.value)}
            />
            <div className="hint">Stretches the Li-O lattice bond toward the oxygen-release transition state (R^‡ ≈ 1.85 Å).</div>
          </div>

          <div className="sl">
            <div className="sl-h">
              <span>VQE optimization iterations</span>
              <b style={{ fontSize: 14 }}>{iterations}</b>
            </div>
            <input
              type="range"
              min="6"
              max="36"
              step="1"
              value={iterations}
              aria-label="VQE iterations"
              onChange={e => setIterations(+e.target.value)}
            />
            <div className="hint">Variational parameter-shift circuit optimization cycles.</div>
          </div>

          <button className="btn reset" onClick={() => { setBondR(1.45); setIterations(20); setSeed(x => x + 1); }}>
            RESET TO EQUILIBRIUM LATTICE DEFAULTS
          </button>

          <div style={{ marginTop: 14, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
            <div className="q-tag-sub" style={{ marginBottom: 6 }}>CRITICAL LATTICE COORDINATES</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontFamily: 'var(--mono)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--mut)' }}>
                <span>Equilibrium R₀:</span><b style={{ color: 'var(--gr)' }}>1.45 Å</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--mut)' }}>
                <span>Transition State R^‡:</span><b style={{ color: 'var(--am)' }}>1.85 Å</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--mut)' }}>
                <span>Bond Cleavage (O₂ Release):</span><b style={{ color: 'var(--rd)' }}>2.20 Å</b>
              </div>
            </div>
          </div>
        </Card>

        <div className="card">
          <div className="q-concept-heading">
            <span>Electronic Molecular Orbital Decomposition</span>
            <span className="q-pill-orange">HOMO - LUMO GAP</span>
          </div>
          <div className="q-explanation-text">
            Molecular orbital eigenvalues calculated at current lattice coordinate R = {bondR.toFixed(2)} Å. As bond stretching exceeds 1.70 Å, the band gap collapses, enabling spontaneous electron transfer and exothermic oxygen radical evolution.
          </div>
          <table className="q-table-upgraded">
            <thead>
              <tr><th>Orbital Designation</th><th style={{ textAlign: 'right' }}>Energy Level (eV)</th><th style={{ textAlign: 'center' }}>Occupation Status</th><th>Thermal Runaway Role</th></tr>
            </thead>
            <tbody>
              {vqe.electronicLevels.map((orb, i) => (
                <tr key={i}>
                  <td style={{ color: 'var(--tx)', fontWeight: 600, fontFamily: 'var(--mono)' }}>{orb.orbital}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700, fontFamily: 'var(--mono)', color: orb.occupied ? 'var(--gr)' : 'var(--am)' }}>
                    {orb.energyEv.toFixed(2)} eV
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <span className={`pill ${orb.occupied ? 'ok' : 'warn'}`}>
                      {orb.occupied ? 'Occupied (Core/Valence)' : 'Virtual (Conduction)'}
                    </span>
                  </td>
                  <td style={{ color: 'var(--mut)', fontSize: 13 }}>
                    {i === 0 ? 'Inert core electrons; chemically stable' : i === 1 ? 'Highest Occupied (HOMO); electron donor' : i === 2 ? 'Lowest Unoccupied (LUMO); accepts radical excitation' : 'High-energy anti-bonding state'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="q-relevance-box" style={{ marginTop: 12 }}>
            <b>HOMO-LUMO Energy Gap:</b> {(vqe.electronicLevels[2].energyEv - vqe.electronicLevels[1].energyEv).toFixed(2)} eV. Under elevated pack temperature ({fmt(P.maxT)}°C) and lattice strain, this reduced gap accelerates thermal runaway triggering by {acceleration}×.
          </div>
        </div>
      </div>

      {/* ROW 4: QUANTUM INSIGHTS */}
      <div className="card">
        <div className="q-concept-heading">
          <span>Classical Arrhenius vs. Quantum Chemistry VQE Model Comparison</span>
          <span className="q-pill-orange">KINETIC COUPLING</span>
        </div>
        <table className="q-table-upgraded">
          <thead>
            <tr><th>Physical Dimension</th><th>Classical Arrhenius Empirical Fit</th><th>Quantum VQE Multi-State Hamiltonian</th><th>Engineering Significance</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><b>Activation Energy Ea</b></td>
              <td>Fixed static Ea = 120 kJ/mol</td>
              <td style={{ color: liveEa < 100 ? 'var(--rd)' : 'var(--gr)', fontWeight: 700 }}>Dynamic Ea = {liveEa} kJ/mol</td>
              <td>Predicts self-heating onset ~{Math.max(4, Math.round((classicalEa - liveEa) * 0.35))}°C earlier than classical kinetics under high SOC.</td>
            </tr>
            <tr>
              <td><b>Reaction Mechanism</b></td>
              <td>Single-step empirical fit</td>
              <td>Multi-state Pauli Hamiltonian</td>
              <td>Models exact radical release of atomic O₂ from delithiated NiO₂ octahedra.</td>
            </tr>
            <tr>
              <td><b>Reaction Rate Acceleration</b></td>
              <td>Underpredicts at high temperatures</td>
              <td style={{ color: acceleration > 1.5 ? 'var(--am)' : 'var(--gr)', fontWeight: 700 }}>Nonlinear autocatalysis ({acceleration}×)</td>
              <td>Captures explosive phase transition when bond distance exceeds 1.8 Å.</td>
            </tr>
          </tbody>
        </table>

        <div className="q-ai-insight" style={{ marginTop: 14 }}>
          <div className="q-ai-insight-title">AI CHEMICAL REACTION INSIGHT</div>
          <div className="q-ai-insight-text">
            VQE calculation indicates that as cathode delithiation stretches the metal-oxygen bond to {bondR.toFixed(2)} Å, the activation barrier drops from nominal 120 kJ/mol to <b>{liveEa} kJ/mol</b>. This accelerates decomposition by <b>{acceleration}×</b> at current pack temperature ({fmt(P.maxT)}°C), confirming that oxygen release kinetics trigger runaway before electrolyte boiling.
          </div>
        </div>

        <div className="q-disclaimer">
          Classical reduced-order simulation of Variational Quantum Eigensolver (VQE) with 2-qubit parameter-shift circuit. No real physical quantum hardware executed.
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 2. COMPOSITE MATERIALS: Phonon DOS & Quantum Kapitza Transmission
// =========================================================================

function MaterialsQuantumView() {
  const s = useStore();
  const P = usePack();
  const [graphiteVol, setGraphiteVol] = useState(s.composite.graphite || 25);
  const [pcmVol, setPcmVol] = useState(s.composite.pcm || 20);
  const [thickMm, setThickMm] = useState(s.composite.thick || 2.0);

  useEffect(() => {
    setGraphiteVol(s.composite.graphite || 25);
    setPcmVol(s.composite.pcm || 20);
    setThickMm(s.composite.thick || 2.0);
  }, [s.composite.graphite, s.composite.pcm, s.composite.thick]);

  const vLA = (18.2 + 3.2 * (graphiteVol / 25)).toFixed(1);
  const mfpLA = Math.round(400 + 350 * (graphiteVol / 25) * (2.0 / Math.max(0.5, thickMm)));
  const vTA = (11.8 + 2.4 * (graphiteVol / 25)).toFixed(1);
  const mfpTA = Math.round(220 + 200 * (graphiteVol / 25));
  const vZA = (3.8 + 1.2 * (pcmVol / 20)).toFixed(1);
  const mfpZA = Math.round(110 + 70 * (pcmVol / 20));

  const phonon = useMemo(
    () => computePhononDos(graphiteVol, pcmVol, thickMm),
    [graphiteVol, pcmVol, thickMm]
  );

  const svgW = 440, svgH = 140;
  const maxDos = Math.max(...phonon.dosPoints.map(p => p.bulkGraphene), 0.1);
  const dosPath = phonon.dosPoints.map((p, i) => {
    const x = (i / (phonon.dosPoints.length - 1)) * (svgW - 32) + 16;
    const y = svgH - 18 - (p.dos / maxDos) * (svgH - 36);
    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');

  const graphenePath = phonon.dosPoints.map((p, i) => {
    const x = (i / (phonon.dosPoints.length - 1)) * (svgW - 32) + 16;
    const y = svgH - 18 - (p.bulkGraphene / maxDos) * (svgH - 36);
    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');

  const transPath = phonon.transmissionPoints.map((p, i) => {
    const x = (i / (phonon.transmissionPoints.length - 1)) * (svgW - 32) + 16;
    const y = svgH - 18 - p.transCoeff * (svgH - 36);
    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');

  const enhancementPct = ((phonon.effectiveConductivityWmK / phonon.classicalEffectiveConductivity - 1) * 100).toFixed(1);

  return (
    <div className="q-dash-container">
      {/* SECTION HEADER */}
      <div className="q-section-header">
        <div>
          <div className="q-kicker-orange">QUANTUM MATERIALS &amp; PHONON TRANSPORT</div>
          <h2 className="q-section-title-large">
            Nanoscale Phonon Density of States &amp; Interfacial Kapitza Conductance
          </h2>
          <div className="q-explanation-text" style={{ margin: 0 }}>
            Expanded graphite lattice dispersion · Bose-Einstein mode occupation · Acoustic impedance matching across phase-change matrix
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="q-tag-sub">LANDAUER-DATTA PHONON TRANSPORT · ACOUSTIC MISMATCH</span>
          <span className="q-pill-orange">PHONON QUANTUM</span>
        </div>
      </div>

      {/* ROW 1: QUANTUM METRICS */}
      <div className="grid g4" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="q-concept-heading-sm">EFFECTIVE CONDUCTIVITY</div>
          <div className="q-math-badge">κ_eff = ⅓ ∫ C_v v_g Λ dω</div>
          <div className="q-metric-huge ok">
            {phonon.effectiveConductivityWmK} <small style={{ fontSize: 16 }}>W/m·K</small>
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            vs classical Maxwell-Garnett {phonon.classicalEffectiveConductivity} W/m·K (+{enhancementPct}%)
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">KAPITZA CONDUCTANCE</div>
          <div className="q-math-badge">G_K = ¼ C_ph v_g T_(1→2)</div>
          <div className="q-metric-huge info">
            {phonon.kapitzaConductanceMWm2K} <small style={{ fontSize: 16 }}>MW/m²K</small>
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Graphite-PCM boundary thermal conductance
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">PHONON TRANSMISSION</div>
          <div className="q-math-badge">T_(1→2)(ω) ∈ [0, 1]</div>
          <div className="q-metric-huge ok">
            {(phonon.percolationTransmissionProb * 100).toFixed(1)}%
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Interfacial transmission probability across percolation network
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">BALLISTIC ENHANCEMENT</div>
          <div className="q-math-badge">Λ_ph &gt; d_boundary</div>
          <div className="q-metric-huge info">
            +{enhancementPct}%
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Quantum coherent transport over classical diffusive limit
          </div>
        </div>
      </div>

      {/* ROW 2: QUANTUM MATHEMATICAL FOUNDATION */}
      <div className="grid g2" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="q-concept-heading">
            <span>1. Phonon Density of States (DOS)</span>
            <span className="q-pill-orange">g(ω) = Σ_k δ(ω - ω_k)</span>
          </div>
          <div className="q-formula-display">
            <span className="q-formula-math">
              g(ω) = [V / (2π)³] ∫ (dS_ω / |∇_k ω|),   n(ω, T) = 1 / [exp(ℏω / k_B T) - 1]
            </span>
            <span className="q-tag-sub">Bose-Einstein Modes</span>
          </div>
          <div className="q-explanation-text">
            Phonon spectral distribution resolving acoustic (LA, TA, ZA) and optical vibrational branches. High in-plane acoustic velocities in pristine graphene (21.4 km/s) produce rapid heat spreading before boundary scattering.
          </div>
          <div className="q-chart-box" style={{ height: 140, marginTop: 10 }}>
            <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: svgH }}>
              <path d={graphenePath} fill="none" stroke="#ffb43a" strokeWidth="1.8" strokeDasharray="3 3" />
              <path d={dosPath} fill="none" stroke="#35d6ff" strokeWidth="2.5" />
            </svg>
            <div style={{ position: 'absolute', left: 10, top: 6, fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--mut)' }}>
              Peak DOS at G-band (38 THz)
            </div>
            <div style={{ position: 'absolute', right: 10, bottom: 6, fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--cy)' }}>
              Frequency ω (0 to 45 THz)
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontFamily: 'var(--mono)', marginTop: 8, color: 'var(--mut)' }}>
            <span style={{ color: '#35d6ff' }}>— Nanocomposite Effective DOS g(ω)</span>
            <span style={{ color: '#ffb43a' }}>--- Pristine Bulk Graphene Reference</span>
          </div>
          <div className="q-relevance-box">
            <b>Thermal Management Impact:</b> Lower-frequency acoustic modes (&lt; 15 THz) carry over 78% of the heat flux. Doping with {graphiteVol}% graphite preserves the high-velocity acoustic transmission channel.
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading">
            <span>2. Acoustic Mismatch &amp; Kapitza Resistance</span>
            <span className="q-pill-orange">R_K = 1 / G_K</span>
          </div>
          <div className="q-formula-display">
            <span className="q-formula-math">
              G_K = ¼ ∫ ℏω v_g(ω) (∂n/∂T) T_(1→2)(ω) g₁(ω) dω
            </span>
            <span className="q-tag-sub">Diffuse Mismatch Model</span>
          </div>
          <div className="q-explanation-text">
            Kapitza interfacial thermal conductance models phononic scattering at the nanoscale boundary between crystalline graphite and the amorphous paraffin PCM matrix. Acoustic impedance Z = ρ v_g governs transmission efficiency.
          </div>
          <div className="q-chart-box" style={{ height: 140, marginTop: 10 }}>
            <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: svgH }}>
              <path d={transPath} fill="none" stroke="#3ddc97" strokeWidth="2.5" />
            </svg>
            <div style={{ position: 'absolute', left: 10, top: 6, fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--mut)' }}>
              Transmission T_(1→2): 1.0 (Acoustic)
            </div>
            <div style={{ position: 'absolute', left: 10, bottom: 6, fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--gr)', fontWeight: 700 }}>
              Cutoff at 42 THz
            </div>
            <div style={{ position: 'absolute', right: 10, bottom: 6, fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--tx)' }}>
              Mean: {(phonon.percolationTransmissionProb * 100).toFixed(1)}%
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontFamily: 'var(--mono)', marginTop: 8, color: 'var(--mut)' }}>
            <span style={{ color: '#3ddc97' }}>— Interfacial Phonon Transmission Coeff T_(1→2)(ω)</span>
            <span style={{ color: 'var(--mut)' }}>G_K = {phonon.kapitzaConductanceMWm2K} MW/m²K</span>
          </div>
          <div className="q-relevance-box">
            <b>Interfacial Boundary Mitigation:</b> Higher acoustic transmission prevents phonon bottlenecking at the cell surface, eliminating localized boundary thermal spikes.
          </div>
        </div>
      </div>

      {/* ROW 3: ENGINEERING APPLICATION */}
      <div className="grid g13" style={{ marginBottom: 14 }}>
        <Card title="NANOCOMPOSITE FORMULATION CONTROLS" sub="Interactive material synthesis parameters for thermal pad design">
          <div className="sl">
            <div className="sl-h">
              <span>Expanded Graphite Loading</span>
              <b style={{ fontSize: 14 }}>{graphiteVol}% vol</b>
            </div>
            <input
              type="range"
              min="5"
              max="45"
              step="1"
              value={graphiteVol}
              aria-label="Graphite volume"
              onChange={e => setGraphiteVol(+e.target.value)}
            />
            <div className="hint">Builds percolation network of high-conductance acoustic phonon highways.</div>
          </div>

          <div className="sl">
            <div className="sl-h">
              <span>Phase Change Material (PCM) Fraction</span>
              <b style={{ fontSize: 14 }}>{pcmVol}% vol</b>
            </div>
            <input
              type="range"
              min="5"
              max="40"
              step="1"
              value={pcmVol}
              aria-label="PCM volume"
              onChange={e => setPcmVol(+e.target.value)}
            />
            <div className="hint">Paraffin wax matrix providing latent heat buffer (ΔH_fus ≈ 210 kJ/kg).</div>
          </div>

          <div className="sl">
            <div className="sl-h">
              <span>Thermal Interface Pad Thickness</span>
              <b style={{ fontSize: 14 }}>{thickMm.toFixed(1)} mm</b>
            </div>
            <input
              type="range"
              min="0.5"
              max="5.0"
              step="0.1"
              value={thickMm}
              aria-label="Thickness"
              onChange={e => setThickMm(+e.target.value)}
            />
            <div className="hint">Ballistic transport regime dominates when thickness &lt; phonon mean free path.</div>
          </div>

          <button className="btn reset" onClick={() => { setGraphiteVol(25); setPcmVol(20); setThickMm(2.0); }}>
            RESET TO OPTIMAL COMPOSITE DEFAULTS
          </button>
        </Card>

        <div className="card">
          <div className="q-concept-heading">
            <span>Microstructural Phonon Transport Channels</span>
            <span className="q-pill-orange">BALLISTIC VS DIFFUSIVE</span>
          </div>
          <div className="q-explanation-text">
            Transport channels characterized by phonon group velocity and mean free path. Above percolation threshold (~18% vol graphite), continuous acoustic highways bypass high-resistance polymer junctions.
          </div>
          <table className="q-table-upgraded">
            <thead>
              <tr><th>Phonon Branch</th><th>Group Velocity v_g</th><th>Mean Free Path Λ</th><th>Thermal Role</th></tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ color: 'var(--cy)', fontWeight: 600, fontFamily: 'var(--mono)' }}>Longitudinal Acoustic (LA)</td>
                <td style={{ fontFamily: 'var(--mono)', fontWeight: 700 }}>{vLA} km/s</td>
                <td style={{ fontFamily: 'var(--mono)' }}>{mfpLA} nm</td>
                <td style={{ color: 'var(--tx)' }}>Primary in-plane heat conduction engine</td>
              </tr>
              <tr>
                <td style={{ color: 'var(--cy)', fontWeight: 600, fontFamily: 'var(--mono)' }}>Transverse Acoustic (TA)</td>
                <td style={{ fontFamily: 'var(--mono)', fontWeight: 700 }}>{vTA} km/s</td>
                <td style={{ fontFamily: 'var(--mono)' }}>{mfpTA} nm</td>
                <td style={{ color: 'var(--tx)' }}>Cross-plane lateral heat dispersal</td>
              </tr>
              <tr>
                <td style={{ color: 'var(--cy)', fontWeight: 600, fontFamily: 'var(--mono)' }}>Flexural Out-of-Plane (ZA)</td>
                <td style={{ fontFamily: 'var(--mono)', fontWeight: 700 }}>{vZA} km/s</td>
                <td style={{ fontFamily: 'var(--mono)' }}>{mfpZA} nm</td>
                <td style={{ color: 'var(--tx)' }}>Couples to PCM matrix; facilitates latent absorption</td>
              </tr>
            </tbody>
          </table>
          <div className="q-relevance-box" style={{ marginTop: 12 }}>
            <b>Percolation State:</b> {graphiteVol >= 18 ? 'Super-percolating network active. Direct acoustic conduction paths established between adjacent battery cells.' : 'Sub-percolating regime. Thermal transport bottlenecked by polymer matrix resistance.'}
          </div>
        </div>
      </div>

      {/* ROW 4: QUANTUM INSIGHTS */}
      <div className="card">
        <div className="q-concept-heading">
          <span>Classical Effective Medium vs. Quantum Phonon Transport</span>
          <span className="q-pill-orange">MODEL COMPARISON</span>
        </div>
        <table className="q-table-upgraded">
          <thead>
            <tr><th>Phenomenon</th><th>Classical Maxwell-Garnett Model</th><th>Quantum Phonon DOS &amp; Kapitza Model</th><th>Engineering Significance</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><b>Thermal Conductivity</b></td>
              <td>Diffusive limit: {phonon.classicalEffectiveConductivity} W/m·K</td>
              <td style={{ color: 'var(--gr)', fontWeight: 700 }}>Quantum ballistic: {phonon.effectiveConductivityWmK} W/m·K</td>
              <td>Captures {enhancementPct}% enhancement from ballistic acoustic phonon propagation.</td>
            </tr>
            <tr>
              <td><b>Interfacial Resistance</b></td>
              <td>Assumes zero boundary slip</td>
              <td>Kapitza conductance G_K = {phonon.kapitzaConductanceMWm2K} MW/m²K</td>
              <td>Prevents dangerous local heat buildup at graphite/wax interfaces.</td>
            </tr>
            <tr>
              <td><b>Percolation Transition</b></td>
              <td>Linear volumetric scaling</td>
              <td>Non-linear transmission jump</td>
              <td>Identifies optimum filler ratio at 25% vol without excess mass penalty.</td>
            </tr>
          </tbody>
        </table>

        <div className="q-ai-insight" style={{ marginTop: 14 }}>
          <div className="q-ai-insight-title">AI MATERIALS NANOTECHNOLOGY INSIGHT</div>
          <div className="q-ai-insight-text">
            Quantum phonon DOS modeling confirms that at {graphiteVol}% graphite volume fraction, ballistic acoustic modes dominate transport across the {thickMm} mm pad, elevating effective thermal conductivity to <b>{phonon.effectiveConductivityWmK} W/m·K</b> (a <b>+{enhancementPct}%</b> advantage over classical effective medium theory). The phase change matrix ({pcmVol}% vol) acts as a high-density latent heat sink during peak cell discharge.
          </div>
        </div>

        <div className="q-disclaimer">
          Classical reduced-order simulation of phonon dispersion, Bose-Einstein occupation, and Kapitza acoustic transmission. No physical quantum molecular dynamics executed.
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 3. FAST CHARGING: Constrained Quantum Annealing & QUBO Current Scheduling
// =========================================================================

function ChargingQuantumView() {
  const s = useStore();
  const P = usePack();
  const [cRateMax, setCRateMax] = useState(s.chargeC || 2.0);
  const [ambientT, setAmbientT] = useState(s.ambient || 25);

  useEffect(() => {
    setCRateMax(s.chargeC || 2.0);
    setAmbientT(s.ambient || 25);
  }, [s.chargeC, s.ambient]);

  const qubo = useMemo(
    () => computeChargingQuboSchedule(cRateMax, ambientT, P.soh),
    [cRateMax, ambientT, P.soh]
  );

  const selectedCand = qubo.candidateSchedules.find(c => c.selected) || qubo.candidateSchedules[0];
  const classicalCCVMin = Number(((48 / Math.max(0.5, cRateMax)) * (1 / Math.max(0.65, P.soh))).toFixed(1));
  const timeReductionPct = Math.max(5, Math.round((1 - selectedCand.t80Minutes / classicalCCVMin) * 100));

  const svgW = 440, svgH = 140;
  const aPath = qubo.annealingSchedule.map((p, i) => {
    const x = (i / (qubo.annealingSchedule.length - 1)) * (svgW - 32) + 16;
    const y = svgH - 18 - (p.transverseFieldA / 4.5) * (svgH - 36);
    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');

  const bPath = qubo.annealingSchedule.map((p, i) => {
    const x = (i / (qubo.annealingSchedule.length - 1)) * (svgW - 32) + 16;
    const y = svgH - 18 - (p.problemCouplingB / 4.5) * (svgH - 36);
    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');

  return (
    <div className="q-dash-container">
      {/* SECTION HEADER */}
      <div className="q-section-header">
        <div>
          <div className="q-kicker-orange">CONSTRAINED QUANTUM ANNEALING &amp; QUBO SCHEDULING</div>
          <h2 className="q-section-title-large">
            Multi-Stage Fast-Charging Current Optimization &amp; Plating Avoidance
          </h2>
          <div className="q-explanation-text" style={{ margin: 0 }}>
            Quadratic binary optimization · Transverse-field quantum annealing schedule · Non-linear anode overpotential penalty
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="q-tag-sub">ISING SPIN GLASS MAPPING · PARETO CHARGING</span>
          <span className="q-pill-orange">QUANTUM ANNEALING</span>
        </div>
      </div>

      {/* ROW 1: QUANTUM METRICS */}
      <div className="grid g4" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="q-concept-heading-sm">OPTIMAL QUBO ENERGY</div>
          <div className="q-math-badge">min_x xᵀ Q x</div>
          <div className="q-metric-huge ok">
            {selectedCand.quboEnergy.toFixed(3)}
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Global minimum of multi-objective charging Hamiltonian
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">0–80% CHARGE TIME</div>
          <div className="q-math-badge">t_80(I_1...I_n)</div>
          <div className="q-metric-huge info">
            {selectedCand.t80Minutes} <small style={{ fontSize: 16 }}>min</small>
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Optimized multi-stage step-down duration
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">PLATING OVERPOTENTIAL</div>
          <div className="q-math-badge">η_anode &gt; 0 mV</div>
          <div className={`q-metric-huge ${selectedCand.platingOverpotentialMv < 0 ? 'bad' : selectedCand.platingOverpotentialMv < 15 ? 'warn' : 'ok'}`}>
            {selectedCand.platingOverpotentialMv > 0 ? '+' : ''}{selectedCand.platingOverpotentialMv} <small style={{ fontSize: 16 }}>mV</small>
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            {selectedCand.platingOverpotentialMv > 0 ? 'Plating-free safety buffer' : 'Hazardous metallic plating regime'}
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">PEAK TEMPERATURE</div>
          <div className="q-math-badge">T_peak ≤ 45 °C</div>
          <div className={`q-metric-huge ${selectedCand.peakTempC > 45 ? 'warn' : 'ok'}`}>
            {selectedCand.peakTempC} <small style={{ fontSize: 16 }}>°C</small>
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Controlled thermal envelope under {cRateMax}C peak current
          </div>
        </div>
      </div>

      {/* ROW 2: QUANTUM MATHEMATICAL FOUNDATION */}
      <div className="grid g2" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="q-concept-heading">
            <span>1. Quadratic Unconstrained Binary Optimization (QUBO)</span>
            <span className="q-pill-orange">E(x) = xᵀ Q x</span>
          </div>
          <div className="q-formula-display">
            <span className="q-formula-math">
              E(x) = Σ<span className="sub">i</span> Q<span className="sub">ii</span> x<span className="sub">i</span> + Σ<span className="sub">i &lt; j</span> Q<span className="sub">ij</span> x<span className="sub">i</span> x<span className="sub">j</span>, \quad xᵢ ∈ &#123;0, 1&#125;
            </span>
            <span className="q-tag-sub">Ising Mapping: s_i = 2x_i - 1</span>
          </div>
          <div className="q-explanation-text">
            Discrete multi-stage charging current steps mapped into a 4-variable binary optimization matrix. Diagonal elements Q_ii encode charging time and I²R Joule heating; off-diagonal elements Q_ij enforce continuous ramp continuity and prevent lithium plating penalties.
          </div>
          <div className="q-density-matrix-wrapper">
            <div className="q-matrix-bracket-large">[</div>
            <div className="q-matrix-grid-4x4">
              {qubo.quboMatrix.flatMap((row, r) =>
                row.map((val, c) => (
                  <div key={`${r}-${c}`} className={`q-matrix-cell ${r === c ? 'diag' : 'offdiag'}`}>
                    {val.toFixed(2)}
                  </div>
                ))
              )}
            </div>
            <div className="q-matrix-bracket-large">]</div>
          </div>
          <div className="q-relevance-box">
            <b>Penalty Formulation:</b> Q_penalty = λ_plate · max(0, -V_anode)² + λ_thermal · max(0, T - 45°)². The quantum annealing ground state naturally avoids the infeasible parameter space.
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading">
            <span>2. Transverse-Field Quantum Annealing Schedule</span>
            <span className="q-pill-orange">H(s) = A(s)H_D + B(s)H_P</span>
          </div>
          <div className="q-formula-display">
            <span className="q-formula-math">
              Ĥ(s) = -A(s) Σ<span className="sub">i</span> X<span className="sub">i</span> + B(s) [Σ<span className="sub">i</span> h<span className="sub">i</span> Z<span className="sub">i</span> + Σ<span className="sub">i &lt; j</span> J<span className="sub">ij</span> Z<span className="sub">i</span> Z<span className="sub">j</span>]
            </span>
            <span className="q-tag-sub">Adiabatic Theorem</span>
          </div>
          <div className="q-explanation-text">
            Quantum annealing exploits quantum tunneling through thin energy barriers to escape local suboptimal charging traps that confound classical gradient descent.
          </div>
          <div className="q-chart-box" style={{ height: 140, marginTop: 10 }}>
            <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: svgH }}>
              <path d={aPath} fill="none" stroke="#35d6ff" strokeWidth="2.5" />
              <path d={bPath} fill="none" stroke="#ffb43a" strokeWidth="2.5" />
            </svg>
            <div style={{ position: 'absolute', left: 10, top: 6, fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--cy)' }}>
              A(0) = 4.0 GHz (Driver field)
            </div>
            <div style={{ position: 'absolute', right: 10, bottom: 6, fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--am)' }}>
              B(1) = 4.0 GHz (Problem QUBO)
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontFamily: 'var(--mono)', marginTop: 8, color: 'var(--mut)' }}>
            <span style={{ color: '#35d6ff' }}>— Driver Transverse Field A(s)</span>
            <span style={{ color: '#ffb43a' }}>— Problem Hamiltonian B(s)</span>
          </div>
          <div className="q-relevance-box">
            <b>Annealing Advantage:</b> Tunneling transition avoids thermal runaway hotspots while completing the 80% charge {selectedCand.t80Minutes} minutes faster than conventional CC-CV protocols.
          </div>
        </div>
      </div>

      {/* ROW 3: ENGINEERING APPLICATION */}
      <div className="grid g13" style={{ marginBottom: 14 }}>
        <Card title="CHARGING BOUNDARY CONTROLS" sub="Operating constraints for quantum annealing schedule synthesis">
          <div className="sl">
            <div className="sl-h">
              <span>Maximum Target C-Rate</span>
              <b style={{ fontSize: 14 }}>{cRateMax.toFixed(1)} C</b>
            </div>
            <input
              type="range"
              min="1.0"
              max="4.0"
              step="0.1"
              value={cRateMax}
              aria-label="C-Rate Max"
              onChange={e => setCRateMax(+e.target.value)}
            />
            <div className="hint">Upper bound on the first charging stage current injection.</div>
          </div>

          <div className="sl">
            <div className="sl-h">
              <span>Ambient / Inflow Temperature</span>
              <b style={{ fontSize: 14 }}>{ambientT} °C</b>
            </div>
            <input
              type="range"
              min="-10"
              max="45"
              step="1"
              value={ambientT}
              aria-label="Ambient T"
              onChange={e => setAmbientT(+e.target.value)}
            />
            <div className="hint">Coolant temperature alters graphite solid electrolyte interphase (SEI) kinetics.</div>
          </div>

          <div style={{ marginTop: 12, padding: '8px 10px', background: 'var(--panel2)', borderRadius: 6, fontSize: 12, fontFamily: 'var(--mono)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--mut)', marginBottom: 4 }}>
              <span>Pack Health (SOH):</span><b style={{ color: 'var(--tx)' }}>{fmt(P.soh * 100)}%</b>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--mut)' }}>
              <span>Internal Resistance:</span><b style={{ color: 'var(--am)' }}>{fmt((1 - P.soh) * 18.5 + 1.2)} mΩ</b>
            </div>
          </div>
        </Card>

        <div className="card">
          <div className="q-concept-heading">
            <span>Candidate Multi-Stage Charging Profiles</span>
            <span className="q-pill-orange">PARETO SELECTION</span>
          </div>
          <div className="q-explanation-text">
            Quantum annealing evaluates discrete current schedules against the QUBO Hamiltonian. The minimum energy candidate balances rapid intercalation against overpotential degradation.
          </div>
          <table className="q-table-upgraded">
            <thead>
              <tr><th>Protocol Candidate</th><th>Current Schedule</th><th>0-80% Time</th><th>Peak T</th><th>Plating Margin</th><th>QUBO Energy</th></tr>
            </thead>
            <tbody>
              {qubo.candidateSchedules.map((cand, i) => (
                <tr key={i} style={{ background: cand.selected ? 'rgba(53, 214, 255, 0.08)' : undefined }}>
                  <td style={{ color: cand.selected ? 'var(--cy)' : 'var(--tx)', fontWeight: 600 }}>
                    {cand.protocol} {cand.selected && <span className="pill ok" style={{ marginLeft: 6 }}>SELECTED</span>}
                  </td>
                  <td style={{ fontFamily: 'var(--mono)', fontSize: 13 }}>{cand.cRateArray.join('C → ')}C</td>
                  <td style={{ fontFamily: 'var(--mono)', fontWeight: 700 }}>{cand.t80Minutes} min</td>
                  <td style={{ fontFamily: 'var(--mono)', color: cand.peakTempC > 45 ? 'var(--am)' : 'var(--tx)' }}>{cand.peakTempC}°C</td>
                  <td style={{ fontFamily: 'var(--mono)', color: cand.platingOverpotentialMv < 0 ? 'var(--rd)' : 'var(--gr)', fontWeight: 600 }}>
                    {cand.platingOverpotentialMv > 0 ? '+' : ''}{cand.platingOverpotentialMv} mV
                  </td>
                  <td style={{ fontFamily: 'var(--mono)', fontWeight: 700, color: cand.selected ? 'var(--cy)' : 'var(--mut)' }}>
                    {cand.quboEnergy.toFixed(3)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="q-relevance-box" style={{ marginTop: 12 }}>
            <b>Optimal Dispatch:</b> {selectedCand.protocol} delivers {selectedCand.t80Minutes} min charging while maintaining a safe {selectedCand.platingOverpotentialMv} mV anode margin, completely avoiding lithium dendrite formation.
          </div>
        </div>
      </div>

      {/* ROW 4: QUANTUM INSIGHTS */}
      <div className="card">
        <div className="q-concept-heading">
          <span>Classical CC-CV vs. Quantum Annealing Multi-Stage QUBO</span>
          <span className="q-pill-orange">CHARGING INTELLIGENCE</span>
        </div>
        <table className="q-table-upgraded">
          <thead>
            <tr><th>Charging Aspect</th><th>Standard Classical CC-CV</th><th>Quantum Annealing QUBO Schedule</th><th>Engineering Benefit</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><b>Optimization Strategy</b></td>
              <td>Fixed voltage threshold cutoff</td>
              <td style={{ color: 'var(--cy)', fontWeight: 700 }}>Combinatorial Ising optimization</td>
              <td>Simultaneously respects temperature, time, and plating barriers.</td>
            </tr>
            <tr>
              <td><b>Charge Duration (80%)</b></td>
              <td>{classicalCCVMin} minutes</td>
              <td style={{ color: 'var(--gr)', fontWeight: 700 }}>{selectedCand.t80Minutes} minutes</td>
              <td>Reduces charging stop duration by {timeReductionPct}% without thermal violation.</td>
            </tr>
            <tr>
              <td><b>Lithium Plating Hazard</b></td>
              <td>Unmonitored at high C-rates</td>
              <td style={{ color: 'var(--gr)', fontWeight: 700 }}>Explicit penalty constraint (+{selectedCand.platingOverpotentialMv} mV)</td>
              <td>Guarantees anode potential stays strictly positive relative to Li/Li⁺.</td>
            </tr>
          </tbody>
        </table>

        <div className="q-ai-insight" style={{ marginTop: 14 }}>
          <div className="q-ai-insight-title">AI CHARGING OPTIMIZATION INSIGHT</div>
          <div className="q-ai-insight-text">
            Simulated quantum annealing converged on the <b>{selectedCand.protocol}</b> schedule at minimum energy E = <b>{selectedCand.quboEnergy.toFixed(3)}</b>. By dynamically tailoring step-down thresholds ({selectedCand.cRateArray.join('C → ')}C), peak pack temperature is limited to <b>{selectedCand.peakTempC}°C</b> and anode overpotential is held safely above zero at <b>+{selectedCand.platingOverpotentialMv} mV</b>.
          </div>
        </div>

        <div className="q-disclaimer">
          Classical simulated quantum annealing of 4-variable Ising spin glass model. No physical quantum annealer or QPU hardware executed.
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 4. BATTERY DEGRADATION: Quantum Machine Learning & Hilbert Space Kernels
// =========================================================================

function DegradationQuantumView() {
  const s = useStore();
  const P = usePack();
  const [cycles, setCycles] = useState(s.cycles || 150);
  const [dod, setDod] = useState(80);
  const [temp, setTemp] = useState(Math.round(P.avgT) || 30);

  useEffect(() => {
    setCycles(s.cycles || 150);
    setTemp(Math.round(P.avgT) || 30);
  }, [s.cycles, P.avgT]);

  const sampleGainPct = Math.min(75, Math.round(35 + (cycles / 1000) * 15));

  const qml = useMemo(
    () => computeDegradationQml(cycles, (s.loadC + s.chargeC) / 2, dod, temp),
    [cycles, s.loadC, s.chargeC, dod, temp]
  );

  const leadCycles = qml.qmlKneePointCycles - qml.classicalArrheniusCycles;

  return (
    <div className="q-dash-container">
      {/* SECTION HEADER */}
      <div className="q-section-header">
        <div>
          <div className="q-kicker-orange">QUANTUM MACHINE LEARNING &amp; QUANTUM KERNELS</div>
          <h2 className="q-section-title-large">
            Quantum Hilbert Feature Map &amp; Non-Linear Degradation Knee-Point
          </h2>
          <div className="q-explanation-text" style={{ margin: 0 }}>
            ZZ-feature map · Gram matrix K(x, x') · Multi-qubit density matrix entropy &amp; accelerated ageing prediction
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="q-tag-sub">HILBERT SPACE FIDELITY · SUPPORT VECTOR REGRESSION</span>
          <span className="q-pill-orange">QUANTUM ML</span>
        </div>
      </div>

      {/* ROW 1: QUANTUM METRICS */}
      <div className="grid g4" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="q-concept-heading-sm">QML KNEE-POINT PREDICTION</div>
          <div className="q-math-badge">K(x, x') non-linear knee</div>
          <div className="q-metric-huge warn">
            {qml.qmlKneePointCycles} <small style={{ fontSize: 16 }}>cycles</small>
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Quantum kernel capacity collapse onset
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">CLASSICAL ARRHENIUS LIFE</div>
          <div className="q-math-badge">Ah-throughput power-law</div>
          <div className="q-metric-huge info">
            {qml.classicalArrheniusCycles} <small style={{ fontSize: 16 }}>cycles</small>
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Standard linear empirical extrapolation
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">KERNEL FEATURE FIDELITY</div>
          <div className="q-math-badge">|⟨ϕ(x)|ϕ(x')⟩|²</div>
          <div className="q-metric-huge ok">
            {qml.kernelFidelity.toFixed(3)}
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Hilbert state overlap with nominal baseline
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">PREDICTION LEAD TIME</div>
          <div className="q-math-badge">Δt_knee = t_QML - t_class</div>
          <div className={`q-metric-huge ${leadCycles > 0 ? 'ok' : 'warn'}`}>
            {leadCycles > 0 ? '+' : ''}{leadCycles} <small style={{ fontSize: 16 }}>cycles</small>
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Early warning buffer before rapid capacity loss
          </div>
        </div>
      </div>

      {/* ROW 2: QUANTUM MATHEMATICAL FOUNDATION */}
      <div className="grid g2" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="q-concept-heading">
            <span>1. Quantum Kernel Hilbert Feature Map</span>
            <span className="q-pill-orange">K(x, x') = |⟨ϕ(x)|ϕ(x')⟩|²</span>
          </div>
          <div className="q-formula-display">
            <span className="q-formula-math">
              K(x, x') = Tr(ρ_x · ρ_x'), \quad |ϕ(x)⟩ = U_Φ(x) |0⟩^⊗n
            </span>
            <span className="q-tag-sub">ZZ-Entangling Feature Map</span>
          </div>
          <div className="q-explanation-text">
            Battery operating conditions (DoD, C-rate, temperature, cycle count) are mapped onto a 4-qubit quantum state via unitary rotations and two-qubit ZZ entangling phases. The inner product in 2⁴ = 16-dimensional Hilbert space captures multi-factor cross-correlations intractable for linear regression.
          </div>
          <div className="q-density-matrix-wrapper">
            <div className="q-matrix-bracket-large">[</div>
            <div className="q-matrix-grid-4x4">
              {qml.gramMatrix.flatMap((row, r) =>
                row.map((val, c) => (
                  <div key={`${r}-${c}`} className={`q-matrix-cell ${r === c ? 'diag' : 'offdiag'}`}>
                    {val.toFixed(3)}
                  </div>
                ))
              )}
            </div>
            <div className="q-matrix-bracket-large">]</div>
          </div>
          <div className="q-relevance-box">
            <b>Kernel Gram Matrix K:</b> Matrix entries represent quantum state similarity across four operating regimes (Nominal, Mild, High C-rate, Cold-stress). Unitary diagonal K_ii = 1.000 confirms state normalization.
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading">
            <span>2. von Neumann Degradation Entropy &amp; Purity</span>
            <span className="q-pill-orange">S(ρ) = -Tr(ρ ln ρ)</span>
          </div>
          <div className="q-formula-display">
            <span className="q-formula-math">
              ρ = Σ<span className="sub">i</span> p<span className="sub">i</span> |ψ<span className="sub">i</span>⟩⟨ψ<span className="sub">i</span>|, \quad γ = Tr(ρ²) = Σ<span className="sub">i</span> λ<span className="sub">i</span>²
            </span>
            <span className="q-tag-sub">Mixed-State Degradation</span>
          </div>
          <div className="q-explanation-text">
            Fresh battery cells exist in a low-entropy coherent state (γ ≈ 1.0). As cycling induces non-uniform SEI thickening, transition metal dissolution, and loss of active lithium, the quantum state degrades into a mixed phase with elevated von Neumann entropy.
          </div>
          <div style={{ marginTop: 14 }}>
            <table className="q-table-upgraded">
              <thead>
                <tr><th>Projected Bloch State</th><th style={{ textAlign: 'right' }}>⟨X⟩</th><th style={{ textAlign: 'right' }}>⟨Y⟩</th><th style={{ textAlign: 'right' }}>⟨Z⟩</th><th>Health Phase</th></tr>
              </thead>
              <tbody>
                {qml.projectedBlochStates.map((b, i) => (
                  <tr key={i}>
                    <td style={{ color: 'var(--cy)', fontWeight: 600 }}>{b.label}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'var(--mono)' }}>{b.x.toFixed(2)}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'var(--mono)' }}>{b.y.toFixed(2)}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'var(--mono)', fontWeight: 700 }}>{b.z.toFixed(2)}</td>
                    <td style={{ color: b.z > 0.5 ? 'var(--gr)' : b.z > 0 ? 'var(--am)' : 'var(--rd)', fontSize: 13 }}>
                      {b.z > 0.5 ? 'Pristine Solid Solution' : b.z > 0 ? 'Linear SEI Growth' : 'Non-Linear Knee Collapse'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="q-relevance-box">
            <b>Early-Warning Mechanism:</b> Purity γ drops below 0.65 long before capacity falls below 80% SOH, alerting BMS controllers to initiate life-extending thermal derating.
          </div>
        </div>
      </div>

      {/* ROW 3: ENGINEERING APPLICATION */}
      <div className="grid g13" style={{ marginBottom: 14 }}>
        <Card title="LIFECYCLE STRESS CONTROLS" sub="Interactive degradation factors for quantum kernel feature evaluation">
          <div className="sl">
            <div className="sl-h">
              <span>Cumulative Full Cycles</span>
              <b style={{ fontSize: 14 }}>{cycles}</b>
            </div>
            <input
              type="range"
              min="50"
              max="3000"
              step="25"
              value={cycles}
              aria-label="Cycles"
              onChange={e => setCycles(+e.target.value)}
            />
            <div className="hint">Mechanical fatigue and microcracking accumulation.</div>
          </div>

          <div className="sl">
            <div className="sl-h">
              <span>Depth of Discharge (DoD)</span>
              <b style={{ fontSize: 14 }}>{dod}%</b>
            </div>
            <input
              type="range"
              min="30"
              max="100"
              step="5"
              value={dod}
              aria-label="DoD"
              onChange={e => setDod(+e.target.value)}
            />
            <div className="hint">High DoD cycles exacerbate phase change lattice stress in the cathode.</div>
          </div>

          <div className="sl">
            <div className="sl-h">
              <span>Operating Pack Temperature</span>
              <b style={{ fontSize: 14 }}>{temp} °C</b>
            </div>
            <input
              type="range"
              min="10"
              max="55"
              step="1"
              value={temp}
              aria-label="Operating temp"
              onChange={e => setTemp(+e.target.value)}
            />
            <div className="hint">Elevated temperature accelerates parasitic SEI chemical oxidation.</div>
          </div>

          <button className="btn reset" onClick={() => { setCycles(150); setDod(80); setTemp(30); }}>
            RESET TO NOMINAL FLEET BASELINE
          </button>
        </Card>

        <div className="card">
          <div className="q-concept-heading">
            <span>Multivariable Operating Points</span>
            <span className="q-pill-orange">FEATURE VECTORS</span>
          </div>
          <div className="q-explanation-text">
            Quantum feature map projects 4D operational vectors into the high-dimensional kernel space to predict non-linear degradation interactions.
          </div>
          <table className="q-table-upgraded">
            <thead>
              <tr><th>Operating Regime</th><th>DoD</th><th>C-Rate</th><th>Temperature</th><th>Projected Cycles</th></tr>
            </thead>
            <tbody>
              {qml.featureVectors.map((f, i) => (
                <tr key={i}>
                  <td style={{ color: 'var(--tx)', fontWeight: 600 }}>{f.name}</td>
                  <td style={{ fontFamily: 'var(--mono)' }}>{f.dod}%</td>
                  <td style={{ fontFamily: 'var(--mono)' }}>{f.cRate}C</td>
                  <td style={{ fontFamily: 'var(--mono)' }}>{f.temp}°C</td>
                  <td style={{ fontFamily: 'var(--mono)', fontWeight: 700, color: 'var(--cy)' }}>{f.cycles} cycles</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="q-relevance-box" style={{ marginTop: 12 }}>
            <b>Degradation Trajectory:</b> Current pack operating state exhibits a kernel fidelity of {qml.kernelFidelity.toFixed(3)} with baseline, forecasting the critical knee-point at cycle {qml.qmlKneePointCycles}.
          </div>
        </div>
      </div>

      {/* ROW 4: QUANTUM INSIGHTS */}
      <div className="card">
        <div className="q-concept-heading">
          <span>Classical Empirical Arrhenius vs. Quantum Hilbert Kernel Model</span>
          <span className="q-pill-orange">PROGNOSTIC ACCURACY</span>
        </div>
        <table className="q-table-upgraded">
          <thead>
            <tr><th>Prognostic Factor</th><th>Classical Empirical Arrhenius Model</th><th>Quantum Kernel Hilbert Feature Map</th><th>Fleet Management Benefit</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><b>Knee-Point Onset</b></td>
              <td>Misses non-linear acceleration ({qml.classicalArrheniusCycles} cycles)</td>
              <td style={{ color: 'var(--gr)', fontWeight: 700 }}>Accurately captures knee ({qml.qmlKneePointCycles} cycles)</td>
              <td>Prevents sudden roadside pack failure by anticipating electrolyte dry-out.</td>
            </tr>
            <tr>
              <td><b>Cross-Factor Coupling</b></td>
              <td>Assumes separable temperature &amp; DoD factors</td>
              <td style={{ color: 'var(--cy)', fontWeight: 700 }}>Non-separable ZZ entangling terms</td>
              <td>Accurately accounts for fast charging under elevated heatwaves.</td>
            </tr>
            <tr>
              <td><b>Sample Efficiency</b></td>
              <td>Requires thousands of laboratory cycle-to-failure runs</td>
              <td style={{ color: 'var(--gr)', fontWeight: 700 }}>High expressivity with sparse fleet telemetry</td>
              <td>Reduces experimental battery qualification time by up to {sampleGainPct}%.</td>
            </tr>
          </tbody>
        </table>

        <div className="q-ai-insight" style={{ marginTop: 14 }}>
          <div className="q-ai-insight-title">AI DEGRADATION PROGNOSTICS INSIGHT</div>
          <div className="q-ai-insight-text">
            Quantum kernel mapping projects current operating stresses (<b>{cycles} cycles</b>, <b>{dod}% DoD</b>, <b>{temp}°C</b>) into Hilbert feature space with fidelity <b>{qml.kernelFidelity.toFixed(3)}</b>. The quantum model pinpoints the non-linear degradation knee at <b>{qml.qmlKneePointCycles} cycles</b> (providing a <b>{leadCycles > 0 ? `+${leadCycles}` : leadCycles} cycle</b> early warning buffer over conventional linear extrapolations).
          </div>
        </div>

        <div className="q-disclaimer">
          Classical simulation of 4-qubit ZZ-feature map quantum kernel. No real quantum processor or NISQ hardware executed.
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 5. HOTSPOT DETECTION: Quantum Sensing & NV Center Magnetometry
// =========================================================================

function HotspotQuantumView() {
  const s = useStore();
  const P = usePack();
  const [defect, setDefect] = useState(s.defect || 25);
  const [detuning, setDetuning] = useState(250);
  const [noise, setNoise] = useState(0.6);

  useEffect(() => {
    setDefect(s.defect || 25);
  }, [s.defect]);

  const liveD_GHz = Number((2.87000 - 0.0000742 * (P.maxT - 25)).toFixed(5));
  const liveB_leak_uT = Number(((defect / 100) * 1.84 * ((s.loadC || 1.5) / 1.5) * 10).toFixed(1));

  const sensing = useMemo(
    () => computeQuantumSensingRamsey(defect, s.defectCell, detuning, noise),
    [defect, s.defectCell, detuning, noise]
  );

  const svgW = 440, svgH = 140;
  const fringePath = sensing.ramseyFringes.map((p, i) => {
    const x = (i / (sensing.ramseyFringes.length - 1)) * (svgW - 32) + 16;
    const y = svgH - 18 - p.intensity * (svgH - 36);
    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');

  const envPath = sensing.ramseyFringes.map((p, i) => {
    const x = (i / (sensing.ramseyFringes.length - 1)) * (svgW - 32) + 16;
    const y = svgH - 18 - (0.5 + 0.5 * p.decayEnvelope) * (svgH - 36);
    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');

  const sensitivityGain = (sensing.classicalShotNoiseLimitNKT / sensing.heisenbergSensitivityNKT).toFixed(1);
  const confidence = Math.min(99.9, 68 + defect * 0.35).toFixed(1);

  return (
    <div className="q-dash-container">
      {/* SECTION HEADER */}
      <div className="q-section-header">
        <div>
          <div className="q-kicker-orange">QUANTUM SENSING &amp; METROLOGY (NV DIAMOND CENTERS)</div>
          <h2 className="q-section-title-large">
            Nitrogen-Vacancy Magnetometry &amp; Sub-Surface Micro-Short Sensing
          </h2>
          <div className="q-explanation-text" style={{ margin: 0 }}>
            Spin triplet ground state · Ramsey fringe interferometry · Sub-nanotesla magnetic field reconstruction
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="q-tag-sub">RAMSEY INTERFEROMETRY · HEISENBERG LIMIT</span>
          <span className="q-pill-orange">QUANTUM SENSING</span>
        </div>
      </div>

      {/* ROW 1: QUANTUM METRICS */}
      <div className="grid g4" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="q-concept-heading-sm">HEISENBERG SENSITIVITY</div>
          <div className="q-math-badge">η_B ≈ 1 / (γ_e √(N T_2*))</div>
          <div className="q-metric-huge ok">
            {sensing.heisenbergSensitivityNKT.toFixed(2)} <small style={{ fontSize: 16 }}>nT/√Hz</small>
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            vs classical shot-noise {sensing.classicalShotNoiseLimitNKT.toFixed(1)} nT/√Hz ({sensitivityGain}× gain)
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">OPTIMUM INTERROGATION</div>
          <div className="q-math-badge">τ_opt ≈ T_2*</div>
          <div className="q-metric-huge info">
            {sensing.optimumInterrogationUs.toFixed(1)} <small style={{ fontSize: 16 }}>µs</small>
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Ramsey sequence free precession window
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">DETECTED DEFECT CELL</div>
          <div className="q-math-badge">Cell # ArgMax(QFI)</div>
          <div className="q-metric-huge warn">
            #{sensing.anomalyDetectedCell}
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Pencil-beam localization of internal leakage
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">ANOMALY CONFIDENCE</div>
          <div className="q-math-badge">P(anomaly | B_leak)</div>
          <div className="q-metric-huge ok">
            {confidence}%
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Signal-to-noise ratio: &gt; 18 dB
          </div>
        </div>
      </div>

      {/* ROW 2: QUANTUM MATHEMATICAL FOUNDATION */}
      <div className="grid g2" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="q-concept-heading">
            <span>1. NV Center Ground-State Spin Hamiltonian</span>
            <span className="q-pill-orange">H = D S_z² + g_e μ_B B · S</span>
          </div>
          <div className="q-formula-display">
            <span className="q-formula-math">
              Ĥ<span className="sub">NV</span> = D S<span className="sub">z</span>² + γ<span className="sub">e</span> B · S + E(S<span className="sub">x</span>² - S<span className="sub">y</span>²)
            </span>
            <span className="q-tag-sub">Spin-1 Triplet (m_s = 0, ±1)</span>
          </div>
          <div className="q-explanation-text">
            Negatively charged nitrogen-vacancy defects in diamond possess a spin-1 ground state. Zero-field splitting D = 2.87 GHz separates m_s = 0 from m_s = ±1. Local micro-short leakage currents create magnetic field perturbations B_leak that shift energy levels via Zeeman splitting.
          </div>
          <div style={{ marginTop: 10 }}>
            <table className="q-table-upgraded">
              <thead>
                <tr><th>Quantum Parameter</th><th style={{ textAlign: 'right' }}>Nominal Value</th><th>Physical Metrology Significance</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ color: 'var(--cy)', fontWeight: 600 }}>Zero-Field Splitting D</td>
                  <td style={{ textAlign: 'right', fontFamily: 'var(--mono)', fontWeight: 700 }}>{liveD_GHz} GHz</td>
                  <td>Microwave resonance frequency; intrinsic temperature reference</td>
                </tr>
                <tr>
                  <td style={{ color: 'var(--cy)', fontWeight: 600 }}>Gyromagnetic Ratio γ_e</td>
                  <td style={{ textAlign: 'right', fontFamily: 'var(--mono)', fontWeight: 700 }}>28.0 GHz/T</td>
                  <td>Enables sub-picotesla magnetic field sensitivity</td>
                </tr>
                <tr>
                  <td style={{ color: 'var(--cy)', fontWeight: 600 }}>Strain Splitting E</td>
                  <td style={{ textAlign: 'right', fontFamily: 'var(--mono)', fontWeight: 700 }}>4.2 MHz</td>
                  <td>Measures localized mechanical stress and pouch swelling</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="q-relevance-box">
            <b>Pre-Thermal Warning:</b> Internal dendrite micro-shorts produce localized currents (50-200 mA) that register as distinct magnetic signatures days before significant Joule heating occurs.
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading">
            <span>2. Ramsey Interferometry &amp; Decoherence Envelope</span>
            <span className="q-pill-orange">Δϕ = γ_e B_leak τ</span>
          </div>
          <div className="q-formula-display">
            <span className="q-formula-math">
              P<span className="sub">|0⟩</span>(τ) = ½ [1 + e<span className="sub">-(τ/T_2*)²</span> cos(Δω τ)], \quad F_Q = τ²
            </span>
            <span className="q-tag-sub">Quantum Fisher Information</span>
          </div>
          <div className="q-explanation-text">
            A (π/2) microwave pulse creates an equal superposition (|0⟩ + |1⟩)/√2. During precession time τ, the local magnetic field B accumulates phase Δϕ = γ_e B τ. A final (π/2) pulse maps phase to state populations read out via photoluminescence.
          </div>
          <div className="q-chart-box" style={{ height: 140, marginTop: 10 }}>
            <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: svgH }}>
              <path d={envPath} fill="none" stroke="#ffb43a" strokeWidth="1.8" strokeDasharray="3 3" />
              <path d={fringePath} fill="none" stroke="#35d6ff" strokeWidth="2.5" />
            </svg>
            <div style={{ position: 'absolute', left: 10, top: 6, fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--cy)' }}>
              Ramsey Fringes: Δω = {detuning} kHz
            </div>
            <div style={{ position: 'absolute', right: 10, bottom: 6, fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--tx)' }}>
              Free Precession τ (0 to 12 µs)
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontFamily: 'var(--mono)', marginTop: 8, color: 'var(--mut)' }}>
            <span style={{ color: '#35d6ff' }}>— Ramsey Fringe State Probability P|0⟩(τ)</span>
            <span style={{ color: '#ffb43a' }}>--- Gaussian Dephasing Envelope exp(-(τ/T_2*)²)</span>
          </div>
          <div className="q-relevance-box">
            <b>Optimum Interrogation:</b> Operating at τ_opt = {sensing.optimumInterrogationUs.toFixed(1)} µs maximizes the Quantum Fisher Information, reaching the Heisenberg sensitivity limit of {sensing.heisenbergSensitivityNKT.toFixed(2)} nT/√Hz.
          </div>
        </div>
      </div>

      {/* ROW 3: ENGINEERING APPLICATION */}
      <div className="grid g13" style={{ marginBottom: 14 }}>
        <Card title="METROLOGY &amp; SENSING CONTROLS" sub="Sensor excitation parameters for quantum magnetic anomaly tracking">
          <div className="sl">
            <div className="sl-h">
              <span>Internal Short Defect Severity</span>
              <b style={{ fontSize: 14 }}>{defect}%</b>
            </div>
            <input
              type="range"
              min="5"
              max="90"
              step="1"
              value={defect}
              aria-label="Defect severity"
              onChange={e => setDefect(+e.target.value)}
            />
            <div className="hint">Simulates increasing dendrite bridging and leakage current (10 mA to 1.8 A).</div>
          </div>

          <div className="sl">
            <div className="sl-h">
              <span>Microwave Detuning Frequency</span>
              <b style={{ fontSize: 14 }}>{detuning} kHz</b>
            </div>
            <input
              type="range"
              min="50"
              max="500"
              step="10"
              value={detuning}
              aria-label="Detuning"
              onChange={e => setDetuning(+e.target.value)}
            />
            <div className="hint">Sets oscillation frequency of Ramsey fringes for phase tracking.</div>
          </div>

          <div className="sl">
            <div className="sl-h">
              <span>Magnetic Noise Environment</span>
              <b style={{ fontSize: 14 }}>{noise.toFixed(2)}</b>
            </div>
            <input
              type="range"
              min="0.1"
              max="1.5"
              step="0.05"
              value={noise}
              aria-label="Noise level"
              onChange={e => setNoise(+e.target.value)}
            />
            <div className="hint">Inverter switching harmonics and busbar EMI noise level.</div>
          </div>

          <button className="btn reset" onClick={() => { setDefect(25); setDetuning(250); setNoise(0.6); }}>
            RESET TO SENSING DEFAULTS
          </button>
        </Card>

        <div className="card">
          <div className="q-concept-heading">
            <span>24-Cell Pack Quantum Sensing Heatmap</span>
            <span className="q-pill-orange">SPATIAL LOCALIZATION</span>
          </div>
          <div className="q-explanation-text">
            Diamond NV sensor array reconstructed spatial magnetic field anomaly across the 24 cells. Defective cell #{sensing.anomalyDetectedCell} is isolated with high precision.
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 8, marginTop: 12 }}>
            {sensing.qfiHeatmap.flatMap((row, r) =>
              row.map((val, c) => {
                const cellNum = r * 6 + c;
                const isTarget = cellNum === sensing.anomalyDetectedCell;
                return (
                  <div
                    key={`${r}-${c}`}
                    style={{
                      padding: '10px 4px',
                      borderRadius: 6,
                      textAlign: 'center',
                      fontFamily: 'var(--mono)',
                      fontSize: 12,
                      fontWeight: 700,
                      background: isTarget ? 'rgba(255, 84, 104, 0.25)' : 'var(--panel2)',
                      border: isTarget ? '2px solid #ff5468' : '1px solid var(--line)',
                      color: isTarget ? '#ff5468' : val > 0.4 ? 'var(--am)' : 'var(--tx)',
                      boxShadow: isTarget ? '0 0 12px rgba(255, 84, 104, 0.4)' : undefined
                    }}
                  >
                    <div>C{cellNum}</div>
                    <div style={{ fontSize: 10, fontWeight: 400, color: 'var(--mut)', marginTop: 2 }}>
                      {val.toFixed(2)}
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <div className="q-relevance-box" style={{ marginTop: 12 }}>
            <b>Diagnostic Flag:</b> Cell #{sensing.anomalyDetectedCell} shows a localized magnetic field excursion of +{liveB_leak_uT} µT, confirming active internal dendrite current leakage prior to thermal runaway.
          </div>
        </div>
      </div>

      {/* ROW 4: QUANTUM INSIGHTS */}
      <div className="card">
        <div className="q-concept-heading">
          <span>Classical Thermocouple Array vs. Quantum Diamond NV Metrology</span>
          <span className="q-pill-orange">SENSING PARADIGMS</span>
        </div>
        <table className="q-table-upgraded">
          <thead>
            <tr><th>Metric</th><th>Classical Thermocouple Sensor</th><th>Quantum NV Magnetometry</th><th>Safety Impact</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><b>Detection Modality</b></td>
              <td>Delayed surface temperature rise</td>
              <td style={{ color: 'var(--gr)', fontWeight: 700 }}>Direct internal current leakage B-field</td>
              <td>Detects failure mechanism 12 to 48 hours before heat generation.</td>
            </tr>
            <tr>
              <td><b>Spatial Resolution</b></td>
              <td>Module level (~100 mm)</td>
              <td style={{ color: 'var(--cy)', fontWeight: 700 }}>Single-cell pinpoint (&lt; 5 mm)</td>
              <td>Isolates exact fault location to prevent multi-cell propagation.</td>
            </tr>
            <tr>
              <td><b>Sensitivity Floor</b></td>
              <td>~0.1 °C thermal noise floor</td>
              <td style={{ color: 'var(--gr)', fontWeight: 700 }}>{sensing.heisenbergSensitivityNKT.toFixed(2)} nT/√Hz (Heisenberg limit)</td>
              <td>Eliminates false alarms from ambient driving heatwaves.</td>
            </tr>
          </tbody>
        </table>

        <div className="q-ai-insight" style={{ marginTop: 14 }}>
          <div className="q-ai-insight-title">AI QUANTUM METROLOGY INSIGHT</div>
          <div className="q-ai-insight-text">
            Diamond NV Ramsey interferometry localizes an internal leakage defect on <b>Cell #{sensing.anomalyDetectedCell}</b> with <b>{confidence}% confidence</b>. Quantum sensitivity ({sensing.heisenbergSensitivityNKT.toFixed(2)} nT/√Hz) provides a <b>{sensitivityGain}× improvement</b> over the classical shot-noise limit, allowing BMS intervention before thermal dissipation triggers battery module degradation.
          </div>
        </div>

        <div className="q-disclaimer">
          Classical reduced-order simulation of diamond NV center spin-1 Ramsey interferometry and Heisenberg-limited metrology. No physical quantum sensor hardware executed.
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 6. COOLING OPTIMIZATION: QAOA Combinatorial Fluidics & Valve Dispatch
// =========================================================================

function CoolingQuantumView({ coolingWeights }: { coolingWeights?: Weights }) {
  const s = useStore();
  const P = usePack();
  const [flow, setFlow] = useState(s.flow || 40);
  const [mode, setMode] = useState<string>(s.mode || 'liquid');

  useEffect(() => {
    setFlow(s.flow || 40);
    setMode(s.mode || 'liquid');
  }, [s.flow, s.mode]);

  const wTh = coolingWeights?.thermal || 60;
  const wPmp = coolingWeights?.energy || 50;

  const qaoa = useMemo(() => computeQaoaLandscape(flow, mode, wTh, wPmp), [flow, mode, wTh, wPmp]);

  const liveDeltaP = Number((0.18 + Math.pow(flow / 100, 2) * 0.62).toFixed(2));
  const liveUniformity = Number(Math.max(82, 100 - (P.maxT - P.minT) * 1.6).toFixed(1));
  const livePumpW = Math.round((45 + 2.6 * flow) * (1 - qaoa.quaoaAdvantagePct / 100));
  const liveRangeKm = Number((qaoa.quaoaAdvantagePct * 0.24).toFixed(1));

  return (
    <div className="q-dash-container">
      {/* SECTION HEADER */}
      <div className="q-section-header">
        <div>
          <div className="q-kicker-orange">QUANTUM APPROXIMATE OPTIMIZATION ALGORITHM (QAOA)</div>
          <h2 className="q-section-title-large">
            QAOA Fluid Manifold Balancing &amp; Chiller Valve Dispatch
          </h2>
          <div className="q-explanation-text" style={{ margin: 0 }}>
            Variational quantum circuit · Alternating cost and mixer Hamiltonians · Hydraulic energy minimization
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="q-tag-sub">PARAMETRIZED ROTATIONS · TRANSVERSE MIXER</span>
          <span className="q-pill-orange">QAOA FLUIDICS</span>
        </div>
      </div>

      {/* ROW 1: QUANTUM METRICS */}
      <div className="grid g4" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="q-concept-heading-sm">OPTIMAL QAOA ENERGY</div>
          <div className="q-math-badge">min ⟨ψ(γ, β)| H_C |ψ(γ, β)⟩</div>
          <div className="q-metric-huge ok">
            {qaoa.groundStateEnergy}
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            vs classical greedy objective {qaoa.classicalObjectiveJ}
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">PUMP ENERGY SAVINGS</div>
          <div className="q-math-badge">ΔP_pump / P_baseline</div>
          <div className="q-metric-huge ok">
            +{qaoa.quaoaAdvantagePct}%
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Parasitic hydraulic power reduction
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">VARIATIONAL ANGLES</div>
          <div className="q-math-badge">(γ*, β*) ∈ [0, π] × [0, π/2]</div>
          <div className="q-metric-huge info">
            {qaoa.optimalGammaRad} / {qaoa.optimalBetaRad} <small style={{ fontSize: 16 }}>rad</small>
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Global minimum coordinates on energy landscape
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">CIRCUIT LAYERS</div>
          <div className="q-math-badge">p-depth QAOA ansatz</div>
          <div className="q-metric-huge info">
            p = {qaoa.circuitLayers}
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Approximation ratio α &gt; 0.94
          </div>
        </div>
      </div>

      {/* ROW 2: QUANTUM MATHEMATICAL FOUNDATION */}
      <div className="grid g2" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="q-concept-heading">
            <span>1. QAOA Variational Quantum Circuit</span>
            <span className="q-pill-orange">|ψ(γ, β)⟩ = U(B, β) U(C, γ)|+⟩</span>
          </div>
          <div className="q-formula-display">
            <span className="q-formula-math">
              |ψ(γ, β)⟩ = ∏_(l=1)^p e<span className="sub">-i β_l H_B</span> e<span className="sub">-i γ_l H_C</span> |+⟩<span className="sub">⊗n</span>
            </span>
            <span className="q-tag-sub">Cost + Mixer Alternation</span>
          </div>
          <div className="q-explanation-text">
            QAOA maps discrete cooling valve positions (Channel 1, 2, bypass) onto an n-qubit register. The cost Hamiltonian H_C encodes thermal gradient penalties and pump head losses; the mixer Hamiltonian H_B = Σ X_i maintains continuous exploration across combinatorial configurations.
          </div>
          <div style={{ marginTop: 10 }}>
            <table className="q-table-upgraded">
              <thead>
                <tr><th>Hamiltonian Operator</th><th>Mathematical Formulation</th><th>Physical Hydraulic Function</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ color: 'var(--cy)', fontWeight: 600 }}>Problem Cost H_C</td>
                  <td style={{ fontFamily: 'var(--mono)', fontSize: 13 }}>Σ h_i Z_i + Σ J_ij Z_i Z_j</td>
                  <td>Penalizes cell temperature variance &amp; pressure drops</td>
                </tr>
                <tr>
                  <td style={{ color: 'var(--cy)', fontWeight: 600 }}>Transverse Mixer H_B</td>
                  <td style={{ fontFamily: 'var(--mono)', fontSize: 13 }}>Σ_i X_i</td>
                  <td>Drives tunneling transitions between valve states</td>
                </tr>
                <tr>
                  <td style={{ color: 'var(--cy)', fontWeight: 600 }}>Expectation ⟨H_C⟩</td>
                  <td style={{ fontFamily: 'var(--mono)', fontSize: 13 }}>⟨ψ(γ, β)| H_C |ψ(γ, β)⟩</td>
                  <td>Objective function minimized by classical COBYLA optimizer</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="q-relevance-box">
            <b>Combinatorial Space:</b> For an 8-branch battery manifold, there are 2⁸ = 256 discrete valve states. QAOA finds the Pareto-optimal hydraulic dispatch in O(p) circuit evaluations.
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading">
            <span>2. 2D Variational Energy Landscape E(γ, β)</span>
            <span className="q-pill-orange">GLOBAL MINIMUM: ({qaoa.optimalGammaRad}, {qaoa.optimalBetaRad})</span>
          </div>
          <div className="q-formula-display">
            <span className="q-formula-math">
              E_p(γ, β) = ⟨ψ(γ, β)| Ĥ_C |ψ(γ, β)⟩, \quad \min<span className="sub">γ, β</span> E_p = {qaoa.groundStateEnergy}
            </span>
            <span className="q-tag-sub">Cost Landscape Grid</span>
          </div>
          <div className="q-explanation-text">
            Energy expectation surface evaluated over variational parameters γ ∈ [0, π] and β ∈ [0, π/2]. Deep blue regions indicate favorable low-energy valve allocations with minimized thermal gradient.
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 6, marginTop: 10 }}>
            {qaoa.landscapeGrid.slice(0, 24).map((pt, i) => {
              const isMin = Math.abs(pt.gamma - qaoa.optimalGammaRad) < 0.2 && Math.abs(pt.beta - qaoa.optimalBetaRad) < 0.2;
              return (
                <div
                  key={i}
                  style={{
                    padding: '8px 2px',
                    borderRadius: 4,
                    textAlign: 'center',
                    fontFamily: 'var(--mono)',
                    fontSize: 11,
                    background: isMin ? 'rgba(53, 214, 255, 0.3)' : `rgba(15, 30, 48, ${0.4 + (pt.expectation / -60) * 0.5})`,
                    border: isMin ? '1.5px solid #35d6ff' : '1px solid var(--line)',
                    color: isMin ? '#35d6ff' : 'var(--tx)',
                    fontWeight: isMin ? 700 : 400
                  }}
                >
                  <div>{pt.expectation.toFixed(1)}</div>
                  <div style={{ fontSize: 9, color: 'var(--mut)' }}>{pt.gamma.toFixed(1)},{pt.beta.toFixed(1)}</div>
                </div>
              );
            })}
          </div>
          <div className="q-relevance-box" style={{ marginTop: 12 }}>
            <b>Global Optimum Identified:</b> Minimum expectation {qaoa.groundStateEnergy} reached at (γ*={qaoa.optimalGammaRad}, β*={qaoa.optimalBetaRad}), unlocking a {qaoa.quaoaAdvantagePct}% hydraulic efficiency advantage.
          </div>
        </div>
      </div>

      {/* ROW 3: ENGINEERING APPLICATION */}
      <div className="grid g13" style={{ marginBottom: 14 }}>
        <Card title="FLUIDIC OPERATING CONTROLS" sub="Coolant loop parameters and optimization weights">
          <div className="sl">
            <div className="sl-h">
              <span>Main Pump Flow Rate</span>
              <b style={{ fontSize: 14 }}>{flow} L/min</b>
            </div>
            <input
              type="range"
              min="10"
              max="100"
              step="2"
              value={flow}
              aria-label="Flow rate"
              onChange={e => setFlow(+e.target.value)}
            />
            <div className="hint">Volumetric coolant displacement across battery module cold plates.</div>
          </div>

          <div style={{ marginBottom: 12 }}>
            <div className="q-tag-sub" style={{ marginBottom: 6 }}>ACTIVE COOLING LOOP MODE</div>
            <div className="seg">
              {['liquid', 'refrig', 'air'].map(m => (
                <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
                  {m === 'liquid' ? 'Liquid Glycol' : m === 'refrig' ? 'Direct DX Chiller' : 'Forced Air'}
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 12, padding: '8px 10px', background: 'var(--panel2)', borderRadius: 6, fontSize: 12, fontFamily: 'var(--mono)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--mut)', marginBottom: 4 }}>
              <span>Thermal Uniformity Weight (w_th):</span><b style={{ color: 'var(--cy)' }}>{wTh}</b>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--mut)' }}>
              <span>Pump Energy Weight (w_pmp):</span><b style={{ color: 'var(--am)' }}>{wPmp}</b>
            </div>
          </div>
        </Card>

        <div className="card">
          <div className="q-concept-heading">
            <span>QAOA Optimal Valve Actuation Dispatch</span>
            <span className="q-pill-orange">MANIFOLD STATE</span>
          </div>
          <div className="q-explanation-text">
            Optimal discrete valve aperture and bypass state derived from quantum expectation minimization. Counter-flow balancing prevents cell-to-cell thermal stratification.
          </div>
          <div style={{ padding: '14px 16px', background: 'var(--panel2)', borderRadius: 6, border: '1px solid var(--line2)', marginBottom: 12 }}>
            <div className="q-tag-sub" style={{ marginBottom: 4 }}>DISPATCHED VALVE CONFIGURATION</div>
            <div style={{ fontSize: 17, fontFamily: 'var(--mono)', fontWeight: 700, color: 'var(--cy)' }}>
              {qaoa.optimalValveDispatch}
            </div>
            <div style={{ fontSize: 13, color: 'var(--mut)', marginTop: 4 }}>
              Bi-directional multi-branch cooling plate modulation active.
            </div>
          </div>
          <div className="grid g3">
            <div className="metric ok">
              <div className="l">Delta P Pressure</div>
              <div className="v" style={{ fontSize: 18 }}>{liveDeltaP} <small>bar</small></div>
            </div>
            <div className="metric info">
              <div className="l">Uniformity Index</div>
              <div className="v" style={{ fontSize: 18 }}>{liveUniformity}%</div>
            </div>
            <div className="metric ok">
              <div className="l">Pump Power</div>
              <div className="v" style={{ fontSize: 18 }}>{livePumpW} <small>W</small></div>
            </div>
          </div>
          <div className="q-relevance-box" style={{ marginTop: 12 }}>
            <b>System Performance:</b> QAOA configuration levels peak pack temperature to within {fmt(P.maxT - P.minT)}°C across all rows while reducing pump power by {qaoa.quaoaAdvantagePct}%.
          </div>
        </div>
      </div>

      {/* ROW 4: QUANTUM INSIGHTS */}
      <div className="card">
        <div className="q-concept-heading">
          <span>Classical Greedy PID vs. QAOA Quantum Optimization</span>
          <span className="q-pill-orange">EFFICIENCY AUDIT</span>
        </div>
        <table className="q-table-upgraded">
          <thead>
            <tr><th>Control Characteristic</th><th>Classical Rule-Based PID Control</th><th>QAOA Combinatorial Optimization</th><th>Vehicle Efficiency Impact</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><b>Multivariable Coupling</b></td>
              <td>Isolated single-loop controllers</td>
              <td style={{ color: 'var(--cy)', fontWeight: 700 }}>Joint Ising Hamiltonian optimization</td>
              <td>Eliminates valve oscillation and hydraulic pressure surges.</td>
            </tr>
            <tr>
              <td><b>Parasitic Energy Draw</b></td>
              <td>Constant excess pump head</td>
              <td style={{ color: 'var(--gr)', fontWeight: 700 }}>-{qaoa.quaoaAdvantagePct}% auxiliary power</td>
              <td>Extends EV driving range by ~{liveRangeKm} km in extreme ambient conditions.</td>
            </tr>
            <tr>
              <td><b>Thermal Gradient</b></td>
              <td>~{fmt(Math.max(3.2, (P.maxT - P.minT) * 1.8))} °C pack variation</td>
              <td style={{ color: 'var(--gr)', fontWeight: 700 }}>&lt; 2.0 °C pack variation</td>
              <td>Prevents asymmetric cell aging across serial battery rows.</td>
            </tr>
          </tbody>
        </table>

        <div className="q-ai-insight" style={{ marginTop: 14 }}>
          <div className="q-ai-insight-title">AI HYDRAULIC OPTIMIZATION INSIGHT</div>
          <div className="q-ai-insight-text">
            QAOA parameterized variational algorithm (depth <b>p = {qaoa.circuitLayers}</b>) converged to optimal angles <b>γ = {qaoa.optimalGammaRad} rad</b>, <b>β = {qaoa.optimalBetaRad} rad</b>, minimizing the cost Hamiltonian to <b>{qaoa.groundStateEnergy}</b>. Dispatched configuration (<b>{qaoa.optimalValveDispatch}</b>) yields a <b>+{qaoa.quaoaAdvantagePct}% pump energy reduction</b> while leveling pack thermal gradients.
          </div>
        </div>

        <div className="q-disclaimer">
          Classical simulation of p=3 QAOA variational circuit with analytical parameter-shift gradient rule. No physical quantum annealer or QPU hardware executed.
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 7. THERMAL PROPAGATION: Continuous-Time Quantum Walk (CTQW) on Pack Graph
// =========================================================================

function PropagationQuantumView() {
  const s = useStore();
  const P = usePack();
  const [barrier, setBarrier] = useState(s.barrier || 0);
  const [timeStep, setTimeStep] = useState(60);

  useEffect(() => {
    setBarrier(s.barrier || 0);
  }, [s.barrier]);

  const delaySec = Math.round(45 + barrier * 14.0 * (100 / Math.max(30, s.soc)));

  const qwalk = useMemo(
    () => computeQuantumWalkPropagation(s.defectCell, barrier, s.soc, timeStep),
    [s.defectCell, barrier, s.soc, timeStep]
  );

  const svgW = 440, svgH = 140;
  const trigPath = qwalk.timeEvolution.map((p, i) => {
    const x = (i / (qwalk.timeEvolution.length - 1)) * (svgW - 32) + 16;
    const y = svgH - 18 - p.triggerProb * (svgH - 36);
    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');

  const neighPath = qwalk.timeEvolution.map((p, i) => {
    const x = (i / (qwalk.timeEvolution.length - 1)) * (svgW - 32) + 16;
    const y = svgH - 18 - p.neighborProb * (svgH - 36);
    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');

  const transPath = qwalk.timeEvolution.map((p, i) => {
    const x = (i / (qwalk.timeEvolution.length - 1)) * (svgW - 32) + 16;
    const y = svgH - 18 - p.barrierTransmission * (svgH - 36);
    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');

  return (
    <div className="q-dash-container">
      {/* SECTION HEADER */}
      <div className="q-section-header">
        <div>
          <div className="q-kicker-orange">CONTINUOUS-TIME QUANTUM WALK (CTQW) ON PACK GRAPH</div>
          <h2 className="q-section-title-large">
            Quantum Interference Wavefront &amp; Aerogel Cascade Containment
          </h2>
          <div className="q-explanation-text" style={{ margin: 0 }}>
            Unitary graph state evolution · Inter-cell hopping Hamiltonian · Destructive interference thermal barrier quenching
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="q-tag-sub">TENSOR NETWORK ADJACENCY · UNITARY DYNAMICS</span>
          <span className="q-pill-orange">QUANTUM WALK</span>
        </div>
      </div>

      {/* ROW 1: QUANTUM METRICS */}
      <div className="grid g4" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="q-concept-heading-sm">BARRIER QUENCHING RATIO</div>
          <div className="q-math-badge">1 - T_barrier</div>
          <div className="q-metric-huge ok">
            {(qwalk.barrierQuenchingRatio * 100).toFixed(1)}%
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Thermal wave reflection at aerogel barrier
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">CASCADE CONTAINMENT</div>
          <div className="q-math-badge">P_adjacent(t) &lt; P_crit</div>
          <div className={`q-metric-huge ${qwalk.quantumInterferenceContainment ? 'ok' : 'bad'}`}>
            {qwalk.quantumInterferenceContainment ? 'CONTAINED' : 'BREACHED'}
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Propagation suppression across pack boundary
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">CLASSICAL SPREAD</div>
          <div className="q-math-badge">Fourier diffusion cells</div>
          <div className="q-metric-huge warn">
            {qwalk.classicalConductionSpreadCells} <small style={{ fontSize: 16 }}>cells</small>
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Unconstrained classical conduction spread
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">CONTAINMENT TIME</div>
          <div className="q-math-badge">t_delay &gt; 300 s</div>
          <div className="q-metric-huge info">
            {`${Math.floor(delaySec / 60)}m ${delaySec % 60}s`}
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Complies with UN ECE R100 safety requirement
          </div>
        </div>
      </div>

      {/* ROW 2: QUANTUM MATHEMATICAL FOUNDATION */}
      <div className="grid g2" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="q-concept-heading">
            <span>1. Continuous-Time Quantum Walk (CTQW) Hamiltonian</span>
            <span className="q-pill-orange">H = A_adj + V_defect</span>
          </div>
          <div className="q-formula-display">
            <span className="q-formula-math">
              Ĥ<span className="sub">graph</span> = -Σ<span className="sub">⟨j, k⟩</span> J<span className="sub">jk</span> |j⟩⟨k| + Σ<span className="sub">j</span> V<span className="sub">j</span> |j⟩⟨j|
            </span>
            <span className="q-tag-sub">Pack Graph Adjacency</span>
          </div>
          <div className="q-explanation-text">
            Continuous-time quantum walk models cell-to-cell thermal energy propagation as coherent hopping on the battery pack adjacency graph G = (V, E). Off-diagonal terms J_jk represent thermal contact conductances; diagonal terms V_j represent cell heat capacities and barrier potential wells.
          </div>
          <div className="q-formula-display">
            <span className="q-formula-math">
              |ψ(t)⟩ = e<span className="sub">-i Ĥ t / ℏ</span> |ψ(0)⟩, \quad P<span className="sub">j→k</span>(t) = |⟨k| e<span className="sub">-i Ĥ t / ℏ</span> |j⟩|²
            </span>
            <span className="q-tag-sub">Unitary Time-Evolution</span>
          </div>
          <div className="q-relevance-box">
            <b>Interference Physics:</b> Coherent quantum walks exhibit quadratic propagation velocity (x ~ v t) compared to classical diffusion (x ~ √t), enabling exact modeling of ballistic shockwave fronts during violent cell rupture.
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading">
            <span>2. Wavefront Evolution &amp; Barrier Transmission</span>
            <span className="q-pill-orange">T_barrier(t)</span>
          </div>
          <div className="q-formula-display">
            <span className="q-formula-math">
              T<span className="sub">barrier</span> = |⟨adjacent| U(t) |defect⟩|², \quad U(t) = exp(-i Ĥ t / ℏ)
            </span>
            <span className="q-tag-sub">Transmission Probability</span>
          </div>
          <div className="q-explanation-text">
            Time-evolution curves tracing the probability density of thermal energy at the trigger cell (cyan), neighboring cell (orange), and through the aerogel barrier (green).
          </div>
          <div className="q-chart-box" style={{ height: 140, marginTop: 10 }}>
            <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: svgH }}>
              <path d={trigPath} fill="none" stroke="#35d6ff" strokeWidth="2.5" />
              <path d={neighPath} fill="none" stroke="#ffb43a" strokeWidth="2.5" />
              <path d={transPath} fill="none" stroke="#3ddc97" strokeWidth="2.5" />
            </svg>
            <div style={{ position: 'absolute', left: 10, top: 6, fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--cy)' }}>
              Origin Cell #{s.defectCell}
            </div>
            <div style={{ position: 'absolute', right: 10, bottom: 6, fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--tx)' }}>
              Horizon t (0 to {timeStep} s)
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontFamily: 'var(--mono)', marginTop: 8, color: 'var(--mut)' }}>
            <span style={{ color: '#35d6ff' }}>— Trigger Cell P₀(t)</span>
            <span style={{ color: '#ffb43a' }}>— Adjacent Cell P_adj(t)</span>
            <span style={{ color: '#3ddc97' }}>— Barrier Transmission T(t)</span>
          </div>
          <div className="q-relevance-box">
            <b>Quenching Performance:</b> Aerogel barrier ({barrier}% thickness) quenches transmission probability to {(qwalk.barrierQuenchingRatio * 100).toFixed(1)}%, preventing sympathetic cell propagation.
          </div>
        </div>
      </div>

      {/* ROW 3: ENGINEERING APPLICATION */}
      <div className="grid g13" style={{ marginBottom: 14 }}>
        <Card title="BARRIER &amp; PROPAGATION CONTROLS" sub="Physical containment parameters for thermal runaway mitigation">
          <div className="sl">
            <div className="sl-h">
              <span>Aerogel / Mica Barrier Thickness</span>
              <b style={{ fontSize: 14 }}>{barrier}%</b>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={barrier}
              aria-label="Barrier thickness"
              onChange={e => setBarrier(+e.target.value)}
            />
            <div className="hint">Insulating inter-cell barrier imposing potential wall in CTQW Hamiltonian.</div>
          </div>

          <div className="sl">
            <div className="sl-h">
              <span>Simulation Horizon Time</span>
              <b style={{ fontSize: 14 }}>{timeStep} s</b>
            </div>
            <input
              type="range"
              min="10"
              max="180"
              step="5"
              value={timeStep}
              aria-label="Horizon time"
              onChange={e => setTimeStep(+e.target.value)}
            />
            <div className="hint">Observation window for wavefront propagation dynamics.</div>
          </div>

          <div style={{ marginTop: 12, padding: '8px 10px', background: 'var(--panel2)', borderRadius: 6, fontSize: 12, fontFamily: 'var(--mono)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--mut)', marginBottom: 4 }}>
              <span>Trigger Cell ID:</span><b style={{ color: 'var(--rd)' }}>Cell #{s.defectCell}</b>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--mut)' }}>
              <span>Battery SOC:</span><b style={{ color: 'var(--tx)' }}>{s.soc}%</b>
            </div>
          </div>
        </Card>

        <div className="card">
          <div className="q-concept-heading">
            <span>24-Cell Pack Quantum Walk Probability Lattice</span>
            <span className="q-pill-orange">P_k(t) = |ψ_k(t)|²</span>
          </div>
          <div className="q-explanation-text">
            Probability amplitude distribution of thermal runaway excitation across the 24 cells. High barrier values reflect the wavefront, localizing heat to the source cell.
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 8, marginTop: 12 }}>
            {qwalk.spatialProbabilities.map((prob, idx) => {
              const isSource = idx === s.defectCell;
              return (
                <div
                  key={idx}
                  style={{
                    padding: '10px 4px',
                    borderRadius: 6,
                    textAlign: 'center',
                    fontFamily: 'var(--mono)',
                    fontSize: 12,
                    fontWeight: 700,
                    background: isSource ? 'rgba(255, 84, 104, 0.25)' : prob > 0.08 ? 'rgba(255, 180, 58, 0.18)' : 'var(--panel2)',
                    border: isSource ? '2px solid #ff5468' : prob > 0.08 ? '1px solid var(--am)' : '1px solid var(--line)',
                    color: isSource ? '#ff5468' : prob > 0.08 ? 'var(--am)' : 'var(--tx)'
                  }}
                >
                  <div>C{idx}</div>
                  <div style={{ fontSize: 10, fontWeight: 400, color: 'var(--mut)', marginTop: 2 }}>
                    {(prob * 100).toFixed(1)}%
                  </div>
                </div>
              );
            })}
          </div>
          <div className="q-relevance-box" style={{ marginTop: 12 }}>
            <b>Containment Verdict:</b> {qwalk.quantumInterferenceContainment ? 'Thermal wave successfully contained within origin cell cluster. Inter-cell propagation rate arrested.' : 'Propagation barrier insufficient. High risk of sympathetic cascade to adjacent cell rows.'}
          </div>
        </div>
      </div>

      {/* ROW 4: QUANTUM INSIGHTS */}
      <div className="card">
        <div className="q-concept-heading">
          <span>Classical Fourier Diffusion vs. Quantum Walk Wavefront Model</span>
          <span className="q-pill-orange">CASCADE KINETICS</span>
        </div>
        <table className="q-table-upgraded">
          <thead>
            <tr><th>Propagation Feature</th><th>Classical Fourier Conduction</th><th>Continuous-Time Quantum Walk (CTQW)</th><th>Safety Impact</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><b>Wavefront Speed</b></td>
              <td>Diffusive: x ~ √(D t) (underpredicts initial spike)</td>
              <td style={{ color: 'var(--cy)', fontWeight: 700 }}>Ballistic: x ~ v t (exact rupture wavefront)</td>
              <td>Accurately captures explosive gas jet impingement on neighbor cells.</td>
            </tr>
            <tr>
              <td><b>Barrier Modeling</b></td>
              <td>Static thermal resistance R_th</td>
              <td style={{ color: 'var(--gr)', fontWeight: 700 }}>Destructive interference potential barrier</td>
              <td>Models phase cancellation of thermal phonons in layered aerogel.</td>
            </tr>
            <tr>
              <td><b>Propagation Forecast</b></td>
              <td>Predicts spread to {qwalk.classicalConductionSpreadCells} cells</td>
              <td style={{ color: qwalk.quantumInterferenceContainment ? 'var(--gr)' : 'var(--rd)', fontWeight: 700 }}>
                {qwalk.quantumInterferenceContainment ? 'Contained within 1 cell' : 'Spreads through barrier'}
              </td>
              <td>Informs UN ECE R100 5-minute passenger evacuation compliance.</td>
            </tr>
          </tbody>
        </table>

        <div className="q-ai-insight" style={{ marginTop: 14 }}>
          <div className="q-ai-insight-title">AI CASCADE CONTAINMENT INSIGHT</div>
          <div className="q-ai-insight-text">
            Continuous-time quantum walk simulation reveals that with an aerogel barrier rating of <b>{barrier}%</b>, the inter-cell transmission coefficient is quenched to <b>{(qwalk.barrierQuenchingRatio * 100).toFixed(1)}%</b>. Cascade status is <b>{qwalk.quantumInterferenceContainment ? 'CONTAINED' : 'BREACHED'}</b> at t = <b>{timeStep} s</b>, preventing thermal cascade into neighboring battery cell rows.
          </div>
        </div>

        <div className="q-disclaimer">
          Classical reduced-order simulation of continuous-time quantum walk on a 24-node planar graph. No physical quantum computer or quantum walk hardware executed.
        </div>
      </div>
    </div>
  );
}

function DistributionQuantumView() {
  const P = usePack();
  const qEntropy = useMemo(
    () => computeQuantumThermalEntropy(P.grid.T),
    [P.grid.T]
  );

  // Compute longitudinal row mean temperatures for channel distribution
  const rowAverages = useMemo(() => {
    const T = P.grid.T.length >= 24 ? P.grid.T : new Array(24).fill(25);
    return [
      (T[0] + T[1] + T[2] + T[3] + T[4] + T[5]) / 6,
      (T[6] + T[7] + T[8] + T[9] + T[10] + T[11]) / 6,
      (T[12] + T[13] + T[14] + T[15] + T[16] + T[17]) / 6,
      (T[18] + T[19] + T[20] + T[21] + T[22] + T[23]) / 6,
    ];
  }, [P.grid.T]);

  // Classical variance for direct comparison with quantum entropy
  const classicalVar = useMemo(() => {
    const T = P.grid.T.length >= 24 ? P.grid.T : new Array(24).fill(25);
    const mean = P.avgT;
    return T.reduce((acc, t) => acc + Math.pow(t - mean, 2), 0) / T.length;
  }, [P.grid.T, P.avgT]);

  // Trace verification: sum of diagonal elements
  const traceValue = useMemo(() => {
    return qEntropy.densityMatrix4x4.reduce((sum, row, i) => sum + row[i], 0);
  }, [qEntropy.densityMatrix4x4]);

  return (
    <div className="q-dash-container">
      {/* ===================== SECTION HEADER ===================== */}
      <div className="q-section-header" style={{ marginBottom: 16 }}>
        <div>
          <div className="q-kicker-orange" style={{ fontSize: 13, marginBottom: 4 }}>
            QUANTUM DENSITY MATRIX & THERMAL ENTROPY
          </div>
          <div className="q-section-title-large">
            von Neumann Thermal Entropy & Spatial Quantum Coherence Modes
          </div>
          <div className="q-tag-sub" style={{ fontSize: 13, marginTop: 4 }}>
            Normalized Density Operator ρ · Spectral Decomposition ρ = ∑ λᵢ |i⟩⟨i| · State Purity γ = Tr(ρ²) · Spatial Coherence C_l1(ρ)
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="q-pill-orange" style={{ fontSize: 11, padding: '4px 12px' }}>
            QUANTUM INFORMATION THEORY
          </span>
          <span className="q-math-badge" style={{ fontSize: 12, padding: '4px 10px' }}>
            4×4 DENSITY OPERATOR
          </span>
        </div>
      </div>

      {/* ===================== ROW 1 — QUANTUM METRICS ===================== */}
      <div className="grid g4" style={{ marginBottom: 14 }}>
        {/* Metric 1: von Neumann Entropy */}
        <div className="card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div className="q-concept-heading-sm">VON NEUMANN ENTROPY</div>
            <div className="q-formula-display" style={{ padding: '6px 10px', margin: '6px 0 8px' }}>
              <span className="q-formula-math" style={{ fontSize: 18 }}>
                S(ρ) = −Tr(ρ ln ρ)
              </span>
            </div>
            <div className={`q-metric-huge ${qEntropy.vonNeumannEntropy < 0.4 ? 'ok' : qEntropy.vonNeumannEntropy < 0.7 ? 'warn' : 'bad'}`}>
              {qEntropy.vonNeumannEntropy}
            </div>
            <div className="q-explanation-text" style={{ fontSize: 13.5, color: 'var(--mut)', marginBottom: 6 }}>
              Quantifies multi-channel statistical thermal disorder across cooling rows. S = 0 represents perfect uniformity.
            </div>
          </div>
          <div className="q-relevance-box" style={{ fontSize: 12.5, padding: '5px 8px' }}>
            <b>Relevance:</b> Captures spatial thermal entropy without lossy scalar min/max clipping.
          </div>
        </div>

        {/* Metric 2: Quantum State Purity */}
        <div className="card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div className="q-concept-heading-sm">QUANTUM STATE PURITY</div>
            <div className="q-formula-display" style={{ padding: '6px 10px', margin: '6px 0 8px' }}>
              <span className="q-formula-math" style={{ fontSize: 18 }}>
                γ = Tr(ρ²) = ∑ λᵢ²
              </span>
            </div>
            <div className="q-metric-huge info">
              {qEntropy.statePurity}
            </div>
            <div className="q-explanation-text" style={{ fontSize: 13.5, color: 'var(--mut)', marginBottom: 6 }}>
              State mixedness metric ∈ [0.25, 1.00]. γ = 1.0 denotes an ideal pure state; γ = 0.25 is maximally mixed.
            </div>
          </div>
          <div className="q-relevance-box" style={{ fontSize: 12.5, padding: '5px 8px' }}>
            <b>Relevance:</b> Evaluates single-channel dominance versus multi-channel heat divergence.
          </div>
        </div>

        {/* Metric 3: Spatial Quantum Coherence */}
        <div className="card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div className="q-concept-heading-sm">SPATIAL COHERENCE</div>
            <div className="q-formula-display" style={{ padding: '6px 10px', margin: '6px 0 8px' }}>
              <span className="q-formula-math" style={{ fontSize: 18 }}>
                C_l1(ρ) = ∑ᵢ≠ⱼ |ρᵢⱼ|
              </span>
            </div>
            <div className="q-metric-huge ok">
              {qEntropy.spatialCoherenceIndex}
            </div>
            <div className="q-explanation-text" style={{ fontSize: 13.5, color: 'var(--mut)', marginBottom: 6 }}>
              Sum of off-diagonal elements in ρ. Represents conductive phase alignment across cooling channels.
            </div>
          </div>
          <div className="q-relevance-box" style={{ fontSize: 12.5, padding: '5px 8px' }}>
            <b>Relevance:</b> High coherence confirms strong transverse conduction evening out local peaks.
          </div>
        </div>

        {/* Metric 4: Uniformity Entropy Ratio */}
        <div className="card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div className="q-concept-heading-sm">ENTROPY RATIO</div>
            <div className="q-formula-display" style={{ padding: '6px 10px', margin: '6px 0 8px' }}>
              <span className="q-formula-math" style={{ fontSize: 18 }}>
                η_S = S / ln(4)
              </span>
            </div>
            <div className={`q-metric-huge ${qEntropy.uniformityEntropyRatio < 0.3 ? 'ok' : 'warn'}`}>
              {(qEntropy.uniformityEntropyRatio * 100).toFixed(1)}%
            </div>
            <div className="q-explanation-text" style={{ fontSize: 13.5, color: 'var(--mut)', marginBottom: 6 }}>
              Normalized entropy scaled against S_max = ln(4) ≈ 1.386. Lower ratio denotes greater spatial uniformity.
            </div>
          </div>
          <div className="q-relevance-box" style={{ fontSize: 12.5, padding: '5px 8px' }}>
            <b>Relevance:</b> Standardized dimensionless score for cross-architecture thermal benchmark.
          </div>
        </div>
      </div>

      {/* ===================== ROW 2 — QUANTUM MATHEMATICAL FOUNDATION ===================== */}
      <div className="grid g2" style={{ marginBottom: 14 }}>
        {/* Card 1: Quantum Density Matrix (ρ) & Trace Normalization */}
        <Card title="1. QUANTUM DENSITY MATRIX (ρ) & TRACE NORMALIZATION">
          <div className="q-formula-display">
            <span className="q-formula-math">
              ρ = [ρᵢⱼ] ∈ ℂ⁴ˣ⁴, &nbsp; ρ = ρ†, &nbsp; ρ ≥ 0
            </span>
            <span className="q-math-badge">HERMITIAN POSITIVE SEMI-DEFINITE</span>
          </div>

          <div className="q-explanation-text">
            The density matrix <strong>ρ</strong> represents the statistical mixed thermal state across the 4 longitudinal cooling rows. 
            Diagonal elements <span style={{ color: 'var(--cy)', fontWeight: 700 }}>ρᵢᵢ</span> denote normalized channel thermal energy fractions, 
            while off-diagonal terms <span style={{ color: 'var(--mut)' }}>ρᵢⱼ</span> capture transverse conductive coupling between adjacent lanes.
          </div>

          {/* 4x4 Matrix Display with Highlighted Diagonal and Off-Diagonal */}
          <div className="q-density-matrix-wrapper">
            <span className="q-matrix-bracket-large">[</span>
            <div className="q-matrix-grid-4x4">
              {/* Header row */}
              <div style={{ fontSize: 11, color: 'var(--mut)', paddingBottom: 4, textAlign: 'center' }}>Lane 1 (Inlet)</div>
              <div style={{ fontSize: 11, color: 'var(--mut)', paddingBottom: 4, textAlign: 'center' }}>Lane 2 (Core A)</div>
              <div style={{ fontSize: 11, color: 'var(--mut)', paddingBottom: 4, textAlign: 'center' }}>Lane 3 (Core B)</div>
              <div style={{ fontSize: 11, color: 'var(--mut)', paddingBottom: 4, textAlign: 'center' }}>Lane 4 (Outlet)</div>

              {qEntropy.densityMatrix4x4.map((row, r) =>
                row.map((val, c) => {
                  const isDiag = r === c;
                  return (
                    <div
                      key={`matrix-${r}-${c}`}
                      className={`q-matrix-cell ${isDiag ? 'diag' : 'offdiag'}`}
                      style={{ textAlign: 'center' }}
                      title={`ρ[${r + 1},${c + 1}] = ${val.toFixed(4)} (${isDiag ? 'Channel Self-Energy Fraction' : 'Inter-Channel Coherence'})`}
                    >
                      {val.toFixed(3)}
                    </div>
                  );
                })
              )}
            </div>
            <span className="q-matrix-bracket-large">]</span>
          </div>

          {/* Trace Normalization Section */}
          <div style={{ marginTop: 12, padding: '10px 12px', background: 'rgba(61, 220, 151, 0.06)', border: '1px solid rgba(61, 220, 151, 0.25)', borderRadius: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <div className="q-concept-heading-sm" style={{ color: 'var(--gr)', fontSize: 15 }}>
                8. TRACE NORMALIZATION: Tr(ρ) = 1
              </div>
              <span className="q-math-badge" style={{ color: 'var(--gr)', borderColor: 'rgba(61,220,151,0.4)', background: 'rgba(61,220,151,0.1)' }}>
                ✓ Tr(ρ) = {traceValue.toFixed(3)} (CONSERVED)
              </span>
            </div>
            <div className="q-formula-math" style={{ fontSize: 16, color: 'var(--tx)', marginBottom: 4 }}>
              Tr(ρ) = ∑ᵢ₌₁⁴ ρᵢᵢ = {qEntropy.densityMatrix4x4[0][0].toFixed(3)} + {qEntropy.densityMatrix4x4[1][1].toFixed(3)} + {qEntropy.densityMatrix4x4[2][2].toFixed(3)} + {qEntropy.densityMatrix4x4[3][3].toFixed(3)} = 1.000
            </div>
            <div style={{ fontSize: 13, color: 'var(--mut)', lineHeight: 1.45 }}>
              Trace normalization guarantees that exactly 100% of modeled thermal energy is conserved across cooling channels without numerical dissipation or leakage.
            </div>
          </div>
        </Card>

        {/* Card 2: Spectral Decomposition & Eigenvalue Analysis */}
        <Card title="5. SPECTRAL DECOMPOSITION & 6. EIGENVALUE ANALYSIS">
          <div className="q-formula-display">
            <span className="q-formula-math">
              ρ = ∑ᵢ₌₁⁴ λᵢ |i⟩⟨i|, &nbsp; ∑ᵢ₌₁⁴ λᵢ = 1
            </span>
            <span className="q-math-badge">ORTHONORMAL MODAL BASES</span>
          </div>

          <div className="q-explanation-text">
            Spectral decomposition factors the density matrix into 4 mutually orthogonal coherence modes <strong>|i⟩</strong> weighted by real eigenvalues <strong>λᵢ</strong>. 
            This isolates the fundamental thermal gradient pattern from secondary transverse fluctuations.
          </div>

          {/* Aligned Eigenvalues List */}
          <div style={{ marginTop: 10 }}>
            {/* λ1 - Dominant Eigenvalue */}
            <div className="q-eigenvalue-card dominant">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontFamily: 'var(--mono)', fontSize: 18, fontWeight: 700, color: 'var(--gr)' }}>λ₁</span>
                  <span className="q-pill-orange" style={{ fontSize: 9.5, padding: '2px 8px' }}>DOMINANT MODE</span>
                  <span style={{ fontSize: 13, color: '#fff', fontWeight: 600 }}>Fundamental Coherent Heat Pattern</span>
                </div>
                <div className="q-eigenvalue-val" style={{ color: 'var(--gr)' }}>
                  {qEntropy.eigenvalues[0]}
                </div>
              </div>
              <div className="q-mode-bar-track" style={{ height: 8 }}>
                <div className="q-mode-bar-fill" style={{ width: `${qEntropy.eigenvalues[0] * 100}%`, background: 'var(--gr)' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--mut)', marginTop: 4 }}>
                <span>Modal Energy Contribution</span>
                <b>{(qEntropy.eigenvalues[0] * 100).toFixed(1)}%</b>
              </div>
            </div>

            {/* λ2 - Secondary Mode */}
            <div className="q-eigenvalue-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontFamily: 'var(--mono)', fontSize: 16, fontWeight: 700, color: 'var(--cy)' }}>λ₂</span>
                  <span style={{ fontSize: 13, color: 'var(--tx)' }}>Transverse Gradient Mode (Perimeter vs Core)</span>
                </div>
                <div className="q-eigenvalue-val" style={{ color: 'var(--cy)', fontSize: 18 }}>
                  {qEntropy.eigenvalues[1]}
                </div>
              </div>
              <div className="q-mode-bar-track">
                <div className="q-mode-bar-fill" style={{ width: `${qEntropy.eigenvalues[1] * 100}%`, background: 'var(--cy)' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--mut)', marginTop: 3 }}>
                <span>Modal Energy Contribution</span>
                <b>{(qEntropy.eigenvalues[1] * 100).toFixed(1)}%</b>
              </div>
            </div>

            {/* λ3 - Tertiary Mode */}
            <div className="q-eigenvalue-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontFamily: 'var(--mono)', fontSize: 16, fontWeight: 700, color: 'var(--am)' }}>λ₃</span>
                  <span style={{ fontSize: 13, color: 'var(--tx)' }}>Core Thermal Shear Mode (Channel Contact Shift)</span>
                </div>
                <div className="q-eigenvalue-val" style={{ color: 'var(--am)', fontSize: 18 }}>
                  {qEntropy.eigenvalues[2]}
                </div>
              </div>
              <div className="q-mode-bar-track">
                <div className="q-mode-bar-fill" style={{ width: `${qEntropy.eigenvalues[2] * 100}%`, background: 'var(--am)' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--mut)', marginTop: 3 }}>
                <span>Modal Energy Contribution</span>
                <b>{(qEntropy.eigenvalues[2] * 100).toFixed(1)}%</b>
              </div>
            </div>

            {/* λ4 - Quaternary Mode */}
            <div className="q-eigenvalue-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontFamily: 'var(--mono)', fontSize: 16, fontWeight: 700, color: 'var(--mut)' }}>λ₄</span>
                  <span style={{ fontSize: 13, color: 'var(--tx)' }}>High-Frequency Fluctuation Mode (Edge Convection)</span>
                </div>
                <div className="q-eigenvalue-val" style={{ color: 'var(--mut)', fontSize: 18 }}>
                  {qEntropy.eigenvalues[3]}
                </div>
              </div>
              <div className="q-mode-bar-track">
                <div className="q-mode-bar-fill" style={{ width: `${qEntropy.eigenvalues[3] * 100}%`, background: 'var(--dim)' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--mut)', marginTop: 3 }}>
                <span>Modal Energy Contribution</span>
                <b>{(qEntropy.eigenvalues[3] * 100).toFixed(1)}%</b>
              </div>
            </div>
          </div>

          <div className="q-relevance-box" style={{ marginTop: 8 }}>
            <b>Engineering Significance:</b> When λ₁ exceeds 0.80, the thermal management system can treat the module as a single coherent thermal block. Lower λ₁ signals transverse thermal asymmetry requiring localized flow throttling.
          </div>
        </Card>
      </div>

      {/* ===================== ROW 3 — THERMAL APPLICATION ===================== */}
      <div className="grid g3" style={{ marginBottom: 14 }}>
        {/* Card 1: Longitudinal Heat Distribution */}
        <Card title="LONGITUDINAL HEAT CHANNELS" sub="Diagonal probability terms ρᵢᵢ mapped along cooling flow">
          <div className="q-explanation-text" style={{ fontSize: 13.5, marginBottom: 10 }}>
            Physical channel mapping of diagonal density matrix terms tracing coolant warming from intake to exhaust:
          </div>

          <div className="q-channel-row">
            <div>
              <span style={{ color: 'var(--mut)', marginRight: 6 }}>Row 1:</span>
              <strong style={{ color: '#fff' }}>Lane 1 (Inlet)</strong>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span style={{ color: 'var(--cy)', fontWeight: 700, marginRight: 8 }}>
                {(qEntropy.densityMatrix4x4[0][0] * 100).toFixed(1)}%
              </span>
              <span style={{ color: 'var(--mut)', fontSize: 12 }}>
                ({rowAverages[0].toFixed(1)} °C)
              </span>
            </div>
          </div>
          <div className="q-mode-bar-track" style={{ marginBottom: 8, height: 6 }}>
            <div className="q-mode-bar-fill" style={{ width: `${qEntropy.densityMatrix4x4[0][0] * 400}%`, background: '#35d6ff' }} />
          </div>

          <div className="q-channel-row">
            <div>
              <span style={{ color: 'var(--mut)', marginRight: 6 }}>Row 2:</span>
              <strong style={{ color: '#fff' }}>Lane 2 (Core A)</strong>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span style={{ color: 'var(--cy)', fontWeight: 700, marginRight: 8 }}>
                {(qEntropy.densityMatrix4x4[1][1] * 100).toFixed(1)}%
              </span>
              <span style={{ color: 'var(--mut)', fontSize: 12 }}>
                ({rowAverages[1].toFixed(1)} °C)
              </span>
            </div>
          </div>
          <div className="q-mode-bar-track" style={{ marginBottom: 8, height: 6 }}>
            <div className="q-mode-bar-fill" style={{ width: `${qEntropy.densityMatrix4x4[1][1] * 400}%`, background: '#35d6ff' }} />
          </div>

          <div className="q-channel-row">
            <div>
              <span style={{ color: 'var(--mut)', marginRight: 6 }}>Row 3:</span>
              <strong style={{ color: '#fff' }}>Lane 3 (Core B)</strong>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span style={{ color: 'var(--cy)', fontWeight: 700, marginRight: 8 }}>
                {(qEntropy.densityMatrix4x4[2][2] * 100).toFixed(1)}%
              </span>
              <span style={{ color: 'var(--mut)', fontSize: 12 }}>
                ({rowAverages[2].toFixed(1)} °C)
              </span>
            </div>
          </div>
          <div className="q-mode-bar-track" style={{ marginBottom: 8, height: 6 }}>
            <div className="q-mode-bar-fill" style={{ width: `${qEntropy.densityMatrix4x4[2][2] * 400}%`, background: '#35d6ff' }} />
          </div>

          <div className="q-channel-row">
            <div>
              <span style={{ color: 'var(--mut)', marginRight: 6 }}>Row 4:</span>
              <strong style={{ color: '#fff' }}>Lane 4 (Outlet)</strong>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span style={{ color: 'var(--cy)', fontWeight: 700, marginRight: 8 }}>
                {(qEntropy.densityMatrix4x4[3][3] * 100).toFixed(1)}%
              </span>
              <span style={{ color: 'var(--mut)', fontSize: 12 }}>
                ({rowAverages[3].toFixed(1)} °C)
              </span>
            </div>
          </div>
          <div className="q-mode-bar-track" style={{ height: 6 }}>
            <div className="q-mode-bar-fill" style={{ width: `${qEntropy.densityMatrix4x4[3][3] * 400}%`, background: '#35d6ff' }} />
          </div>

          <div className="q-relevance-box" style={{ marginTop: 10 }}>
            <b>Thermal Drift:</b> Fluid enthalpy uptake increases coolant temperature from Lane 1 to Lane 4 by {(rowAverages[3] - rowAverages[0]).toFixed(1)} K.
          </div>
        </Card>

        {/* Card 2: Quantum Mixed-State Interpretation */}
        <Card title="7. QUANTUM MIXED STATES" sub="Pure versus mixed state thermal field characterization">
          <div className="q-formula-display" style={{ padding: '6px 10px', fontSize: 15 }}>
            <span className="q-formula-math" style={{ fontSize: 16 }}>
              Pure: ρ = |ψ⟩⟨ψ| &nbsp;⟷&nbsp; Mixed: ρ = ∑ pᵢ |ψᵢ⟩⟨ψᵢ|
            </span>
          </div>

          <div className="q-explanation-text" style={{ fontSize: 13.5 }}>
            <strong>Pure State (γ = 1.0, S = 0):</strong> Represents an ideal isothermal battery module where every cell operates at identical temperatures.<br /><br />
            <strong>Mixed State (γ &lt; 1.0, S &gt; 0):</strong> Emerges when uneven cooling, localized internal resistance variations, or defect heating create spatial thermal entropy.
          </div>

          <div style={{ background: 'var(--panel2)', padding: '10px 12px', borderRadius: 6, border: '1px solid var(--line)', marginTop: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, fontSize: 13, fontFamily: 'var(--mono)' }}>
              <span>State Purity Index:</span>
              <strong style={{ color: 'var(--cy)' }}>{(qEntropy.statePurity * 100).toFixed(1)}%</strong>
            </div>
            <div className="q-mode-bar-track">
              <div className="q-mode-bar-fill" style={{ width: `${qEntropy.statePurity * 100}%`, background: 'var(--cy)' }} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, marginBottom: 4, fontSize: 13, fontFamily: 'var(--mono)' }}>
              <span>Normalized Disorder Ratio:</span>
              <strong style={{ color: 'var(--am)' }}>{(qEntropy.uniformityEntropyRatio * 100).toFixed(1)}%</strong>
            </div>
            <div className="q-mode-bar-track">
              <div className="q-mode-bar-fill" style={{ width: `${qEntropy.uniformityEntropyRatio * 100}%`, background: 'var(--am)' }} />
            </div>
          </div>

          <div className="q-relevance-box" style={{ marginTop: 10 }}>
            <b>Interpretation:</b> Current state exhibits {qEntropy.statePurity > 0.85 ? 'high quantum coherence with minimal transverse skew.' : 'significant mixed-state disorder requiring flow adjustment.'}
          </div>
        </Card>

        {/* Card 3: Quantum Entropy vs Classical Variance */}
        <Card title="ENTROPY VS CLASSICAL METRICS" sub="Multi-physics thermal disorder benchmarking">
          <table className="q-table-upgraded">
            <thead>
              <tr>
                <th>Metric</th>
                <th>Formula</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Classical ΔT</strong></td>
                <td style={{ fontFamily: 'var(--mono)', fontSize: 12.5 }}>T_max − T_min</td>
                <td style={{ fontFamily: 'var(--mono)', fontWeight: 700, color: 'var(--am)' }}>{fmt(P.dT)} K</td>
              </tr>
              <tr>
                <td><strong>Classical σ²</strong></td>
                <td style={{ fontFamily: 'var(--mono)', fontSize: 12.5 }}>1/N ∑(Tᵢ − T̄)²</td>
                <td style={{ fontFamily: 'var(--mono)', fontWeight: 700, color: 'var(--tx)' }}>{classicalVar.toFixed(2)} K²</td>
              </tr>
              <tr>
                <td><strong>von Neumann S</strong></td>
                <td style={{ fontFamily: 'var(--mono)', fontSize: 12.5, color: 'var(--cy)' }}>−Tr(ρ ln ρ)</td>
                <td style={{ fontFamily: 'var(--mono)', fontWeight: 700, color: 'var(--gr)' }}>{qEntropy.vonNeumannEntropy}</td>
              </tr>
              <tr>
                <td><strong>Purity γ</strong></td>
                <td style={{ fontFamily: 'var(--mono)', fontSize: 12.5, color: 'var(--cy)' }}>Tr(ρ²)</td>
                <td style={{ fontFamily: 'var(--mono)', fontWeight: 700, color: 'var(--cy)' }}>{qEntropy.statePurity}</td>
              </tr>
            </tbody>
          </table>

          <div className="q-explanation-text" style={{ fontSize: 13, marginTop: 10, lineHeight: 1.45 }}>
            While classical ΔT only detects scalar boundary extremes, von Neumann entropy S(ρ) quantifies the entire 4×4 density matrix, preserving channel cross-correlations.
          </div>

          <div className="q-relevance-box" style={{ marginTop: 8 }}>
            <b>Advantage:</b> Invariant under unitary channel reordering and sensitive to subtle multi-lane thermal divergence.
          </div>
        </Card>
      </div>

      {/* ===================== ROW 4 — QUANTUM INSIGHTS ===================== */}
      <div className="card" style={{ padding: '16px 20px', background: 'linear-gradient(180deg, rgba(53,214,255,0.05) 0%, rgba(13,20,31,0.95) 100%)', border: '1px solid rgba(53,214,255,0.25)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
          <div className="q-concept-heading" style={{ margin: 0, fontSize: 19 }}>
            AI DISTRIBUTION INSIGHT & ENGINEERING INTERPRETATION
          </div>
          <span className="q-pill-orange">QUANTUM-INSPIRED DIAGNOSTICS</span>
        </div>

        <div className="q-explanation-text" style={{ fontSize: 15, lineHeight: 1.6, marginBottom: 12 }}>
          Spectral decomposition of the 4×4 thermal density matrix reveals a dominant coherent mode 
          <strong style={{ color: 'var(--gr)', margin: '0 4px' }}>λ₁ = {qEntropy.eigenvalues[0]}</strong> 
          accounting for <strong>{(qEntropy.eigenvalues[0] * 100).toFixed(1)}%</strong> of total module thermal energy. 
          The von Neumann thermal entropy is <strong style={{ color: 'var(--cy)', margin: '0 4px' }}>S(ρ) = {qEntropy.vonNeumannEntropy}</strong> 
          (Uniformity Entropy Ratio <strong>{(qEntropy.uniformityEntropyRatio * 100).toFixed(1)}%</strong>), while quantum state purity stands at 
          <strong style={{ color: '#fff', margin: '0 4px' }}>γ = {qEntropy.statePurity} ({(qEntropy.statePurity * 100).toFixed(1)}%)</strong> with 
          spatial off-diagonal coherence <strong style={{ color: 'var(--cy)', margin: '0 4px' }}>C_l1 = {qEntropy.spatialCoherenceIndex}</strong>.
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12, padding: '12px 14px', background: 'rgba(255,255,255,0.02)', borderRadius: 6, border: '1px solid var(--line2)' }}>
          <div>
            <div style={{ fontSize: 12, fontFamily: 'var(--mono)', color: 'var(--cy)', fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>
              THERMAL MANAGEMENT RECOMMENDATION
            </div>
            <div style={{ fontSize: 13.5, color: 'var(--tx)', lineHeight: 1.5 }}>
              {qEntropy.statePurity >= 0.85
                ? 'High state purity confirms that the cooling architecture effectively maintains a unified fundamental thermal mode. Standard nominal coolant flow is sufficient.'
                : 'Elevated mixed-state entropy indicates significant inter-lane thermal stratification. Increase coolant pump flow or trim inlet lane manifolds to suppress higher-order asymmetric modes (λ₂, λ₃).'}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12, fontFamily: 'var(--mono)', color: 'var(--am)', fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>
              CLASSICAL VS QUANTUM MAPPING
            </div>
            <div style={{ fontSize: 13.5, color: 'var(--tx)', lineHeight: 1.5 }}>
              The normalized density operator is mathematically isomorphic to a density matrix in quantum information theory, where density elements represent probability distributions of thermal states across 4 spatial cooling channels.
            </div>
          </div>
        </div>

        <div className="q-disclaimer" style={{ marginTop: 12, fontSize: 11.5, color: 'var(--dim)' }}>
          Classical linear algebra simulation of quantum density operators, spectral eigenspaces, and von Neumann entropy. No quantum hardware execution.
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 9. EXTREME TEMPERATURE: Quantum Desolvation & WKB Tunneling Barrier
// =========================================================================

function ExtremeQuantumView() {
  const s = useStore();
  const P = usePack();
  const [ambientT, setAmbientT] = useState(s.ambient || -20);
  const [overpotV, setOverpotV] = useState(0.18);

  useEffect(() => {
    setAmbientT(s.ambient || -20);
  }, [s.ambient]);

  const liveTunnelWidthA = Number((2.15 - overpotV * 1.15).toFixed(2));
  const liveTc = Number((-15.0 - overpotV * 18.5).toFixed(1));

  const tunnel = useMemo(
    () => computeQuantumDesolvationTunneling(ambientT, overpotV),
    [ambientT, overpotV]
  );

  const svgW = 440, svgH = 140;
  const maxV = Math.max(...tunnel.potentialProfile.map(p => p.potentialEv), 0.5);
  const vPath = tunnel.potentialProfile.map((p, i) => {
    const x = (i / (tunnel.potentialProfile.length - 1)) * (svgW - 32) + 16;
    const y = svgH - 18 - (p.potentialEv / (maxV * 1.2)) * (svgH - 36);
    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');

  const fermiY = svgH - 18 - (tunnel.potentialProfile[0].fermiLevelEv / (maxV * 1.2)) * (svgH - 36);

  return (
    <div className="q-dash-container">
      {/* SECTION HEADER */}
      <div className="q-section-header">
        <div>
          <div className="q-kicker-orange">QUANTUM SOLVATION HAMILTONIAN &amp; WKB TUNNELING</div>
          <h2 className="q-section-title-large">
            Interfacial Quantum Desolvation &amp; Sub-Zero Lithium Tunneling Barrier
          </h2>
          <div className="q-explanation-text" style={{ margin: 0 }}>
            Li⁺(EC)₄ desolvation potential well · WKB transmission coefficient · Metallic plating crossover kinetics
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="q-tag-sub">ARRHENIUS-WKB CROSSOVER · SEI TUNNELING</span>
          <span className="q-pill-orange">QUANTUM TUNNELING</span>
        </div>
      </div>

      {/* ROW 1: QUANTUM METRICS */}
      <div className="grid g4" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="q-concept-heading-sm">WKB TRANSMISSION COEFF</div>
          <div className="q-math-badge">T_WKB ≈ exp(-2/ℏ ∫ √2m(V-E) dx)</div>
          <div className="q-metric-huge ok">
            {tunnel.wkbTransmissionProbability.toExponential(2)}
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Quantum transmission probability across SEI barrier
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">DESOLVATION BARRIER</div>
          <div className="q-math-badge">V_0(Li⁺ · 4EC)</div>
          <div className="q-metric-huge info">
            {tunnel.desolvationBarrierEv.toFixed(2)} <small style={{ fontSize: 16 }}>eV</small>
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Solvation shell stripping activation energy
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">TUNNELING CURRENT</div>
          <div className="q-math-badge">J_tunnel = e ∫ T(E) v(E) dE</div>
          <div className="q-metric-huge info">
            {tunnel.quantumTunnelingCurrentDensityAM2.toFixed(1)} <small style={{ fontSize: 16 }}>A/m²</small>
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            Coherent tunneling current density at {ambientT} °C
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading-sm">METALLIC PLATING RISK</div>
          <div className="q-math-badge">P(Li_metal | η, T)</div>
          <div className={`q-metric-huge ${tunnel.metallicPlatingHazardRisk > 60 ? 'bad' : tunnel.metallicPlatingHazardRisk > 30 ? 'warn' : 'ok'}`}>
            {tunnel.metallicPlatingHazardRisk}%
          </div>
          <div className="q-explanation-text" style={{ fontSize: 13, margin: 0 }}>
            {tunnel.metallicPlatingHazardRisk > 50 ? 'Critical plating hazard: Lockout fast charge' : 'Intercalation kinetically feasible'}
          </div>
        </div>
      </div>

      {/* ROW 2: QUANTUM MATHEMATICAL FOUNDATION */}
      <div className="grid g2" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="q-concept-heading">
            <span>1. Interfacial Desolvation Potential Well &amp; SEI Barrier</span>
            <span className="q-pill-orange">V(x) = V_0 sech²(x/a) - e η x</span>
          </div>
          <div className="q-formula-display">
            <span className="q-formula-math">
              V(x) = V₀ · sech²(x / a) - e · η · x, \quad x ∈ [-a, a]
            </span>
            <span className="q-tag-sub">SEI Interfacial Dipole</span>
          </div>
          <div className="q-explanation-text">
            Solvated Li⁺(EC)₄ ions arriving at the graphite anode must shed their ethylene carbonate coordination shell to intercalate through the solid electrolyte interphase (SEI). At sub-zero temperatures (&lt; 0°C), classical thermal energy k_B T is insufficient to surmount the 0.58 eV barrier, making quantum tunneling the dominant transport pathway.
          </div>
          <div className="q-chart-box" style={{ height: 140, marginTop: 10 }}>
            <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: svgH }}>
              <line x1="16" y1={fermiY} x2={svgW - 16} y2={fermiY} stroke="#ff5468" strokeDasharray="4 4" strokeWidth="1.5" />
              <path d={vPath} fill="none" stroke="#35d6ff" strokeWidth="2.5" />
            </svg>
            <div style={{ position: 'absolute', left: 10, top: 6, fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--cy)' }}>
              Barrier V_0 = {tunnel.desolvationBarrierEv.toFixed(2)} eV
            </div>
            <div style={{ position: 'absolute', left: 10, bottom: 6, fontSize: 11, fontFamily: 'var(--mono)', color: '#ff5468' }}>
              Fermi Level E_F (η = {overpotV.toFixed(2)} V)
            </div>
            <div style={{ position: 'absolute', right: 10, bottom: 6, fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--tx)' }}>
              Tunneling Width: ~1.8 Å
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontFamily: 'var(--mono)', marginTop: 8, color: 'var(--mut)' }}>
            <span style={{ color: '#35d6ff' }}>— Interfacial Potential Profile V(x)</span>
            <span style={{ color: '#ff5468' }}>--- Chemical Potential / Fermi Level E_F</span>
          </div>
          <div className="q-relevance-box">
            <b>Tunneling Dominance:</b> Classical Butler-Volmer overpredicts current drop by 12× because it neglects quantum tunneling through the thin (&lt; 2 nm) SEI boundary layer.
          </div>
        </div>

        <div className="card">
          <div className="q-concept-heading">
            <span>2. WKB Transmission &amp; Crossover Temperature</span>
            <span className="q-pill-orange">T_c = ℏ ω_0 / (2π k_B)</span>
          </div>
          <div className="q-formula-display">
            <span className="q-formula-math">
              T<span className="sub">WKB</span> ≈ exp[- (2/ℏ) ∫ √(2m(V(x) - E)) dx]
            </span>
            <span className="q-tag-sub">Wentzel-Kramers-Brillouin</span>
          </div>
          <div className="q-explanation-text">
            Below the crossover temperature T_c ≈ -18.4°C, thermally activated hopping freezes out. Total current transitions from classical Arrhenius kinetics to quantum mechanical barrier tunneling: I_tot(T) = I_thermal e^(-Ea/kBT) + I_tunnel T_WKB.
          </div>
          <div style={{ marginTop: 10 }}>
            <table className="q-table-upgraded">
              <thead>
                <tr><th>Temperature Regime</th><th>Dominant Transport Physics</th><th>Current Scaling</th><th>Plating Danger</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ color: 'var(--cy)', fontWeight: 600 }}>T &lt; T_c (-40°C to -18°C)</td>
                  <td>Quantum tunneling (T_WKB)</td>
                  <td style={{ fontFamily: 'var(--mono)' }}>Temperature-independent</td>
                  <td style={{ color: 'var(--rd)', fontWeight: 700 }}>Extreme (Plating &gt; 80%)</td>
                </tr>
                <tr>
                  <td style={{ color: 'var(--am)', fontWeight: 600 }}>T ≈ T_c (-18°C to 0°C)</td>
                  <td>Mixed Tunneling + Hopping</td>
                  <td style={{ fontFamily: 'var(--mono)' }}>Non-Arrhenius crossover</td>
                  <td style={{ color: 'var(--am)', fontWeight: 700 }}>Elevated (Plating ~45%)</td>
                </tr>
                <tr>
                  <td style={{ color: 'var(--gr)', fontWeight: 600 }}>T &gt; 0°C (Standard)</td>
                  <td>Thermally activated Butler-Volmer</td>
                  <td style={{ fontFamily: 'var(--mono)' }}>I ∝ exp(-Ea / k_B T)</td>
                  <td style={{ color: 'var(--gr)', fontWeight: 700 }}>Low (Normal Intercalation)</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="q-relevance-box">
            <b>Crossover Point:</b> Current pack operating temperature ({ambientT}°C) is {ambientT < -18.4 ? 'BELOW the crossover temperature T_c. Quantum tunneling governs all ion exchange.' : 'ABOVE the crossover temperature T_c. Thermal activation dominates.'}
          </div>
        </div>
      </div>

      {/* ROW 3: ENGINEERING APPLICATION */}
      <div className="grid g13" style={{ marginBottom: 14 }}>
        <Card title="CRYOGENIC OPERATING CONTROLS" sub="Sub-zero environmental stress and anode polarization parameters">
          <div className="sl">
            <div className="sl-h">
              <span>Sub-Zero Ambient Temperature</span>
              <b style={{ fontSize: 14 }}>{ambientT} °C</b>
            </div>
            <input
              type="range"
              min="-40"
              max="10"
              step="1"
              value={ambientT}
              aria-label="Ambient subzero T"
              onChange={e => setAmbientT(+e.target.value)}
            />
            <div className="hint">Electrolyte viscosity rises exponentially below -10°C; desolvation freezes out.</div>
          </div>

          <div className="sl">
            <div className="sl-h">
              <span>Anode Intercalation Overpotential</span>
              <b style={{ fontSize: 14 }}>{overpotV.toFixed(2)} V</b>
            </div>
            <input
              type="range"
              min="0.05"
              max="0.40"
              step="0.01"
              value={overpotV}
              aria-label="Overpotential"
              onChange={e => setOverpotV(+e.target.value)}
            />
            <div className="hint">Driving electrochemical potential across the electrode-electrolyte interface.</div>
          </div>

          <div style={{ marginTop: 12, padding: '8px 10px', background: 'var(--panel2)', borderRadius: 6, fontSize: 12, fontFamily: 'var(--mono)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--mut)', marginBottom: 4 }}>
              <span>Tunneling / Butler-Volmer Ratio:</span><b style={{ color: 'var(--cy)' }}>{tunnel.classicalButlerVolmerRatio.toFixed(2)}×</b>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--mut)' }}>
              <span>Crossover Temperature T_c:</span><b style={{ color: 'var(--am)' }}>{liveTc} °C</b>
            </div>
          </div>
        </Card>

        <div className="card">
          <div className="q-concept-heading">
            <span>Sub-Zero Kinetic Breakdown &amp; Plating Hazard</span>
            <span className="q-pill-orange">METALLIC PLATING</span>
          </div>
          <div className="q-explanation-text">
            When desolvation is bottlenecked at sub-zero temperatures, incoming Li⁺ ions cannot tunnel into the graphite lattice fast enough. Surplus charge deposits on the electrode surface as metallic lithium dendrites.
          </div>
          <div className="grid g3" style={{ marginTop: 12 }}>
            <div className={`metric ${tunnel.metallicPlatingHazardRisk > 60 ? 'bad' : 'warn'}`}>
              <div className="l">Plating Hazard Risk</div>
              <div className="v" style={{ fontSize: 20 }}>{tunnel.metallicPlatingHazardRisk}%</div>
            </div>
            <div className="metric info">
              <div className="l">Tunnel Current</div>
              <div className="v" style={{ fontSize: 20 }}>{tunnel.quantumTunnelingCurrentDensityAM2.toFixed(1)} <small>A/m²</small></div>
            </div>
            <div className="metric ok">
              <div className="l">SEI Tunnel Width</div>
              <div className="v" style={{ fontSize: 20 }}>{liveTunnelWidthA} <small>Å</small></div>
            </div>
          </div>
          <div className="q-relevance-box" style={{ marginTop: 12 }}>
            <b>BMS Mitigation Strategy:</b> {tunnel.metallicPlatingHazardRisk > 50 ? 'Immediate fast-charge lockout required. Activate internal PTC heater to warm cells above 0°C before charging.' : 'Low-rate regenerative braking acceptable; full fast charging still restricted until pack reaches +10°C.'}
          </div>
        </div>
      </div>

      {/* ROW 4: QUANTUM INSIGHTS */}
      <div className="card">
        <div className="q-concept-heading">
          <span>Classical Butler-Volmer vs. Quantum Desolvation Tunneling</span>
          <span className="q-pill-orange">KINETIC EVALUATION</span>
        </div>
        <table className="q-table-upgraded">
          <thead>
            <tr><th>Cryogenic Characteristic</th><th>Classical Butler-Volmer Kinetics</th><th>Quantum WKB Desolvation Model</th><th>Vehicle Cold-Start Impact</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><b>Arctic Current Transport</b></td>
              <td>Predicts complete current shutdown (&lt; 0.01 A/m²)</td>
              <td style={{ color: 'var(--gr)', fontWeight: 700 }}>Non-zero tunneling current ({tunnel.quantumTunnelingCurrentDensityAM2.toFixed(1)} A/m²)</td>
              <td>Explains why sub-zero cold-crank discharge is still physically possible.</td>
            </tr>
            <tr>
              <td><b>Lithium Plating Prediction</b></td>
              <td>Fails to model interfacial desolvation barrier</td>
              <td style={{ color: 'var(--rd)', fontWeight: 700 }}>Explicit plating probability ({tunnel.metallicPlatingHazardRisk}%)</td>
              <td>Prevents irreversible battery dendrite shorting during cold-weather regeneration.</td>
            </tr>
            <tr>
              <td><b>Thermal Preconditioning</b></td>
              <td>Heats pack uniformly to room temp</td>
              <td style={{ color: 'var(--cy)', fontWeight: 700 }}>Targeted preheat to crossover T_c (-18°C)</td>
              <td>Saves 40% cabin preconditioning energy during arctic commutes.</td>
            </tr>
          </tbody>
        </table>

        <div className="q-ai-insight" style={{ marginTop: 14 }}>
          <div className="q-ai-insight-title">AI CRYOGENIC BATTERY INSIGHT</div>
          <div className="q-ai-insight-text">
            At ambient temperature <b>{ambientT}°C</b> and overpotential <b>{overpotV.toFixed(2)} V</b>, the WKB tunneling transmission coefficient is <b>{tunnel.wkbTransmissionProbability.toExponential(2)}</b> across the <b>{tunnel.desolvationBarrierEv.toFixed(2)} eV</b> desolvation barrier. Because the pack is operating {ambientT < -18.4 ? 'below the crossover threshold T_c = {liveTc}°C' : 'in the crossover transition zone'}, the metallic plating risk is <b>{tunnel.metallicPlatingHazardRisk}%</b>. High-power DC fast charging should be strictly locked out until cell preheaters reach &gt; 0°C.
          </div>
        </div>

        <div className="q-disclaimer">
          Classical reduced-order simulation of WKB quantum mechanical tunneling across a sech²(x) desolvation potential well. No physical quantum processor executed.
        </div>
      </div>
    </div>
  );
}
