param(
  [string]$ReplicaSetName = "rs0",
  [string]$MongoHost = "localhost",
  [int]$MongoPort = 27017,
  [string]$DbPath = "C:\data\db",
  [switch]$NoStartApi
)

$ErrorActionPreference = "Stop"

function Write-Step($msg) {
  Write-Host "[dev-up] $msg"
}

function Test-TcpPort($hostName, $port) {
  try {
    $tcp = New-Object Net.Sockets.TcpClient
    $iar = $tcp.BeginConnect($hostName, $port, $null, $null)
    $ok = $iar.AsyncWaitHandle.WaitOne(700)
    if ($ok -and $tcp.Connected) {
      $tcp.EndConnect($iar)
      $tcp.Close()
      return $true
    }
    $tcp.Close()
    return $false
  } catch {
    return $false
  }
}

function Wait-ForMongo($hostName, $port, $timeoutSec = 25) {
  $start = Get-Date
  while (((Get-Date) - $start).TotalSeconds -lt $timeoutSec) {
    if (Test-TcpPort $hostName $port) {
      return $true
    }
    Start-Sleep -Milliseconds 500
  }
  return $false
}

$mongod = Get-Command mongod -ErrorAction SilentlyContinue
if (-not $mongod) {
  throw "mongod not found in PATH. Install MongoDB Server or add mongod.exe to PATH."
}

$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
  throw "node not found in PATH."
}

if (-not (Test-Path $DbPath)) {
  Write-Step "Creating dbPath at $DbPath"
  New-Item -ItemType Directory -Path $DbPath -Force | Out-Null
}

if (-not (Test-TcpPort $MongoHost $MongoPort)) {
  Write-Step "Starting mongod with replica set '$ReplicaSetName' on $MongoHost`:$MongoPort"
  $mongodArgs = @(
    "--dbpath", $DbPath,
    "--replSet", $ReplicaSetName,
    "--port", "$MongoPort",
    "--bind_ip", "127.0.0.1,localhost"
  )
  Start-Process -FilePath $mongod.Source -ArgumentList $mongodArgs -WindowStyle Minimized | Out-Null
} else {
  Write-Step "MongoDB already listening on $MongoHost`:$MongoPort"
}

if (-not (Wait-ForMongo $MongoHost $MongoPort 30)) {
  throw "MongoDB did not become reachable on $MongoHost`:$MongoPort"
}

Write-Step "Initializing / verifying replica set"
Push-Location $PSScriptRoot\..
try {
  $env:MONGO_REPLICA_SET = $ReplicaSetName
  $env:MONGO_RS_HOST = "$MongoHost`:$MongoPort"
  & node .\scripts\initReplicaSet.js
  if ($LASTEXITCODE -ne 0) {
    throw "Replica set initialization failed."
  }
} finally {
  Pop-Location
}

if ($NoStartApi) {
  Write-Step "Replica set ready. Skipping API startup due to -NoStartApi."
  exit 0
}

Write-Step "Starting backend API (npm run dev)"
Push-Location $PSScriptRoot\..
try {
  npm run dev
} finally {
  Pop-Location
}
