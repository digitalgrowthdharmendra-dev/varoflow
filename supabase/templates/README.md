# Supabase auth email templates

Paste each file into Supabase Dashboard, Authentication, Emails, Templates. Subjects:

| Template | File | Subject |
|---|---|---|
| Confirm signup | `confirm-signup.html` | Confirm your Varoflow account |
| Reset password | `reset-password.html` | Reset your Varoflow password |
| Change email address | `change-email.html` | Confirm your new email for Varoflow |
| Magic link | `magic-link.html` | Your Varoflow login link |
| Invite user | `invite.html` | You have been invited to Varoflow |

Template variables (`{{ .ConfirmationURL }}`, `{{ .Email }}`, `{{ .NewEmail }}`) are Supabase's Go template syntax; keep them as they are.

The CLI's `config.toml` deliberately does not mirror hosted auth settings, so these files are the source of truth and the dashboard is where they take effect. See `docs/varoflow-ops.md`.
