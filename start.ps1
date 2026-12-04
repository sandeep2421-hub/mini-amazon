$ErrorActionPreference = "Stop"
$RootDir = $PSScriptRoot
$LogDir = Join-Path $RootDir ".logs"
$PidFile = Join-Path $RootDir ".mini-amazon-pids.txt"

Write-Host "`n=== Mini-Amazon One-Command Launcher ===" -ForegroundColor Cyan

# 1. Stop any previous Mini-Amazon processes on ports 8001, 8002, 3000
& (Join-Path $RootDir "stop.ps1") -Quiet

if (-not (Test-Path $LogDir)) {
    New-Item -ItemType Directory -Path $LogDir | Out-Null
}

# 2. Verify MySQL is listening on port 3306
$mysqlRunning = $false
try {
    $tcp = New-Object System.Net.Sockets.TcpClient
    $iar = $tcp.BeginConnect("127.0.0.1", 3306, $null, $null)
    $wait = $iar.AsyncWaitHandle.WaitOne(1500, $false)
    if ($wait -and $tcp.Connected) {
        $mysqlRunning = $true
    }
    $tcp.Close()
} catch {}

if (-not $mysqlRunning) {
    Write-Host "[!] MySQL is not listening on 127.0.0.1:3306. Trying to start MySQL Windows service..." -ForegroundColor Yellow
    $mysqlSvc = Get-Service -Name "MySQL*" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($mysqlSvc) {
        try {
            Start-Service -Name $mysqlSvc.Name
            Start-Sleep -Seconds 3
            $mysqlRunning = $true
        } catch {
            Write-Host "[ERROR] Could not start service '$($mysqlSvc.Name)'. Run PowerShell as Administrator or start MySQL manually." -ForegroundColor Red
            exit 1
        }
    } else {
        Write-Host "[ERROR] No MySQL service found and port 3306 is closed. Configure MySQL 8.4 first." -ForegroundColor Red
        exit 1
    }
}
Write-Host "[OK] MySQL is running on port 3306" -ForegroundColor Green

# 3. Ensure Python .venv exists
$VenvUvicorn = Join-Path $RootDir ".venv\Scripts\uvicorn.exe"
if (-not (Test-Path $VenvUvicorn)) {
    Write-Host "[*] Creating Python virtual environment (.venv) and installing backend packages..." -ForegroundColor Yellow
    $PythonExe = "C:\Users\kotas\AppData\Local\Python\bin\python.exe"
    if (-not (Test-Path $PythonExe)) { $PythonExe = "python" }
    & $PythonExe -m venv (Join-Path $RootDir ".venv")
    & (Join-Path $RootDir ".venv\Scripts\pip.exe") install fastapi "uvicorn[standard]" sqlalchemy pymysql cryptography pydantic httpx
}

# 4. Ensure frontend dependencies exist
$FrontendDir = Join-Path $RootDir "frontend"
if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
    Write-Host "[*] Installing Next.js frontend dependencies..." -ForegroundColor Yellow
    Push-Location $FrontendDir
    cmd /c "npm install"
    Pop-Location
}

# 5. Launch Inventory-Service (Port 8002)
Write-Host "[*] Starting Inventory-Service (http://localhost:8002)..." -ForegroundColor Cyan
$invProc = Start-Process -FilePath $VenvUvicorn `
    -ArgumentList "app.main:app", "--host", "0.0.0.0", "--port", "8002" `
    -WorkingDirectory (Join-Path $RootDir "inventory-service") `
    -RedirectStandardOutput (Join-Path $LogDir "inventory.out.log") `
    -RedirectStandardError (Join-Path $LogDir "inventory.err.log") `
    -WindowStyle Hidden `
    -PassThru

# 6. Launch Order-Service (Port 8001)
Write-Host "[*] Starting Order-Service     (http://localhost:8001)..." -ForegroundColor Cyan
$env:INVENTORY_SERVICE_URL = "http://localhost:8002"
$ordProc = Start-Process -FilePath $VenvUvicorn `
    -ArgumentList "app.main:app", "--host", "0.0.0.0", "--port", "8001" `
    -WorkingDirectory (Join-Path $RootDir "order-service") `
    -RedirectStandardOutput (Join-Path $LogDir "order.out.log") `
    -RedirectStandardError (Join-Path $LogDir "order.err.log") `
    -WindowStyle Hidden `
    -PassThru

# 7. Launch Next.js Frontend (Port 3000)
Write-Host "[*] Starting Next.js Frontend  (http://localhost:3000)..." -ForegroundColor Cyan
$feProc = Start-Process -FilePath "cmd.exe" `
    -ArgumentList "/c", "npm run dev" `
    -WorkingDirectory $FrontendDir `
    -RedirectStandardOutput (Join-Path $LogDir "frontend.out.log") `
    -RedirectStandardError (Join-Path $LogDir "frontend.err.log") `
    -WindowStyle Hidden `
    -PassThru

@($invProc.Id, $ordProc.Id, $feProc.Id) | Set-Content -Path $PidFile

# 8. Wait for all 3 services to respond (check IPv4 127.0.0.1 directly to avoid PowerShell IPv6 localhost delay)
function Wait-ForPort($Port, $Name, $DisplayUrl, $HealthUrl) {
    for ($i = 0; $i -lt 30; $i++) {
        try {
            $tcp = New-Object System.Net.Sockets.TcpClient
            $iar = $tcp.BeginConnect("127.0.0.1", $Port, $null, $null)
            $ok = $iar.AsyncWaitHandle.WaitOne(500, $false)
            if ($ok -and $tcp.Connected) {
                $tcp.Close()
                if ($HealthUrl) {
                    $null = Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 3
                }
                Write-Host "[OK] $Name is ready ($DisplayUrl)" -ForegroundColor Green
                return $true
            }
            $tcp.Close()
        } catch {}
        Start-Sleep -Milliseconds 500
    }
    Write-Host "[WARN] $Name took longer than expected to respond. Check .logs\" -ForegroundColor Yellow
    return $false
}

Wait-ForPort 8002 "Inventory-Service" "http://localhost:8002" "http://127.0.0.1:8002/health" | Out-Null
Wait-ForPort 8001 "Order-Service" "http://localhost:8001" "http://127.0.0.1:8001/health" | Out-Null
Wait-ForPort 3000 "Next.js Frontend" "http://localhost:3000" $null | Out-Null

Write-Host "`n==============================================" -ForegroundColor Cyan
Write-Host "  Mini-Amazon is LIVE!" -ForegroundColor Green
Write-Host "  Storefront : http://localhost:3000"
Write-Host "  Orders API : http://localhost:8001/docs"
Write-Host "  Stock API  : http://localhost:8002/docs"
Write-Host "  Stop all   : .\stop.ps1"
Write-Host "==============================================`n" -ForegroundColor Cyan
