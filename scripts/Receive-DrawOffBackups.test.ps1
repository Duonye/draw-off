# Disposable encrypted-byte fixtures and simulated SFTP only.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Receive-DrawOffBackups.ps1') -RemoteHost test.invalid
$root = Join-Path $env:TEMP ('draw-off-receive-tests-' + [Guid]::NewGuid().ToString('N'))
$remote = Join-Path $root 'remote'
$local = Join-Path $root 'local'
$null = New-Item -ItemType Directory -Path $remote
$key = Join-Path $root 'fake-key'
[IO.File]::WriteAllText($key, 'fake test key')
$script:downloads = @()
$script:transferFails = $false
function Add-Pair([string]$Stamp) {
    $name = "draw-off-$Stamp.dump.gpg"
    $path = Join-Path $remote $name
    [IO.File]::WriteAllBytes($path, [byte[]](0, 128, 255, 13, 10))
    $hash = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText("$path.sha256", "$hash  $name`n")
}
function Invoke-BackupSftp {
    param([string[]]$Commands, [string]$BatchFile, [string]$HostName, [string]$KeyFile)
    if ($script:transferFails) { throw 'Simulated transfer failure' }
    $stage = $Commands[0].Substring(5).TrimEnd('"')
    if ($Commands[1] -eq 'get /backups/*.dump.gpg.sha256') {
        Get-ChildItem -LiteralPath $remote -Filter '*.sha256' | ForEach-Object {
            [IO.File]::Copy($_.FullName, (Join-Path $stage $_.Name))
        }
    } else {
        $name = $Commands[1].Substring('get /backups/'.Length)
        $script:downloads += $name
        [IO.File]::Copy((Join-Path $remote $name), (Join-Path $stage $name))
    }
}
function Run-Receive {
    Receive-DrawOffBackups -HostName test.invalid -BackupDirectory $local -KeyFile $key
}
function Check([bool]$Value, [string]$Label) {
    if (!$Value) { throw "FAILED: $Label" }
    "PASS: $Label"
}
try {
    Add-Pair '20261201T010000Z'
    Add-Pair '20261201T020000Z'
    $message = Run-Receive
    $chosen = 'draw-off-20261201T020000Z.dump.gpg'
    Check ($script:downloads.Count -eq 1 -and $script:downloads[0] -eq $chosen -and $message -match '1 daily backup point') 'Only newest same-day archive downloaded'
    Check ((Get-FileHash -LiteralPath (Join-Path $local $chosen)).Hash -eq (Get-FileHash -LiteralPath (Join-Path $remote $chosen)).Hash) 'Binary bytes preserved'
    $message = Run-Receive
    Check ($script:downloads.Count -eq 1 -and $message -match '0 newly downloaded') 'Repeat run verifies existing selection'
    Remove-Item -LiteralPath (Join-Path $local "$chosen.sha256")
    $null = Run-Receive
    Check (Test-Path -LiteralPath (Join-Path $local "$chosen.sha256")) 'Interrupted pair publication repaired'
    foreach ($day in 2..9) { Add-Pair ('202612{0:00}T010000Z' -f $day) }
    $script:downloads = @()
    $message = Run-Receive
    Check ($script:downloads.Count -eq 7 -and $message -match '7 daily backup point' -and !($script:downloads -match '2026120[12]T')) 'Seven newest available UTC days selected'
    Check (Test-Path -LiteralPath (Join-Path $local $chosen)) 'Selection does not prune older local copies'
    $script:downloads = @()
    Remove-Item -LiteralPath (Join-Path $local $chosen), (Join-Path $local "$chosen.sha256")
    $message = Run-Receive
    Check ($script:downloads.Count -eq 0 -and !(Test-Path -LiteralPath (Join-Path $local $chosen))) 'Outside-window local archive is not re-downloaded'
    $badLocal = Join-Path $local 'draw-off-20261209T010000Z.dump.gpg'
    [IO.File]::WriteAllText($badLocal, 'altered local file')
    $failed = $false
    try { $null = Run-Receive } catch { $failed = $true }
    Check ($failed -and [IO.File]::ReadAllText($badLocal) -eq 'altered local file') 'Checksum mismatch fails without overwrite'
    Add-Pair '20261209T010000Z'
    [IO.File]::Copy((Join-Path $remote 'draw-off-20261209T010000Z.dump.gpg'), $badLocal, $true)
    Add-Pair '20261340T010000Z'
    $failed = $false
    try { $null = Run-Receive } catch { $failed = $true }
    Check $failed 'Invalid UTC date rejected before archive retrieval'
    Remove-Item -LiteralPath (Join-Path $remote 'draw-off-20261340T010000Z.dump.gpg'), (Join-Path $remote 'draw-off-20261340T010000Z.dump.gpg.sha256')
    [IO.File]::WriteAllText((Join-Path $remote 'draw-off-20261209T010000Z.dump.gpg.sha256'), ((('a' * 64) -join '') + '  ../../escape.dump.gpg'))
    $failed = $false
    try { $null = Run-Receive } catch { $failed = $true }
    Check $failed 'Manifest path traversal rejected'
    $script:transferFails = $true
    $failed = $false
    try { $null = Run-Receive } catch { $failed = $true }
    Check ($failed -and @(Get-ChildItem -LiteralPath $local -Directory -Filter '.retrieval-*').Count -eq 0) 'Transfer failure cleans private staging'
    $script:transferFails = $false
    $held = [IO.File]::Open((Join-Path $local '.retrieval.lock'), 'Open', 'ReadWrite', 'None')
    try {
        $failed = $false
        try { $null = Run-Receive } catch { $failed = $true }
        Check $failed 'Concurrent retrieval rejected'
    } finally { $held.Dispose() }
} finally {
    $absolute = [IO.Path]::GetFullPath($root)
    if ((Split-Path $absolute -Parent) -ne [IO.Path]::GetFullPath($env:TEMP).TrimEnd('\') -or
        !(Split-Path $absolute -Leaf).StartsWith('draw-off-receive-tests-')) { throw 'Unsafe test cleanup' }
    Remove-Item -LiteralPath $absolute -Recurse -Force
}
