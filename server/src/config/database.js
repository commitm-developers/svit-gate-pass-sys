import mongoose from "mongoose";
import { env } from "./env.js";
import { logger } from "../utils/logger.js";

const CONNECTED = 1;
let eventsRegistered = false;

// Hides username and password so the URI is safe to print in logs and error messages
export function maskMongoUri(uri) {
  return String(uri).replace(/\/\/[^/]*@/, "//***@");
}

export function isDatabaseConnected() {
  return mongoose.connection.readyState === CONNECTED;
}

function registerConnectionEvents() {
  if (eventsRegistered) return;
  eventsRegistered = true;

  mongoose.connection.on("disconnected", () => logger.warn("MongoDB disconnected"));
  mongoose.connection.on("reconnected", () => logger.info("MongoDB reconnected"));
  mongoose.connection.on("error", (err) => logger.error({ err }, "MongoDB connection error"));
}

export async function connectDatabase(uri = env.mongodbUri) {
  registerConnectionEvents();

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10_000, // give up after 10s instead of hanging
      maxPoolSize: 10,
    });
  } catch (error) {
    throw new Error(
      `Could not connect to MongoDB (${maskMongoUri(uri)}): ${error.message}. ` +
        "Check MONGODB_URI, the database user and password, and for Atlas the Network Access IP allow-list.",
      { cause: error },
    );
  }

  logger.info(`Connected to MongoDB (${maskMongoUri(uri)})`);
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}
