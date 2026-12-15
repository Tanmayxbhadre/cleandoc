<div align="center">

# CleanDoc

### A student-focused platform for organizing college practical files, assignments, notes, and study documents.

[![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)
[![Netlify](https://img.shields.io/badge/Netlify-00C7B7?style=flat-square&logo=netlify&logoColor=white)](https://cleandoc.tech/)
[![Hostinger](https://img.shields.io/badge/Hostinger_SMTP-673DE6?style=flat-square&logo=hostinger&logoColor=white)](https://createwithtanmay.in/)

**[Live Demo](https://cleandoc.tech/)** · **[Portfolio](https://www.createwithtanmay.in/)**

</div>

---

## The Problem

College students accumulate dozens of practical files, PDFs, assignment submissions, lab reports, and code files scattered across their devices. Finding a specific practical from weeks ago often means digging through cluttered Downloads or desktop folders.

CleanDoc replaces that with a single organized workspace: named subject sections, intelligent auto-routing by filename, and a fast interface for viewing, managing, and downloading everything.

---

## What It Does

CleanDoc is a personal document management system tailored for students:
1. **Subject Sections**: Create dedicated sections like `JAVA practicals`, `Operating System`, `Data Structures`, etc.
2. **Dynamic Auto-Sort**: Drop one or multiple files at once. CleanDoc analyzes filenames and automatically routes them into the best matching section based on section names and custom aliases.
3. **Unsorted Inbox**: Any unclassified files land in an Unsorted section, ready to be manually placed.
4. **Practical Number Sorting**: Practical files (e.g. `P1`, `Practical No 5A`, `Practical No 6`) are naturally sorted numerically rather than basic alphabetical sorting.

---

## Features

### 📂 Intelligent Section Organization
- Create, rename, and delete custom subject sections.
- Define custom aliases per section (e.g., `OS` or `operating-system` for `Operating Systems`).
- Case-insensitive matching that normalizes hyphens, underscores, and spacing.

### ⚡ Auto-Sort & Batch Uploads
- Global drag-and-drop zone for bulk file uploads.
- Auto-routing assigns each document to its matching subject section.
- Direct Section Dropboxes to upload directly into a chosen folder.

### 📄 Document Management
- In-browser file preview for supported text, code, and images.
- Fast direct downloads via Supabase Storage signed URLs.
- Rename files and easily move files between sections.
- Delete single files or clear workspace files with one click.

### 🔐 Secure Supabase Authentication
- Native Supabase Auth with JWT session management.
- Instant auto-confirmed signups with automatic login.
- 100% email-based Password Reset flow via **Hostinger Custom SMTP** (`admin@createwithtanmay.in`).
- Complete user isolation — each user only accesses their private documents and sections.

---

## Supported File Types

| Type | Extensions |
|---|---|
| **Documents** | `.doc`, `.docx`, `.pdf` |
| **Images** | `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp` |
| **Code** | `.c`, `.cpp`, `.h`, `.hpp`, `.java`, `.py`, `.js`, `.html`, `.css`, `.txt` |
| **Archives** | `.zip` |

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | HTML5, Vanilla JavaScript, CSS3 |
| **Backend** | Node.js, Express.js |
| **Database** | Supabase Postgres |
| **File Storage** | Supabase Storage (Buckets) |
| **Authentication** | Supabase Auth (JWT) |
| **Email / SMTP** | Hostinger Custom SMTP (`admin@createwithtanmay.in`) |
| **File Handling** | Multer |
| **Frontend Deployment** | Netlify |
| **Backend Deployment** | Dokploy / VPS / Docker |

---

## Project Structure

```
cleandoc/
├── script/
│   ├── server.js              # Express API server & routes
│   ├── login.js               # Client-side login handler
│   ├── signup.js              # Client-side signup handler
│   ├── forgot-password.js     # Client-side forgot password handler
│   └── reset-password.js      # Client-side reset password handler
├── routes/
│   ├── dropbox.js             # Uploads, auto-sorting, and document management
│   └── sections.js            # Section CRUD operations
├── middleware/
│   └── requireAuthenticatedUser.js  # JWT session authentication middleware
├── utils/
│   ├── supabase.js            # Supabase admin and database client
│   └── sessionToken.js        # Helper utilities
├── index.html                 # Main CleanDoc student dashboard
├── home.html                  # Landing page
├── login.html                 # Sign In page
├── signup.html                # Sign Up page
├── forgot-password.html       # Request password reset page
├── reset-password.html        # Set new password page
└── netlify.toml               # Netlify routing and API proxy configuration
```

---

## Local Development

### 1. Prerequisites
- Node.js 18+
- A Supabase Project with `sections` and `uploaded_documents` tables
- A Supabase Storage bucket (default: `cleandoc-files`)

### 2. Installation

```bash
git clone https://github.com/Tanmayxbhadre/cleandoc.git
cd cleandoc
npm install
```

### 3. Environment Setup

Create a `.env` file in the root directory:

```env
PORT=3001
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-supabase-service-role-key
SUPABASE_BUCKET=cleandoc-files
```

### 4. Start the Application

```bash
# Start backend server
node script/server.js
```

Open `http://localhost:3001` in your browser.

---

## Deployment

* **Frontend (Netlify)**: Deploys static HTML, JS, and CSS. The `netlify.toml` file automatically proxies `/api/*` requests to the live backend server.
* **Backend (Dokploy / VPS / Cloud)**: Runs the Express server container on port `3001` with environment variables configured in the hosting dashboard.

---

## Contributing

Pull requests and issues are welcome! Feel free to open an issue for bug reports or feature requests.

---

<div align="center">
<sub>Made with ❤️ by <a href="https://www.createwithtanmay.in/">Tanmay Bhadre</a></sub>
</div>

## Local secrets

Copy `.env.example` to `.env` and enter your development keys locally. Commit only the blank template. Use encrypted Cloudflare Pages secret bindings for production; never put private keys in frontend files. Before pushing, run `node script/check-secret-files.js`. If a key was already pushed, revoke or rotate it with the provider; ignoring the environment file does not revoke it.
