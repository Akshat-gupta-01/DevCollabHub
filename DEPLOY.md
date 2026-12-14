# Deploy DevCollabHub

The app needs a host that runs a long-lived Node.js server, because sign-in
settings and account deletion go through `/api/config` and
`/api/delete-account`.

**Recommended host: Render** (free plan is enough to try it). Railway works the
same way. Vercel and Netlify are a poor fit here: they run short functions
instead of one Node server.

## Step 1 — Put the code on GitHub

```bash
git add .
git commit -m "Connect Supabase and prepare deploy"
git remote add origin https://github.com/<your-name>/<your-repo>.git
git push -u origin main
```

`.gitignore` already keeps `.env` out of the repo. Never commit that file.

## Step 2 — Create the Render service

1. Sign in at <https://dashboard.render.com> with GitHub.
2. Click **New** → **Blueprint** (the repo has `render.yaml`) and pick your repo.
   Or click **New** → **Web Service** and pick the repo by hand.
3. Check these settings:
   - **Runtime**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: Free
4. Click **Deploy**. The first build takes about two minutes.
5. Copy your live URL. It looks like `https://devcollabhub.onrender.com`.

## Step 3 — Add your Supabase values on Render

1. Open the service in Render, then **Environment**.
2. Add three variables with the same values as your local `.env`:

| Name | Value |
| --- | --- |
| `SUPABASE_URL` | `https://<project>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` |
| `SUPABASE_SECRET_KEY` | `sb_secret_...` |

3. Click **Save changes**. Render redeploys on its own.

`NODE_ENV=production` is already in `render.yaml`. It turns on extra security
headers.

## Step 4 — Tell Supabase about the live address

1. In Supabase open **Authentication** → **URL Configuration**.
2. Set **Site URL** to your live URL, for example
   `https://devcollabhub.onrender.com`.
3. In **Redirect URLs** click **Add URL** and add:
   - `https://devcollabhub.onrender.com/auth.html`
   - keep `http://localhost:3000/auth.html` for local work
4. Click **Save**.

Now confirmation links and password reset links point to your live site.

## Step 5 — Test the live site

1. Open your live URL.
2. Sign up, then check **Table Editor** → `profiles` in Supabase for the new row.
3. Sign out and in again. Edit your profile and save. Reload: the change stays.
4. Open the URL in a private window as a second user and swipe right on the first
   user. The match must appear in both windows.

## How Supabase stays connected

- The live site reads the URL and publishable key from `/api/config` on every
  page load. Those values come from the Render **Environment** settings, not
  from the code.
- Your database, users and messages live in Supabase, not on Render. Render only
  serves the files and the two small `/api` endpoints. Redeploying or restarting
  the site never touches your data.
- Change a key in Supabase? Update the same value in Render **Environment** and
  redeploy. Nothing else changes.
- If you move to your own domain, add it in Render **Settings** → **Custom
  Domains**, then add the new address in Supabase **Redirect URLs** and update
  **Site URL**.

## Free plan notes

- The free Render service sleeps after 15 minutes with no visitors. The next
  visit takes about a minute to wake.
- 750 free hours per month, enough for one always-on service.
- Sessions stay signed in across sleep, because the token is kept in the browser.
- Paid Render services start at about $7 a month and never sleep.
