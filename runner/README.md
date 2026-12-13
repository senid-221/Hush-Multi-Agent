# HUSH isolated Codespace runner

This service executes user-supplied workspace commands only inside short-lived Docker containers. Deploy it on a **dedicated Linux VM/host**. Do not mount the Docker socket into the HUSH web application.

## Prerequisites

- Linux host with Docker Engine installed and running.
- A private network path from the HUSH backend to this runner. Do not expose port 8787 publicly.
- A random shared token of at least 32 characters.

## Deploy

```sh
cd runner
openssl rand -hex 32
```

Create the host workspace directory and ensure the Docker daemon can access it:

```sh
sudo mkdir -p /opt/hush-runner/jobs
sudo chmod 755 /opt/hush-runner/jobs
```

The Compose file bind-mounts this exact absolute host path into the runner at the same path. Docker uses the host path when creating each isolated execution container.

Create `runner/.env` (never commit it):

```dotenv
HUSH_RUNNER_TOKEN=PASTE_A_RANDOM_64_HEX_CHARACTER_TOKEN_HERE
```

Start the service:

```sh
docker compose --env-file .env -f compose.yml up -d --build
```

The compose file binds the HTTP API to host loopback only (`127.0.0.1:8787`) and mounts `/opt/hush-runner/jobs` at the same absolute path inside the runner. Keep that host path stable because the Docker daemon resolves bind-mount sources on the host, not inside the runner container. Connect the HUSH server through a private VPN/tunnel or an authenticated private reverse proxy. Do not change this to a public bind without TLS, network ACLs and a security review.

Set these server-only HUSH environment variables to the same token and the private HTTPS URL reachable from HUSH:

```dotenv
HUSH_RUNNER_URL=https://YOUR_PRIVATE_RUNNER_HOST
HUSH_RUNNER_TOKEN=THE_SAME_RANDOM_TOKEN
```

Restart the HUSH backend after setting them. Never put either value in a `VITE_*` variable or browser code.

## What is isolated

Every command receives a fresh `node:22-alpine` container with no network, a read-only root filesystem, 512 MiB memory, one CPU, 128 process limit, dropped Linux capabilities, no-new-privileges, a non-root UID, temporary storage and a 30-second maximum. The workspace mount is deleted after execution; the runner also kills and removes timed-out containers. Output is bounded.

## Important current limitation

Outbound networking is disabled (`--network none`). This intentionally blocks arbitrary internet access and means `npm install` cannot fetch packages from the public registry in this default configuration. To support dependency installation safely, add a controlled package-registry mirror/proxy and a narrowly scoped egress policy; do not simply enable unrestricted container networking.

The runner host's Docker socket is a highly privileged boundary. Keep this service on a dedicated host, restrict who can reach its API, rotate the shared token, patch Docker/the host, and do not run unrelated production workloads on that machine. A compromised runner API can control its Docker host.

## Health check

The runner exposes a minimal unauthenticated `GET /health` endpoint for service liveness. It returns only `{ "status": "ok" }` and does not reveal configuration or host details. From the host, inspect the service with:

```sh
curl -fsS http://127.0.0.1:8787/health
docker compose -f compose.yml ps
docker compose -f compose.yml logs --tail=100 hush-runner
```

HUSH will report `503 runner_not_configured` until its backend environment variables are set and the runner is reachable.
