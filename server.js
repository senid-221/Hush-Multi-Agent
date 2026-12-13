import { register } from "tsx/esm/api";

// Hostinger's Express runtime expects a JavaScript entry file.
// Register tsx so the existing TypeScript backend can run unchanged.
register();
await import("./server.ts");
