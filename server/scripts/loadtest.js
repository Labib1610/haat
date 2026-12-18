// Performance check for the "pages load in under 2 seconds" requirement.
// Start the server first (npm run dev or npm start), then: npm run loadtest
// Simulates 50 concurrent shoppers hitting the busiest endpoints for 10 seconds each.
import autocannon from 'autocannon';

const BASE = process.env.LOADTEST_URL || 'http://localhost:4000';
const targets = [
  ['Catalog page (search + filters)', '/api/products?category=nakshi-kantha&sort=rating&limit=12'],
  ['Full-text search', '/api/products?q=jamdani'],
  ['Categories', '/api/categories'],
];

const first = await fetch(`${BASE}/api/products?limit=1`).then((r) => r.json()).catch(() => null);
if (!first) { console.error(`Server not reachable at ${BASE}. Start it first.`); process.exit(1); }
targets.push(['Product detail', `/api/products/${first.items[0].slug}`]);

let ok = true;
console.log(`\nLoad test against ${BASE}: 50 concurrent connections, 10s per endpoint\n`);
for (const [name, path] of targets) {
  const r = await autocannon({ url: BASE + path, connections: 50, duration: 10 });
  const p99 = r.latency.p99;
  const pass = p99 < 2000 && r.non2xx === 0;
  ok &&= pass;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name.padEnd(34)} ${String(Math.round(r.requests.average)).padStart(6)} req/s   p50 ${r.latency.p50}ms   p99 ${p99}ms   errors ${r.non2xx + r.errors}`);
}
console.log(ok ? '\nAll endpoints answer in well under 2 seconds at the 99th percentile.\n' : '\nSome endpoints were too slow.\n');
process.exit(ok ? 0 : 1);
