# HUSH isolated Codespace runner

The HUSH web server never executes workspace commands locally. It proxies authenticated requests to a separately deployed sandbox service.

## HUSH server configuration

Set these secrets on the HUSH server:

- `HUSH_RUNNER_URL`: private HTTPS base URL of the runner service (no trailing slash required).
- `HUSH_RUNNER_TOKEN`: high-entropy bearer token shared only with the runner service.

If either value is missing, the terminal returns a clear `503 runner_not_configured` response. Do not expose either value to the browser.

## Runner API contract

HUSH calls `POST /v1/execute` with:

```json
{
  "workspaceId": "workspace-...",
  "ownerId": "user-id",
  "command": "npm test",
  "files": [
    { "id": "file-1", "path": "src/index.ts", "language": "typescript", "code": "..." }
  ],
  "timeoutMs": 30000,
  "outputLimitBytes": 64000
}
```

The runner responds with JSON:

```json
{
  "stdout": "test output",
  "stderr": "",
  "exitCode": 0,
  "durationMs": 420
}
```

Non-2xx responses are treated as runner failures. HUSH truncates returned output before displaying it.

## Required isolation controls for the runner deployment

The runner is a separate trust boundary and must enforce all of the following before it is connected to HUSH:

1. Authenticate the bearer token with constant-time comparison; accept traffic only over private HTTPS/networking.
2. Create a fresh ephemeral sandbox for every execution (or a strongly isolated per-user workspace), never execute commands in the runner API process.
3. Run as an unprivileged user with read-only root filesystem, no host mounts, no Docker socket, no host PID/network namespaces, and no access to HUSH/DB credentials.
4. Apply CPU, memory, process-count, disk, wall-clock, and output limits. Kill the entire process tree on timeout.
5. Default-deny outbound network access; allow package registries only through an explicit egress policy if package installation is enabled.
6. Mount only the submitted workspace files into the sandbox. Reject absolute paths, traversal segments, symlinks, and oversized archives/files.
7. Destroy the sandbox and its writable storage after the command; never reuse one user's filesystem for another user.
8. Rate-limit by owner and workspace, log execution metadata (not secrets), and return only bounded stdout/stderr plus exit code and duration.

**Important:** The HUSH API adapter and terminal UI are included in this change. The sandbox provider itself must be deployed separately and configured with the two environment variables above before commands can execute. This repository intentionally does not run untrusted code inside the HUSH application process.
