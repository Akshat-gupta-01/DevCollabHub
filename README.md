# DevCollabHub

DevCollabHub is a developer matchmaking and collaboration app: profiles, projects, applications, matches, notifications, bookmarks and private messages.

Sign in and the database use **Supabase**. Follow [SUPABASE_SETUP.md](SUPABASE_SETUP.md) once to connect your own project. To put the site online, follow [DEPLOY.md](DEPLOY.md).

## Run the app

1. Copy `.env.example` to `.env` and fill in `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`.
2. Run the database migration from `supabase/migrations/` in the Supabase SQL editor.
3. Start the server:

~~~bash
npm start
~~~

Then open <http://localhost:3000>.

## Where data lives

- Accounts and sign-in sessions: Supabase Auth.
- Profiles, projects, applications, swipes, matches, notifications, bookmarks and encrypted messages: Supabase Postgres tables, protected by row level security.
- Device encryption keys for private messages: the browser's `IndexedDB`.
- The signed-in session token: the browser's `localStorage`, under `dch_session_v1`.

## Security model

- The browser holds only the publishable key. Row level security decides which rows a user can read or write.
- The secret key stays on the Node server and is used only by `POST /api/delete-account`.
- Message bodies and code snippets are encrypted in the browser with ECDH P-256 and AES-GCM before upload. The database stores only ciphertext, an IV and metadata.
- The match decision runs inside Postgres (`record_swipe`), so a client cannot create a match on its own.

Device-bound encryption favours privacy over multi-device access. Encrypted messages cannot be read on a different browser profile.

## Server endpoints

- `GET /api/health` — server status and whether Supabase is configured.
- `GET /api/config` — the project URL and publishable key for the browser.
- `POST /api/delete-account` — permanent account deletion for the signed-in user.

## Remove old local data

Older versions of this app stored accounts and chats in the browser. On load the app clears those leftover keys (`dch_local_*`, `dch_*` cache keys and the old session key) automatically.
