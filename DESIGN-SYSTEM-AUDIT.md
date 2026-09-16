# CleanDoc unified design system audit

Reviewed: 2026-09-16

## Design direction

CleanDoc now uses a light paper background, white document surfaces, deep green ink, muted sage utility surfaces, and orange focus accents. The visual system is intentionally calm and editorial: compact controls, generous whitespace, restrained borders, and clear states instead of dark dashboards or high-saturation decoration.

## Shared tokens

- `--app-bg`: paper background
- `--app-surface`: white cards and panels
- `--app-surface-soft`: sage utility surfaces and upload states
- `--app-ink`: primary text
- `--app-muted`: supporting text
- `--app-line`: borders and dividers
- `--app-green`: primary action
- `--app-orange`: keyboard focus and attention accent
- `--app-danger`: destructive/error state

## Routes updated

- Authentication: `/login.html`, `/signup.html`, `/forgot-password.html`, `/reset-password.html`
- Product: `/dashboard.html`, `/view-document.html`
- Public token layer: `public.css`
- Shared application layer: `app.css`

The redesign preserves existing form IDs, API calls, authentication scripts, upload flows, document actions, preview dependencies, and route behavior.

## Accessibility checks

- Visible `:focus-visible` styles are present for links, buttons, and form controls.
- Error and success containers retain `aria-live` behavior from the existing templates.
- Existing labels, autocomplete attributes, and button labels are preserved.
- Reduced-motion support is included in the shared layer.
- Mobile layout collapses authentication and application surfaces below tablet widths.

## Performance notes

- No dependency was added.
- The shared stylesheet is a small static asset and avoids runtime JavaScript.
- Existing third-party font, analytics, preview, and auth dependencies were not removed or changed in this pass.
- Production Lighthouse and Core Web Vitals still require deployment testing.

## Verification boundaries

Local checks can confirm syntax, static routes, CSS delivery, and visual rendering. They cannot prove Supabase session behavior, signed URL authorization, upload/download integrity, email delivery, or production analytics. Those workflows require a configured production-like environment and authenticated browser testing.

## Known follow-up

The application pages contain substantial legacy inline styles. `app.css` intentionally overrides the visual layer without rewriting business logic. Consolidating those inline blocks into modular files should be a later refactor after authenticated workflow regression coverage is available.
