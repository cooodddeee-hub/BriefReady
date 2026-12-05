import { createApp } from "./app.js";
import { env } from "./config/env.js";

const app = createApp();

const server = app.listen(env.PORT, "0.0.0.0", () => {
  console.log(
    `[briefready-api] listening on http://0.0.0.0:${env.PORT} (${env.NODE_ENV})`,
  );
});

server.requestTimeout = 95_000;
server.headersTimeout = 15_000;
server.keepAliveTimeout = 65_000;

server.on("error", (error: NodeJS.ErrnoException) => {
  console.error(`[briefready-api] server error: ${error.code ?? error.message}`);
  process.exit(1);
});

let isShuttingDown = false;
function shutdown(signal: string) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  console.log(`[briefready-api] received ${signal}, closing server...`);

  const forceExitTimer = setTimeout(() => {
    console.error("[briefready-api] graceful shutdown timed out; exiting.");
    process.exit(1);
  }, 5_000);
  forceExitTimer.unref();

  server.close((err) => {
    clearTimeout(forceExitTimer);
    if (err) {
      console.error("[briefready-api] error during shutdown:", err.message);
      process.exit(1);
    }
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
