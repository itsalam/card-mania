#!/usr/bin/env bash
# scripts/rollback.sh — put a site or the staging edge functions back to an earlier deploy.
#
# Usage:
#   scripts/rollback.sh web live|staging [--to <deployment url>] [--dry-run] [--yes]
#   scripts/rollback.sh backend staging  [--to <deploy tag>]     [--dry-run] [--yes]
#
# web      Points the site at an earlier Vercel build. Takes seconds; nothing is rebuilt.
#          Default: the newest working build older than the one being served.
# backend  Redeploys edge functions from an earlier deploy-staging-* tag. Default: the newest
#          tag whose functions differ from what's deployed. Database migrations are NOT undone:
#          fix those with a new migration. Functions added since the tag are left running.
#
# A rollback doesn't change git. Revert the bad PR too, or the next deploy brings it back.
# Runbook: docs/rollback.md

set -euo pipefail
cd "$(dirname "$0")/.."

SCOPE="vincent-lam-s-projects"
die() { echo "✗ $*" >&2; exit 1; }
usage() { sed -n '2,/^$/p' "$0" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }

case "${1:-}" in -h | --help) usage 0 ;; esac
[ $# -ge 2 ] || usage 1
KIND="$1" ENV_NAME="$2"
shift 2
TO="" DRY_RUN=0 YES=0
while [ $# -gt 0 ]; do
  case "$1" in
    --to) [ -n "${2:-}" ] || die "--to needs a value"; TO="$2"; shift ;;
    --dry-run) DRY_RUN=1 ;;
    --yes) YES=1 ;;
    *) die "Unknown option: $1" ;;
  esac
  shift
done

confirm() {
  [ "$YES" = 1 ] && return
  printf 'Type "%s" to roll back: ' "$ENV_NAME"
  read -r answer
  [ "$answer" = "$ENV_NAME" ] || die "Aborted"
}

rollback_web() {
  local project host builds current
  case "$ENV_NAME" in
    live) project=card-mania host=shadowbx.app ;;
    staging) project=card-mania-staging host=staging.shadowbx.app ;;
    *) die "web takes 'live' or 'staging'" ;;
  esac

  current="$(vercel inspect "https://$host" --json --scope "$SCOPE" 2>/dev/null |
    node -p 'JSON.parse(require("fs").readFileSync(0)).url')" || die "Couldn't read what $host is serving"
  builds="$(vercel ls "$project" --environment production --status READY --json --scope "$SCOPE" 2>/dev/null |
    node -e '
      const { deployments } = JSON.parse(require("fs").readFileSync(0))
      for (const d of deployments.sort((a, b) => b.createdAt - a.createdAt)) {
        const m = d.meta ?? {}
        const sha = (m.gitCommitSha ?? m.githubCommitSha ?? "unknown").slice(0, 7)
        const msg = (m.gitCommitMessage ?? m.githubCommitMessage ?? "").split("\n")[0].slice(0, 60)
        console.log([d.url, new Date(d.createdAt).toISOString().slice(0, 16), sha, msg].join("\t"))
      }')" || die "Couldn't list builds for $project"

  echo "Working builds of $project (* = being served):"
  awk -F'\t' -v c="$current" '{ print ($1 == c ? "* " : "  ") $2 "  " $3 "  " $1 "  " $4 }' <<<"$builds"

  if [ -n "$TO" ]; then
    TO="${TO#https://}"
    awk -F'\t' -v t="$TO" '$1 == t { f = 1 } END { exit !f }' <<<"$builds" ||
      die "$TO isn't a working production build of $project"
  else
    TO="$(awk -F'\t' -v c="$current" 'f { print $1; exit } $1 == c { f = 1 }' <<<"$builds")"
    [ -n "$TO" ] || die "No older working build to go back to"
  fi
  [ "$TO" != "$current" ] || die "$host is already serving $TO"

  echo
  echo "$host: $current → $TO"
  [ "$DRY_RUN" = 1 ] && { echo "Dry run: nothing changed."; return; }
  confirm
  vercel rollback "https://$TO" --yes --scope "$SCOPE"
  echo "✓ Rolled back. Now revert the bad PR."
  echo "  Vercel holds the site on this build: after the next deploy, check the site changed, and if"
  echo "  it didn't, run 'vercel promote <new deployment url> --scope $SCOPE'."
}

# True when going back to tag $1 would change a deployed function. Ignores files added since
# then: a brand-new function has no older version to restore.
functions_differ() {
  [ -n "$(git diff --name-only --diff-filter=a "$1" "$2" -- supabase/functions)" ]
}

rollback_backend() {
  [ "$ENV_NAME" = staging ] || die "backend takes 'staging' (the only hosted backend)"
  git fetch -q --tags origin
  local tags latest migrations work
  tags="$(git tag -l 'deploy-staging-*' --sort=-creatordate)"
  latest="$(head -1 <<<"$tags")"
  [ -n "$latest" ] || die "No deploy-staging-* tags"

  if [ -n "$TO" ]; then
    grep -qxF -- "$TO" <<<"$tags" || die "No deploy tag named $TO"
  else
    for tag in $tags; do
      if functions_differ "$tag" "$latest"; then TO="$tag"; break; fi
    done
    [ -n "$TO" ] || die "No earlier deploy with different functions"
  fi
  functions_differ "$TO" "$latest" || die "No deployed function has an older version at $TO"

  echo "Functions: $latest ($(git log -1 --format='%h %s' "$latest^{commit}"))"
  echo "        →  $TO ($(git log -1 --format='%h %s' "$TO^{commit}"))"
  migrations="$(git diff --name-only --diff-filter=A "$TO" "$latest" -- supabase/migrations)"
  if [ -n "$migrations" ]; then
    echo "! These migrations stay applied. Check the older functions still work with them:"
    sed 's/^/    /' <<<"$migrations"
  fi

  work="$(mktemp -d)"
  # shellcheck disable=SC2064
  trap "git worktree remove --force '$work/tree' 2>/dev/null || true; rm -rf '$work'" EXIT
  git worktree add -q --detach "$work/tree" "$TO"
  # Carry over the project link so deploy.sh doesn't stop to ask for the database password.
  [ -d supabase/.temp ] && cp -R supabase/.temp "$work/tree/supabase/.temp"

  # deploy.sh redeploys whatever differs from the last deploy tag, then tags this commit, so
  # the next normal deploy sees the rolled-back functions as changed.
  local opts=(staging --skip-db --skip-types --skip-tests)
  "$work/tree/scripts/deploy.sh" "${opts[@]}" --dry-run
  [ "$DRY_RUN" = 1 ] && return
  confirm
  "$work/tree/scripts/deploy.sh" "${opts[@]}" --yes
  echo "✓ Rolled back. Now revert the bad PR: the next merge to staging redeploys it otherwise."
}

case "$KIND" in
  web) rollback_web ;;
  backend) rollback_backend ;;
  *) usage 1 ;;
esac
