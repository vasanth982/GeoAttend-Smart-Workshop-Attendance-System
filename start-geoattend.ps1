$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'
$backendEnv = Join-Path $backend '.env'

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw 'Node.js is required. Install Node.js 18 or later and try again.'
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
  throw 'npm is required. Install npm with Node.js and try again.'
}
if (-not (Test-Path -LiteralPath $backendEnv -PathType Leaf)) {
  throw 'backend/.env is missing. Copy backend/.env.example to backend/.env and configure it locally.'
}
if (-not (Test-Path -LiteralPath (Join-Path $backend 'node_modules\mysql2') -PathType Container) -or -not (Test-Path -LiteralPath (Join-Path $frontend 'node_modules\vite') -PathType Container)) {
  throw 'Dependencies are missing. Run npm install once in backend and frontend, then retry.'
}

$listeners = [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
$busyPorts = @($listeners | Where-Object { $_.Port -in @(5000, 5173) })
if ($busyPorts.Count -gt 0) {
  $ports = ($busyPorts | Select-Object -ExpandProperty Port -Unique) -join ', '
  throw "A required application port is already in use ($ports). Stop or inspect the existing service before starting GeoAttend."
}

Push-Location $backend
try {
  $jwtCheck = "require('dotenv').config({path:'.env'});try{require('./config/authConfig').validateJwtSecret()}catch{process.exitCode=1}"
  & node -e $jwtCheck 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) {
    throw 'JWT_SECRET is missing, weak, or a placeholder. Set a private random value in backend/.env; the value is never displayed by this script.'
  }

  $runtimeCheck = "require('dotenv').config({path:'.env'});try{require('./config/runtimeConfig').validateRuntimeConfig()}catch{process.exitCode=1}"
  & node -e $runtimeCheck 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) {
    throw 'Email or database safety configuration is invalid. Use a staging DB_NAME, EMAIL_MODE=disabled, and ENABLE_AUTOMATIC_REMINDERS=false for local testing.'
  }

  $databaseCheck = "require('dotenv').config({path:'.env'});const expected=require('./config/runtimeConfig').validateRuntimeConfig().databaseName;const db=require('./config/db');(async()=>{try{const [[row]]=await db.query('SELECT DATABASE() AS name');if(row.name!==expected)process.exitCode=1}catch{process.exitCode=1}finally{await db.end()}})()"
  & node -e $databaseCheck 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) {
    throw 'Could not connect to the configured database. Check backend/.env and MySQL, without sharing credentials.'
  }
} finally {
  Pop-Location
}

$backendCommand = "cd /d `"$backend`" && npm run dev"
Start-Process -FilePath $env:ComSpec -ArgumentList @('/k', $backendCommand) | Out-Null
$backendReady = $false
for ($attempt = 0; $attempt -lt 25; $attempt++) {
  try {
    $response = Invoke-WebRequest -Uri 'http://127.0.0.1:5000/api/health' -UseBasicParsing -TimeoutSec 2
    if ($response.StatusCode -eq 200) {
      $backendReady = $true
      break
    }
  } catch {
    Start-Sleep -Seconds 1
  }
}
if (-not $backendReady) {
  throw 'Backend did not become ready. Inspect the backend terminal for a safe configuration error.'
}

$frontendCommand = "cd /d `"$frontend`" && npm run dev -- --host 127.0.0.1"
Start-Process -FilePath $env:ComSpec -ArgumentList @('/k', $frontendCommand) | Out-Null
Write-Host 'GeoAttend is starting:'
Write-Host '  Frontend: http://127.0.0.1:5173/'
Write-Host '  Backend:  http://127.0.0.1:5000/'
Write-Host 'Close each terminal window with Ctrl+C when finished.'
