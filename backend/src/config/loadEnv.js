const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

const backendRoot = path.resolve(__dirname, "../..");
const envPath = path.join(backendRoot, ".env");
const envLocalPath = path.join(backendRoot, ".env.local");

// Load committed .env defaults first, then override with gitignored .env.local secrets.
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath, override: true });
}

if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath, override: true });
}
