$api = try { Invoke-RestMethod -Uri 'http://localhost:5000/api/health' -TimeoutSec 5 } catch { @{ status = 'offline'; error = $_.Exception.Message } }
$drive = Get-PSDrive -Name D -ErrorAction SilentlyContinue
[PSCustomObject]@{ ApiStatus = $api.status; Database = $api.database; FreeGB = if ($drive) { [math]::Round($drive.Free / 1GB, 2) } else { $null }; CheckedAt = Get-Date } | Format-List
