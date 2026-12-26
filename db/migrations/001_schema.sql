-- Runs inside the schema chosen by DB_SCHEMA (gather | gather_demo); names are unqualified on purpose.
create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  password_hash text not null,
  role text not null default 'member' check (role in ('admin','member')),
  status text not null default 'active' check (status in ('active','disabled')),
  totp_secret_enc text,
  totp_enabled boolean not null default false,
  totp_last_step bigint not null default 0,
  failed_logins int not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index users_email_key on users (lower(email));

create table sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  user_id uuid not null references users on delete cascade,
  user_agent text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on sessions (user_id);

create table profiles (
  user_id uuid primary key references users on delete cascade,
  display_name text not null,
  base_currency char(3) not null default 'KES',
  risk_tolerance text not null default 'moderate' check (risk_tolerance in ('conservative','moderate','growth','aggressive')),
  horizon_years int check (horizon_years between 0 and 80),
  theme text not null default 'dark' check (theme in ('dark','light')),
  email_notifications boolean not null default false,
  ai_consent boolean not null default false,
  score_weights jsonb,
  emergency_fund_target numeric(20,2),
  emergency_fund_saved numeric(20,2),
  created_at timestamptz not null default now()
);

create table invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  token_hash text not null unique,
  role text not null default 'member' check (role in ('admin','member')),
  created_by uuid references users on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz
);

create table exchanges (
  code text primary key, name text not null, country text not null, currency char(3) not null, timezone text not null
);

create table securities (
  id uuid primary key default gen_random_uuid(),
  ticker text not null,
  exchange_code text not null references exchanges,
  name text not null,
  asset_class text not null check (asset_class in ('EQUITY','ETF','REIT','BOND','INDEX')),
  sector text, industry text, country text, currency char(3) not null,
  isin text, cik text, shares_outstanding numeric(24,0), shares_as_of date,
  listing_status text not null default 'listed' check (listing_status in ('listed','suspended','delisted','unverified')),
  status_note text, website text, ir_url text, description text,
  provider_symbols jsonb not null default '{}',
  fund jsonb,
  source text not null, source_url text, verified_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (exchange_code, ticker)
);
create index on securities (asset_class, exchange_code);
create index on securities (lower(name) text_pattern_ops);
create index on securities (sector);

create table market_data (
  security_id uuid primary key references securities on delete cascade,
  price numeric(20,6) not null check (price > 0),
  previous_close numeric(20,6), open numeric(20,6), high numeric(20,6), low numeric(20,6),
  volume numeric(24,0), currency char(3) not null,
  data_ts timestamptz not null, retrieved_at timestamptz not null default now(),
  source text not null,
  data_type text not null check (data_type in ('REALTIME','DELAYED','EOD','MANUAL','DEMO'))
);

create table historical_prices (
  security_id uuid not null references securities on delete cascade,
  date date not null,
  open numeric(20,6), high numeric(20,6), low numeric(20,6),
  close numeric(20,6) not null check (close > 0),
  volume numeric(24,0),
  split_adjusted boolean not null default false,
  source text not null, retrieved_at timestamptz not null default now(),
  primary key (security_id, date)
);

create table financial_statements (
  id uuid primary key default gen_random_uuid(),
  security_id uuid not null references securities on delete cascade,
  period_end date not null,
  period_type text not null check (period_type in ('FY','H1','Q1','Q2','Q3','Q4')),
  currency char(3) not null,
  data jsonb not null,
  source text not null, source_url text, filed_at date, retrieved_at timestamptz not null default now(),
  unique (security_id, period_end, period_type)
);

create table dividends (
  id uuid primary key default gen_random_uuid(),
  security_id uuid not null references securities on delete cascade,
  amount numeric(20,6) not null check (amount > 0), currency char(3) not null,
  announced_on date, ex_date date, record_date date, payment_date date,
  kind text not null default 'unspecified' check (kind in ('interim','final','special','regular','unspecified')),
  source text not null, source_url text, retrieved_at timestamptz not null default now(),
  check (ex_date is not null or record_date is not null or payment_date is not null)
);
create unique index dividends_natural on dividends (security_id, amount, coalesce(ex_date, record_date, payment_date));

create table corporate_actions (
  id uuid primary key default gen_random_uuid(),
  security_id uuid not null references securities on delete cascade,
  type text not null check (type in ('split','bonus','rights','merger','acquisition','dividend_change','delisting','results','annual_report','announcement')),
  title text not null, details text, event_date date not null,
  source text not null, source_url text, created_at timestamptz not null default now(),
  unique (security_id, type, event_date, title)
);

create table calendar_events (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('rate_decision','inflation','employment','gdp','earnings','central_bank','other')),
  title text not null, country text, security_id uuid references securities on delete cascade,
  event_date date not null, actual numeric, forecast numeric, previous numeric, unit text,
  source text not null, source_url text, unique (kind, title, event_date)
);

create table currency_rates (
  base char(3) not null, quote char(3) not null, date date not null,
  rate numeric(24,10) not null check (rate > 0),
  source text not null, retrieved_at timestamptz not null default now(),
  primary key (base, quote, date)
);

create table macro_indicators (
  code text not null, country text not null, name text not null, date date not null,
  value numeric not null, unit text not null, source text not null, source_url text,
  retrieved_at timestamptz not null default now(), primary key (code, country, date)
);

create table news_sources (
  id text primary key, name text not null, url text not null check (url like 'https://%'),
  country text, category text not null, enabled boolean not null default true
);
create table news_articles (
  id uuid primary key default gen_random_uuid(),
  title text not null, url text not null unique check (url ~ '^https?://'), summary text,
  source text not null, category text, country text, published_at timestamptz not null,
  security_ids uuid[] not null default '{}',
  sentiment text check (sentiment in ('positive','neutral','negative')), sentiment_score numeric,
  retrieved_at timestamptz not null default now()
);
create index on news_articles (published_at desc);
create index on news_articles using gin (security_ids);

create table data_providers (
  id text primary key, name text not null, enabled boolean not null default true, priority int not null default 100,
  realtime_entitled boolean not null default false,
  last_success_at timestamptz, last_error_at timestamptz, last_error text, consecutive_failures int not null default 0, notes text
);
create table data_ingestion_logs (
  id bigint generated always as identity primary key,
  job text not null, provider text, status text not null check (status in ('running','success','partial','failed','skipped')),
  started_at timestamptz not null default now(), finished_at timestamptz,
  records int not null default 0, failures int not null default 0, message text
);
create index on data_ingestion_logs (started_at desc);

create table market_holidays (
  exchange_code text not null references exchanges, date date not null, name text not null,
  close_time time, source text not null, primary key (exchange_code, date)
);

create table fee_schedules (
  id uuid primary key default gen_random_uuid(),
  exchange_code text not null references exchanges, component text not null,
  rate_pct numeric(8,4), min_amount numeric(20,2), applies_to text,
  effective_from date, effective_to date,
  source_url text, verified_at date, note text
);
create table brokers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique, website text, regulator text, markets text,
  accepts_kenya text not null default 'unverified' check (accepts_kenya in ('yes','no','unverified')),
  fractional text not null default 'unverified' check (fractional in ('yes','no','unverified')),
  funding text, fees text, kyc text, custody text, notes text, source_url text, verified_at date
);

create table app_settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
create table rate_limits (key text primary key, window_start timestamptz not null, count int not null);

-- ---------- user-owned ----------
create table portfolios (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade,
  name text not null, base_currency char(3) not null default 'KES',
  track_cash boolean not null default true,
  created_at timestamptz not null default now(), unique (id, user_id)
);
create index on portfolios (user_id);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null, portfolio_id uuid not null,
  type text not null check (type in ('BUY','SELL','DIVIDEND','DRIP','FEE','TAX','FX_COST','DEPOSIT','WITHDRAWAL','SPLIT','BONUS','RIGHTS')),
  security_id uuid references securities on delete restrict,
  trade_date date not null,
  quantity numeric(24,8) check (quantity > 0),
  price numeric(20,6) check (price >= 0),
  amount numeric(20,4) check (amount >= 0),
  ratio numeric(16,8) check (ratio > 0),
  currency char(3) not null,
  fx_rate numeric(24,10) not null default 1 check (fx_rate > 0),
  fees numeric(20,4) not null default 0 check (fees >= 0),
  taxes numeric(20,4) not null default 0 check (taxes >= 0),
  strategy text, notes text, created_at timestamptz not null default now(),
  foreign key (portfolio_id, user_id) references portfolios (id, user_id) on delete cascade,
  check (type in ('FEE','TAX','FX_COST','DEPOSIT','WITHDRAWAL') or security_id is not null),
  check (type not in ('BUY','SELL','RIGHTS','DRIP') or (quantity is not null and price is not null)),
  check (type not in ('DIVIDEND','DRIP','FEE','TAX','FX_COST','DEPOSIT','WITHDRAWAL') or amount is not null),
  check (type <> 'SPLIT' or ratio is not null), check (type <> 'BONUS' or quantity is not null)
);
create index on transactions (portfolio_id, trade_date, created_at);
create index on transactions (user_id);

-- Derived cache rebuilt from transactions after every change; tells ingestion which securities to track.
create table portfolio_positions (
  user_id uuid not null, portfolio_id uuid not null, security_id uuid not null references securities,
  quantity numeric(24,8) not null, cost_native numeric(24,6) not null, cost_base numeric(24,6) not null,
  updated_at timestamptz not null default now(), primary key (portfolio_id, security_id),
  foreign key (portfolio_id, user_id) references portfolios (id, user_id) on delete cascade
);

create table watchlists (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade,
  name text not null, created_at timestamptz not null default now(), unique (id, user_id)
);
create table watchlist_items (
  watchlist_id uuid not null, user_id uuid not null, security_id uuid not null references securities on delete cascade,
  added_at timestamptz not null default now(), primary key (watchlist_id, security_id),
  foreign key (watchlist_id, user_id) references watchlists (id, user_id) on delete cascade
);
create table alerts (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade,
  security_id uuid not null references securities on delete cascade,
  type text not null check (type in ('PRICE_ABOVE','PRICE_BELOW','PCT_UP','PCT_DOWN','DIVIDEND','EARNINGS','CORPORATE','VOLUME_SPIKE','HIGH_52W','LOW_52W','NEWS')),
  threshold numeric(20,6), active boolean not null default true, repeat boolean not null default false,
  last_key text, last_triggered_at timestamptz, created_at timestamptz not null default now()
);
create index on alerts (security_id) where active;
create table notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade,
  alert_id uuid references alerts on delete set null, security_id uuid references securities on delete set null,
  title text not null, body text not null, source text, data_ts timestamptz,
  read_at timestamptz, email_status text not null default 'none' check (email_status in ('none','pending','sent','failed')),
  created_at timestamptz not null default now()
);
create index on notifications (user_id, created_at desc);
create table investment_goals (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade,
  name text not null, kind text not null default 'portfolio_value' check (kind in ('portfolio_value','annual_dividends','international_value')),
  target_amount numeric(20,2) not null check (target_amount > 0), currency char(3) not null default 'KES',
  target_date date, monthly_contribution numeric(20,2), assumed_return_pct numeric(6,2), created_at timestamptz not null default now()
);
create table investment_journal (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade,
  security_id uuid references securities, title text not null, thesis text not null,
  reasons text, valuation_note text, risks text, holding_period text, planned_amount numeric(20,2),
  observations text, decision text not null default 'researching' check (decision in ('researching','bought','passed','sold','watching')),
  price_at_entry numeric(20,6), price_ts timestamptz, price_currency char(3),
  review text, thesis_outcome text check (thesis_outcome in ('on_track','changed','broken','too_early')), reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create table research_reports (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade,
  security_id uuid references securities, kind text not null, title text not null, content text not null,
  sources jsonb not null default '[]', model text, created_at timestamptz not null default now()
);
create table investment_scores (
  user_id uuid not null references users on delete cascade, security_id uuid not null references securities on delete cascade,
  score numeric(6,2), coverage_pct numeric(6,2) not null, classification text[] not null, detail jsonb not null,
  computed_at timestamptz not null default now(), primary key (user_id, security_id)
);
create table ai_messages (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade,
  role text not null check (role in ('user','assistant')), content text not null, created_at timestamptz not null default now()
);
create index on ai_messages (user_id, created_at);
create table ai_usage (
  id bigint generated always as identity primary key, user_id uuid references users on delete set null,
  provider text not null, model text not null, purpose text not null,
  input_tokens int not null default 0, output_tokens int not null default 0, est_cost_usd numeric(12,6),
  status text not null, created_at timestamptz not null default now()
);
create table portfolio_shares (
  id uuid primary key default gen_random_uuid(), user_id uuid not null, portfolio_id uuid not null,
  token_hash text not null unique, hide_amounts boolean not null default true,
  created_at timestamptz not null default now(), expires_at timestamptz not null, revoked_at timestamptz,
  foreign key (portfolio_id, user_id) references portfolios (id, user_id) on delete cascade
);
create table lesson_progress (
  user_id uuid not null references users on delete cascade, slug text not null, score int not null,
  completed_at timestamptz not null default now(), primary key (user_id, slug)
);
create table audit_logs (
  id bigint generated always as identity primary key, user_id uuid, action text not null, target text,
  meta jsonb, ip text, created_at timestamptz not null default now()
);
create index on audit_logs (created_at desc);
