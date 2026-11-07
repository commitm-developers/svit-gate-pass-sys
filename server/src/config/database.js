import mongoose from "mongoose";
import { env } from "./env.js";
import { logger } from "../utils/logger.js";

const connectDatabase = async () => {
  await mongoose.connect(env.mongodbUri);
  logger.info("Connected to MongoDB");
};

const disconnectDatabase = async () => {
  await mongoose.disconnect();
};

export { connectDatabase, disconnectDatabase };
