import { register } from "tsx/esm/api";

// Hostinger's LiteSpeed Node launcher loads this entry with require().
// Keep the entry's synchronous ESM graph free of top-level await: boot the
// TypeScript Express server through a deferred dynamic import instead.
register();

void import("./server.ts")
  .then(({ startServer }) => startServer())
  .catch((error) => {
    console.error("HUSH server failed to start:", error);
    process.exitCode = 1;
  });
