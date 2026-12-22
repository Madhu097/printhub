$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
New-Item -ItemType Directory -Force -Path 'D:/PrintFlowData/logs' | Out-Null
Start-Process -FilePath 'npm.cmd' -ArgumentList 'run start -w backend' -WorkingDirectory $root -RedirectStandardOutput 'D:/PrintFlowData/logs/backend.log' -RedirectStandardError 'D:/PrintFlowData/logs/backend-error.log' -WindowStyle Hidden
Write-Host 'PrintFlow backend started. It serves frontend/dist in production after npm run build.'
