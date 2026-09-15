# CleanDoc technical SEO audit

## Verified in the repository

- Public routes use canonical HTTPS URLs and are listed in `sitemap.xml`.
- Auth, dashboard, API, document, and upload paths are excluded from crawling in `robots.txt`; these rules are not an access-control mechanism.
- Published resource pages expose Article metadata, Open Graph tags, canonical URLs, and visible content.
- `script/validate-content.js` checks content lifecycle fields, duplicate slugs, publication dates, and published route files.
- Express adds baseline `nosniff`, referrer-policy, and permissions-policy response headers.

## Search Console checklist

1. Verify the production domain property.
2. Submit `https://cleandoc.tech/sitemap.xml`.
3. Inspect the homepage, resources hub, and each published resource URL.
4. Review index coverage, mobile usability, Core Web Vitals, and crawl anomalies after deployment.
5. Request indexing only for stable pages with complete content.

## AdSense readiness notes

Approval is not guaranteed by metadata or a sitemap. Before applying or reapplying, manually review that public pages have original useful content, clear navigation, privacy/terms information, contact details, a consistent brand, and no broken or placeholder sections. Confirm the production property and publisher account are correct in the AdSense console.

## Production-only checks

- Verify Supabase RLS and storage policies prevent cross-user document access.
- Confirm private document URLs cannot be fetched without an authorized session.
- Confirm production HTTPS, cookie attributes, redirects, and error responses.
- Run Lighthouse or PageSpeed Insights on the deployed domain, not only localhost.
- Validate Search Console ownership and AdSense scripts in the intended production property.

Last reviewed: 2026-09-16
