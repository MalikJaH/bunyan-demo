import { expect, it } from 'vitest';
import { href, parseHash } from './router';

it('parses every route and round-trips hrefs', () => {
  expect(parseHash('')).toEqual({ name: 'projects' });
  expect(parseHash(href.help())).toEqual({ name: 'help' });
  expect(parseHash(href.settings())).toEqual({ name: 'settings' });
  expect(parseHash(href.rules())).toEqual({ name: 'rules' });
  expect(parseHash(href.study('a/b'))).toEqual({ name: 'study', id: 'a/b' });
  expect(parseHash(href.report('x', 'r1'))).toEqual({ name: 'report', id: 'x', reportId: 'r1' });
  expect(parseHash(href.report('x'))).toEqual({ name: 'report', id: 'x', reportId: undefined });
  expect(parseHash('#/p/x/other')).toEqual({ name: 'notFound' });
  expect(parseHash('#/nope')).toEqual({ name: 'notFound' });
});
