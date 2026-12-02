import { expect, it } from 'vitest';
import { DEFAULT_STUDY, reducer } from './study';

it('inserts a corner on the chosen edge at the chosen point, keeping that edge\'s flags', () => {
  const s0 = { ...DEFAULT_STUDY, pts: [[0, 0], [30, 0], [30, 25], [0, 25]] as [number, number][], street: [true, false, false, false], roleOverride: [null, null, 'side', null] as const };
  const s1 = reducer({ ...s0, roleOverride: [...s0.roleOverride] }, { type: 'addVertex', edge: 2, p: [12.34, 25] });
  expect(s1.pts).toEqual([[0, 0], [30, 0], [30, 25], [12.3, 25], [0, 25]]);
  expect(s1.street).toEqual([true, false, false, false, false]);
  expect(s1.roleOverride).toEqual([null, null, 'side', 'side', null]);
  // without a target it still splits the longest edge at its midpoint
  const s2 = reducer({ ...s0, roleOverride: [...s0.roleOverride] }, { type: 'addVertex' });
  expect(s2.pts[1]).toEqual([15, 0]);
  expect(s2.street.slice(0, 2)).toEqual([true, true]);
});
