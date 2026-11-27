# Nexus Events — Cloud Deployment Guide (Vercel & Render)

This project has been separated into independent, production-ready **`frontend/`** and **`backend/`** folders so you can deploy the frontend on **Vercel** and the backend API on **Render**.

---

## Project Structure

```
nexus-events/
├── frontend/                   <-- DEPLOY THIS ON VERCEL
│   ├── src/                    (React 19 + TypeScript + Tailwind CSS)
│   ├── public/                 (PWA assets, icons)
│   ├── index.html
│   ├── vite.config.ts          (Vite bundler configuration + Dev Proxy)
│   ├── vercel.json             (SPA client routing rewrite rule)
│   ├── package.json            (Frontend dependencies)
│   ├── .env.example            (VITE_API_URL template)
│   └── .env                    (Local development)
│
├── backend/                    <-- DEPLOY THIS ON RENDER
│   ├── server/                 (Models, routes, controllers, services, seed)
│   ├── server.ts               (Standalone Express API server)
│   ├── render.yaml             (Render service blueprint)
│   ├── package.json            (Backend dependencies)
│   ├── .env.example            (Production environment variables template)
│   └── .env                    (Contains your MongoDB URI & JWT secrets)
│
└── DEPLOYMENT_GUIDE.md         (This file)
```

---

## Part 1: Deploy Backend on Render

1. Push this repository to your **GitHub** account.
2. Go to [Render Dashboard](https://dashboard.render.com/) and click **New +** > **Web Service**.
3. Connect your GitHub repository.
4. Fill in the following settings:
   - **Name:** `nexus-events-backend` (or any name you choose)
   - **Region:** Singapore / Frankfurt / Oregon (any near you)
   - **Branch:** `main` (or `master`)
   - **Root Directory:** `backend`  *(Important!)*
   - **Runtime:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free`
5. Scroll down to **Environment Variables** and add the following keys:
   | Key | Recommended Value |
   | :--- | :--- |
   | `NODE_ENV` | `production` |
   | `PORT` | `10000` |
   | `MONGO_URI` | *Your MongoDB Atlas Connection URI* |
   | `JWT_ACCESS_SECRET` | *Strong 64-character secret from your `.env`* |
   | `JWT_REFRESH_SECRET` | *Strong 64-character secret from your `.env`* |
   | `CLIENT_URL` | *Temporary: `http://localhost:5173` (You will update this with your Vercel URL in Part 3)* |
   | `CLOUDINARY_CLOUD_NAME` | `dr01r8ht` |
   | `CLOUDINARY_API_KEY` | `531149739988125` |
   | `CLOUDINARY_API_SECRET` | `3HA28lmA4yqnTAyjDt9q8WxJiUE` |
6. Click **Create Web Service**.
7. Once deployment finishes, copy your live backend URL:
   `https://nexus-events-backend.onrender.com`

---

## Part 2: Deploy Frontend on Vercel

1. Go to [Vercel Dashboard](https://vercel.com/dashboard) and click **Add New...** > **Project**.
2. Select your GitHub repository and click **Import**.
3. In the project configuration:
   - **Framework Preset:** `Vite` (Vercel auto-detects this)
   - **Root Directory:** Click **Edit** and choose `frontend`  *(Important!)*
4. Expand **Environment Variables** and add:
   | Key | Value |
   | :--- | :--- |
   | `VITE_API_URL` | `https://nexus-events-backend.onrender.com/api` *(Your Render backend URL with `/api` at the end)* |
5. Click **Deploy**.
6. Vercel will build the frontend and provide your live URL:
   `https://nexus-events.vercel.app`

---

## Part 3: Connect Frontend and Backend

Now update the backend so it allows cross-origin requests and secure cookies from your Vercel frontend:

1. In your **Render Dashboard**, open your `nexus-events-backend` service.
2. Go to **Environment** tab.
3. Update `CLIENT_URL`:
   - Change from placeholder to your actual Vercel URL:  
     `CLIENT_URL` = `https://nexus-events.vercel.app`
4. Click **Save Changes** (Render will automatically re-deploy in ~30 seconds).

---

## Local Development (Optional)

If you want to run both frontend and backend locally on your laptop:

### Terminal 1: Backend
```bash
cd backend
npm run dev
# Backend runs on http://localhost:5000 (or 3000)
```

### Terminal 2: Frontend
```bash
cd frontend
npm run dev
# Frontend runs on http://localhost:5173 and automatically proxies /api to backend
```
