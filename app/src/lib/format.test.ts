import { expect, it } from 'vitest';
import { fmt } from './format';

it('formats with Latin digits and keeps the minus in front in RTL text', () => {
  expect(fmt(1234567)).toBe('1,234,567');
  expect(fmt(2.345, 1)).toBe('2.3');
  expect(fmt(-177540)).toBe('‎-177,540');
  expect(fmt(NaN)).toBe('0');
});
