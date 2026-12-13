# HUSH production deployment (Hostinger + Neon)

HUSH now uses a Node.js/Express backend for Google OAuth, secure sessions, Neon PostgreSQL and AI provider calls. **Do not deploy this as a static-only website.** A Vite-only publish copies `dist/` to `public_html` but does not run `server.ts`; the `/api/*` endpoints and OAuth callback would therefore be unavailable.

## Hostinger application settings

Configure the project as a Node.js application (not static publish):

- Node.js runtime: 22
- Package manager: npm
- Install: `npm install`
- Build: `npm run build`
- Start command: `npm start`
- Keep the repository root as the application directory.
- The Express server serves the production Vite output from `dist/` and handles `/api/*`.

If the deployment workflow only offers a static `publish` mode with no Node start command, deploy the backend to a Node.js host and configure a same-origin reverse proxy for `/api/*`. Do not assume a successful Vite build means the backend is running.

## Required environment variables

Set these in Hostinger's server-side environment settings (not in Git):

- `DATABASE_URL`: Neon pooled connection string for runtime.
- `DIRECT_URL`: Neon direct connection string for Prisma migrations.
- `GOOGLE_CLIENT_ID`: Google OAuth Web application client ID.
- `GOOGLE_CLIENT_SECRET`: Google OAuth client secret; server-side only.
- `GOOGLE_REDIRECT_URI`: exact callback URL, e.g. `https://YOUR_DOMAIN/api/auth/google/callback`.
- `VITE_GOOGLE_CLIENT_ID`: same public Google client ID, available during the Vite build.
- `SESSION_SECRET`: random secret with at least 32 characters.
- `APP_URL`: canonical public application URL.
- `BOOTSTRAP_ADMIN_EMAIL`: intended first administrator email. If unset, no account is automatically promoted to administrator.
- At least one AI provider key: `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `NVIDIA_API_KEY`, `OPENROUTER_API_KEY`, `XAI_API_KEY`, `GROQ_API_KEY`, or `DEEPSEEK_API_KEY`.

Optional: `HUSH_PROVIDER_ORDER` controls conversational provider fallback order.

For isolated Codespace terminal execution, deploy the dedicated Docker runner described in [`runner/README.md`](runner/README.md), then set the server-only `HUSH_RUNNER_URL` and `HUSH_RUNNER_TOKEN` variables. Do not mount the Docker socket in the HUSH web server. The runner defaults to no outbound network, so package downloads are disabled until a controlled registry proxy is configured.

## Google Cloud Console

Create an OAuth client of type **Web application**. Add your production domain to Authorized JavaScript origins. Add the exact `GOOGLE_REDIRECT_URI` to Authorized redirect URIs. The callback path is `/api/auth/google/callback`. Keep the client secret private.

## Neon database initialization

After setting both Neon URLs, run once from the project root:

```bash
npm install
npm run db:migrate
npm run build
npm start
```

The first migration creates the HUSH account, conversation, message, assessment, certificate, practice and file metadata tables. Never run `prisma db push --force-reset` against a database containing data.

## Health checks

- `GET /api/health` — backend and AI status.
- `GET /api/ai/providers` — provider availability (keys are never returned).
- `GET /api/auth/me` — current session state.
- Google sign-in should redirect to Google and return to the configured `APP_URL`.

The old Firebase/Firestore files and dependencies have been removed from this branch. Existing Firestore records are not automatically copied into Neon; export and import them separately if historical records must be retained.
