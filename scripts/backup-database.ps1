param([string]$DatabaseUrl = $env:DATABASE_URL)
if (-not $DatabaseUrl) { throw 'Set DATABASE_URL before running backup.' }
$dir = 'D:/PrintFlowData/backups'; New-Item -ItemType Directory -Force -Path $dir | Out-Null
$file = Join-Path $dir ("printflow-" + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.dump')
pg_dump --format=custom --file $file $DatabaseUrl
Write-Host "Database backup written to $file (customer documents are not included)."
