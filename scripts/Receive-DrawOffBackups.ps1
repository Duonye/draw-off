# Windows PowerShell 5.1. Downloads encrypted backups; never decrypts or prunes them.
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9.-]*$')]
    [string]$RemoteHost,
    [string]$Destination = (Join-Path $env:LOCALAPPDATA 'DrawOff\PrivateBackups'),
    [string]$IdentityFile = (Join-Path $env:USERPROFILE '.ssh\draw_off_backup')
)

function Invoke-BackupSftp {
    param([string[]]$Commands, [string]$BatchFile,
        [string]$HostName, [string]$KeyFile)

    [IO.File]::WriteAllLines($BatchFile, $Commands, [Text.Encoding]::ASCII)
    $sftp = Join-Path $env:WINDIR 'System32\OpenSSH\sftp.exe'
    if (!(Test-Path -LiteralPath $sftp -PathType Leaf)) {
        throw 'Windows OpenSSH SFTP executable is missing.'
    }
    $arguments = @('-q', '-b', $BatchFile, '-o', 'BatchMode=yes',
        '-o', 'StrictHostKeyChecking=yes', '-o', 'IdentitiesOnly=yes',
        '-o', 'ConnectTimeout=15', '-o', 'ConnectionAttempts=1',
        '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=3',
        '-i', $KeyFile, "drawbackup@$HostName")
    $previousPreference = $ErrorActionPreference
    try {
        # Native stderr must not bypass the explicit exit-code check on PS 5.1.
        $ErrorActionPreference = 'Continue'
        $null = & $sftp @arguments 2>&1
        $transferExit = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $previousPreference
    }
    if ($transferExit -ne 0) {
        throw "SFTP failed (exit $transferExit). Check network, host trust and key access."
    }
}

function Select-DrawOffDailyBackupManifests {
    param([IO.FileInfo[]]$Manifests)
    $ErrorActionPreference = 'Stop'
    $entries = @()
    foreach ($manifest in $Manifests) {
        $entry = [IO.File]::ReadAllText($manifest.FullName).Trim()
        if ($entry -cnotmatch '\A([a-fA-F0-9]{64})  (draw-off-([0-9]{8}T[0-9]{6}Z)\.dump\.gpg)\z') {
            throw 'Unexpected backup checksum format or filename.'
        }
        $digest = $Matches[1]
        $name = $Matches[2]
        $stamp = $Matches[3]
        if ($manifest.Name -cne "$name.sha256") { throw 'Checksum filename mismatch.' }
        $timestamp = [DateTime]::MinValue
        $styles = [Globalization.DateTimeStyles]::AssumeUniversal -bor
            [Globalization.DateTimeStyles]::AdjustToUniversal
        if (![DateTime]::TryParseExact($stamp, "yyyyMMdd'T'HHmmss'Z'",
                [Globalization.CultureInfo]::InvariantCulture, $styles, [ref]$timestamp)) {
            throw 'Backup filename contains an invalid UTC timestamp.'
        }
        $entries += [PSCustomObject]@{
            Manifest = $manifest; Record = $entry; Name = $name
            ExpectedHash = $digest; Timestamp = $timestamp
            UtcDate = $timestamp.ToString('yyyy-MM-dd')
        }
    }
    $days = @($entries | Group-Object UtcDate | Sort-Object Name -Descending | Select-Object -First 7)
    foreach ($day in $days) {
        $day.Group | Sort-Object Timestamp -Descending | Select-Object -First 1
    }
}

function Receive-DrawOffBackups {
    param([string]$HostName, [string]$BackupDirectory, [string]$KeyFile)

    $ErrorActionPreference = 'Stop'
    if (!(Test-Path -LiteralPath $KeyFile -PathType Leaf)) {
        throw 'Dedicated retrieval key is missing.'
    }
    $root = [IO.Path]::GetFullPath($BackupDirectory)
    $null = New-Item -ItemType Directory -Path $root -Force
    $rootItem = Get-Item -LiteralPath $root
    if (!$rootItem.PSIsContainer -or
        ($rootItem.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Backup destination must be an ordinary directory.'
    }
    $lock = $null
    $stage = $null
    try {
        $lock = [IO.File]::Open((Join-Path $root '.retrieval.lock'),
            [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite,
            [IO.FileShare]::None)
        $stage = Join-Path $root ('.retrieval-' + [Guid]::NewGuid().ToString('N'))
        $null = New-Item -ItemType Directory -Path $stage
        $batch = Join-Path $stage 'commands.txt'
        $localStage = $stage.Replace('\', '/')
        if ($localStage -match '["\r\n]' -or $localStage -match '[^\x20-\x7E]') {
            throw 'SFTP staging path must contain printable ASCII without quotes.'
        }
        Invoke-BackupSftp -Commands @("lcd `"$localStage`"",
            'get /backups/*.dump.gpg.sha256') -BatchFile $batch `
            -HostName $HostName -KeyFile $KeyFile

        $manifests = @(Get-ChildItem -LiteralPath $stage -File |
            Where-Object { $_.Name.EndsWith('.dump.gpg.sha256') })
        if ($manifests.Count -eq 0) { throw 'No completed backup manifests were retrieved.' }
        $verified = 0
        $downloaded = 0
        $selected = @(Select-DrawOffDailyBackupManifests -Manifests $manifests)
        foreach ($selection in $selected) {
            $manifest = $selection.Manifest
            $entry = $selection.Record
            $expectedHash = $selection.ExpectedHash
            $name = $selection.Name
            $target = Join-Path $root $name
            $targetManifest = "$target.sha256"
            $newFile = !(Test-Path -LiteralPath $target)
            if ($newFile) {
                Invoke-BackupSftp -Commands @("lcd `"$localStage`"",
                    "get /backups/$name") -BatchFile $batch `
                    -HostName $HostName -KeyFile $KeyFile
                $candidate = Join-Path $stage $name
            } else {
                $candidate = $target
            }
            $item = Get-Item -LiteralPath $candidate
            if ($item.PSIsContainer -or
                ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                throw 'Backup candidate is not an ordinary file.'
            }
            if ((Get-FileHash -LiteralPath $candidate -Algorithm SHA256).Hash -ne $expectedHash) {
                throw "Checksum mismatch for $name; existing copies were not overwritten."
            }
            if (Test-Path -LiteralPath $targetManifest) {
                $existing = Get-Item -LiteralPath $targetManifest
                if ($existing.PSIsContainer -or
                    ($existing.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
                    [IO.File]::ReadAllText($targetManifest).Trim() -cne $entry) {
                    throw 'An existing local checksum differs; stopping without overwrite.'
                }
            }
            if ($newFile) {
                [IO.File]::Move($candidate, $target)
                $downloaded++
            }
            if (!(Test-Path -LiteralPath $targetManifest)) {
                [IO.File]::Move($manifest.FullName, $targetManifest)
            }
            $verified++
        }
        "Retrieval verified: $verified daily backup point(s); $downloaded newly downloaded. No retention deletion performed."
    } finally {
        try {
            if ($stage -and (Test-Path -LiteralPath $stage)) {
                $stageItem = Get-Item -LiteralPath $stage
                if ($stageItem.Parent.FullName -ne $root -or
                    !$stageItem.Name.StartsWith('.retrieval-') -or
                    ($stageItem.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                    throw 'Unexpected temporary cleanup target.'
                }
                Remove-Item -LiteralPath $stage -Recurse -Force
            }
        } finally {
            if ($lock) { $lock.Dispose() }
        }
    }
}

if ($MyInvocation.InvocationName -ne '.') {
    try {
        Receive-DrawOffBackups -HostName $RemoteHost `
            -BackupDirectory $Destination -KeyFile $IdentityFile
    } catch {
        Write-Error -Message $_.Exception.Message -ErrorAction Continue
        exit 1
    }
}
