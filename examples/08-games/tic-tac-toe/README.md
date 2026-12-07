# Tic-Tac-Toe

Play a 3×3 game with two Devnet keys. Silverscript verifies alternating Schnorr signatures, one empty-cell update, all eight winning lines, draws and conservation of the 3 KAS carrier. Each transaction consumes one game state and creates its successor under the same Covenant ID. The winner receives no funds. Close, cooperative cancellation and relative-DAA timeout return the full carrier to the Owner.

[Browser guide](USAGE.md) · [Design](../../../docs/research/games-design.md) · [Verification](../../../docs/phase-30-games-verification.md)
