# Backup, restore and monitoring runbook

All of this runs on free tiers: public-repo GitHub Actions, Firebase Spark preview channels, and
Actions artifacts (30 day retention).

## Secrets and variables (names only)

Add under GitHub repository Settings, Secrets and variables, Actions:

- `SUPABASE_DB_URL` (secret): Postgres connection string for the Supabase database (direct or session pooler URL).
- `BACKUP_PUBLIC_KEY` (variable preferred, secret also accepted): your armored gpg PUBLIC key. A public key is
  not sensitive.

The repo is public, so anyone signed in to GitHub can download artifacts. Backups are therefore encrypted to
your public key (no shared passphrase to brute force); only your private key can open them. Without either
value, `backup.yml` skips with a notice and still succeeds.

### One-time key setup (on your own machine)

1. Generate a key: `gpg --quick-generate-key "Profile Backup <you@example.com>" ed25519 encrypt 5y`
   (gpg prompts for a passphrase to protect the private key; use a strong one).
2. Export the public key: `gpg --armor --export "Profile Backup" ` and paste the whole output into a repository
   variable named `BACKUP_PUBLIC_KEY`.
3. Back up the private key: `gpg --armor --export-secret-keys "Profile Backup" > backup-private.asc`. Store it
   offline (encrypted USB, or paper print) and in your password manager together with its passphrase, then
   delete the loose file. Never add the private key to GitHub. Losing it means losing every backup.

## Weekly backup

`backup.yml` runs Sundays 03:17 UTC and on manual dispatch. It detects the server major version, installs the
matching `postgresql-client` from the PGDG apt repo, runs `pg_dump --format=custom`, and encrypts the stream with
`gpg --encrypt --recipient-file` (public key). The result is the `db-backup` artifact, kept 30 days.
The connection string is masked and never printed.

## Run the restore drill

1. Download the `db-backup` artifact from the workflow run and unzip it.
2. Needs Docker and gpg locally, with your private key imported (`gpg --import backup-private.asc`). Run:

   ```bash
   scripts/restore-drill.sh backup-<timestamp>.dump.gpg
   ```

   gpg prompts for your private key passphrase itself. The script restores into a throwaway `postgres:17`
   container, prints row counts for `accounts`, `content_block`, `site_release`, `inquiries` and
   `telemetry_event` (if present), then removes the container.
3. Counts that look plausible mean the backup is restorable. Do this drill after the first backup and then quarterly.

## Restore to Supabase

1. Decrypt: `gpg --output db.dump --decrypt backup-<timestamp>.dump.gpg` (gpg prompts for your key passphrase)
2. Restore into the target database (client major must be at least the server major):

   ```bash
   pg_restore --dbname="$SUPABASE_DB_URL" --no-owner --no-privileges --clean --if-exists db.dump
   ```

   Prefer restoring into a new Supabase project first, then repoint the backend config.
3. Delete `db.dump` when done; it is unencrypted.

## Uptime

`uptime.yml` probes `/` and `/api/health` every 30 minutes. A failure opens one issue labelled `uptime`
(label created automatically), later failures comment on it, and recovery closes it. GitHub emails you on issue
creation if notifications are on. Scheduled runs on a quiet repo are disabled by GitHub after 60 days without
activity; re-enable under the Actions tab if that happens.

## CodeQL

`codeql.yml` scans JavaScript/TypeScript, Java/Kotlin and workflow files on pushes and PRs to main and weekly.
Results appear under Security, Code scanning.

## PR previews

`preview.yml` deploys a Firebase preview channel `pr-<number>` (7 day expiry) for same-repo PRs and comments the
URL. Fork PRs are skipped. The job is `continue-on-error`: if Google workload identity refuses the
`pull_request` ref, it prints a warning and the PR is not blocked. To enable previews, allow
`repo:<owner>/<repo>:pull_request` in the workload identity provider's attribute condition.

## SBOM

`sbom.yml` publishes CycloneDX JSON for `profile-ui` and `profile-backend` as artifacts on each push to main.
