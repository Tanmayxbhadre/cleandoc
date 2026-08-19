<div align="center">

# CleanDoc

### A student-focused platform for organizing college practical files, assignments, notes and study documents.

[![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=node.js&logoColor=white)](https://cleandoc.netlify.app/)
[![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white)](https://cleandoc.netlify.app/)
[![Netlify](https://img.shields.io/badge/Netlify-00C7B7?style=flat-square&logo=netlify&logoColor=white)](https://cleandoc.netlify.app/)

**[Live Demo](https://cleandoc.netlify.app/)** · **[Portfolio](https://www.createwithtanmay.in/)**

</div>

---

## The Problem

Students accumulate dozens of practical files, PDFs, assignment submissions, lab reports, and code files spread across folders on their device. Finding a specific practical from three weeks ago means digging through Downloads, Desktop, or a tangle of subject folders.

CleanDoc replaces that with a single organized space: named sections, automatic file routing, and a clean interface for accessing everything.

---

## What It Does

CleanDoc is a personal document management system. You create sections — `DSA`, `OS`, `DBMS`, `Lab Reports`, anything — and CleanDoc routes uploaded files into the right section automatically by matching filenames against section names and custom aliases you define.

Files that don't match any section land in an Unsorted inbox, ready to be manually placed.

---

## Features

**Sections**
- Create, rename, and delete named sections
- Add custom aliases to each section (e.g., section `Operating Systems` with alias `OS` or `os-practical`)
- Alias matching is case-insensitive and normalizes underscores, hyphens, and spaces

**Auto-Sort (Global Upload)**
- Drop one or multiple files at once
- CleanDoc scores each filename against every section name and its aliases
- Best-match routing sends the file to the correct section
- Non-matching files go to Unsorted for manual placement

**Section Dropboxes**
- Upload directly into a specific section
- Bypasses auto-detection entirely

**File Management**
- View files grouped by section
- Download any file
- Rename files
- Move files between sections
- Delete files

**Accounts**
- Sign up and log in with email and password
- Each user's sections and files are completely isolated
- Session-based authentication

---

## Supported File Types

| Type | Extensions |
|---|---|
| Documents | `.doc`, `.docx`, `.pdf` |
| Images | `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp` |
| Code | `.c`, `.cpp`, `.h`, `.hpp`, `.java`, `.py`, `.js`, `.html`, `.css`, `.txt` |
| Archives | `.zip` |

---

## How It Works

```
Upload files (single or batch)
        ↓
Filename extracted and normalized
(lowercase, spaces/hyphens/underscores unified)
        ↓
Scored against every section name + aliases
(longest alias match wins)
        ↓
Best-scoring section → file stored there
No match → file goes to Unsorted
        ↓
File stored in Supabase Storage
Metadata recorded in Supabase Postgres
        ↓
Available in section view for download / rename / move / delete
```

---

## Live App

**[→ cleandoc.netlify.app](https://cleandoc.netlify.app/)**

---

## Screenshots

> Screenshots coming soon.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, Vanilla JavaScript, CSS3 |
| Backend | Node.js, Express.js |
| Database | Supabase (Postgres) |
| File Storage | Supabase Storage |
| Authentication | Session-based (custom token) |
| File Handling | Multer |
| Frontend Deployment | Netlify |
| Backend Deployment | Railway / Render |

---

## Project Structure

```
cleandoc/
├── script/
│   ├── server.js          # Express server entry point
│   ├── login.js           # Login route handler
│   └── signup.js          # Signup route handler
├── routes/
│   ├── dropbox.js         # File upload, auto-sort, and file management
│   └── sections.js        # Section CRUD
├── middleware/
│   └── requireAuthenticatedUser.js
├── utils/
│   ├── supabase.js        # Supabase client
│   └── sessionToken.js
├── index.html             # Dashboard
├── home.html              # Main app view
├── login.html
├── signup.html
└── netlify.toml           # Netlify redirects to backend
```

---

## Local Development

### Prerequisites

- Node.js 20+
- A Supabase project with `sections` and `files` tables configured
- Supabase Storage bucket

### Setup

```bash
git clone https://github.com/Tanmayxbhadre/CleanDoc.git
cd CleanDoc
npm install
```

Create a `.env` file:

```env
PORT=3001
SUPABASE_URL=your_supabase_project_url
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
SESSION_SECRET=any_long_random_string
```

Start the server:

```bash
npm run dev
```

App runs at `http://localhost:3001`.

---

## Environment Variables

| Variable | Purpose | Required |
|---|---|---|
| `PORT` | Server port (default: 3001) | No |
| `SUPABASE_URL` | Supabase project URL | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server-side only) | Yes |
| `SESSION_SECRET` | Session token signing secret | Yes |

---

## Deployment

**Frontend** — Netlify serves the HTML/CSS/JS pages and proxies `/api/*` requests to the backend via `netlify.toml` redirects.

**Backend** — Deploy the Node.js server to Railway, Render, or any Node-compatible host. Set environment variables on the host. Update `netlify.toml` with the backend URL after deployment.

---

## Roadmap

- File preview in-browser (PDF, images)
- Drag-and-drop reordering of sections
- Bulk download as ZIP
- Section-level storage usage display
- Mobile-optimized interface

---

## Contributing

Issues and pull requests are welcome.

---

## License

License not currently specified.

---

<div align="center">
<sub>Built by <a href="https://www.createwithtanmay.in/">Tanmay Bhadre</a></sub>
</div>
