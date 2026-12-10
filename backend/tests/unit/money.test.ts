import { describe, expect, it } from 'vitest';
import { minorUnitsToRupees, rupeesToMinorUnits } from '../../src/shared/money';

describe('money', () => {
  it('stores rupees as integer paise', () => {
    expect(rupeesToMinorUnits(12.34)).toBe(1234);
    expect(rupeesToMinorUnits(0.1)).toBe(10);
  });

  it('rounds floating point noise away', () => {
    expect(rupeesToMinorUnits(0.1 + 0.2)).toBe(30);
    expect(rupeesToMinorUnits(499.99)).toBe(49999);
  });

  it('converts paise back to rupees at the API boundary', () => {
    expect(minorUnitsToRupees(1234)).toBe(12.34);
    expect(minorUnitsToRupees(0)).toBe(0);
  });
});
