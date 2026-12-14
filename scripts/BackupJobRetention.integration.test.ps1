# Real wrapper/status/retention, disposable byte fixtures, no network or alerts.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Invoke-DrawOffBackupJob.ps1') -RemoteHost test.invalid
$root = Join-Path $env:TEMP ('draw-off-job-retention-tests-' + [Guid]::NewGuid().ToString('N'))
$backups = Join-Path $root 'backups'
$null = New-Item -ItemType Directory -Path $backups
$fakeRetriever = Join-Path $root 'fake-retrieval.ps1'
[IO.File]::WriteAllText($fakeRetriever, 'param($RemoteHost, $Destination, $IdentityFile)
function Receive-DrawOffBackups { param($HostName, $BackupDirectory, $KeyFile) }')
function Send-BackupFailureNotification { param($IsTest, $StatusUnavailable) }
function Invoke-BackupFreshnessOperation {
    param($ScriptPath, $BackupDirectory)
    . (Join-Path $PSScriptRoot 'Preview-DrawOffBackupRetention.ps1') -BackupDirectory $BackupDirectory
    Get-BackupFreshness -Points @(Get-DrawOffBackupRetentionPlan -Directory $BackupDirectory) `
        -NowUtc ([DateTime]::Parse('2026-12-10T04:00:00Z').ToUniversalTime())
}
function Add-Pair([string]$Stamp) {
    $name = "draw-off-$Stamp.dump.gpg"
    $file = Join-Path $backups $name
    [IO.File]::WriteAllBytes($file, [byte[]](0, 127, 128, 255))
    $hash = (Get-FileHash -LiteralPath $file).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText("$file.sha256", "$hash  $name`n")
}
function Check([bool]$Value, [string]$Label) {
    if (!$Value) { throw "FAILED: $Label" }
    "PASS: $Label"
}
function Run-Job {
    Invoke-DrawOffBackupJob -ScriptPath $fakeRetriever -HostName test.invalid `
        -BackupDirectory $backups -KeyFile 'fake-key' -StatusDirectory $root `
        -RetentionScriptPath (Join-Path $PSScriptRoot 'Invoke-DrawOffBackupRetention.ps1')
}
try {
    Add-Pair '20261210T010000Z'
    Add-Pair '20261210T020000Z'
    $protected = Join-Path $backups 'initial-restore-check.dump.gpg'
    [IO.File]::WriteAllText($protected, 'protected fixture')
    $exitCode = Run-Job
    $status = Get-Content -LiteralPath (Join-Path $root 'retrieval-status.json') -Raw | ConvertFrom-Json
    Check ($exitCode -eq 0 -and $status.Status -eq 'success' -and $status.Phase -eq 'complete') 'Real retention helper completes within wrapper'
    Check ($status.RetainedDailyPoints -eq 1 -and $status.RemovedPairs -eq 1) 'Actual retention counts recorded'
    Check (!(Test-Path -LiteralPath (Join-Path $backups 'draw-off-20261210T010000Z.dump.gpg')) -and (Test-Path -LiteralPath $protected)) 'Only candidate fixture removed, initial fixture preserved'
    $exitCode = Run-Job
    $status = Get-Content -LiteralPath (Join-Path $root 'retrieval-status.json') -Raw | ConvertFrom-Json
    Check ($exitCode -eq 0 -and $status.RemovedPairs -eq 0) 'Repeated integrated job is a no-op for retention'
    Add-Pair '20261210T030000Z'
    [IO.File]::WriteAllText($fakeRetriever, 'param($RemoteHost, $Destination, $IdentityFile)
function Receive-DrawOffBackups { param($HostName, $BackupDirectory, $KeyFile) throw "Simulated retrieval failure" }')
    $exitCode = Run-Job
    $failed = Get-Content -LiteralPath (Join-Path $root 'retrieval-status.json') -Raw | ConvertFrom-Json
    Check ($exitCode -eq 1 -and $failed.Phase -eq 'retrieval' -and (Test-Path -LiteralPath (Join-Path $backups 'draw-off-20261210T020000Z.dump.gpg'))) 'Failed retrieval leaves a real retention candidate untouched'
} finally {
    $absolute = [IO.Path]::GetFullPath($root)
    if ((Split-Path $absolute -Parent) -ne [IO.Path]::GetFullPath($env:TEMP).TrimEnd('\') -or
        !(Split-Path $absolute -Leaf).StartsWith('draw-off-job-retention-tests-')) { throw 'Unsafe test cleanup' }
    Remove-Item -LiteralPath $absolute -Recurse -Force
}
