# QENEX mirror of OpenBot

This repository is QENEX LTD's company mirror of
[nightly-labs/openbot](https://github.com/nightly-labs/openbot).

`main` tracks upstream and carries the QENEX seat-desktop work on top:

- `fix(seats)`: the roster's **Operational** bot resolves to the `vpeng` seat
  (`ops` / `operational` / `operations` aliases, hyphen-tolerant `VP-Eng`).
- `feat(seats)`: seat desktops in the desktop and mobile clients — `qenex://<seat>`
  addresses, the per-chat desktop overlay, the seats panel, and the CSP entry for
  the local WireGuard seat origin (`10.100.0.1`).
- `chore(hosted)`: release checks and the hosted updater read
  `https://qenex.ai/openbot/releases` (the sovereign feed).

Upstream is merged, never rebased. Conflicts are resolved in favour of the QENEX
intent; upstream-only drift is never force-pushed over.

## Sync

`/usr/local/sbin/openbot-upstream-sync` (systemd: `openbot-upstream-sync.timer`,
every 6 hours) fetches upstream, merges into `main`, verifies (`tsc` + the seat
tests) and pushes here. A conflicting or failing merge is aborted and reported,
so this branch only ever receives a tree that typechecks and passes the tests.

The GitHub fork `qenex-agents/openbot` is kept as a secondary remote; pushes
there are opt-in and enabled once the host has write access.
