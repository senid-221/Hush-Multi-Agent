# HUSH Admin Control Center

## Access
- Sign in with a verified Google account whose email matches `BOOTSTRAP_ADMIN_EMAIL`.
- Set `BOOTSTRAP_ADMIN_EMAIL` in Hostinger to the intended platform owner/admin email.
- The backend enforces admin access with `requireRole(['super_admin', 'admin'])`; hiding the admin menu is only a UI convenience, not the security boundary.
- Do not promote an account by changing browser storage or client-side state.

## Database migration
After merging and deploying, run:

```bash
npm run db:migrate
```

This creates the payment methods, payment records, plan configuration and global appearance tables.

## Plans and subscribers
- Starter, Business and Pro prices are initialized to $10, $40 and $100 per month.
- Admins can assign or change a user's plan and set a monthly token allowance.
- A blank paid-plan token allowance means unlimited tokens. A numeric value is enforced server-side for the active billing period.
- Approved manual payment records activate the selected plan for 30 days. Automatic recurring billing is not implemented by this manual review flow.

## Payment methods
Payment methods store public payment instructions, currency, merchant/account name and a public account reference. Never store gateway API secrets in these records.

For automated payment integrations, add the payment provider's secret credentials as Hostinger environment variables and implement verified server-to-server webhooks. Do not mark a payment approved based only on a browser redirect or client-side claim.

## Global appearance
The Appearance tab persists typography and theme settings in Neon. The public `GET /api/appearance` endpoint exposes only the display settings; writes are restricted to admins.

## Payment workflow
1. An authenticated customer selects a plan and submits a payment reference through `POST /api/payments`.
2. The record is stored with status `pending`.
3. An admin verifies the funds independently and approves or rejects the record.
4. Approval activates the selected subscription for a 30-day period.
