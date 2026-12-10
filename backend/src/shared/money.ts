/** Money is stored as integer paise and converted at the API boundary. */
export function rupeesToMinorUnits(rupees: number): number {
  return Math.round(rupees * 100);
}

export function minorUnitsToRupees(minorUnits: number): number {
  return minorUnits / 100;
}
