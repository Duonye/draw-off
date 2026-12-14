$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Invoke-DrawOffBackupRetention.ps1')
$root = Join-Path $env:TEMP ('draw-off-prune-tests-' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $root
function Add-Pair([string]$Stamp) {
    $name = "draw-off-$Stamp.dump.gpg"
    $path = Join-Path $root $name
    [IO.File]::WriteAllBytes($path, [byte[]](0, 127, 128, 255))
    $hash = (Get-FileHash -LiteralPath $path).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText("$path.sha256", "$hash  $name`n")
}
function Check([bool]$Value, [string]$Label) {
    if (!$Value) { throw "FAILED: $Label" }
    "PASS: $Label"
}
try {
    foreach ($day in 1..9) { Add-Pair ('202612{0:00}T010000Z' -f $day) }
    Add-Pair '20261209T020000Z'
    [IO.File]::WriteAllText((Join-Path $root 'initial-restore-check.dump.gpg'), 'protected')
    [IO.File]::WriteAllText((Join-Path $root 'draw-off-20261130T010000Z.dump.gpg'), 'unpaired')
    $before = @(Get-ChildItem -LiteralPath $root -Filter '*.dump.gpg')
    $result = Invoke-DrawOffBackupRetention -Directory $root
    Check (!$result.Applied -and $result.Candidates -eq 3 -and @(Get-ChildItem -LiteralPath $root -Filter '*.dump.gpg').Count -eq $before.Count) 'Default invocation previews without deletion'
    $result = Invoke-DrawOffBackupRetention -Directory $root -ApplyChanges $true
    Check ($result.RemovedPairs.Count -eq 3 -and $result.KeptDailyPoints -eq 7) 'Apply retains seven daily points and removes redundant pairs'
    $plan = @(Get-DrawOffBackupRetentionPlan -Directory $root)
    Check (@($plan | Where-Object Disposition -eq 'Candidate').Count -eq 0 -and @($plan | Where-Object Disposition -eq 'KeepDaily').Count -eq 7) 'Post-apply inventory has no remaining candidates'
    Check ((Test-Path -LiteralPath (Join-Path $root 'initial-restore-check.dump.gpg')) -and (Test-Path -LiteralPath (Join-Path $root 'draw-off-20261130T010000Z.dump.gpg'))) 'Protected and unpaired archives remain'
    $result = Invoke-DrawOffBackupRetention -Directory $root -ApplyChanges $true
    Check ($result.RemovedPairs.Count -eq 0) 'Repeated apply is a no-op'
    Add-Pair '20261209T030000Z'
    [IO.File]::WriteAllText((Join-Path $root 'draw-off-20261208T010000Z.dump.gpg'), 'corrupt')
    $count = @(Get-ChildItem -LiteralPath $root -File).Count
    $failed = $false
    try { $null = Invoke-DrawOffBackupRetention -Directory $root -ApplyChanges $true } catch { $failed = $true }
    Check ($failed -and @(Get-ChildItem -LiteralPath $root -File).Count -eq $count) 'Checksum failure prevents any deletion'
    Add-Pair '20261208T010000Z'
    $held = [IO.File]::Open((Join-Path $root '.retrieval.lock'), 'Open', 'ReadWrite', 'None')
    try {
        $failed = $false
        try { $null = Invoke-DrawOffBackupRetention -Directory $root -ApplyChanges $true } catch { $failed = $true }
        Check ($failed -and (Test-Path -LiteralPath (Join-Path $root 'draw-off-20261209T020000Z.dump.gpg'))) 'Concurrent retrieval prevents pruning'
    } finally { $held.Dispose() }
} finally {
    $absolute = [IO.Path]::GetFullPath($root)
    if ((Split-Path $absolute -Parent) -ne [IO.Path]::GetFullPath($env:TEMP).TrimEnd('\') -or
        !(Split-Path $absolute -Leaf).StartsWith('draw-off-prune-tests-')) { throw 'Unsafe test cleanup' }
    Remove-Item -LiteralPath $absolute -Recurse -Force
}
