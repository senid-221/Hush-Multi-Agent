import { register } from "tsx/esm/api";

// Hostinger starts this JavaScript entry file. Register tsx, then explicitly
// start the Express application exported by the TypeScript backend.
register();
const { startServer } = await import("./server.ts");
await startServer();
