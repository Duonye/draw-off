# Simulated operations only: no network access, actual keys or Windows alerts.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Invoke-DrawOffBackupJob.ps1') -RemoteHost test.invalid
$testRoot = Join-Path $env:TEMP ('draw-off-status-tests-' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $testRoot
$script:operationFails = $false
$script:notificationFails = $false
$script:operations = 0
$script:notifications = 0
$script:retentions = 0
$script:retentionFails = $false
$script:freshnessState = 'fresh'
function Invoke-BackupFreshnessOperation {
    param($ScriptPath, $BackupDirectory)
    [PSCustomObject]@{ State = $script:freshnessState; NewestBackupUtc = '2026-12-11T00:00:00Z'; NewestBackupName = 'fixture'; BackupAgeHours = 27 }
}
function Invoke-BackupRetrievalOperation {
    param($ScriptPath, $HostName, $BackupDirectory, $KeyFile)
    $script:operations++
    if ($script:operationFails) { throw 'PRIVATE-SENTINEL-MUST-NOT-BE-RECORDED' }
}
function Send-BackupFailureNotification {
    param([bool]$IsTest, [bool]$StatusUnavailable, [string]$FailureCode)
    $script:notifications++
    if ($script:notificationFails) { throw 'Simulated unavailable notification' }
}
function Invoke-BackupRetentionOperation {
    param($ScriptPath, $BackupDirectory)
    $script:retentions++
    if ($script:retentionFails) { throw 'Simulated retention failure' }
    [PSCustomObject]@{ KeptDailyPoints = 1; RemovedPairs = @('fixture-old-pair') }
}
function Run-Job([bool]$TestMode = $false) {
    Invoke-DrawOffBackupJob -ScriptPath 'unused-mock.ps1' -HostName test.invalid `
        -BackupDirectory $testRoot -KeyFile 'unused-mock-key' `
        -StatusDirectory $testRoot -RetentionScriptPath 'unused-retention.ps1' -SimulateFailure $TestMode
}
function Read-Status { Get-Content -LiteralPath (Join-Path $testRoot 'retrieval-status.json') -Raw | ConvertFrom-Json }
function Check([bool]$Value, [string]$Label) {
    if (!$Value) { throw "FAILED: $Label" }
    "PASS: $Label"
}
try {
    $clock = [DateTime]::Parse('2026-12-11T12:00:00Z').ToUniversalTime()
    foreach ($hours in @(0, 26, 26.001, -1)) {
        $result = Get-BackupFreshness -NowUtc $clock -Points @([PSCustomObject]@{
            Name = 'fixture'; Timestamp = $clock.AddHours(-$hours); Disposition = 'KeepDaily' })
        $expected = 'fresh'
        if ($hours -gt 26) { $expected = 'stale-backup' }
        if ($hours -lt 0) { $expected = 'future-dated-backup' }
        Check ($result.State -eq $expected) "Freshness boundary: $hours hours"
    }
    $missingRejected = $false
    try { $null = Get-BackupFreshness -Points @() } catch { $missingRejected = $true }
    Check $missingRejected 'Missing verified backup rejected'
    $script:toastShows = 0
    $fakeNotifier = [PSCustomObject]@{ Setting = $null }
    $fakeNotifier | Add-Member -MemberType ScriptMethod -Name Show -Value {
        param($Toast)
        $script:toastShows++
    }
    Submit-BackupToast -Notifier $fakeNotifier -Toast 'test-toast'
    Check ($script:toastShows -eq 1) 'Null notification setting still permits a display request'
    $fakeNotifier.Setting = 'DisabledForApplication'
    $disabledRejected = $false
    try { Submit-BackupToast -Notifier $fakeNotifier -Toast 'test-toast' } catch { $disabledRejected = $true }
    Check ($disabledRejected -and $script:toastShows -eq 1) 'Known disabled setting prevents a display request'
    $fakeNotifier.Setting = 'Enabled'
    Submit-BackupToast -Notifier $fakeNotifier -Toast 'test-toast'
    Check ($script:toastShows -eq 2) 'Enabled setting permits a display request'
    $exitCode = Run-Job
    $first = Read-Status
    Check ($exitCode -eq 0 -and $first.Status -eq 'success' -and $script:notifications -eq 0) 'Successful retrieval persists status without alert'
    Check ($first.Phase -eq 'complete' -and $script:retentions -eq 1 -and $first.RetainedDailyPoints -eq 1 -and $first.RemovedPairs -eq 1) 'Success requires retention and records its result'
    $script:operationFails = $true
    $exitCode = Run-Job
    $failure = Read-Status
    Check ($exitCode -eq 1 -and $failure.Status -eq 'failure' -and $failure.LastSuccessUtc -eq $first.LastSuccessUtc -and $failure.LastFailureUtc) 'Failure retains last success and records failure time'
    Check ($script:retentions -eq 1 -and $failure.Phase -eq 'retrieval' -and $failure.FailureCode -eq 'retrieval-failed') 'Retrieval failure cannot invoke retention'
    Check ($script:notifications -eq 1 -and $failure.Notification -eq 'requested-not-display-confirmed') 'Failure requests notification without claiming visibility'
    $raw = Get-Content -LiteralPath (Join-Path $testRoot 'retrieval-status.json') -Raw
    Check (!$raw.Contains('PRIVATE-SENTINEL')) 'Raw error details excluded from persistent status'
    $script:notificationFails = $true
    $exitCode = Run-Job
    $unavailable = Read-Status
    Check ($exitCode -eq 1 -and $unavailable.Status -eq 'failure' -and $unavailable.Notification -eq 'unavailable-or-disabled') 'Notification failure does not erase retrieval failure'
    $script:operationFails = $false
    $exitCode = Run-Job
    $recovered = Read-Status
    Check ($exitCode -eq 0 -and $recovered.Status -eq 'success' -and !$recovered.FailureCode -and $recovered.LastFailureUtc -eq $unavailable.LastFailureUtc) 'Verified retry clears active failure while retaining failure history time'
    $beforeHash = (Get-FileHash -LiteralPath (Join-Path $testRoot 'retrieval-status.json')).Hash
    $beforeOperations = $script:operations
    $beforeRetentions = $script:retentions
    $script:notificationFails = $false
    $exitCode = Run-Job $true
    $testStatus = Get-Content -LiteralPath (Join-Path $testRoot 'retrieval-notification-test.json') -Raw | ConvertFrom-Json
    Check ($exitCode -eq 1 -and $testStatus.IsTest -and $testStatus.FailureCode -eq 'controlled-test' -and $script:operations -eq $beforeOperations -and (Get-FileHash -LiteralPath (Join-Path $testRoot 'retrieval-status.json')).Hash -eq $beforeHash) 'Controlled test leaves real retrieval status and operation untouched'
    Check ($script:retentions -eq $beforeRetentions) 'Controlled notification test cannot prune backups'
    $script:retentionFails = $true
    $exitCode = Run-Job
    $retentionFailure = Read-Status
    Check ($exitCode -eq 1 -and $retentionFailure.Status -eq 'failure' -and $retentionFailure.Phase -eq 'retention' -and $retentionFailure.FailureCode -eq 'retention-failed' -and $retentionFailure.LastSuccessUtc -eq $recovered.LastSuccessUtc -and $retentionFailure.LastVerifiedRetrievalUtc) 'Retention failure is distinct and cannot report overall success'
    $script:retentionFails = $false
    $beforeRetentions = $script:retentions
    $priorSuccess = (Read-Status).LastSuccessUtc
    $script:freshnessState = 'stale-backup'
    $exitCode = Run-Job
    $stale = Read-Status
    Check ($exitCode -eq 1 -and $stale.Phase -eq 'freshness' -and $stale.FailureCode -eq 'stale-backup' -and $stale.LastSuccessUtc -eq $priorSuccess -and $script:retentions -eq $beforeRetentions) 'Stale retrieval cannot prune or report overall success'
    $realHash = (Get-FileHash -LiteralPath (Join-Path $testRoot 'retrieval-status.json')).Hash
    $beforeOperations = $script:operations
    $exitCode = Invoke-DrawOffBackupJob -StatusDirectory $testRoot -SimulateStale $true
    $synthetic = Get-Content -LiteralPath (Join-Path $testRoot 'retrieval-freshness-test.json') -Raw | ConvertFrom-Json
    Check ($exitCode -eq 1 -and $synthetic.IsTest -and $synthetic.FailureCode -eq 'stale-backup' -and $script:operations -eq $beforeOperations -and $script:retentions -eq $beforeRetentions -and (Get-FileHash -LiteralPath (Join-Path $testRoot 'retrieval-status.json')).Hash -eq $realHash) 'Synthetic stale test isolates real status, retrieval and pruning'
    $script:freshnessState = 'fresh'
    $beforeOperations = $script:operations
    $held = [IO.File]::Open((Join-Path $testRoot 'retrieval-status.json.lock'), 'Open', 'ReadWrite', 'None')
    try {
        $failed = $false
        try { $null = Run-Job } catch { $failed = $true }
        Check ($failed -and $script:operations -eq $beforeOperations) 'Overlapping wrapper rejected before retrieval'
    } finally { $held.Dispose() }
    [IO.File]::WriteAllText((Join-Path $testRoot 'retrieval-status.json'), '{invalid-json')
    $exitCode = Run-Job
    Check ($exitCode -eq 0 -and (Read-Status).PreviousStatusUnreadable) 'Corrupt prior status is explicitly marked'
    Check (@(Get-ChildItem -LiteralPath $testRoot -Filter '*.partial').Count -eq 0) 'Atomic status updates leave no staging files'
    Remove-Item -LiteralPath (Join-Path $testRoot 'retrieval-status.json')
    $null = New-Item -ItemType Directory -Path (Join-Path $testRoot 'retrieval-status.json')
    $failed = $false
    try { $null = Run-Job } catch { $failed = $true }
    Check $failed 'Unwritable status target cannot report overall success'
} finally {
    $resolved = [IO.Path]::GetFullPath($testRoot)
    $expectedParent = [IO.Path]::GetFullPath($env:TEMP).TrimEnd('\')
    if ((Split-Path $resolved -Parent) -ne $expectedParent -or
        !(Split-Path $resolved -Leaf).StartsWith('draw-off-status-tests-')) {
        throw 'Unsafe test cleanup target.'
    }
    Remove-Item -LiteralPath $resolved -Recurse -Force
}
