import test from 'node:test';
import assert from 'node:assert/strict';
import { preparePrices, calculateTotal } from './app.mjs';

const now = new Date('2026-01-01T12:00:00Z');
const item = {
  meterId: 'meter', skuId: 'sku', productId: 'product', armRegionName: 'eastus',
  productName: 'Azure OpenAI', meterName: 'Input Tokens', unitOfMeasure: '1K',
  currencyCode: 'USD', type: 'Consumption', retailPrice: 0.002, tierMinimumUnits: 0,
  effectiveStartDate: '2025-01-01T00:00:00Z',
};

test('only active consumption prices are returned, using the latest effective price', () => {
  const result = preparePrices([
    item,
    { ...item, retailPrice: 0.001, effectiveStartDate: '2025-12-01T00:00:00Z' },
    { ...item, retailPrice: 0.0001, effectiveStartDate: '2026-02-01T00:00:00Z' },
    { ...item, meterId: 'expired', effectiveEndDate: '2025-12-31T23:59:59Z' },
    { ...item, meterId: 'reservation', type: 'Reservation' },
  ], now);
  assert.equal(result.prices.length, 1);
  assert.equal(result.prices[0].retailPrice, 0.001);
});

test('excludes a meter when any active tier has a positive threshold', () => {
  const result = preparePrices([item, { ...item, tierMinimumUnits: 1000, retailPrice: 0.001 }], now);
  assert.equal(result.prices.length, 0);
  assert.equal(result.excluded, 1);
});

test('adds quantities in the API billing units without changing unit scale', () => {
  assert.equal(calculateTotal([{ retailPrice: 0.002, quantity: 2000 }, { retailPrice: 0.5, quantity: 2 }]), 5);
});
