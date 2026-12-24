# Data Decisions

The app reads `service-usage.json` as supplied and prepares the dashboard data in memory. Every excluded row appears once under **Impure data**. The service, date range, and search filters apply to both tabs.

| Rule | Dashboard behavior |
| --- | --- |
| Missing latency | Exclude the whole row from the Overview, chart, and metrics. Display it under **Missing latency**, with an em dash for the missing measurement. |
| Duplicate | Use the date, lowercased service name, and region as the record key. Retain one candidate per key and display the extra rows under **Duplicate records**. Use source order to break ties between rows with the same lowercase preference. |
| Ambiguous service label | Lowercase service names. When labels differ only by case, prefer the row already labeled in lowercase. For October 19, keep `payments-api` and show the extra `Payments-API` row under **Duplicate records**, with its original label for reference. Leave the missing `web-gateway` day as a gap. |
| Negative cost | Exclude the whole row and show it under **Negative cost**. Preserve the signed source value because the dataset gives no explanation for it. |

The API resolves duplicate keys first, then checks the retained rows for missing latency and negative cost. A retained row with both issues goes under **Missing latency**. A missing or excluded service-day contributes no record to the chart or totals.

The supplied file has 241 rows. The overview includes 236. The other five consist of two missing-latency records, two duplicate records, and one negative-cost record.
