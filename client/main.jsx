import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

const number = new Intl.NumberFormat('en-US');
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 2 });
const percentagePoints = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'always'
});
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const period = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'
});

function formatMetric(value, formatter) {
  return value == null ? '—' : formatter.format(value);
}

function dateRange(window) {
  if (!window?.start || !window.end) return '';
  return period.formatRange(new Date(window.start), new Date(window.end));
}

function MetricCards({ metrics, window }) {
  const cards = [
    { label: 'Requests', value: formatMetric(metrics.requests, number), help: 'See how much traffic the selection handled.' },
    { label: 'Error rate', value: formatMetric(metrics.errorRate, percent), help: 'Gauge the share of requests with errors.' },
    { label: 'Cost (USD)', value: formatMetric(metrics.costUsd, money), help: 'Review spend for the selected services.' }
  ];
  return (
    <section className="metrics" aria-label={`Metrics for ${dateRange(window)}`}>
      {cards.map((card) => (
        <article className="metric" key={card.label}>
          <h2>{card.label}</h2>
          <p className="metric-value">{card.value}</p>
          <p className="metric-window">{dateRange(window)}</p>
          <p className="metric-help">{card.help}</p>
        </article>
      ))}
    </section>
  );
}

function RequestChart({ days }) {
  const max = Math.max(0, ...days.map((day) => day.requests ?? 0));
  const step = 10 ** Math.floor(Math.log10(max || 1)) / 2;
  const ceiling = Math.ceil(max / step) * step || 1;
  const lastIndex = days.length - 1;
  return (
    <section className="panel chart-panel" aria-labelledby="chart-title">
      <div className="panel-heading">
        <h2 id="chart-title">Daily request volume</h2>
        <p>Requests per day from included records</p>
      </div>
      <figure aria-label="Daily requests by date. Exact request counts by service are available in the records table.">
        <div className="chart-layout" aria-hidden="true">
          <div className="axis-labels">
            <span>{compact.format(ceiling)}</span>
            <span>{compact.format(ceiling / 2)}</span>
            <span>0</span>
          </div>
          <div className="plot">
            {days.map((day) => (
              <div
                className="chart-slot"
                key={day.date}
                title={day.requests === null
                  ? `${date.format(new Date(day.date))} · No included records`
                  : `${date.format(new Date(day.date))} · ${number.format(day.requests)} requests · ${day.records} included ${day.records === 1 ? 'record' : 'records'}`}
              >
                {day.requests !== null && (
                  <span className="bar" style={{ height: `${day.requests / ceiling * 100}%` }} />
                )}
              </div>
            ))}
          </div>
          <div className="x-axis">
            {days.map((day, index) => (index === 0 || index === lastIndex || (index % 7 === 0 && index < lastIndex - 3)) && (
              <span key={day.date} style={{ '--date-position': `${(index + 0.5) / days.length * 100}%` }}>
                {date.format(new Date(day.date))}
              </span>
            ))}
          </div>
        </div>
      </figure>
    </section>
  );
}

function UsageTable({ rows, showReason = false, label }) {
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label={label}>
      <table aria-label={label}>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Service</th>
            <th scope="col">Region</th>
            <th scope="col" className="numeric">Requests</th>
            <th scope="col" className="numeric">Errors</th>
            <th scope="col" className="numeric">p95 (ms)</th>
            <th scope="col" className="numeric">Cost (USD)</th>
            {showReason && <th scope="col">Why excluded</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row.date}-${row.service}-${row.region}-${index}`}>
              <td><time dateTime={row.date}>{date.format(new Date(row.date))}</time></td>
              <td className="service-name">{row.service}</td>
              <td className="region">{row.region}</td>
              <td className="numeric">{number.format(row.requests)}</td>
              <td className="numeric">{number.format(row.errors)}</td>
              <td className="numeric">{formatMetric(row.p95_ms, number)}</td>
              <td className="numeric">{money.format(row.cost_usd)}</td>
              {showReason && (
                <td className="reason">
                  {row.reason}
                  {row.original_service && row.original_service !== row.service && (
                    <> Source label <code>{row.original_service}</code>.</>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DailyRecords({ rows }) {
  const pageSize = 10;
  const [page, setPage] = useState(0);
  const first = page * pageSize;
  const last = Math.min(first + pageSize, rows.length);
  return (
    <section className="panel" aria-labelledby="records-heading">
      <div className="panel-heading">
        <h2 id="records-heading">Daily records</h2>
        <p>Included service records, newest first</p>
      </div>
      <UsageTable rows={rows.slice(first, last)} label="Included daily records" />
      <div className="pager">
        <p aria-live="polite">{first + 1}–{last} of {rows.length} records</p>
        <div>
          <button type="button" onClick={() => setPage(page - 1)} disabled={page === 0}>Previous</button>
          <button type="button" onClick={() => setPage(page + 1)} disabled={last >= rows.length}>Next</button>
        </div>
      </div>
    </section>
  );
}

function ImpureData({ data }) {
  return (
    <div className="view">
      <p className="notice">
        {data.excludedCount} excluded {data.excludedCount === 1 ? 'record' : 'records'} for this selection.
        These rows are excluded from the overview and its metrics.
      </p>
      {data.issues.map((group) => (
        <section className="panel" key={group.label} aria-label={group.label}>
          <div className="panel-heading issue-heading">
            <h2>{group.label}</h2>
            <span className="count">{group.rows.length}</span>
          </div>
          {group.rows.length
            ? <UsageTable rows={group.rows} showReason label={group.label + ' table'} />
            : <p className="empty-section">No records in this category match the filters.</p>}
        </section>
      ))}
    </div>
  );
}

function DateSearchFilters({ bounds, onApply }) {
  const [start, setStart] = useState(bounds.start);
  const [end, setEnd] = useState(bounds.end);
  const [q, setQuery] = useState('');
  const reversed = Boolean(start && end && start > end);
  return (
    <form className="date-search" aria-label="Date range and search" onSubmit={(event) => {
      event.preventDefault();
      if (!reversed) onApply({ start, end, q: q.trim() });
    }}>
      <label className="filter-field">
        <span>Start date</span>
        <input type="date" required min={bounds.start} max={bounds.end} value={start}
          aria-invalid={reversed} aria-describedby={reversed ? 'range-error' : undefined}
          onChange={(event) => setStart(event.target.value)} />
      </label>
      <label className="filter-field">
        <span>End date</span>
        <input type="date" required min={bounds.start} max={bounds.end} value={end}
          aria-invalid={reversed} aria-describedby={reversed ? 'range-error' : undefined}
          onChange={(event) => setEnd(event.target.value)} />
      </label>
      <label className="filter-field search-field">
        <span>Search service or region</span>
        <input type="search" placeholder="e.g. payments or eu-west" value={q} maxLength={100}
          onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="filter-actions">
        <button type="submit" className="primary-button">Apply filters</button>
        <button type="button" className="secondary-button" onClick={() => {
          setStart(bounds.start);
          setEnd(bounds.end);
          setQuery('');
          onApply({ start: '', end: '', q: '' });
        }}>Reset dates and search</button>
      </div>
      {reversed && <p className="filter-error" id="range-error" role="alert">Start date must be on or before end date.</p>}
    </form>
  );
}

function ErrorTrends({ trend, selectedService, onReview }) {
  return (
    <section className="panel trend-panel" aria-labelledby="trend-title">
      <div className="panel-heading">
        <h2 id="trend-title">Rising error rates</h2>
        {trend && <p>Recent week {dateRange(trend.recent)} compared with {dateRange(trend.baseline)}</p>}
      </div>
      {!trend && <p className="trend-note">Select at least 14 days to compare two weeks.</p>}
      {trend && trend.comparedServices === 0 && (
        <p className="trend-note">A comparison needs at least five matching weekdays with traffic.</p>
      )}
      {trend && trend.comparedServices > 0 && trend.alerts.length === 0 && (
        <p className="trend-note">No compared service rose by 0.10 percentage points or more.</p>
      )}
      {trend && trend.alerts.length > 0 && (
        <ul className="trend-list">
          {trend.alerts.map((alert) => (
            <li key={alert.service}>
              <div>
                <strong>{alert.service}</strong>
                <p>{percent.format(alert.baselineRate)} to {percent.format(alert.recentRate)} across {alert.matchedDays} matching weekdays</p>
              </div>
              <span className="trend-change">{percentagePoints.format(alert.change * 100)} pp</span>
              {!selectedService && <button type="button" className="secondary-button"
                onClick={() => onReview(alert.service)}>Review {alert.service}</button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function App() {
  const [filters, setFilters] = useState({ service: '', start: '', end: '', q: '' });
  const [tab, setTab] = useState('overview');
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState({ data: null, loading: true, error: false });

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
    const query = params.size ? `?${params}` : '';
    fetch(`/api/usage${query}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Usage request failed.');
        return response.json();
      })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ data, loading: false, error: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setResult((previous) => ({ ...previous, loading: false, error: true }));
        }
      });
    return () => controller.abort();
  }, [filters, retry]);

  const { data, loading, error } = result;
  const activeTabs = ['overview', 'impure'];

  function applyFilters(changes) {
    if (Object.entries(changes).every(([key, value]) => filters[key] === value)) return;
    setResult((previous) => ({ ...previous, loading: true, error: false }));
    setFilters({ ...filters, ...changes });
  }

  function navigateTabs(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'overview' : event.key === 'End' ? 'impure'
      : activeTabs.find((view) => view !== tab);
    setTab(next);
    document.getElementById(`tab-${next}`).focus();
  }

  return (
    <>
      <header className="masthead">
        <div className="frame masthead-content">
          <div className="brand"><span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>ID8NXT</div>
          <span className="product">Operations</span>
        </div>
      </header>
      <main className="frame">
        <div className="page-heading">
          <div>
            <h1>Service usage</h1>
            <p>{dateRange(data?.window) || 'Daily service activity'}</p>
          </div>
          <label className="filter-field service-filter">
            <span>Service</span>
            <select id="service-filter" value={filters.service} disabled={!data}
              onChange={(event) => applyFilters({ service: event.target.value })}>
              <option value="">All services</option>
              {data?.services.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
        </div>
        {data && <DateSearchFilters bounds={data.availableWindow} onApply={applyFilters} />}
        <div className="tabs" role="tablist" aria-label="Service usage views" onKeyDown={navigateTabs}>
          {activeTabs.map((view) => (
            <button
              type="button"
              role="tab"
              id={`tab-${view}`}
              aria-controls={`panel-${view}`}
              aria-selected={tab === view}
              tabIndex={tab === view ? 0 : -1}
              key={view}
              onClick={() => setTab(view)}
            >
              {view === 'overview' ? 'Overview' : 'Impure data'}
              {view === 'impure' && data && !loading && !error && <span className="count">{data.excludedCount}</span>}
            </button>
          ))}
        </div>
        {activeTabs.map((view) => (
          <div
            role="tabpanel"
            id={`panel-${view}`}
            aria-labelledby={`tab-${view}`}
            tabIndex={0}
            key={view}
            hidden={tab !== view}
          >
            {tab === view && <>
              {loading && <p className="panel status" role="status">Loading service usage…</p>}
              {error && (
                <div className="panel status" role="alert">
                  <p>Service usage could not be loaded.</p>
                  <button type="button" onClick={() => {
                    setResult((previous) => ({ ...previous, loading: true, error: false }));
                    setRetry(retry + 1);
                  }}>Retry</button>
                </div>
              )}
              {!loading && !error && data && (view === 'impure' ? <ImpureData data={data} /> : (
                <div className="view">
                  <MetricCards metrics={data.metrics} window={data.window} />
                  {data.rows.length ? <>
                    <ErrorTrends trend={data.trend} selectedService={filters.service} onReview={(service) => {
                      applyFilters({ service });
                      document.getElementById('service-filter').focus();
                    }} />
                    <RequestChart days={data.daily} />
                    <DailyRecords rows={data.rows} />
                  </> : <p className="panel status">No usable records match the filters.</p>}
                </div>
              ))}
            </>}
          </div>
        ))}
      </main>
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
