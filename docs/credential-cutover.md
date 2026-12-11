# CleanDoc credential cutover

The release candidate no longer embeds privileged Supabase or Razorpay credentials. The old values are still in Git history. Removing them from the current files does **not** revoke them.

## Before merging to the production branch

1. Identify the hosting project serving `cleandoc.tech` and any other CleanDoc deployments or jobs using the legacy credentials. Check recent provider activity for unauthorized orders, database access, or key use. If there is evidence of active misuse, prioritize revocation over keeping checkout online.
2. Create a new Supabase secret key in [Settings → API Keys](https://supabase.com/dashboard) and put it directly in the host's encrypted `SUPABASE_SECRET_KEY` binding. Ensure `SUPABASE_URL` points at the intended project. The replacement key is for server code only. Any other browser client still using a legacy anon key must switch to a publishable key before disabling legacy keys. [Supabase rotation guide](https://supabase.com/docs/guides/security/rotate-leaked-api-keys)
3. Use Razorpay **Test Mode** in a preview deployment to check login, checkout, payment confirmation, and access to the correct plan using only synthetic data. For the production cutover, configure the replacements as `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. Both names are preferred to the legacy `PAYMENT_*` aliases. Confirm the active webhook URL and its behavior before rotating its independent secret. The Express payment handler reads `RAZORPAY_WEBHOOK_SECRET`. Test the active receiver and reconcile pending or failed webhook deliveries with provider records. Don't keep accepting an exposed secret just to handle retries.
4. Enter all replacements in encrypted host settings, not in Git, chat, frontend code, or browser storage. [Cloudflare Pages secret bindings](https://developers.cloudflare.com/pages/functions/bindings/#secrets) distinguishes production from preview. Do not put live credentials in preview.
5. Coordinate the release, confirm production picked up the new bindings, then retire the old Razorpay key and rotate the webhook secret, and disable the legacy Supabase API keys after all consumers migrate. If rollback is necessary, keep the replacements and never re-enable exposed keys. Review repository-history remediation separately after revocation; no history rewrite is part of this release.

## Local checks

Run `node --test tests/credential-config.test.cjs` and `node script/validate-content.js`. No live APIs are used by the credential tests. A missing key no longer falls back to a fake Razorpay checkout. If the Express development server is intentionally using synthetic payments, use `PAYMENT_PROVIDER=test` and `PAYMENT_MODE=test` with a nonproduction database only.
