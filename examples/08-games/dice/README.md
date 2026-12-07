# Dice

Two registered Devnet players commit independently generated shares in 0–5. After both commitments are recorded, the players reveal their shares with 256-bit salts. The covenant verifies signatures, commitments and the running modular sum. The result is 1 plus the sum modulo 6. It carries no prize. The 3 KAS principal goes back to the fixed Owner on Close or aged Refund, and fees have their own input.

The browser uses rejection sampling, which avoids modulo bias from an 8-bit source. A participant can still withhold the last opening. The sample demonstrates deterministic result verification with no fairness guarantee against selective abort.

[Usage](USAGE.md) · [Randomness security](../../../docs/research/randomness-security.md) · [Verification](../../../docs/phase-30-games-verification.md)
