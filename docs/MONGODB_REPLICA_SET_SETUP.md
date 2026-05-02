# MongoDB Replica Set Setup (Local)

Your backend uses MongoDB transactions in `topic/result`, so MongoDB must run as a replica set.

## One-command startup (recommended)

From `backend/`:

```powershell
npm run dev:up
```

This script:
- starts `mongod` with `--replSet rs0` (if not already listening on 27017)
- runs replica set init/verification
- starts the backend API (`npm run dev`)

You can initialize replica set only (without starting API):

```powershell
powershell -ExecutionPolicy Bypass -File scripts/dev-up.ps1 -NoStartApi
```

## Manual setup

### 1) Stop existing standalone mongod

If running as a Windows service, stop it first.

### 2) Start mongod with replica set enabled

Example:

```powershell
mongod --dbpath "C:\data\db" --replSet rs0 --port 27017
```

### 3) Initialize replica set from backend

```powershell
cd backend
npm run mongo:init-rs
```

Expected output:
- `Replica set ready. Primary is writable (set=rs0).`

### 4) Validate API flow

```powershell
npm run validate:api
```

If replica set is active, `topic/result` should no longer fail with transaction errors.
