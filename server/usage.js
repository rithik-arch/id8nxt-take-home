const issueNames = {
  missingLatency: 'Missing latency',
  duplicates: 'Duplicate records',
  negativeCost: 'Negative cost'
};

function shiftDate(date, offset) {
  const day = new Date(date);
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
}

export function prepareUsage(source) {
  const primary = new Map();
  const issues = Object.fromEntries(
    Object.entries(issueNames).map(([key, label]) => [key, { label, rows: [] }])
  );
  const services = new Set();
  const dates = new Set();

  for (const original of source) {
    const row = { ...original, service: original.service.toLowerCase() };
    services.add(row.service);
    dates.add(row.date);
    const key = JSON.stringify([row.date, row.service, row.region]);
    const previous = primary.get(key);

    if (!previous) {
      primary.set(key, original);
      continue;
    }

    // Prefer the source row already using the canonical lowercase label.
    const replace = original.service === row.service && previous.service !== row.service;
    const duplicate = replace ? previous : original;
    if (replace) primary.set(key, original);
    issues.duplicates.rows.push({
      ...duplicate,
      service: row.service,
      original_service: duplicate.service,
      reason: duplicate.service === row.service
        ? 'Another row has the same date, service, and region.'
        : 'The service label matches another row after lowercasing.'
    });
  }

  const rows = [];
  for (const original of primary.values()) {
    const row = { ...original, service: original.service.toLowerCase() };
    if (row.p95_ms == null) {
      issues.missingLatency.rows.push({ ...row, reason: 'No p95 latency was recorded.' });
    } else if (row.cost_usd < 0) {
      issues.negativeCost.rows.push({ ...row, reason: 'Recorded cost is below $0.' });
    } else {
      rows.push(row);
    }
  }

  const newestFirst = (a, b) => b.date.localeCompare(a.date) || a.service.localeCompare(b.service);
  for (const group of Object.values(issues)) group.rows.sort(newestFirst);
  return {
    services: [...services].sort(),
    dates: [...dates].sort(),
    rows: rows.sort(newestFirst),
    issues: Object.values(issues)
  };
}

function compareErrorRates(rows, { start, end }) {
  if (!start || shiftDate(end, -13) < start) return null;

  const baseline = { start: shiftDate(end, -13), end: shiftDate(end, -7) };
  const recent = { start: shiftDate(end, -6), end };
  const services = new Map();
  for (const row of rows) {
    if (row.date < baseline.start) continue;
    if (!services.has(row.service)) services.set(row.service, new Map());
    const days = services.get(row.service);
    const day = days.get(row.date) ?? { requests: 0, errors: 0 };
    day.requests += row.requests;
    day.errors += row.errors;
    days.set(row.date, day);
  }

  const alerts = [];
  let comparedServices = 0;
  for (const [service, days] of services) {
    let matchedDays = 0;
    const before = { errors: 0, requests: 0 };
    const after = { errors: 0, requests: 0 };
    for (let offset = 0; offset < 7; offset += 1) {
      const previousDay = days.get(shiftDate(baseline.start, offset));
      const recentDay = days.get(shiftDate(recent.start, offset));
      if (!previousDay?.requests || !recentDay?.requests) continue;
      matchedDays += 1;
      before.errors += previousDay.errors;
      before.requests += previousDay.requests;
      after.errors += recentDay.errors;
      after.requests += recentDay.requests;
    }
    if (matchedDays < 5) continue;

    comparedServices += 1;
    const baselineRate = before.errors / before.requests;
    const recentRate = after.errors / after.requests;
    const change = recentRate - baselineRate;
    if (change >= 0.001 - Number.EPSILON) {
      alerts.push({ service, baselineRate, recentRate, change, matchedDays });
    }
  }

  alerts.sort((a, b) => b.change - a.change || a.service.localeCompare(b.service));
  return { baseline, recent, comparedServices, alerts };
}

export function summarizeUsage(dataset, service = null, filters = {}) {
  const availableWindow = { start: dataset.dates.at(0), end: dataset.dates.at(-1) };
  const window = { start: filters.start ?? availableWindow.start, end: filters.end ?? availableWindow.end };
  const query = filters.q?.trim().toLowerCase();
  const matches = (row) =>
    (service === null || row.service === service)
    && row.date >= window.start && row.date <= window.end
    && (!query || row.service.includes(query) || row.region.toLowerCase().includes(query));
  const rows = dataset.rows.filter(matches);
  const issues = dataset.issues.map((group) => ({
    label: group.label,
    rows: group.rows.filter(matches)
  }));
  const daily = new Map();
  for (let date = window.start; date && date <= window.end; date = shiftDate(date, 1)) {
    daily.set(date, { date, requests: null, records: 0 });
  }
  let requests = 0;
  let errors = 0;
  let costCents = 0;
  for (const row of rows) {
    requests += row.requests;
    errors += row.errors;
    costCents += Math.round(row.cost_usd * 100);
    const day = daily.get(row.date);
    day.requests = (day.requests ?? 0) + row.requests;
    day.records += 1;
  }
  return {
    services: dataset.services,
    service,
    window,
    availableWindow,
    metrics: {
      requests: rows.length ? requests : null,
      errorRate: requests > 0 ? errors / requests : null,
      costUsd: rows.length ? costCents / 100 : null
    },
    daily: [...daily.values()],
    trend: compareErrorRates(rows, window),
    rows,
    issues,
    excludedCount: issues.reduce((total, group) => total + group.rows.length, 0)
  };
}
