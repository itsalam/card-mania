# Rolling back

How to undo a bad release. Nothing rolls back on its own: an alert tells you, and you run one command.

## 1. Notice

Sentry emails on new or returning edge function errors, on any payment function error, and on high-priority app and website errors. Before rolling back, check that the error started with the last deploy: compare its "first seen" time with the deploy time.

## 2. Roll back

Run with `--dry-run` first to see what would change.

| What broke                                                   | Command                                                                                    |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Live site (shadowbx.app, shadowbx.io, cardmania.info)        | `scripts/rollback.sh web live`                                                             |
| Staging site                                                 | `scripts/rollback.sh web staging`                                                          |
| Edge functions, which **both** sites and the app use for now | `scripts/rollback.sh backend staging`, or GitHub → Actions → Roll back staging functions   |
| Database migration                                           | No rollback. Write a new migration that fixes it and merge it to `staging`.                |
| Phone app                                                    | No rollback. Stop testing on the bad build in TestFlight (expire it) and submit a new one. |

`--to` picks a specific build or deploy tag. Without it, the script takes the last one that differs.

From a phone, the website can also be rolled back in Vercel: project → Deployments → an older one → Instant Rollback.

## 3. Revert the PR

A rollback doesn't change git, so the next deploy would bring the bug back. Use **Revert** on the bad PR and merge that into `staging` (and promote, if it had reached `main`).

## Good to know

- **Migrations stay applied.** The script lists the ones newer than the version you're going back to. They're meant to be additive, so older functions should keep working, but check.
- **After a website rollback, Vercel holds the site on that build.** Check that the next deploy actually shows up. If it doesn't, run `vercel promote <deployment url>`.
- **Redirects can't be fully undone.** cardmania.info's are permanent (308), and browsers remember them after a rollback.
- **Running it twice** goes to another version, not further back in a straight line. Use `--to` for the second try.
