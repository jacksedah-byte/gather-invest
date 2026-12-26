-- Row-level security. Requests run as role gather_app with app.user_id set per transaction.
-- Trusted server code (auth, ingestion, admin) runs as the table owner instead.
do $$ begin
  if not exists (select from pg_roles where rolname = 'gather_app') then create role gather_app nologin; end if;
end $$;
do $$ begin execute format('grant gather_app to %I', current_user); end $$;
do $$ begin execute format('grant usage on schema %I to gather_app', current_schema()); end $$;

create function current_uid() returns uuid language sql stable as
$$ select nullif(current_setting('app.user_id', true), '')::uuid $$;

do $$
declare t text;
begin
  -- Every table is locked down first; policies below open only what is needed.
  for t in select tablename from pg_tables where schemaname = current_schema() loop
    execute format('alter table %I enable row level security', t);
  end loop;
  -- Shared, read-only reference and market tables
  foreach t in array array['exchanges','securities','market_data','historical_prices','financial_statements','dividends',
    'corporate_actions','calendar_events','currency_rates','macro_indicators','news_sources','news_articles','market_holidays','fee_schedules','brokers'] loop
    execute format('grant select on %I to gather_app', t);
    execute format('create policy read_all on %I for select to gather_app using (true)', t);
  end loop;
  -- Private tables: a user sees and writes only their own rows
  foreach t in array array['portfolios','transactions','portfolio_positions','watchlists','watchlist_items','alerts','notifications',
    'investment_goals','investment_journal','research_reports','investment_scores','ai_messages','portfolio_shares','lesson_progress'] loop
    execute format('grant select, insert, update, delete on %I to gather_app', t);
    execute format('create policy own_rows on %I for all to gather_app using (user_id = current_uid()) with check (user_id = current_uid())', t);
  end loop;
end $$;
-- Alerts are written by the server; members may only read, mark as read or delete them.
revoke insert, update on notifications from gather_app;
grant update (read_at) on notifications to gather_app;
grant select, update on profiles to gather_app;
create policy own_profile on profiles for all to gather_app using (user_id = current_uid()) with check (user_id = current_uid());
-- users, sessions, invitations, audit_logs, ai_usage, rate_limits, app_settings, data_providers, data_ingestion_logs: no grants.
