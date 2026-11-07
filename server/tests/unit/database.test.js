import { describe, it, expect, vi, beforeEach } from "vitest";

const mongooseMock = vi.hoisted(() => ({
  connect: vi.fn(),
  disconnect: vi.fn(),
  connection: { readyState: 0, on: vi.fn() },
}));

vi.mock("mongoose", () => ({ default: mongooseMock }));

import { env } from "../../src/config/env.js";
import {
  connectDatabase,
  disconnectDatabase,
  isDatabaseConnected,
  maskMongoUri,
} from "../../src/config/database.js";

describe("maskMongoUri", () => {
  it("hides the username and password", () => {
    const masked = maskMongoUri("mongodb+srv://admin:SuperSecret123@cluster0.abc.mongodb.net/svit");
    expect(masked).toBe("mongodb+srv://***@cluster0.abc.mongodb.net/svit");
    expect(masked).not.toContain("SuperSecret123");
  });

  it("leaves a URI without credentials unchanged", () => {
    expect(maskMongoUri("mongodb://127.0.0.1:27017/svit")).toBe("mongodb://127.0.0.1:27017/svit");
  });
});

describe("connectDatabase", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("connects with the given URI and a server selection timeout", async () => {
    mongooseMock.connect.mockResolvedValue(undefined);
    await connectDatabase("mongodb://127.0.0.1:27017/x");
    expect(mongooseMock.connect).toHaveBeenCalledWith(
      "mongodb://127.0.0.1:27017/x",
      expect.objectContaining({ serverSelectionTimeoutMS: expect.any(Number) }),
    );
  });

  it("uses MONGODB_URI from env by default", async () => {
    mongooseMock.connect.mockResolvedValue(undefined);
    await connectDatabase();
    expect(mongooseMock.connect.mock.calls[0][0]).toBe(env.mongodbUri);
  });

  it("throws a clear error that does not leak the password", async () => {
    mongooseMock.connect.mockRejectedValue(new Error("bad auth"));
    const uri = "mongodb+srv://admin:SuperSecret123@cluster0.abc.mongodb.net/svit";

    const error = await connectDatabase(uri).catch((e) => e);

    expect(error.message).toContain("Could not connect to MongoDB");
    expect(error.message).toContain("cluster0.abc.mongodb.net/svit");
    expect(error.message).not.toContain("SuperSecret123");
    expect(error.cause.message).toBe("bad auth");
  });
});

describe("isDatabaseConnected", () => {
  it("is true only when readyState is 1", () => {
    mongooseMock.connection.readyState = 1;
    expect(isDatabaseConnected()).toBe(true);
    mongooseMock.connection.readyState = 0;
    expect(isDatabaseConnected()).toBe(false);
  });
});

describe("disconnectDatabase", () => {
  it("disconnects mongoose", async () => {
    mongooseMock.disconnect.mockResolvedValue(undefined);
    await disconnectDatabase();
    expect(mongooseMock.disconnect).toHaveBeenCalledTimes(1);
  });
});
