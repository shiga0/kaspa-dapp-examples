"""Run the production winner arithmetic in the official VM, isolated from auth."""
from pathlib import Path
import unittest

from kaspa.experimental import silverscript

SOURCE = (Path(__file__).resolve().parents[1] / "contracts/board.sil").read_text()
RULES = SOURCE.split("        int c0 =", 1)[1].split("        validateOutputState", 1)[0]
FIXTURE = """pragma silverscript ^0.1.0;
contract WinnerFixture() {
    entry test(int next, int turn, int moves, int expected) {
        int c0 =""" + RULES + """        require(outcome == expected);
    }
}
"""
LINES = [(0, 1, 2), (3, 4, 5), (6, 7, 8), (0, 3, 6),
         (1, 4, 7), (2, 5, 8), (0, 4, 8), (2, 4, 6)]


class Winner(unittest.TestCase):
    def test_each_line_for_both_players(self):
        for line in LINES:
            for player in (1, 2):
                with self.subTest(line=line, player=player):
                    board = sum(player * 3**cell for cell in line)
                    result = silverscript.debug_call(FIXTURE, "test", args=[board, player, 4, player])
                    self.assertTrue(result.success, result.error)
                    result = silverscript.debug_call(FIXTURE, "test", args=[board, player, 4, 3-player])
                    self.assertFalse(result.success)

    def test_draw_and_active(self):
        draw = [1, 2, 1, 1, 2, 2, 2, 1, 1]
        board = sum(mark * 3**cell for cell, mark in enumerate(draw))
        self.assertTrue(silverscript.debug_call(FIXTURE, "test", args=[board, 1, 8, 3]).success)
        self.assertTrue(silverscript.debug_call(FIXTURE, "test", args=[1, 1, 0, 0]).success)


if __name__ == "__main__":
    unittest.main()
