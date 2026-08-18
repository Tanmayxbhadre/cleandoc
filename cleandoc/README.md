# CleanDoc

CleanDoc is a simple, modern document organization system.

## Overview
CleanDoc allows users to:
1. **Sign Up & Log In**: Access a personal dashboard.
2. **Global Upload (Auto-Sort)**: Drop multiple files to auto-organize them into sections based on section names and aliases.
3. **Section Dropboxes**: Upload files directly into specific sections without auto-detection.
4. **Section Management**: Create, rename, and delete sections with custom aliases.
5. **File Management**: View, download, rename, move between sections, and delete files with ease.

## Technology Stack
- **Backend**: Node.js, Express, MongoDB (Mongoose), Multer
- **Frontend**: HTML5, Vanilla JavaScript, CSS3 (Mobile responsive)

## Running Locally

```bash
npm install
npm run dev
```

App will run at `http://localhost:3001`.

## Public Deployment

CleanDoc has two parts:

1. Frontend pages hosted on Netlify
2. Node/Express backend hosted on Railway, Render, or another Node server

Netlify alone cannot run the Express server, MongoDB login/signup routes, or persistent file uploads.

### Backend setup

Deploy this same repository to a Node backend host such as Railway or Render.

Set these environment variables on the backend host:

```text
MONGODB_URI=your_mongodb_connection_string
SESSION_SECRET=any_long_random_secret
PORT=3001
```

The backend must respond at:

```text
https://your-backend-url/api
```

### Netlify setup

After the backend is deployed, update `netlify.toml` and replace:

```text
https://study-mate-production-9634.up.railway.app
```

with your current backend URL.

Then push to GitHub. Netlify will redeploy the frontend and proxy `/api/*` requests to the backend.

### Common issue

If login/signup works locally but not on Netlify, the backend URL in `netlify.toml` is usually wrong, offline, or missing `MONGODB_URI`.
