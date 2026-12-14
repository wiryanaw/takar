import type { Unit } from './store';

export const KG_TO_LB = 2.20462;
export const toUnit = (kg: number, unit: Unit) => (unit === 'lb' ? kg * KG_TO_LB : kg);
export const fromUnit = (v: number, unit: Unit) => (unit === 'lb' ? v / KG_TO_LB : v);

/** "72.2 kg": one decimal, a space before the unit. */
export const fmtW = (kg: number, unit: Unit = 'kg', withUnit = true) =>
  `${toUnit(kg, unit).toFixed(1)}${withUnit ? ` ${unit}` : ''}`;

/** Splits a weight for the hero: ["72", ".2 kg"]. */
export function splitW(kg: number, unit: Unit) {
  const [whole, dec] = toUnit(kg, unit).toFixed(1).split('.');
  return [whole, `.${dec} ${unit}`] as const;
}

/** Change without judgement: "down 0.2", "up 0.3", "no change". */
export function fmtChange(delta: number, unit: Unit, suffix = '') {
  const v = Math.abs(toUnit(delta, unit));
  if (v < 0.05) return 'no change';
  return `${delta < 0 ? 'down' : 'up'} ${v.toFixed(1)}${suffix}`;
}

export const cmToFtIn = (cm: number) => {
  const totalIn = Math.round(cm / 2.54);
  return { ft: Math.floor(totalIn / 12), inch: totalIn % 12 };
};
export const fmtHeight = (cm: number, unit: 'cm' | 'ftin') => {
  if (unit === 'cm') return `${Math.round(cm)} cm`;
  const { ft, inch } = cmToFtIn(cm);
  return `${ft} ft ${inch} in`;
};
