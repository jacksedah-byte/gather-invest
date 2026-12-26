# Security

- **Isolation.** Requests run as the restricted database role `gather_app`. PostgreSQL row-level security limits every private table to the signed-in member, so a missing filter in a page cannot expose someone else's rows.
- **Passwords** are hashed with scrypt. Session tokens are random and stored as hashes. Cookies are HTTP-only. Sessions end after 3 idle days or 14 days.
- **Two-factor** uses standard authenticator codes. Secrets are encrypted with AES-256-GCM and codes cannot be reused.
- **Sign-in** is rate-limited by address and by email. Failures are logged.
- **Invitations and share links** are stored as hashes and expire. Invitations work once.
- **API keys** stay on the server. They are removed from stored error messages.
- **Browser** protection comes from a content security policy, frame blocking and same-origin server actions.
- **AI** is off until a member turns it on. Portfolio figures are then sent to the provider without name or email. AI output cannot trigger actions.
- **No brokerage credentials** are requested or stored.

## What this does not protect against
Anyone with database or server access can read the data. The administration screens never show members' portfolios, but the operator technically could. There is no self-service password reset. There has been no independent security audit.
