// Runs before every test file. Test-only values, never real secrets.
process.env.NODE_ENV = "test";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/svit-gate-pass-test";
process.env.JWT_SECRET = "test-jwt-secret-test-jwt-secret-1234";
process.env.QR_SECRET = "test-qr-secret-test-qr-secret-12345";
process.env.CLIENT_URL = "http://localhost:5173";
