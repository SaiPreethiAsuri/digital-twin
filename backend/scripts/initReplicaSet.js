const mongoose = require("mongoose");
require("../src/config/loadEnv");

const RS_NAME = process.env.MONGO_REPLICA_SET || "rs0";
const RS_HOST = process.env.MONGO_RS_HOST || "localhost:27017";
const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017/digital_twin_learning";

const buildDirectUri = (uri) => {
  try {
    const u = new URL(uri);
    u.searchParams.delete("replicaSet");
    u.searchParams.set("directConnection", "true");
    return u.toString();
  } catch (_e) {
    return uri;
  }
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const main = async () => {
  try {
    await mongoose.connect(buildDirectUri(MONGO_URI));

    const admin = mongoose.connection.db.admin();
    const hello = await admin.command({ hello: 1 });

    if (hello.setName) {
      console.log(`Replica set already configured: ${hello.setName}`);
      process.exit(0);
    }

    try {
      await admin.command({
        replSetInitiate: {
          _id: RS_NAME,
          members: [{ _id: 0, host: RS_HOST }],
        },
      });
      console.log(`replSetInitiate issued with set=${RS_NAME}, host=${RS_HOST}`);
    } catch (err) {
      if (String(err.message || "").includes("already initialized")) {
        console.log("Replica set already initialized.");
      } else {
        throw err;
      }
    }

    let isPrimary = false;
    for (let i = 0; i < 20; i++) {
      const h = await admin.command({ hello: 1 });
      if (h.setName && h.isWritablePrimary) {
        isPrimary = true;
        break;
      }
      await sleep(1000);
    }

    if (!isPrimary) {
      throw new Error(
        "Replica set was initiated but primary did not become writable in time."
      );
    }

    console.log(`Replica set ready. Primary is writable (set=${RS_NAME}).`);
    process.exit(0);
  } catch (err) {
    const msg = String(err.message || "");
    if (msg.includes("not running with --replSet")) {
      console.error(
        "MongoDB is running in standalone mode. Start mongod with --replSet rs0, then re-run this script."
      );
    } else {
      console.error("Replica set initialization failed:", err.message);
    }
    process.exit(1);
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
};

main();
