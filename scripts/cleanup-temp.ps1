param([string]$StoragePath = 'D:/PrintFlowData')
$targets = @('temporary','previews')
foreach ($folder in $targets) { $path = Join-Path $StoragePath $folder; if (Test-Path -LiteralPath $path) { Get-ChildItem -LiteralPath $path -File | Where-Object { $_.LastWriteTime -lt (Get-Date).AddHours(-2) } | Remove-Item -Force } }
Write-Host 'Eligible temporary files cleaned.'
