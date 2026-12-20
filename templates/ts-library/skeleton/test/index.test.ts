import { describe, expect, it } from 'vitest';
import { toKebabCase } from '../src/index.js';

describe('toKebabCase', () => {
  it.each([
    ['Orders API', 'orders-api'],
    ['ordersApi', 'orders-api'],
    ['  orders__api!! ', 'orders-api'],
    ['already-kebab', 'already-kebab'],
    ['', ''],
  ])('%j -> %j', (input, expected) => {
    expect(toKebabCase(input)).toBe(expected);
  });
});
