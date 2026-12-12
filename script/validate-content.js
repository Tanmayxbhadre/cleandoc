const fs = require('fs');
const path = require('path');

const manifestPath = path.join(__dirname, '..', 'content-manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const allowedStatuses = new Set(manifest.lifecycle);
const seenSlugs = new Set();
const errors = [];

for (const article of manifest.articles || []) {
  if (!article.slug || seenSlugs.has(article.slug)) errors.push(`Duplicate or missing slug: ${article.slug || '(empty)'}`);
  seenSlugs.add(article.slug);
  for (const field of ['title', 'category', 'author', 'status']) if (!String(article[field] || '').trim()) errors.push(`${article.slug || '(unknown)'} is missing ${field}`);
  if (!allowedStatuses.has(article.status)) errors.push(`${article.slug} has invalid status ${article.status}`);
  if (article.status === 'published' && !article.publishedAt) errors.push(`${article.slug} is published without publishedAt`);
  if (article.status !== 'published' && article.publishedAt) errors.push(`${article.slug} has a publication date before approval`);
  if (article.status === 'published') {
    for (const field of ['intent', 'audience', 'summary', 'wordCount', 'humanReviewed', 'factChecked', 'linksChecked', 'accessibilityChecked', 'updatedAt']) if (!article[field]) errors.push(`${article.slug} is published without ${field}`);
    if (article.wordCount < manifest.editorialPolicy.minimumWordCount) errors.push(`${article.slug} is below the ${manifest.editorialPolicy.minimumWordCount}-word publication floor`);
    if (!article.relatedRoutes?.length) errors.push(`${article.slug} is published without related routes`);
  }
  if (article.status === 'published') {
    const route = path.join(__dirname, '..', 'resources', article.slug, 'index.html');
    if (!fs.existsSync(route)) errors.push(`${article.slug} is published but has no public route`);
  }
}

const origin = 'https://cleandoc.tech';
const root = path.join(__dirname, '..');
const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const locations = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), match => match[1].trim());
const uniqueLocations = new Set(locations);
const publicRoutes = ['/', '/about', '/contact', '/resources/', '/tools/', '/docs/', '/docs/getting-started/', '/docs/privacy-and-security/', '/privacy', '/terms'];
for (const route of publicRoutes) {
  if (!uniqueLocations.has(origin + route)) errors.push(`Sitemap is missing approved route: ${route}`);
}
if (new Set(locations).size !== locations.length) errors.push('Sitemap contains duplicate URLs');

for (const url of new Set([...locations, origin + '/refund'])) {
  if (!url.startsWith(origin + '/')) {
    errors.push(`Sitemap contains a URL outside ${origin}: ${url}`);
    continue;
  }
  const route = url.slice(origin.length);
  if (/^\/(?:login|signup|dashboard|api)(?:[/.]|$)/.test(route)) {
    errors.push(`Sitemap contains a private or API route: ${route}`);
    continue;
  }
  if (!/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]*$/.test(route)) {
    errors.push(`Sitemap URLs must use their clean production routes: ${route}`);
    continue;
  }
  const local = path.join(root, route.endsWith('/') ? `${route}index.html` : `${route}.html`);
  if (!fs.existsSync(local)) {
    errors.push(`Public route is missing locally: ${route}`);
    continue;
  }
  const html = fs.readFileSync(local, 'utf8');
  const canonical = html.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i)?.[1];
  if (canonical !== url) errors.push(`Canonical mismatch for ${route}: expected ${url}, found ${canonical || '(missing)'}`);
}

if (errors.length) {
  console.error('Content validation failed:\n- ' + errors.join('\n- '));
  process.exit(1);
}
console.log(`Content validation passed: ${manifest.articles.length} article records and ${locations.length} sitemap routes and refund canonical checked.`);
