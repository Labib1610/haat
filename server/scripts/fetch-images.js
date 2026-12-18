// Downloads real product photos listed in seed-images/sources.json.
//
//   npm run images            download anything not yet in seed-images/
//   npm run images -- --force re-download everything
//
// Wikimedia Commons entries ({ slug, commons: "File:..." }) are resolved through the
// Commons API, so the photographer and licence are recorded automatically in
// seed-images/credits.json and shown on the product page. Afterwards run
// "npm run seed" to load the photos into the shop.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'seed-images');
const force = process.argv.includes('--force');
const UA = 'HaatCourseProject/1.1 (educational e-commerce demo; https://github.com)';
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

const { images } = JSON.parse(fs.readFileSync(path.join(DIR, 'sources.json'), 'utf8'));
const creditsFile = path.join(DIR, 'credits.json');
const credits = fs.existsSync(creditsFile) ? JSON.parse(fs.readFileSync(creditsFile, 'utf8')) : {};

const existing = (slug) => Object.values(EXT).map((e) => path.join(DIR, slug + e)).find((f) => fs.existsSync(f));
const stripHtml = (s = '') => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function resolveCommons(title) {
  const api = new URL('https://commons.wikimedia.org/w/api.php');
  Object.entries({
    action: 'query', format: 'json', formatversion: '2', titles: title, prop: 'imageinfo',
    iiprop: 'url|mime|extmetadata', iiurlwidth: '1200', iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl',
  }).forEach(([k, v]) => api.searchParams.set(k, v));
  const res = await fetch(api, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`Commons API ${res.status}`);
  const page = (await res.json()).query?.pages?.[0];
  const info = page?.imageinfo?.[0];
  if (!info) throw new Error('file not found on Commons');
  const meta = info.extmetadata || {};
  const author = stripHtml(meta.Artist?.value) || 'Unknown author';
  const license = meta.LicenseShortName?.value || 'see source';
  return {
    url: info.thumburl || info.url,
    mime: info.mime,
    credit: `Photo: ${author}, ${license}, via Wikimedia Commons`,
    author, license, source: info.descriptionurl,
  };
}

let ok = 0; let skipped = 0; const failed = [];
for (const entry of images) {
  if (!force && existing(entry.slug)) { skipped++; continue; }
  try {
    const src = entry.commons ? await resolveCommons(entry.commons)
      : { url: entry.url, credit: entry.credit || '', license: entry.license || '', source: entry.source || entry.url };
    const res = await fetch(src.url, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`download ${res.status}`);
    const mime = (res.headers.get('content-type') || src.mime || 'image/jpeg').split(';')[0];
    const ext = EXT[mime] || '.jpg';
    for (const e of Object.values(EXT)) fs.rmSync(path.join(DIR, entry.slug + e), { force: true });
    fs.writeFileSync(path.join(DIR, entry.slug + ext), Buffer.from(await res.arrayBuffer()));
    credits[entry.slug] = { credit: src.credit, author: src.author, license: src.license, source: src.source };
    ok++;
    console.log(`✓ ${entry.slug}${ext}  ${src.credit}`);
    await sleep(250); // be polite to Wikimedia
  } catch (err) {
    failed.push(`${entry.slug}: ${err.message}`);
    console.log(`✗ ${entry.slug}  ${err.message}`);
  }
}
fs.writeFileSync(creditsFile, JSON.stringify(credits, null, 2) + '\n');
console.log(`\nDownloaded ${ok}, already present ${skipped}, failed ${failed.length}.`);
if (failed.length) console.log('Failed entries keep their generated artwork. Replace them by hand (see seed-images/README.md).');
console.log('Now run "npm run seed" (from the repo root) to load the photos.\n');
