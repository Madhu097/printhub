# Production Deployment Script for Vinayaka PrintHub (PrintFlow)
# Builds backend + frontend and starts the single-origin production server.

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "Building Vinayaka PrintHub (backend + frontend)..." -ForegroundColor Cyan
npm run build

$env:NODE_ENV = "production"
if (-not $env:PORT) { $env:PORT = "5000" }

Write-Host "Starting production server on http://localhost:$($env:PORT) ..." -ForegroundColor Green
Write-Host "Customer Portal: http://localhost:$($env:PORT)/#/order" -ForegroundColor Gray
Write-Host "Order Tracker:   http://localhost:$($env:PORT)/#/track" -ForegroundColor Gray
Write-Host "Admin Dashboard: http://localhost:$($env:PORT)/#/admin" -ForegroundColor Gray

node backend\dist\src\server.js
