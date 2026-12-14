# Windows PowerShell 5.1. Plans retention only; has no deletion operation.
[CmdletBinding()]
param([string]$BackupDirectory = (Join-Path $env:LOCALAPPDATA 'DrawOff\PrivateBackups'))

function Get-DrawOffBackupRetentionPlanCore {
    param([string]$Directory)
    $ErrorActionPreference = 'Stop'
    $root = [IO.Path]::GetFullPath($Directory)
    $item = Get-Item -LiteralPath $root
    if (!$item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Backup root must be an ordinary directory.'
    }
    & {
        $files = @(Get-ChildItem -LiteralPath $root -Force -File)
        $pairs = @()
        $other = @()
        foreach ($file in $files) {
            if ($file.Name -eq '.retrieval.lock') { continue }
            if ($file.Name -cnotmatch '^draw-off-([0-9]{8}T[0-9]{6}Z)\.dump\.gpg\.sha256$') {
                continue
            }
            $stamp = $Matches[1]
            $when = [DateTime]::MinValue
            $styles = [Globalization.DateTimeStyles]::AssumeUniversal -bor
                [Globalization.DateTimeStyles]::AdjustToUniversal
            if (![DateTime]::TryParseExact($stamp, "yyyyMMdd'T'HHmmss'Z'",
                    [Globalization.CultureInfo]::InvariantCulture, $styles, [ref]$when)) {
                throw 'Backup filename contains an invalid UTC timestamp.'
            }
            $name = $file.Name.Substring(0, $file.Name.Length - 7)
            $archive = Get-Item -LiteralPath (Join-Path $root $name)
            foreach ($candidate in @($file, $archive)) {
                if ($candidate.PSIsContainer -or
                    ($candidate.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                    throw 'Backup pair must contain ordinary files.'
                }
            }
            if ($archive.Length -eq 0) { throw 'Encrypted backup is empty.' }
            $record = [IO.File]::ReadAllText($file.FullName).Trim()
            if ($record -cnotmatch '\A([a-fA-F0-9]{64})  (draw-off-[0-9]{8}T[0-9]{6}Z\.dump\.gpg)\z') {
                throw 'Invalid checksum record; no retention plan produced.'
            }
            $digest = $Matches[1]
            if ($Matches[2] -cne $name -or
                (Get-FileHash -LiteralPath $archive.FullName -Algorithm SHA256).Hash -ne $digest) {
                throw 'Backup checksum mismatch; no retention plan produced.'
            }
            $pairs += [PSCustomObject]@{
                Name = $name
                UtcDate = $when.ToString('yyyy-MM-dd')
                Timestamp = $when
                Disposition = 'Candidate'
                Reason = 'Older run on a retained day, or outside the seven newest available UTC days'
            }
        }
        $days = @($pairs | Group-Object UtcDate | Sort-Object Name -Descending | Select-Object -First 7)
        foreach ($day in $days) {
            $latest = $day.Group | Sort-Object Timestamp -Descending | Select-Object -First 1
            $latest.Disposition = 'KeepDaily'
            $latest.Reason = 'Newest checksum-verified pair for this retained UTC day'
        }
        $pairedNames = @($pairs | ForEach-Object { $_.Name; "$($_.Name).sha256" })
        foreach ($file in $files) {
            if ($file.Name -eq '.retrieval.lock' -or $pairedNames -ccontains $file.Name) { continue }
            $disposition = 'PreserveUnmanaged'
            $reason = 'Not a recognized complete pair; leave untouched'
            if ($file.Name -ceq 'initial-restore-check.dump.gpg') {
                $disposition = 'Protected'
                $reason = 'Initial verified restore backup; excluded from pruning'
            }
            $other += [PSCustomObject]@{
                Name = $file.Name; UtcDate = ''; Timestamp = $null
                Disposition = $disposition; Reason = $reason
            }
        }
        @($pairs | Sort-Object Timestamp -Descending) + $other
    }
}

function Get-DrawOffBackupRetentionPlan {
    param([string]$Directory)
    $ErrorActionPreference = 'Stop'
    $root = [IO.Path]::GetFullPath($Directory)
    $item = Get-Item -LiteralPath $root
    if (!$item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Backup root must be an ordinary directory.'
    }
    $lock = [IO.File]::Open((Join-Path $root '.retrieval.lock'),
        [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None)
    try { Get-DrawOffBackupRetentionPlanCore -Directory $root }
    finally { $lock.Dispose() }
}

if ($MyInvocation.InvocationName -ne '.') {
    try {
        $plan = @(Get-DrawOffBackupRetentionPlan -Directory $BackupDirectory)
        $plan | Select-Object Name, UtcDate, Disposition | Format-Table -AutoSize
        $kept = @($plan | Where-Object Disposition -eq 'KeepDaily').Count
        $candidates = @($plan | Where-Object Disposition -eq 'Candidate').Count
        "Preview only: $kept daily point(s) retained; $candidates older pair(s) identified. Nothing deleted."
        'Candidate means the archive/checksum pair together. Unpaired and initial backups stay untouched.'
    } catch {
        Write-Error -Message $_.Exception.Message -ErrorAction Continue
        exit 1
    }
}
