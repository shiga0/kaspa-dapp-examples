import tempfile
import unittest
from pathlib import Path

from session import ObservationTimeout, PublicJournal, observe


class VerificationTests(unittest.IsolatedAsyncioTestCase):
    async def test_read_retries_temporary_failure_and_index_lag(self):
        replies = iter([{"status": 502}, {"status": 200, "ready": False}, {"status": 200, "ready": True}])

        async def read():
            return next(replies)

        self.assertTrue((await observe(read, lambda r: r["ready"], interval=0))["ready"])

    async def test_permanent_failure_and_timeout_are_distinct(self):
        async def rejected():
            return {"status": 403}

        with self.assertRaisesRegex(RuntimeError, "403"):
            await observe(rejected, lambda _: False)
        with self.assertRaises(ObservationTimeout):
            await observe(rejected, lambda _: False, seconds=0)

    def test_pending_intent_survives_restart(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "journal.json"
            PublicJournal(path).set("funding", {"alice": {"amount": 5, "address": "public"}})
            self.assertEqual(PublicJournal(path).data["funding"]["alice"]["amount"], 5)


if __name__ == "__main__":
    unittest.main()
