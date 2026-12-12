import { env } from "./config/env.js";
import app from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { startPassExpiryJob } from "./jobs/passExpiry.job.js";
import { logger } from "./utils/logger.js";

const startServer = async () => {
  await connectDatabase();

  const passExpiryJob = startPassExpiryJob();

  const server = app.listen(env.port, () => {
    logger.info(`Server listening on port ${env.port} (${env.nodeEnv})`);
  });

  const shutdown = (signal) => {
    logger.info(`${signal} received; shutting down`);
    passExpiryJob.stop();
    server.close(async (error) => {
      if (error) {
        logger.error({ err: error }, "Failed to close the HTTP server");
        process.exitCode = 1;
      }

      try {
        await disconnectDatabase();
      } catch (disconnectError) {
        logger.error({ err: disconnectError }, "Failed to disconnect from MongoDB");
        process.exitCode = 1;
      }
    });
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
};

process.on("unhandledRejection", (reason) => {
  logger.fatal({ err: reason }, "Unhandled promise rejection");
  process.exit(1);
});

startServer().catch((error) => {
  logger.fatal({ err: error }, "Failed to start the server");
  process.exit(1);
});
