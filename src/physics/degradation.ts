import { CELL_AH, K0, arrhenius, cellR } from './core';

/** Wang-type Ah-throughput SEI law: Qloss% = B·exp((−31700+370.3·C)/(R·T))·Ah^0.55. */
export function cycleLossPct(cycles: number, tempC: number, cRate: number, dod: number) {
  const Ah = cycles * dod * CELL_AH, Tk = tempC + K0, C = Math.min(cRate, 4);
  const cold = 1 + Math.max(0, 15 - tempC) * 0.03 * Math.max(1, C); // lithium-plating penalty when cold
  return 6000 * Math.exp((-31700 + 370.3 * C) / (8.314 * Tk)) * Math.pow(Ah, 0.55) * cold;
}

/** Calendar ageing ~ sqrt(time), Arrhenius in T, stronger at high SOC. */
export function calendarLossPct(years: number, tempC: number, socAvg: number) {
  return 2.2 * Math.sqrt(Math.max(years, 0)) * arrhenius(35000, tempC + K0) * (0.6 + 0.8 * socAvg / 100);
}

export interface DegIn {
  tempC: number;
  cRate: number;
  dod: number;
  socAvg: number;
  cyclesPerDay: number;
}

export function totalLoss(cycles: number, d: DegIn) {
  const cyc = cycleLossPct(cycles, d.tempC, d.cRate, d.dod);
  const cal = calendarLossPct(cycles / Math.max(d.cyclesPerDay, 0.05) / 365, d.tempC, d.socAvg);
  return { cyc, cal, total: Math.min(70, cyc + cal) };
}

export function cyclesToEol(d: DegIn, eol = 20) {
  let lo = 0, hi = 30000;
  if (totalLoss(hi, d).total < eol) return hi;
  for (let n = 0; n < 30; n++) {
    const m = (lo + hi) / 2;
    if (totalLoss(m, d).total < eol) lo = m;
    else hi = m;
  }
  return hi;
}

/** Comprehensive physical degradation state for 3D engineering simulation */
export interface DegradationState {
  cycLoss: number;           // % cycling capacity loss
  calLoss: number;           // % calendar capacity loss
  totalLoss: number;         // % total capacity loss (LLI + LAM)
  soh: number;               // % State of Health (100 - totalLoss)
  seiThicknessNm: number;    // nm: calculated physical SEI layer thickness (pristine ~15 nm)
  seiGrowthRatio: number;    // ratio of current SEI thickness to pristine baseline
  crackDensityPct: number;   // % micro-crack surface area coverage (diffusion-induced fatigue)
  lamFractionPct: number;    // % loss of active material (LAM) via particle isolation
  swellingPct: number;       // % real cylindrical cell canister radial swelling
  r0MilliOhm: number;        // mOhm: cell internal DC resistance at operating temp
  r0IncreasePct: number;     // % resistance growth relative to pristine cell (1.2 mOhm)
  deltaTCelsius: number;     // °C: Joule heat temperature rise in core at current load
}

export function computeDegradationState(cycles: number, d: DegIn): DegradationState {
  const { cyc, cal, total } = totalLoss(cycles, d);
  const soh = Math.max(30, 100 - total);

  // 1. SEI Layer Growth:
  // Pristine SEI baseline: 15 nm.
  // Capacity loss consumed by SEI film formation: Q_sei ~ cyc + 0.65 * cal.
  // Rate: ~7.5 nm per 1% SEI capacity loss in graphite electrodes.
  const qSei = cyc + 0.65 * cal;
  const seiThicknessNm = Math.min(250, 15.0 + 7.5 * qSei);
  const seiGrowthRatio = seiThicknessNm / 15.0;

  // 2. Micro-crack Damage Density (%):
  // Caused by anisotropic lattice volume changes (chemo-mechanical stress ~ grad(c_Li))
  // Scales with C-rate^1.2, DOD^1.3, and cycle count.
  const stressFactor = Math.pow(Math.max(0.5, d.cRate), 1.2) * Math.pow(Math.max(0.2, d.dod), 1.3);
  const crackDensityPct = Math.min(
    38.0,
    0.065 * Math.pow(cycles, 0.68) * stressFactor
  );

  // 3. Loss of Active Material (LAM %):
  // Disconnection of active particles, binder breakdown, and localized isolation.
  const lamFractionPct = Math.min(
    45.0,
    0.32 * total + 0.18 * crackDensityPct
  );

  // 4. Real Cell Canister Swelling (% radial expansion):
  // Volume expansion of SEI phase + gas generation (Arrhenius with temp) + cyclic lattice fatigue.
  const tempExcess = Math.max(0, d.tempC - 25);
  const swellingPct = Math.min(
    4.0,
    0.055 * total + 0.018 * tempExcess + 0.035 * crackDensityPct
  );

  // 5. Internal Resistance & Joule Heat Rise:
  // Pristine R0 at 25°C is 1.2 mOhm.
  const Tk = d.tempC + K0;
  const r0Ohm = cellR(Tk, soh / 100);
  const r0MilliOhm = r0Ohm * 1000;
  // Aging resistance growth: 1.2 * (100 - soh) from cellR kinetics
  const r0IncreasePct = 1.2 * (100 - soh);

  // Joule heating: Q = I^2 * R0; deltaT_core above surface
  const currentAmps = d.cRate * CELL_AH;
  const joulePowerW = currentAmps * currentAmps * r0Ohm;
  const deltaTCelsius = Math.min(25.0, joulePowerW / 12.0); // 12 W/K effective internal thermal conductance

  return {
    cycLoss: cyc,
    calLoss: cal,
    totalLoss: total,
    soh,
    seiThicknessNm,
    seiGrowthRatio,
    crackDensityPct,
    lamFractionPct,
    swellingPct,
    r0MilliOhm,
    r0IncreasePct,
    deltaTCelsius,
  };
}
