# Deployment

The Docker and Vercel configurations have not been run yet. Test them before relying on them.

## Vercel with Supabase or Neon
1. Create a PostgreSQL database near your users.
2. Set `DATABASE_URL` in `.env`. For set-up, use the direct connection. Run `npm run db:migrate`, then `npm run admin:create`. The database user must be allowed to create roles and schemas.
3. Import the repository in Vercel and add the variables from `.env.example`. Use the pooled connection string (transaction mode works) and `DB_POOL_MAX=3`.
4. Deploy. `vercel.json` schedules the jobs and Vercel sends `CRON_SECRET`. The free plan limits how often jobs run, so use a paid plan, run `npm run worker` elsewhere, or call `/api/cron/<job>` from another scheduler with `Authorization: Bearer <CRON_SECRET>`.

On Supabase, keep the `gather` schema out of the exposed API schemas.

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
