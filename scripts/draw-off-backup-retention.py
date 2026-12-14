#!/usr/bin/python3
"""Preview by default. Linux CLI shares the server backup's flock."""
import argparse
from contextlib import contextmanager
from datetime import datetime, timezone
import hashlib
import os
from pathlib import Path
import re
import stat
import sys

EXPORT = Path('/var/lib/draw-off-backup-export/backups')
LOCK = Path('/run/lock/draw-off-backup.lock')
MANIFEST = re.compile(r'(draw-off-(\d{8}T\d{6}Z)\.dump\.gpg)\.sha256')
RECORD = re.compile(r'([a-fA-F0-9]{64})  (draw-off-\d{8}T\d{6}Z\.dump\.gpg)')


def ordinary_file(path):
    if not stat.S_ISREG(path.lstat().st_mode):
        raise ValueError('Backup pair must contain ordinary files')


def checked_root(directory):
    root = Path(directory).absolute()
    if root.is_symlink() or not root.is_dir() or root.resolve(strict=True) != root:
        raise ValueError('Backup root must be an ordinary canonical directory')
    return root


def digest(path):
    value = hashlib.sha256()
    with path.open('rb') as source:
        for block in iter(lambda: source.read(1024 * 1024), b''):
            value.update(block)
    return value.hexdigest()


def plan_retention(directory):
    root = checked_root(directory)
    pairs, paired, unmanaged = [], set(), []
    files = sorted(p for p in root.iterdir() if not p.is_dir())
    for manifest in files:
        match = MANIFEST.fullmatch(manifest.name)
        if not match:
            continue
        name, stamp = match.groups()
        when = datetime.strptime(stamp, '%Y%m%dT%H%M%SZ').replace(tzinfo=timezone.utc)
        archive = root / name
        ordinary_file(manifest)
        ordinary_file(archive)
        if manifest.stat().st_size > 4096 or archive.stat().st_size == 0:
            raise ValueError('Unexpected checksum size or empty archive')
        entry = RECORD.fullmatch(manifest.read_text(encoding='ascii').strip())
        if not entry or entry[2] != name or digest(archive).lower() != entry[1].lower():
            raise ValueError('Checksum mismatch or invalid checksum record')
        pairs.append({'name': name, 'day': when.date().isoformat(),
                      'stamp': stamp, 'disposition': 'Candidate'})
        paired.update((name, manifest.name))
    days = sorted({p['day'] for p in pairs}, reverse=True)[:7]
    for day in days:
        latest = max((p for p in pairs if p['day'] == day), key=lambda p: p['stamp'])
        latest['disposition'] = 'KeepDaily'
    for file in files:
        if file.name in paired:
            continue
        unmanaged.append({'name': file.name, 'day': '',
                          'disposition': 'Protected' if file.name == 'initial-restore-check.dump.gpg'
                          else 'PreserveUnmanaged'})
    return sorted(pairs, key=lambda p: p['stamp'], reverse=True) + unmanaged


def apply_retention(directory):
    # Caller must hold the same lock as creation; plan is verified inside that lock.
    root = checked_root(directory)
    plan = plan_retention(root)
    candidates = [p for p in plan if p['disposition'] == 'Candidate']
    keepers = [p for p in plan if p['disposition'] == 'KeepDaily']
    if candidates and not keepers:
        raise ValueError('No verified daily point; pruning refused')
    removed = []
    for entry in candidates:
        archive = root / entry['name']
        manifest = root / (entry['name'] + '.sha256')
        for path in (archive, manifest):
            if path.parent != root:
                raise ValueError('Unexpected deletion path')
            ordinary_file(path)
        # Interruption preserves an unmanaged archive rather than an orphan manifest.
        manifest.unlink()
        archive.unlink()
        removed.append(entry['name'])
    return plan, removed


@contextmanager
def backup_lock():
    import fcntl  # Linux CLI only; planner tests do not require Windows flock.
    descriptor = os.open(LOCK, os.O_CREAT | os.O_RDWR, 0o600)
    try:
        fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield
    finally:
        os.close(descriptor)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true', help='Explicitly remove verified candidate pairs')
    args = parser.parse_args()
    try:
        if os.name != 'posix':
            raise ValueError('Run the CLI on the Linux backup server')
        if os.geteuid() != 0:
            raise ValueError('Run through sudo to read the private export directory')
        with backup_lock():
            plan, removed = apply_retention(EXPORT) if args.apply else (plan_retention(EXPORT), [])
            for entry in plan:
                print(f"{entry['disposition']:18} {entry['day']:10} {entry['name']}")
            keepers = sum(p['disposition'] == 'KeepDaily' for p in plan)
            candidates = sum(p['disposition'] == 'Candidate' for p in plan)
            if args.apply:
                print(f'Retention applied: {keepers} daily point(s); {len(removed)} pair(s) removed.')
                print('The table above is the pre-deletion plan; verify a fresh preview afterward.')
            else:
                print(f'Preview only: {keepers} daily point(s); {candidates} candidate pair(s). Nothing deleted.')
        return 0
    except (OSError, ValueError, UnicodeError):
        print('Retention stopped: check permissions, backup pairs, checksums and the backup lock.', file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
