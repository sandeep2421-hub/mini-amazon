param(
    [switch]$Quiet
)

$RootDir = $PSScriptRoot
$PidFile = Join-Path $RootDir ".mini-amazon-pids.txt"

if (Test-Path $PidFile) {
    $savedPids = Get-Content $PidFile -ErrorAction SilentlyContinue
    foreach ($procId in $savedPids) {
        if ($procId -match "^\d+$") {
            cmd /c "taskkill /PID $procId /T /F >nul 2>&1"
        }
    }
    Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
}

# Also clean up any listeners still bound to 8001, 8002, or 3000
foreach ($port in @(8001, 8002, 3000)) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        if ($c.OwningProcess -gt 0) {
            cmd /c "taskkill /PID $($c.OwningProcess) /T /F >nul 2>&1"
        }
    }
}

if (-not $Quiet) {
    Write-Host "[OK] Stopped Mini-Amazon services (ports 3000, 8001, 8002)." -ForegroundColor Green
}
