# Deployment

The Docker configuration has not been run yet. Test it before relying on it.

## Vercel with Supabase
Each production deployment updates the database structure and sets up the scheduled jobs. Preview deployments never touch the database.

1. Create a Supabase project. Keep the `gather` schema out of the exposed API schemas (it is not exposed by default).
2. Import the repository in Vercel. Before the first deployment, add these for the **Production** environment only:

| Name | Value |
|---|---|
| `DATABASE_URL` | Supabase, Connect, **Transaction pooler** address, with your database password in place of the placeholder. Percent-encode special characters |
| `APP_ENCRYPTION_KEY` | Output of `openssl rand -base64 32`. Keep a copy: losing it disables everyone's two-factor sign-in |
| `CRON_SECRET` | Output of `openssl rand -hex 32` |
| `SEC_USER_AGENT` | App name and a contact address, as the SEC requires |

3. Deploy. Add `APP_URL` only when you use your own domain, then redeploy.
4. Create the first administrator: `npm run admin:create -- you@example.com "Your Name"` with `DATABASE_URL` set, or insert an administrator invitation.

Jobs run from inside the database (`pg_cron` calling `/api/cron/...`), because Vercel's free plan allows only daily schedules. `scripts/schedule.ts` holds the times, in UTC. On Neon or another host without these extensions, run `npm run worker` elsewhere or call the same addresses with `Authorization: Bearer <CRON_SECRET>`.

### Using a restricted database login
The live site signs in to the database as `gather_owner`, which can create its own schema but cannot manage other roles, the scheduler or Vault. Releases then leave the schedule alone. After changing the times or `CRON_SECRET`, update the `gather-*` jobs (Supabase, Integrations, Cron) or the Vault entry `gather_cron_secret` as the project owner.

With the default `postgres` login, changing `CRON_SECRET` takes effect after a redeployment. Supabase's free plan has no automatic backups and can pause a project that is little used.

## Docker on one server
Set `POSTGRES_PASSWORD` and the required variables in `.env`, then:

```bash
docker compose up -d --build
```
```bash
docker compose exec web npm run admin:create -- you@example.com "Your Name"
```

Put a proxy with HTTPS (Caddy or nginx) in front of port 3000. It must set `X-Real-IP` itself, because sign-in limits use it.

## Backups
The backup and restore commands below were tested on PostgreSQL 16.

```bash
npm run backup
```
Needs `DATABASE_URL` exported and PostgreSQL client tools. Set `BACKUP_PASSPHRASE` to encrypt. Store copies elsewhere, and store `APP_ENCRYPTION_KEY` separately. To restore into an empty database, create the role first (`create role gather_app nologin;`), then:

```bash
pg_restore --no-owner --dbname="$DATABASE_URL" backups/FILE.dump
```

## Before inviting friends
Use HTTPS, turn on two-factor for administrators, restore a backup once, confirm your data licences allow other viewers, and take Kenyan legal advice if the group grows. Data protection registration may apply.

## Behind an outbound proxy
Node ignores `HTTPS_PROXY` by default. Set `NODE_USE_ENV_PROXY=1` for the web app and the worker.
