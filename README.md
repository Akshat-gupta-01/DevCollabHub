<div align="center">

# 🚀 DevCollabHub

### Connect. Collaborate. Build Together.

A developer networking and collaboration platform that helps developers discover like-minded people, build meaningful connections, exchange ideas, and collaborate on projects.

<br>

<a href="https://devcollabhub.onrender.com">
  <img src="https://img.shields.io/badge/🌐_LIVE_DEMO-Visit_DevCollabHub-2ea44f?style=for-the-badge" alt="Live Demo">
</a>

<a href="https://github.com/Akshat-gupta-01/DevCollabHub">
  <img src="https://img.shields.io/badge/GitHub-Repository-181717?style=for-the-badge&logo=github" alt="GitHub">
</a>

<br><br>

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white)

</div>

---

## 📌 About The Project

**DevCollabHub** is a web-based developer networking and collaboration platform designed to bring developers together.

Finding the right people to work with on a project can be challenging. DevCollabHub makes this easier by allowing developers to create profiles, discover people based on their skills, send connection requests, communicate through private messaging, and collaborate on projects.

Whether you are looking for a teammate, exploring new development opportunities, or sharing your project ideas, DevCollabHub provides a platform to connect and grow together.

## 🌐 Live Demo

### 👉 [Visit DevCollabHub](https://devcollabhub.onrender.com)

Explore the platform and experience developer discovery, connections, private messaging, and project collaboration.

---

## ✨ Features

### 👤 Developer Profiles
- Create and manage developer profiles.
- Add personal bio, technical skills, and availability.
- Display GitHub activity.
- Shareable developer ID cards.

### 🔍 Discover Developers
- Explore developer profiles through a swipe-based interface.
- Search developers by name.
- Filter developers according to skills.
- View compatibility and match scores.

### 🤝 Connection System
- Send connection requests through swipes.
- Receive incoming connection requests.
- Accept or decline connection requests.
- Create mutual connections.

### 💬 Private Encrypted Chat
- Chat privately with connected developers.
- ECDH P-256 key exchange.
- AES-GCM message encryption.
- Browser-based encryption using Web Crypto API.

### 🚀 Project Collaboration
- Create and publish project ideas.
- Discover projects looking for collaborators.
- Apply to join projects.
- Accept or decline project applications.
- Bookmark interesting projects.

### 🔔 Notifications
- Notifications for connection requests.
- Updates about project applications.
- Live notification checking.
- Popup alerts for important activities.

### ⚡ Additional Features
- Command palette using `Ctrl + K`.
- Sound effects.
- Responsive user interface.
- Mobile-friendly navigation dock.

---

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| HTML5 | Frontend structure |
| CSS3 | Styling and responsive design |
| JavaScript | Frontend functionality |
| Node.js | Backend server |
| Supabase | Backend services |
| PostgreSQL | Database |
| Supabase Auth | Authentication |
| Row Level Security | Database access control |
| Web Crypto API | Message encryption |
| Render | Deployment |

---

## 📂 Project Structure

```text
DevCollabHub/
│
├── supabase/
│   └── migrations/
│       ├── 20260910_secure_dev_collab_hub.sql
│       └── 20261214_connection_requests.sql
│
├── .env.example
├── .gitignore
│
├── server.js
├── index.html
├── auth.html
│
├── app.js
├── auth.js
├── db.js
│
├── styles.css
├── extras.css
├── auth.css
├── theme.css
│
├── package.json
├── render.yaml
│
├── SUPABASE_SETUP.md
├── DEPLOY.md
└── README.md
```

---

## ⚙️ Installation & Setup

### 1. Clone the Repository

```bash
git clone https://github.com/Akshat-gupta-01/DevCollabHub.git
```

### 2. Navigate to the Project

```bash
cd DevCollabHub
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file using `.env.example`.

```bash
cp .env.example .env
```

Add your Supabase credentials:

```env
SUPABASE_URL=your_supabase_project_url
SUPABASE_PUBLISHABLE_KEY=your_publishable_key
SUPABASE_SECRET_KEY=your_secret_key

PORT=3000
NODE_ENV=development
```

**Important:** Never upload your `.env` file or expose your Supabase secret key publicly.

### 5. Configure Supabase Database

1. Create a project in Supabase.
2. Open the Supabase Dashboard.
3. Navigate to SQL Editor.
4. Run the migration files in order:

```text
1. 20260910_secure_dev_collab_hub.sql
2. 20261214_connection_requests.sql
```

### 6. Start the Application

```bash
npm start
```

Open your browser:

```text
http://localhost:3000
```

DevCollabHub is now running locally!

---

## 🔑 Environment Variables

| Variable | Description |
|---|---|
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Public Supabase key |
| `SUPABASE_SECRET_KEY` | Server-side secret key |
| `PORT` | Application port |
| `NODE_ENV` | Application environment |

---

## 🌐 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Checks server and Supabase configuration |
| GET | `/api/config` | Provides public Supabase configuration |
| POST | `/api/delete-account` | Deletes the authenticated user account |

Database operations are handled through Supabase, with Row Level Security controlling data access.

---

## 🔐 Security

Security is an important part of DevCollabHub.

- Supabase Authentication for user authentication.
- PostgreSQL Row Level Security for database access.
- ECDH P-256 for cryptographic key exchange.
- AES-GCM for message encryption.
- Web Crypto API for browser-side cryptographic operations.
- Environment variables for protecting server credentials.

**Note:** Losing a device encryption key may make previously encrypted messages inaccessible on that device.

---

## 🚀 Deployment

DevCollabHub is deployed using **Render**.

### Live Application

👉 https://devcollabhub.onrender.com

### Deployment Steps

1. Push your project to GitHub.
2. Create a new Web Service on Render.
3. Connect your GitHub repository.
4. Set the build command:

```bash
npm install
```

5. Set the start command:

```bash
npm start
```

6. Add the required Supabase environment variables.
7. Deploy your application.

For additional instructions, refer to [DEPLOY.md](DEPLOY.md).

---

## 🔮 Future Improvements

- Enhanced developer recommendation system.
- Improved real-time messaging.
- Advanced developer search and filtering.
- More profile customization options.
- Improved project discovery.
- Additional collaboration tools.

---

## 👨‍💻 Author

**Akshat Gupta**

Computer Science & Engineering Student

- GitHub: [@Akshat-gupta-01](https://github.com/Akshat-gupta-01)

---

## ⭐ Support

If you find DevCollabHub interesting or useful, consider giving this repository a ⭐ on GitHub.

Your support and feedback are appreciated!

---

<div align="center">

### Built with ❤️ by Akshat Gupta

**DevCollabHub — Connect. Collaborate. Build Together.**

[Live Demo](https://devcollabhub.onrender.com) · [GitHub Repository](https://github.com/Akshat-gupta-01/DevCollabHub)

</div>
