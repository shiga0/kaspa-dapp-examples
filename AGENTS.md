# Repository guidance

- Follow the phase and scope requested by the user. Use official Kaspa documentation, versioned Rusty Kaspa and Silverscript sources, and KIPs for protocol claims.
- Keep examples independently runnable where practical. Record the supported network, dependency versions, reproducible commands, observed results, and unverified cases.
- Use development networks for examples. Keep keys, seeds, wallets, and local credentials out of source control. Keep RPC access local or private.
- Obtain the user's confirmation before changing, restarting, or stopping an existing Kaspa node. Obtain confirmation before pushing to GitHub or merging into main.
- Reuse shared code when several examples need it. Keep normal and failure-path verification specific to the behavior under change.
