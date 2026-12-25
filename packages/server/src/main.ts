import { readServerSettings } from "./server-settings.js";
import { startServer } from "./server.js";

const { port, stop } = await startServer(readServerSettings(process.env));
console.log(`Dust Law is running at http://127.0.0.1:${String(port)}`);

// Node ignores both signals when it's a container's first process. Docker would then wait 10 seconds
// before each stop, and Ctrl+C wouldn't stop the container.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    void stop();
  });
}
