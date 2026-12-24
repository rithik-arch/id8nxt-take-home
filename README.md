# Service Usage Dashboard

Review 30 days of service activity across eight services. **Overview** shows traffic, errors, spend, and rising error rates. **Impure data** explains which records were excluded.

## Run with Docker

Install Docker with the Compose plugin. Run this command from the folder containing this README and `compose.yaml` (`src/` in the parent workspace).

```sh
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). Press Ctrl+C to stop. If port 3000 is occupied, run `DASHBOARD_PORT=3001 docker compose up --build` and open port 3001.

For local development with Node.js 24, run `npm ci`, then `npm run build && npm start`. Express serves the built React app and a same-origin JSON API. No database or credentials are required.

## Filters and metrics

Both tabs share the service selector, an inclusive date range, and case-insensitive search by service name or region. Use **Apply filters** for date and search changes. **Reset dates and search** restores the full dataset window and leaves the service selection in place. The cards default to October 1–30, 2026, and use only included rows that match the active filters.

| Metric | Calculation | How to use it |
| --- | --- | --- |
| Requests | Sum of request counts | Gauge traffic and use the daily chart to locate spikes. |
| Error rate | Total errors divided by total requests, as a percentage | Gauge reliability across all included requests, with busier days weighted by their request volume. |
| Cost (USD) | Sum of included costs | Track spend for the current selection. |

Daily p95 latency stays at the record level. Days without included records for the selection appear as gaps in the chart.

## Rising error rates

The signal compares the seven days ending on the selected end date with the preceding seven days. Both weeks must fit within the selected range. For each service, it pairs the same day of the week when both dates have traffic and requires at least five pairs. Each week's rate is total errors divided by total requests over those matched days.

A service is flagged when its error rate rises by at least **0.10 percentage points**. This is a fixed review threshold for the take-home. In the full dataset, `search` rises from 0.84% to 2.70% (+1.85 percentage points before rounding the individual rates). Use a flagged service's **Review** button to focus the dashboard on it.

## Data decisions

Rows with missing p95 latency, duplicate keys, or negative cost are excluded from all metrics and shown in separate sections of **Impure data**. Service names are lowercased. When October 19's `Payments-API` collides with `payments-api`, the lowercase source row is kept. See [Data Decisions](descisions.md) for the exact rules and counts.

## API and project layout

- `GET /api/usage` returns metrics, daily request totals, trend comparisons, records, and excluded groups for all services.
- Combine the optional `service`, `start`, `end`, and `q` parameters. For example, `GET /api/usage?service=payments-api&start=2026-10-19&end=2026-10-19&q=ap-south`.
- `client/` contains the React dashboard. `server/` contains the Express API and data rules.
- `service-usage.json` is a standalone copy of the supplied input. The server loads it at startup.

## Verification and next improvement

Run `npm test` for checks of duplicate handling, dataset totals, combined filters, and trend math. The expected all-services result is 236 included rows, 43,719,101 requests, a 0.38% displayed error rate, and $16,594.11 in included costs.

Verified the Docker build and startup, combined service/date/search filters across both tabs, invalid date ranges, filter reset, and trend drill-down in Chromium. Also checked table pagination, keyboard tab navigation, mobile overflow, and retry after a failed API request. An automated accessibility scan found no violations in the two views tested. The all-services and payments request totals and the `search` trend were cross-checked against the source JSON.

A useful next step would be to show per-day coverage alongside the chart so an operator can distinguish a drop in traffic from missing service data.
