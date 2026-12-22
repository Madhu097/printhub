# Run in an elevated PowerShell after reviewing this file.
$root = Split-Path $PSScriptRoot -Parent
$folders = 'uploads','processed','previews','print-ready','temporary','receipts','backups','logs'
foreach ($folder in $folders) { New-Item -ItemType Directory -Force -Path (Join-Path 'D:/PrintFlowData' $folder) | Out-Null }
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\start-printflow.ps1`""
$trigger = New-ScheduledTaskTrigger -AtStartup
Register-ScheduledTask -TaskName 'PrintFlow Startup' -Action $action -Trigger $trigger -Description 'Starts local PrintFlow after Windows startup' -Force
Write-Host 'Storage folders created and startup task registered. Run database setup commands from docs/WINDOWS_SETUP.md first.'
