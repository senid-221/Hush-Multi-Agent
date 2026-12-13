# HUSH Codespace execution with E2B

HUSH runs user workspace commands in short-lived E2B cloud sandboxes. The Hostinger Node.js application only coordinates the job; it never runs user-supplied shell commands in the HUSH process and does not need Docker, a VPS, or a Docker socket.

## Hostinger configuration

Add this server-side environment variable in Hostinger:

- `E2B_API_KEY`: the E2B API key. Keep it private; never prefix it with `VITE_` and never expose it to browser code.

The backend uses the official `e2b` JavaScript SDK to create a fresh `base` sandbox for each terminal command, write the saved workspace files under `/workspace`, run the requested command with a 30-second limit, capture bounded output, and destroy the sandbox afterward.

## API behavior

The authenticated HUSH endpoint remains `POST /api/auth/codespace/execute`. It verifies workspace ownership in PostgreSQL before starting a sandbox. The runner applies file-count, path-traversal, per-file and total workspace-size checks. Commands execute only in the E2B sandbox, not in the HUSH web process.

Responses contain `stdout`, `stderr`, `exitCode`, and `durationMs`. Non-zero command exits are returned as terminal output so build and test failures remain visible.

## Preview behavior

The Codespace's in-app HTML preview and the short-lived share-preview/QR flow remain separate from terminal execution. A future persistent runtime preview can use an E2B sandbox port URL; this terminal integration does not claim to create a persistent deployed application URL.

## Verify

After Hostinger installs dependencies and deploys the updated backend:

1. Open a saved Codespace workspace while signed in.
2. Run `echo HUSH_E2B_OK`.
3. Confirm the terminal shows `HUSH_E2B_OK` and exit code `0`.
4. Run a real project test/build command and confirm its stdout/stderr is displayed.

If E2B is not configured, the endpoint returns `503 e2b_not_configured`. If E2B cannot start or complete the job, HUSH returns a bounded service error without exposing secrets.
