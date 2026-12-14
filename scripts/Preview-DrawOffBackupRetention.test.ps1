$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Preview-DrawOffBackupRetention.ps1')
$root = Join-Path $env:TEMP ('draw-off-retention-tests-' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $root
function Add-Pair([string]$Stamp) {
    $name = "draw-off-$Stamp.dump.gpg"
    $path = Join-Path $root $name
    [IO.File]::WriteAllBytes($path, [byte[]](1, 2, 128, 255))
    $hash = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText("$path.sha256", "$hash  $name`n")
}
function Check([bool]$Value, [string]$Label) {
    if (!$Value) { throw "FAILED: $Label" }
    "PASS: $Label"
}
try {
    Add-Pair '20261201T010000Z'
    Add-Pair '20261201T020000Z'
    [IO.File]::WriteAllText((Join-Path $root 'initial-restore-check.dump.gpg'), 'protected fixture')
    [IO.File]::WriteAllText((Join-Path $root 'draw-off-20261130T010000Z.dump.gpg'), 'unpaired fixture')
    $plan = @(Get-DrawOffBackupRetentionPlan -Directory $root)
    Check (@($plan | Where-Object Disposition -eq 'KeepDaily').Count -eq 1 -and
        ($plan | Where-Object Disposition -eq 'KeepDaily').Name -eq 'draw-off-20261201T020000Z.dump.gpg') 'Newest verified run selected per UTC day'
    Check (($plan | Where-Object Name -eq 'initial-restore-check.dump.gpg').Disposition -eq 'Protected') 'Initial restore backup protected'
    Check (($plan | Where-Object Name -eq 'draw-off-20261130T010000Z.dump.gpg').Disposition -eq 'PreserveUnmanaged') 'Unpaired archive preserved'
    foreach ($day in 2..9) { Add-Pair ('202612{0:00}T010000Z' -f $day) }
    $before = @(Get-ChildItem -LiteralPath $root -File | ForEach-Object { "$($_.Name):$((Get-FileHash -LiteralPath $_.FullName).Hash)" } | Sort-Object)
    $plan = @(Get-DrawOffBackupRetentionPlan -Directory $root)
    $kept = @($plan | Where-Object Disposition -eq 'KeepDaily')
    Check ($kept.Count -eq 7 -and ($kept.UtcDate | Sort-Object | Select-Object -First 1) -eq '2026-12-03') 'Seven available UTC days selected instead of seven runs'
    $after = @(Get-ChildItem -LiteralPath $root -File | ForEach-Object { "$($_.Name):$((Get-FileHash -LiteralPath $_.FullName).Hash)" } | Sort-Object)
    Check (@(Compare-Object $before $after).Count -eq 0) 'Preview changes no backup bytes or inventory'
    $broken = Join-Path $root 'draw-off-20261209T010000Z.dump.gpg'
    [IO.File]::WriteAllText($broken, 'corrupted')
    $failed = $false
    try { $null = Get-DrawOffBackupRetentionPlan -Directory $root } catch { $failed = $true }
    Check $failed 'Checksum mismatch prevents plan generation'
    Remove-Item -LiteralPath $broken
    $failed = $false
    try { $null = Get-DrawOffBackupRetentionPlan -Directory $root } catch { $failed = $true }
    Check $failed 'Orphaned manifest prevents plan generation'
    Remove-Item -LiteralPath "$broken.sha256"
    Add-Pair '20261340T010000Z'
    $failed = $false
    try { $null = Get-DrawOffBackupRetentionPlan -Directory $root } catch { $failed = $true }
    Check $failed 'Invalid date rejected'
    Remove-Item -LiteralPath (Join-Path $root 'draw-off-20261340T010000Z.dump.gpg'), (Join-Path $root 'draw-off-20261340T010000Z.dump.gpg.sha256')
    $held = [IO.File]::Open((Join-Path $root '.retrieval.lock'), 'Open', 'ReadWrite', 'None')
    try {
        $failed = $false
        try { $null = Get-DrawOffBackupRetentionPlan -Directory $root } catch { $failed = $true }
        Check $failed 'Concurrent retrieval lock respected'
    } finally { $held.Dispose() }
} finally {
    $absolute = [IO.Path]::GetFullPath($root)
    $parent = [IO.Path]::GetFullPath($env:TEMP).TrimEnd('\')
    if ((Split-Path $absolute -Parent) -ne $parent -or
        !(Split-Path $absolute -Leaf).StartsWith('draw-off-retention-tests-')) { throw 'Unsafe test cleanup' }
    Remove-Item -LiteralPath $absolute -Recurse -Force
}
