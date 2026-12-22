$ErrorActionPreference = 'Stop'
Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object { $_.CommandLine -match 'printflow|backend' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Write-Host 'Matching PrintFlow Node processes stopped.'
