import express from 'express';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { prepareUsage, summarizeUsage } from './usage.js';

const source = JSON.parse(await readFile(new URL('../service-usage.json', import.meta.url), 'utf8'));
const dataset = prepareUsage(source);
const app = express();
const port = Number(process.env.PORT ?? 3000);
const firstDate = dataset.dates.at(0);
const lastDate = dataset.dates.at(-1);

function isAvailableDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  if (value < firstDate || value > lastDate) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

app.get('/api/usage', (request, response) => {
  const { service, start = firstDate, end = lastDate, q } = request.query;
  if (service !== undefined && !dataset.services.includes(service)) {
    return response.status(400).json({ error: 'Choose a service returned by /api/usage.' });
  }
  if (!isAvailableDate(start) || !isAvailableDate(end) || start > end) {
    return response.status(400).json({
      error: `Choose an inclusive date range from ${firstDate} through ${lastDate} in YYYY-MM-DD format.`
    });
  }
  if (q !== undefined && (typeof q !== 'string' || q.length > 100)) {
    return response.status(400).json({ error: 'Search must be a single value of up to 100 characters.' });
  }
  return response.json(summarizeUsage(dataset, service, { start, end, q }));
});

app.use(express.static(fileURLToPath(new URL('../dist/', import.meta.url))));
app.listen(port, '0.0.0.0', () => {
  console.log(`Service usage dashboard listening on port ${port}`);
});
