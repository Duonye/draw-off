"""Disposable byte fixtures only; does not touch server paths or real archives."""
import importlib.util
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('retention', Path(__file__).with_name('draw-off-backup-retention.py'))
retention = importlib.util.module_from_spec(spec)
spec.loader.exec_module(retention)


class RetentionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='draw-off-server-retention-')
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()

    def pair(self, stamp):
        archive = self.root / f'draw-off-{stamp}.dump.gpg'
        archive.write_bytes(bytes((0, 127, 128, 255)))
        archive.with_name(archive.name + '.sha256').write_text(
            f'{retention.digest(archive)}  {archive.name}\n', encoding='ascii')
        return archive

    def test_latest_per_day(self):
        self.pair('20261210T010000Z')
        newest = self.pair('20261210T020000Z')
        kept = [p['name'] for p in retention.plan_retention(self.root) if p['disposition'] == 'KeepDaily']
        self.assertEqual(kept, [newest.name])

    def test_seven_days_not_runs(self):
        for day in range(1, 10):
            self.pair(f'202612{day:02}T010000Z')
        self.pair('20261209T020000Z')
        kept = [p for p in retention.plan_retention(self.root) if p['disposition'] == 'KeepDaily']
        self.assertEqual(len(kept), 7)
        self.assertEqual(min(p['day'] for p in kept), '2026-12-03')

    def test_preserves_initial_and_unpaired(self):
        old = self.pair('20261210T010000Z')
        self.pair('20261210T020000Z')
        initial = self.root / 'initial-restore-check.dump.gpg'
        unmanaged = self.root / 'draw-off-20261130T010000Z.dump.gpg'
        initial.write_bytes(b'protected')
        unmanaged.write_bytes(b'unpaired')
        _, removed = retention.apply_retention(self.root)
        self.assertEqual(removed, [old.name])
        self.assertEqual(initial.read_bytes(), b'protected')
        self.assertEqual(unmanaged.read_bytes(), b'unpaired')

    def test_preview_does_not_write(self):
        self.pair('20261210T010000Z')
        self.pair('20261210T020000Z')
        before = {p.name: p.read_bytes() for p in self.root.iterdir()}
        retention.plan_retention(self.root)
        self.assertEqual(before, {p.name: p.read_bytes() for p in self.root.iterdir()})

    def test_repeat_apply(self):
        self.pair('20261210T010000Z')
        self.pair('20261210T020000Z')
        retention.apply_retention(self.root)
        self.assertEqual(retention.apply_retention(self.root)[1], [])

    def test_corruption_prevents_any_deletion(self):
        old = self.pair('20261210T010000Z')
        new = self.pair('20261210T020000Z')
        new.write_bytes(b'corrupt')
        with self.assertRaises(ValueError):
            retention.apply_retention(self.root)
        self.assertTrue(old.exists())
        self.assertTrue(Path(str(old) + '.sha256').exists())

    def test_orphan_manifest(self):
        archive = self.pair('20261210T010000Z')
        archive.unlink()
        with self.assertRaises(OSError):
            retention.plan_retention(self.root)

    def test_invalid_date(self):
        self.pair('20261340T010000Z')
        with self.assertRaises(ValueError):
            retention.plan_retention(self.root)

    def test_manifest_cannot_choose_another_path(self):
        archive = self.pair('20261210T010000Z')
        Path(str(archive) + '.sha256').write_text('a' * 64 + '  ../../outside.dump.gpg')
        with self.assertRaises(ValueError):
            retention.plan_retention(self.root)

    def test_empty_archive(self):
        archive = self.pair('20261210T010000Z')
        archive.write_bytes(b'')
        with self.assertRaises(ValueError):
            retention.plan_retention(self.root)


if __name__ == '__main__':
    unittest.main()
