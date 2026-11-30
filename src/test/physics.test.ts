import { describe, expect, it } from 'vitest';
import { DEFAULTS } from '../store';
import { derive, quickRisk } from '../derive';
import { solvePack } from '../physics/core';
import { simulateCharge } from '../physics/charging';
import { cycleLossPct, totalLoss, computeDegradationState } from '../physics/degradation';
import { simulatePropagation } from '../physics/propagation';
import { compositeProps } from '../physics/materials';
import { eig2, circuitProbs, c, normalizeState, stateProbabilities, qubitState, applyCNOT, measureShots, isHermitian, densityMatrix, densityPurity, quboFromCosts, allEnergies } from '../physics/quantum';
import { simulateRunaway, criticalHc } from '../physics/runaway';

describe('thermal physics', () => {
  it('more load → hotter; more cooling → cooler', () => {
    const a = derive({ ...DEFAULTS, loadC: 1 }), b = derive({ ...DEFAULTS, loadC: 3 }), c = derive({ ...DEFAULTS, loadC: 3, flow: 90 });
    expect(b.maxT).toBeGreaterThan(a.maxT); expect(c.maxT).toBeLessThan(b.maxT);
  });
  it('energy balance closes at steady state', () => {
    const P = derive(DEFAULTS), removed = P.grid.T.reduce((x, t, i) => x + P.hc * (t - P.grid.Tc[i]), 0);
    expect(removed).toBeLessThan(P.heat); expect(removed).toBeGreaterThan(0.6 * P.heat); // remainder leaves via ambient exposure
  });
  it('defect heats its own cell most', () => { const P = derive({ ...DEFAULTS, defect: 60 }); expect(P.hot).toBe(DEFAULTS.defectCell); });
  it('ageing: hotter and faster is worse; monotonic in cycles', () => {
    expect(cycleLossPct(1000, 45, 1, 0.8)).toBeGreaterThan(cycleLossPct(1000, 25, 1, 0.8));
    const d = { tempC: 30, cRate: 1, dod: 0.8, socAvg: 55, cyclesPerDay: 1 };
    expect(totalLoss(2000, d).total).toBeGreaterThan(totalLoss(500, d).total);

    // Advanced 3D Degradation physical metrics verification
    // TEST A: Fresh Battery
    const freshState = computeDegradationState(100, { tempC: 25, cRate: 0.5, dod: 0.2, socAvg: 50, cyclesPerDay: 1 });
    expect(freshState.soh).toBeGreaterThan(98);
    expect(freshState.seiThicknessNm).toBeLessThan(30);
    expect(freshState.crackDensityPct).toBeLessThan(2);
    expect(freshState.swellingPct).toBeLessThan(0.3);

    // TEST B: High Degradation Battery
    const degradedState = computeDegradationState(2000, { tempC: 35, cRate: 2.0, dod: 0.9, socAvg: 80, cyclesPerDay: 1 });
    expect(degradedState.soh).toBeLessThan(85);
    expect(degradedState.seiThicknessNm).toBeGreaterThan(120);
    expect(degradedState.crackDensityPct).toBeGreaterThan(15);
    expect(degradedState.swellingPct).toBeGreaterThan(1.5);
    expect(degradedState.r0IncreasePct).toBeGreaterThan(15);

    // TEST C: Temperature Impact (45°C vs 25°C)
    const hotState = computeDegradationState(1000, { tempC: 45, cRate: 1.0, dod: 0.8, socAvg: 55, cyclesPerDay: 1 });
    const normalState = computeDegradationState(1000, { tempC: 25, cRate: 1.0, dod: 0.8, socAvg: 55, cyclesPerDay: 1 });
    expect(hotState.seiThicknessNm).toBeGreaterThan(normalState.seiThicknessNm);
    expect(hotState.swellingPct).toBeGreaterThan(normalState.swellingPct);
  });
  it('charging: higher C is faster but hotter', () => {
    const base = { T0: 25, ambient: 25, coolant: 25, hc: 1.6, soh: 1, soc0: 10, protocol: 'cccv' as const, derating: true };
    const a = simulateCharge({ ...base, cRate: 1 }), b = simulateCharge({ ...base, cRate: 3 });
    expect(b.t80).toBeLessThan(a.t80); expect(b.Tpeak).toBeGreaterThan(a.Tpeak);
  });
  it('runaway only with fault + weak cooling; critical conductance is consistent', () => {
    expect(quickRisk(DEFAULTS, derive(DEFAULTS)).res.runaway).toBe(false);
    const s = { ...DEFAULTS, defect: 55, coolingFail: true, soc: 95 }, P = derive(s);
    expect(quickRisk(s, P).res.runaway).toBe(true);
    const good = derive({ ...s, coolingFail: false, flow: 80 }); expect(quickRisk({ ...s, coolingFail: false, flow: 80 }, good).res.runaway).toBe(false);
    const inp = { T0: 40, ambient: 25, coolant: 25, hc: 0.12, ha: 0.1, soc: 95, shortW: 33, extW: 0 };
    const hc = criticalHc(inp); expect(hc).toBeGreaterThan(0.12);
    expect(simulateRunaway({ ...inp, hc: hc * 1.1, baseW: 0.12 * 15 + 0.1 * 15 }).runaway).toBe(false);
  });
  it('propagation: barrier contains, SOC matters', () => {
    const cp = compositeProps(DEFAULTS.composite), b = { trigger: 9, ambient: 25, coolant: 25, hc: 1.6, gLat: cp.gLat, latentJ: cp.latentJ, soc: 70 };
    expect(simulatePropagation({ ...b, barrier: 0 }).count).toBeGreaterThan(5);
    expect(simulatePropagation({ ...b, barrier: 1 }).count).toBe(1);
    expect(simulatePropagation({ ...b, barrier: 0, soc: 30 }).count).toBe(1);
  });
  it('materials: graphite raises conductivity', () => { expect(compositeProps({ graphite: 30, pcm: 10, thick: 2 }).k).toBeGreaterThan(compositeProps({ graphite: 5, pcm: 10, thick: 2 }).k); });
  it('quantum: eigen decomposition & circuit normalisation', () => {
    const e = eig2(4, 1, 2); expect(e.l1 + e.l2).toBeCloseTo(6); expect(e.l1 * e.l2).toBeCloseTo(7);
    expect(circuitProbs([[0.3, 1.2, 2, 0.7], [1, 2, 0.4, 3]]).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
  it('quantum statevector: normalization, CNOT entanglement, shots and Hermitian validation', () => {
    const q = qubitState(Math.PI / 2, 0), initial = normalizeState([q[0], q[1], c(0), c(0)]);
    const bell = applyCNOT(initial, 0, 1), p = stateProbabilities(bell), measured = measureShots(bell, 4096, 7);
    expect(p[0]).toBeCloseTo(0.5); expect(p[3]).toBeCloseTo(0.5); expect(p[1] + p[2]).toBeCloseTo(0);
    expect(measured.probabilities.reduce((a, x) => a + x, 0)).toBeCloseTo(1);
    expect(measured.counts[1] + measured.counts[2]).toBe(0);
    expect(isHermitian([[c(2), c(1, 2)], [c(1, -2), c(3)]] )).toBe(true);
    expect(isHermitian([[c(1), c(0, 1)], [c(0, 1), c(2)]] )).toBe(false);
  });
  it('quantum density matrix and fitted QUBO reproduce valid mathematical inputs', () => {
    const rho = densityMatrix(qubitState(Math.PI / 3, Math.PI / 4), 0.6);
    expect(isHermitian(rho)).toBe(true);
    expect(rho[0][0].re + rho[1][1].re).toBeCloseTo(1);
    expect(densityPurity(rho)).toBeGreaterThanOrEqual(0.5);
    expect(densityPurity(rho)).toBeLessThanOrEqual(1);
    const costs = [-2, 1, 3, -4], q = quboFromCosts(costs), e = allEnergies(q);
    expect(e.slice(0, 4)).toEqual(costs.map(x => x - costs[0]));
  });
  it('solvePack is finite for extremes', () => {
    for (const ambient of [-40, 60]) for (const cRate of [0, 4]) expect(solvePack({ ...derive(DEFAULTS).params, ambient, cRate }).T.every(Number.isFinite)).toBe(true);
  });
});
