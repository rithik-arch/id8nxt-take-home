import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { prepareUsage, summarizeUsage } from './usage.js';

const raw = JSON.parse(await readFile(new URL('../service-usage.json', import.meta.url), 'utf8'));
const dataset = prepareUsage(raw);

test('canonical lowercase rows win regardless of order and retain the excluded label', () => {
  const row = {
    date: '2026-10-19',
    service: 'payments-api',
    region: 'ap-south-1',
    requests: 100,
    errors: 5,
    p95_ms: 100,
    cost_usd: 1.5
  };
  const ambiguous = { ...row, service: 'Payments-API', requests: 400 };
  for (const input of [[row, ambiguous], [ambiguous, row]]) {
    const result = summarizeUsage(prepareUsage(input), 'payments-api');
    assert.deepEqual(result.rows, [row]);
    assert.equal(result.metrics.requests, 100);
    const duplicates = result.issues.find((group) => group.label === 'Duplicate records');
    assert.equal(duplicates.rows[0].original_service, 'Payments-API');
    assert.equal(result.excludedCount, 1);
  }
});

test('supplied dataset reconciles to included totals and filtered exclusions', () => {
  const overall = summarizeUsage(dataset);
  assert.equal(overall.services.length, 8);
  assert.equal(overall.rows.length, 236);
  assert.equal(overall.rows.length + overall.excludedCount, raw.length);
  assert.deepEqual(overall.issues.map((group) => group.rows.length), [2, 2, 1]);
  assert.deepEqual(overall.metrics, {
    requests: 43_719_101,
    errorRate: 164_814 / 43_719_101,
    costUsd: 16_594.11
  });

  const payments = summarizeUsage(dataset, 'payments-api');
  assert.equal(payments.rows.length, 30);
  assert.equal(payments.metrics.requests, 2_450_938);
  assert.equal(payments.excludedCount, 2);
  assert.ok(payments.rows.every((row) => row.service === 'payments-api'));

  const gateway = summarizeUsage(dataset, 'web-gateway');
  assert.deepEqual(gateway.daily.find((day) => day.date === '2026-10-19'), {
    date: '2026-10-19', requests: null, records: 0
  });
});

test('date and case-insensitive search apply to included and excluded rows', () => {
  const day = { start: '2026-10-19', end: '2026-10-19' };
  const payments = summarizeUsage(dataset, 'payments-api', { ...day, q: ' AP-SOUTH ' });
  assert.deepEqual(payments.window, day);
  assert.equal(payments.rows.length, 1);
  assert.equal(payments.excludedCount, 1);
  assert.equal(payments.metrics.requests, 95_398);
  assert.equal(payments.trend, null);
  assert.deepEqual(payments.daily, [{ date: day.start, requests: 95_398, records: 1 }]);

  const excludedOnly = summarizeUsage(dataset, null, {
    start: '2026-10-09', end: '2026-10-09', q: 'SEAR'
  });
  assert.equal(excludedOnly.rows.length, 0);
  assert.equal(excludedOnly.metrics.requests, null);
  assert.equal(excludedOnly.excludedCount, 1);
  assert.equal(excludedOnly.issues.find((group) => group.rows.length).label, 'Negative cost');
});

test('trend uses weighted error rates from matching weekdays in the final two weeks', () => {
  const overall = summarizeUsage(dataset);
  assert.deepEqual(overall.trend.baseline, { start: '2026-10-17', end: '2026-10-23' });
  assert.deepEqual(overall.trend.recent, { start: '2026-10-24', end: '2026-10-30' });
  assert.deepEqual(overall.trend.alerts.map((alert) => alert.service), ['search']);
  const [alert] = overall.trend.alerts;
  assert.equal(alert.matchedDays, 7);
  assert.equal((alert.change * 100).toFixed(2), '1.85');
  assert.equal(summarizeUsage(dataset, 'payments-api').trend.alerts.length, 0);
});

test('an unpaired weekday is ignored and each comparison needs five pairs', () => {
  const row = {
    service: 'api', region: 'us-east-1', requests: 1000, errors: 0, p95_ms: 8, cost_usd: 1
  };
  const source = [
    { ...row, date: '2026-10-01' },
    ...Array.from({ length: 5 }, (_, i) => ({
      ...row, date: `2026-10-0${i + 3}`, errors: 10
    })),
    { ...row, date: '2026-10-09', errors: 1000 },
    ...Array.from({ length: 5 }, (_, i) => ({
      ...row, date: `2026-10-${i + 10}`, errors: 12
    }))
  ];
  const complete = summarizeUsage(prepareUsage(source)).trend;
  assert.equal(complete.alerts[0].matchedDays, 5);
  assert.equal(complete.alerts[0].recentRate, 0.012);
  const incomplete = summarizeUsage(prepareUsage(source.filter((row) => row.date !== '2026-10-13'))).trend;
  assert.equal(incomplete.comparedServices, 0);
  assert.deepEqual(incomplete.alerts, []);
});
