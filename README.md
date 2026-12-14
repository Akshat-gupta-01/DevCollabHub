# 🚀 DevMatch

DevMatch is a web app that connects developers by their skills, interests and
collaboration goals. You can find teammates, send connection requests, chat in
private and post projects that need people.

Sign-in and all data use **Supabase**. The app is plain HTML, CSS and JavaScript
served by a small Node.js server.

---

## 🌐 Live Demo

Add your public address here after you deploy, for example
`https://your-app.onrender.com`. See [DEPLOY.md](DEPLOY.md).

---

## ✨ Features

* 🔐 Email and password sign-in with Supabase Auth
* 👤 Developer profiles with skills, bio, availability and GitHub activity
* 🔍 Discover card stack with skill filters, name search and match score
* 📨 Connection requests — a right swipe notifies the other developer, who can
  accept or decline. Accepting makes the match.
* 💬 End-to-end encrypted chat (ECDH P-256 + AES-GCM)
* 🚀 Project board with applications, accept and decline, and bookmarks
* 🔔 Live notifications (checked every 5 seconds) and popup alerts
* ⌨️ Command palette (Ctrl + K), sound effects and a shareable dev ID card
* 📱 Responsive layout with a mobile dock

---

## 🛠️ Tech Stack

| Part | Used |
| --- | --- |
| Front end | HTML5, CSS3, plain JavaScript |
| Server | Node.js, no framework (`server.js`) |
| Database | Supabase Postgres with Row Level Security |
| Auth | Supabase Auth (GoTrue) |
| Messages | Web Crypto: ECDH P-256 keys, AES-GCM |

---

## 📁 Project Structure

```
DevCollabHub/
│
├── server.js            # Static file server, /api/config, /api/delete-account
├── index.html           # Main app
├── auth.html            # Sign in, sign up, password reset
├── app.js               # App logic: swipes, matches, chat, projects
├── db.js                # Supabase client, data cache, crypto helpers
├── auth.js              # Auth page logic
├── styles.css           # Base styles
├── extras.css           # Extra components
├── auth.css             # Auth page styles
├── theme.css            # "Paper & Ink" theme (loaded last)
├── supabase/migrations/ # SQL files you run in the Supabase SQL editor
├── SUPABASE_SETUP.md    # Connect your own Supabase project
├── DEPLOY.md            # Put the site online
└── README.md
```

---

## ⚙️ Installation & Setup

```bash
# Clone the repository
git clone https://github.com/Akshat-gupta-01/DevCollabHub.git
cd DevCollabHub

# Install dependencies (only needed on a host; the app has no packages to add)
npm install

# Copy the settings template and fill in your Supabase values
cp .env.example .env
```

Then:

1. In Supabase open **SQL Editor** and run
   `supabase/migrations/20260910_secure_dev_collab_hub.sql`.
2. Run `supabase/migrations/20261214_connection_requests.sql` after it, so a
   right swipe can send a connection request.
3. Start the app and open <http://localhost:3000>:

```bash
npm start
```

Full guide with screenshots of each dashboard page:
[SUPABASE_SETUP.md](SUPABASE_SETUP.md).

---

## 🔑 Environment Variables

Put these in `.env` in the project root. Never commit this file.

| Name | Meaning |
| --- | --- |
| `SUPABASE_URL` | Your project URL, like `https://abcdefg.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Public key, safe for the browser |
| `SUPABASE_SECRET_KEY` | Secret key, server only (account deletion) |
| `PORT` | Port for the local server, default `3000` |
| `NODE_ENV` | `development` or `production` |

The browser gets the first two from `GET /api/config`. The secret key stays on
the server.

---

## 🌐 Server Routes

| Route | What it does |
| --- | --- |
| `GET /api/health` | Status check, says if Supabase is set up |
| `GET /api/config` | Sends the Supabase URL and publishable key to the browser |
| `POST /api/delete-account` | Deletes the signed-in user with the secret key |

All other data goes straight from the browser to Supabase. Row Level Security
decides who may read or write each row.

---

## 🚀 Deployment

The app needs a host that runs a Node.js server, because of the two `/api`
routes above. **Render** is the simplest free choice; Railway works too. Vercel
and Netlify cannot run this server.

Follow [DEPLOY.md](DEPLOY.md). Short version: push to GitHub, make a Render Web
Service with build `npm install` and start `npm start`, then add the three
Supabase values in Render **Environment**. `render.yaml` is included.

After the first deploy, add your new address to Supabase
**Authentication** → **URL Configuration**, in **Site URL** and **Redirect URLs**.

---

## 🧪 Notes

* The built-in Supabase email sender allows 2 emails per hour. Add your own SMTP
  server to raise it.
* Auth rate limits are the same on every plan. Change them in
  **Authentication** → **Rate Limits**.
* Messages are encrypted in the browser. A lost device key means old messages
  cannot be read on that device.

---

## 👨‍💻 Author

**Akshat Gupta**
GitHub: <https://github.com/Akshat-gupta-01>

---

## 📄 License

MIT License.

---

## ⭐ Support

If you like this project, please give it a ⭐ and share it.
