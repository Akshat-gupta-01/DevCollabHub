# Connect DevCollabHub to Supabase

The app now uses Supabase for **sign in** and for the **database**. Follow these
steps once. You do not need to change any code.

## Step 1 — Make a Supabase project

1. Open <https://supabase.com> and sign in.
2. Click **New project**. Pick your organisation, a name and a strong database
   password. Keep the password somewhere safe.
3. Wait about two minutes until the project is ready.

## Step 2 — Create the tables

1. In your project, open **SQL Editor** → **New query**.
2. Open the file `supabase/migrations/20260910_secure_dev_collab_hub.sql` from
   this folder. Copy all of it and paste it into the editor.
3. Click **Run**. You should see "Success. No rows returned".

This creates the tables `profiles`, `projects`, `project_applications`,
`swipes`, `matches`, `notifications`, `messages` and `bookmarks`, the match
functions, and the row level security rules. The rules stop one user from
reading or changing another user's private rows.

## Step 2b — Add connection requests

This step needs the step above. Run it once, and also run it again after you
pull a newer version of this project.

1. Open **SQL Editor** → **New query**.
2. Open `supabase/migrations/20261214_connection_requests.sql`. Copy all of it
   and paste it into the editor.
3. Click **Run**. You should see "Success. No rows returned".

Run this file again whenever it changes. It replaces the functions, so running
it twice is safe.

Now a right swipe sends a connection request. The other developer gets a
message and can accept or decline it. Accepting makes the match, so the two of
you can chat.

## Step 3 — Copy your keys

In the Supabase dashboard open **Settings** → **API Keys**. Older projects call
this page **Settings** → **API**; it is the same page. Copy three values:

| Value | Goes into `.env` as |
| --- | --- |
| Project URL, like `https://abcxyz.supabase.co` | `SUPABASE_URL` |
| Publishable key (older name: anon key) | `SUPABASE_PUBLISHABLE_KEY` |
| Secret key (older name: service_role key) | `SUPABASE_SECRET_KEY` |

Open the `.env` file in this folder and paste the three values. Keep the file
private. Never commit it. `.env.example` shows the layout.

## Step 4 — Restart the server

Stop the running server (Ctrl+C in its terminal) and start it again:

```bash
npm start
```

Then open <http://localhost:3000>. The site reads the settings from
`GET /api/config`, so a restart is needed after any change to `.env`.

## Step 5 — Allow your site to be redirected back

In the dashboard open **Authentication** → **URL Configuration**:

- **Site URL**: `http://localhost:3000`
- **Redirect URLs**: add `http://localhost:3000/auth.html`

Add your real domain here too when you publish the site.

## Step 6 — Choose how email confirmation works

Open **Authentication** → **Sign In / Providers** → **Email**:

- **For testing:** turn **Confirm email** off. Sign up then goes straight into
  the app.
- **For real users:** keep it on. Supabase sends a confirmation email. Add your
  own SMTP server under **Authentication** → **Emails** before real use, because
  the built-in sender is rate limited.

Password reset emails use the same settings. They always return to `auth.html`.

## Step 7 — Test it

1. Open <http://localhost:3000>, click **Sign Up** and create an account.
2. In Supabase open **Table Editor** → `profiles`. Your new row must be there.
3. Sign out, sign in again, then edit your profile and press **Save Profile**.
4. Sign in as a second account in a private window to see the profile, swipe and
   match with it.

## If something fails

- **"Supabase is not configured yet"** — `.env` is empty or the server was not
  restarted.
- **`fetch` or CORS error in the console** — the project URL is wrong. Use the
  exact `https://…supabase.co` value, with no trailing slash.
- **`new row violates row level security`** — the SQL migration was not run, or
  it failed part way. Run the whole file again.
- **Email never arrives** — confirmation is on and the free email sender is rate
  limited. For testing, turn **Confirm email** off.

## Are old keys still valid?

The previous `.env.example` file in the repo contained a real project URL, a
publishable key and a secret key. Both files are now empty templates.

If you reuse that old project, revoke the old keys first: **Settings** →
**API Keys** → disable the old keys and make new ones. If you make a new
project, nothing else is needed.
