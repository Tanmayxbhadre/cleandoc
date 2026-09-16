const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const inventory = JSON.parse(fs.readFileSync(path.join(root, 'seo-inventory.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'content-manifest.json'), 'utf8'));
const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const issues = [];
const warnings = [];
const routeFile = (route) => route === '/' ? 'index.html' : path.join(route.replace(/^\//, ''), route.endsWith('/') ? 'index.html' : '');
const strip = (value) => value.replace(/<[^>]+>/g, '').replace(/&(?:amp|lt|gt|quot|#39);/g, ' ').replace(/\s+/g, ' ').trim();
const attr = (html, tag, name) => { const match = html.match(new RegExp(`<${tag}[^>]*\\b${name}=["']([^"']*)["']`, 'i')); return match ? match[1].trim() : ''; };
const count = (html, tag) => (html.match(new RegExp(`<${tag}\\b`, 'gi')) || []).length;

for (const entry of inventory.routes) {
  const file = path.join(root, routeFile(entry.path));
  if (!fs.existsSync(file)) { issues.push(`${entry.path}: missing local file`); continue; }
  const html = fs.readFileSync(file, 'utf8');
  const title = strip((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [,''])[1]);
  const description = (html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["']/i) || [,''])[1].trim();
  const canonical = attr(html, 'link', 'href');
  if (!title || title.length < 20 || title.length > 65) issues.push(`${entry.path}: title length/absence needs review`);
  const descriptions = [...html.matchAll(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["']/gi)].map((m) => m[1]);
  if (descriptions.length !== 1 || !description || description.length < 70 || description.length > 170) issues.push(`${entry.path}: description length or duplicate metadata issue`);
  if (count(html, 'h1') !== 1) issues.push(`${entry.path}: expected exactly one H1`);
  if (!canonical || canonical !== `${inventory.baseUrl}${entry.path}`) issues.push(`${entry.path}: canonical mismatch`);
  if (entry.indexing === 'index' && /noindex/i.test(html)) issues.push(`${entry.path}: index route contains noindex`);
  if (/localhost|127\.0\.0\.1|example\.com/i.test(html)) issues.push(`${entry.path}: development/example URL found`);
  for (const image of html.matchAll(/<img\b[^>]*>/gi)) if (!/\balt=["'][^"']*["']/i.test(image[0])) issues.push(`${entry.path}: image missing alt text`);
  const jsonBlocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const block of jsonBlocks) { try { JSON.parse(block[1]); } catch { issues.push(`${entry.path}: invalid JSON-LD`); } }
  if (entry.type === 'article' && jsonBlocks.length === 0) issues.push(`${entry.path}: article missing JSON-LD`);
  if (!sitemap.includes(`${inventory.baseUrl}${entry.path}`)) issues.push(`${entry.path}: missing from sitemap`);
}

const titles = new Map();
for (const entry of inventory.routes) {
  const file = path.join(root, routeFile(entry.path));
  if (!fs.existsSync(file)) continue;
  const title = strip((fs.readFileSync(file, 'utf8').match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [,''])[1]);
  if (title) titles.set(title, [...(titles.get(title) || []), entry.path]);
}
for (const [title, routes] of titles) if (routes.length > 1) issues.push(`duplicate title: ${title} (${routes.join(', ')})`);
for (const article of manifest.articles) {
  if (article.status === 'published') for (const field of ['intent','audience','summary','wordCount','humanReviewed','factChecked','linksChecked','accessibilityChecked','updatedAt']) if (!article[field]) issues.push(`${article.slug}: missing editorial field ${field}`);
  if (article.status === 'published' && article.wordCount < manifest.editorialPolicy.minimumWordCount) warnings.push(`${article.slug}: below recommended word-count floor`);
  if (article.status === 'published' && !article.relatedRoutes?.length) warnings.push(`${article.slug}: no related routes configured`);
}
if (sitemap.includes('/login') || sitemap.includes('/dashboard') || sitemap.includes('/api/')) issues.push('sitemap contains private/API route');
const report = { generatedAt: new Date().toISOString(), routeCount: inventory.routes.length, publishedArticleCount: manifest.articles.filter((article) => article.status === 'published').length, issues, warnings, externalMetrics: inventory.externalMetrics, status: issues.length ? 'NEEDS IMPROVEMENT' : 'SEO SYSTEM READY FOR MONITORING' };
fs.writeFileSync(path.join(root, 'seo-monitor-report.json'), JSON.stringify(report, null, 2) + '\n');
if (issues.length) { console.error(`SEO monitor found ${issues.length} issue(s):\n- ${issues.join('\n- ')}`); process.exit(1); }
console.log(`SEO system ready for monitoring: ${report.routeCount} routes, ${report.publishedArticleCount} published articles, ${warnings.length} warning(s).`);
