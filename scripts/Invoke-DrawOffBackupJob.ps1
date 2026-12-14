# Windows PowerShell 5.1: persistent retrieval status and best-effort local alerts.
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9.-]*$')]
    [string]$RemoteHost,
    [string]$Destination = (Join-Path $env:LOCALAPPDATA 'DrawOff\PrivateBackups'),
    [string]$IdentityFile = (Join-Path $env:USERPROFILE '.ssh\draw_off_backup'),
    [switch]$TestFailure,
    [switch]$TestStaleBackup
)

function Write-BackupJobStatus {
    param([string]$Path, [object]$Status)
    $temporary = "$Path.$([Guid]::NewGuid().ToString('N')).partial"
    try {
        $json = $Status | ConvertTo-Json -Depth 4
        [IO.File]::WriteAllText($temporary, $json, (New-Object Text.UTF8Encoding($false)))
        if (Test-Path -LiteralPath $Path) {
            $existing = Get-Item -LiteralPath $Path -ErrorAction Stop
            if ($existing.PSIsContainer -or
                ($existing.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                throw 'Unexpected status-file target.'
            }
            [IO.File]::Replace($temporary, $Path,
                [System.Management.Automation.Language.NullString]::Value)
        } else {
            [IO.File]::Move($temporary, $Path)
        }
    } finally {
        if (Test-Path -LiteralPath $temporary) {
            Remove-Item -LiteralPath $temporary -Force -ErrorAction Stop
        }
    }
}

function Submit-BackupToast {
    param([object]$Notifier, [object]$Toast)
    # Some PowerShell/WinRT combinations expose Setting but return no value.
    $setting = $Notifier.Setting
    if ($null -ne $setting -and $setting.ToString() -ne 'Enabled') {
        throw 'Windows notifications are disabled for this sender.'
    }
    $Notifier.Show($Toast)
}

function Send-BackupFailureNotification {
    param([bool]$IsTest, [bool]$StatusUnavailable = $false, [string]$FailureCode)
    $ErrorActionPreference = 'Stop'
    $null = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
    $null = [Windows.UI.Notifications.ToastNotification, Windows.UI.Notifications, ContentType = WindowsRuntime]
    $null = [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime]
    $app = Get-StartApps -ErrorAction Stop |
        Where-Object { $_.AppID -like '*\WindowsPowerShell\v1.0\powershell.exe' } |
        Select-Object -First 1
    if (!$app) { throw 'Windows PowerShell notification identity not found.' }
    $notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app.AppID)
    $title = 'Draw Off backup job failed'
    $message = 'Inspect retrieval-status.json in the DrawOff Automation folder. Check the failure phase before retrying.'
    if ($IsTest) {
        $title = 'Draw Off backup notification TEST'
        $message = 'Controlled test only. Inspect retrieval-notification-test.json. No server connection or backup deletion occurred.'
    }
    if ($FailureCode -eq 'stale-backup') {
        $title = 'Draw Off backup is stale'
        $message = 'Newest verified backup is over 26 hours old. Inspect retrieval-status.json; pruning was skipped.'
        if ($IsTest) {
            $title = 'Draw Off stale backup TEST'
            $message = 'Synthetic stale-backup test. Inspect retrieval-freshness-test.json. Real backups and status were untouched.'
        }
    }
    if ($StatusUnavailable) {
        $message = 'The job could not record its status. Inspect the scheduled task and local Automation folder permissions.'
    }
    $xml = New-Object Windows.Data.Xml.Dom.XmlDocument
    $xml.LoadXml('<toast><visual><binding template="ToastGeneric"><text></text><text></text></binding></visual></toast>')
    $nodes = $xml.GetElementsByTagName('text')
    $nodes.Item(0).InnerText = $title
    $nodes.Item(1).InnerText = $message
    $toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
    $toast.Tag = 'retrieval-fail'
    $toast.Group = 'draw-off-backup'
    Submit-BackupToast -Notifier $notifier -Toast $toast
}

function Invoke-BackupRetrievalOperation {
    param([string]$ScriptPath, [string]$HostName, [string]$BackupDirectory, [string]$KeyFile)
    . $ScriptPath -RemoteHost $HostName -Destination $BackupDirectory -IdentityFile $KeyFile
    $null = Receive-DrawOffBackups -HostName $HostName -BackupDirectory $BackupDirectory -KeyFile $KeyFile
}

function Invoke-BackupRetentionOperation {
    param([string]$ScriptPath, [string]$BackupDirectory)
    . $ScriptPath -BackupDirectory $BackupDirectory
    Invoke-DrawOffBackupRetention -Directory $BackupDirectory -ApplyChanges $true
}

function Get-BackupFreshness {
    param([object[]]$Points, [DateTime]$NowUtc = [DateTime]::UtcNow)
    $newest = $Points | Where-Object { $_.Disposition -eq 'KeepDaily' } |
        Sort-Object Timestamp -Descending | Select-Object -First 1
    if (!$newest) { throw 'No verified daily backup point.' }
    $timestamp = ([DateTime]$newest.Timestamp).ToUniversalTime()
    $age = ($NowUtc.ToUniversalTime() - $timestamp).TotalHours
    $state = 'fresh'
    if ($age -lt 0) { $state = 'future-dated-backup' }
    elseif ($age -gt 26) { $state = 'stale-backup' }
    [PSCustomObject]@{
        NewestBackupUtc = $timestamp.ToString('o')
        NewestBackupName = $newest.Name
        BackupAgeHours = $age
        State = $state
    }
}

function Invoke-BackupFreshnessOperation {
    param([string]$ScriptPath, [string]$BackupDirectory)
    . (Join-Path (Split-Path $ScriptPath -Parent) 'Preview-DrawOffBackupRetention.ps1') -BackupDirectory $BackupDirectory
    $points = @(Get-DrawOffBackupRetentionPlan -Directory $BackupDirectory)
    Get-BackupFreshness -Points $points
}

function Invoke-DrawOffBackupJob {
    param([string]$ScriptPath, [string]$HostName, [string]$BackupDirectory,
        [string]$KeyFile, [string]$StatusDirectory, [string]$RetentionScriptPath,
        [bool]$SimulateFailure = $false, [bool]$SimulateStale = $false)
    $ErrorActionPreference = 'Stop'
    if ($SimulateFailure -and $SimulateStale) { throw 'Choose only one test mode.' }
    $isTest = $SimulateFailure -or $SimulateStale
    $root = [IO.Path]::GetFullPath($StatusDirectory)
    $directory = Get-Item -LiteralPath $root
    if (!$directory.PSIsContainer -or
        ($directory.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Status directory must be an ordinary existing directory.'
    }
    $statusName = 'retrieval-status.json'
    if ($SimulateFailure) { $statusName = 'retrieval-notification-test.json' }
    if ($SimulateStale) { $statusName = 'retrieval-freshness-test.json' }
    $statusPath = Join-Path $root $statusName
    $lock = [IO.File]::Open((Join-Path $root "$statusName.lock"),
        [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None)
    try {
        $previous = $null
        $unreadable = $false
        if (Test-Path -LiteralPath $statusPath) {
            try {
                $item = Get-Item -LiteralPath $statusPath
                if ($item.PSIsContainer -or
                    ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                    throw 'Unexpected status target.'
                }
                $previous = Get-Content -LiteralPath $statusPath -Raw | ConvertFrom-Json
            } catch { $unreadable = $true }
        }
        $started = [DateTime]::UtcNow.ToString('o')
        $failed = $false
        $phase = 'retrieval'
        $lastRetrieval = $previous.LastVerifiedRetrievalUtc
        $retention = $null
        $freshness = $null
        try {
            if ($SimulateFailure) { throw 'Controlled notification test.' }
            if ($SimulateStale) {
                $phase = 'freshness'
                $now = [DateTime]::UtcNow
                $freshness = Get-BackupFreshness -NowUtc $now -Points @(
                    [PSCustomObject]@{ Name = 'synthetic-test-only'; Timestamp = $now.AddHours(-27); Disposition = 'KeepDaily' })
                throw 'Controlled stale-backup test.'
            }
            Invoke-BackupRetrievalOperation -ScriptPath $ScriptPath -HostName $HostName `
                -BackupDirectory $BackupDirectory -KeyFile $KeyFile
            $lastRetrieval = [DateTime]::UtcNow.ToString('o')
            $phase = 'freshness'
            $freshness = Invoke-BackupFreshnessOperation -ScriptPath $RetentionScriptPath -BackupDirectory $BackupDirectory
            if ($freshness.State -ne 'fresh') { throw 'Backup freshness check failed.' }
            $phase = 'retention'
            $retention = Invoke-BackupRetentionOperation -ScriptPath $RetentionScriptPath `
                -BackupDirectory $BackupDirectory
            $phase = 'complete'
        } catch { $failed = $true }
        $finished = [DateTime]::UtcNow.ToString('o')
        $status = [ordered]@{
            SchemaVersion = 1
            Status = 'success'
            Phase = $phase
            IsTest = $isTest
            AttemptStartedUtc = $started
            AttemptFinishedUtc = $finished
            LastSuccessUtc = $finished
            LastVerifiedRetrievalUtc = $lastRetrieval
            LastFailureUtc = $previous.LastFailureUtc
            FailureCode = $null
            Notification = 'not-needed'
            PreviousStatusUnreadable = $unreadable
            RetainedDailyPoints = $null
            RemovedPairs = $null
            FreshnessLimitHours = 26
            NewestBackupUtc = $null
            NewestBackupName = $null
            BackupAgeHours = $null
            Freshness = 'not-checked'
        }
        if ($freshness) {
            $status.NewestBackupUtc = $freshness.NewestBackupUtc
            $status.NewestBackupName = $freshness.NewestBackupName
            $status.BackupAgeHours = $freshness.BackupAgeHours
            $status.Freshness = $freshness.State
        }
        if ($retention) {
            $status.RetainedDailyPoints = $retention.KeptDailyPoints
            $status.RemovedPairs = $retention.RemovedPairs.Count
        }
        if ($failed) {
            $status.Status = 'failure'
            $status.LastSuccessUtc = $previous.LastSuccessUtc
            $status.LastFailureUtc = $finished
            $status.FailureCode = "$phase-failed"
            if ($phase -eq 'freshness' -and $freshness -and $freshness.State -ne 'fresh') {
                $status.FailureCode = $freshness.State
            }
            if ($SimulateFailure) { $status.FailureCode = 'controlled-test' }
            $status.Notification = 'pending'
        }
        # Persist the failure before attempting a notification that may be suppressed.
        Write-BackupJobStatus -Path $statusPath -Status $status
        if ($failed) {
            try {
                Send-BackupFailureNotification -IsTest $isTest -FailureCode $status.FailureCode
                $status.Notification = 'requested-not-display-confirmed'
            } catch { $status.Notification = 'unavailable-or-disabled' }
            Write-BackupJobStatus -Path $statusPath -Status $status
            return 1
        }
        return 0
    } finally { $lock.Dispose() }
}

if ($MyInvocation.InvocationName -ne '.') {
    try {
        $result = Invoke-DrawOffBackupJob `
            -ScriptPath (Join-Path $PSScriptRoot 'Receive-DrawOffBackups.ps1') `
            -HostName $RemoteHost -BackupDirectory $Destination -KeyFile $IdentityFile `
            -RetentionScriptPath (Join-Path $PSScriptRoot 'Invoke-DrawOffBackupRetention.ps1') `
            -StatusDirectory $PSScriptRoot -SimulateFailure ([bool]$TestFailure) -SimulateStale ([bool]$TestStaleBackup)
        if ($result -eq 0) { Write-Output 'Backup retrieval and retention succeeded; status recorded.' }
        else { Write-Output 'Backup job failed; inspect the persistent status file.' }
        exit $result
    } catch {
        # Do not expose raw exception details or credentials through scheduled output.
        try { Send-BackupFailureNotification -IsTest ([bool]$TestFailure) -StatusUnavailable $true } catch { }
        Write-Error 'Backup job/status recording failed. Check task result and Automation folder permissions.' -ErrorAction Continue
        exit 2
    }
}
