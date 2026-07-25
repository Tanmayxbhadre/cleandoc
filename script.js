/* ======================================================
   CLEANDOC DASHBOARD
   ====================================================== */

// Sample notes data
const notesData = [
    {
        id: 1,
        title: 'Calculus - Integration Techniques',
        date: 'Today',
        pages: 12
    },
    {
        id: 2,
        title: 'Quantum Mechanics Fundamentals',
        date: 'Yesterday',
        pages: 8
    },
    {
        id: 3,
        title: 'Organic Chemistry Reactions',
        date: '2 days ago',
        pages: 15
    },
    {
        id: 4,
        title: 'Cell Biology & Genetics',
        date: '3 days ago',
        pages: 10
    },
    {
        id: 5,
        title: 'World War II History',
        date: '5 days ago',
        pages: 20
    },
    {
        id: 6,
        title: 'Shakespeare Literary Analysis',
        date: '1 week ago',
        pages: 14
    }
];

// DOM Elements
const notesGrid = document.getElementById('notesGrid');
const searchInput = document.getElementById('searchInput');
const fabBtn = document.getElementById('fabBtn');
const uploadBtn = document.getElementById('uploadBtn');
const navLinks = document.querySelectorAll('.nav-link');
const hamburgerMenu = document.getElementById('hamburgerMenu');
const sidebar = document.querySelector('.sidebar');
const sidebarNav = document.querySelector('.sidebar-nav');
const notesCount = document.getElementById('notesCount');

// State
let filteredNotes = [...notesData];
let currentPage = 'dashboard';

/* ===========================
   INITIALIZE
   =========================== */

function init() {
    renderNotes(notesData);
    setupEventListeners();
    console.log('📚 StudyMate Dashboard initialized!');
    console.log(`Total notes: ${notesData.length}`);
}

/* ===========================
   RENDER NOTES GRID
   =========================== */

function renderNotes(notes) {
    notesGrid.innerHTML = '';
    notesCount.textContent = notes.length;

    if (notes.length === 0) {
        notesGrid.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                <div class="empty-state-icon">📭</div>
                <div class="empty-state-text">No notes found. Try adjusting your search.</div>
            </div>
        `;
        return;
    }

    notes.forEach((note, index) => {
        const noteCard = document.createElement('div');
        noteCard.className = 'note-card';
        noteCard.style.animationDelay = `${index * 0.1}s`;
        noteCard.innerHTML = `
            <div class="note-title">${note.title}</div>
            <div class="note-meta">
                <span class="note-date">${note.date}</span>
                <span class="note-count">${note.pages} pages</span>
            </div>
        `;

        noteCard.addEventListener('click', () => openNote(note));
        notesGrid.appendChild(noteCard);
    });
}

/* ===========================
   NOTE INTERACTIONS
   =========================== */

function openNote(note) {
    alert(`📖 Opening: "${note.title}"\n\nPages: ${note.pages}\nDate: ${note.date}`);
}

/* ===========================
   SEARCH FUNCTIONALITY
   =========================== */

let searchTimeout;
searchInput?.addEventListener('input', () => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
        const query = searchInput.value.toLowerCase().trim();

        if (query === '') {
            filteredNotes = [...notesData];
        } else {
            filteredNotes = notesData.filter(note => 
                note.title.toLowerCase().includes(query) || 
                note.date.toLowerCase().includes(query)
            );
        }

        renderNotes(filteredNotes);
    }, 200);
});

/* ===========================
   SIDEBAR NAVIGATION
   =========================== */

navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
        e.preventDefault();
        
        // Remove active class from all links
        navLinks.forEach(l => l.classList.remove('active'));
        
        // Add active class to clicked link
        link.classList.add('active');

        const page = link.dataset.page;
        currentPage = page;
        handleNavigation(page);

        // Close mobile menu
        if (sidebarNav?.classList.contains('active')) {
            sidebarNav.classList.remove('active');
        }
    });
});

function handleNavigation(page) {
    const pageTitle = document.querySelector('.page-title');
    
    switch (page) {
        case 'dashboard':
            pageTitle.textContent = 'Dashboard';
            renderNotes(notesData);
            break;
        case 'notes':
            pageTitle.textContent = 'My Notes';
            renderNotes(notesData);
            break;
        case 'upload':
            pageTitle.textContent = 'Upload Note';
            alert('📤 Upload feature coming soon!');
            navLinks.forEach(l => l.classList.remove('active'));
            navLinks[0].classList.add('active');
            renderNotes(notesData);
            break;
        case 'profile':
            pageTitle.textContent = 'Profile';
            alert('👤 Profile page coming soon!');
            navLinks.forEach(l => l.classList.remove('active'));
            navLinks[0].classList.add('active');
            renderNotes(notesData);
            break;
        default:
            break;
    }
}

/* ===========================
   FAB & UPLOAD BUTTON
   =========================== */

fabBtn?.addEventListener('click', () => {
    alert('📤 Upload feature coming soon!\n\nAdd your notes to the system.');
});

uploadBtn?.addEventListener('click', () => {
    alert('📤 Upload feature coming soon!\n\nAdd your notes to the system.');
});

/* ===========================
   MOBILE MENU
   =========================== */

hamburgerMenu?.addEventListener('click', () => {
    if (sidebarNav) {
        sidebarNav.classList.toggle('active');
        hamburgerMenu.classList.toggle('active');
    }
});

// Close menu when clicking outside
document.addEventListener('click', (e) => {
    if (sidebarNav?.classList.contains('active')) {
        if (!sidebar?.contains(e.target)) {
            sidebarNav.classList.remove('active');
            hamburgerMenu?.classList.remove('active');
        }
    }
});

/* ===========================
   LOGIN PAGE HANDLING
   =========================== */

const loginForm = document.getElementById('loginForm');
if (loginForm) {
    loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const email = document.getElementById('email').value;
        alert(`✅ Welcome back!\n\nLogged in as: ${email}`);
        // Redirect to dashboard
        setTimeout(() => {
            window.location.href = 'dashboard.html';
        }, 500);
    });
}

/* ===========================
   KEYBOARD SHORTCUTS
   =========================== */

document.addEventListener('keydown', (e) => {
    // Escape to clear search
    if (e.key === 'Escape' && searchInput) {
        searchInput.value = '';
        filteredNotes = [...notesData];
        renderNotes(filteredNotes);
    }

    // Ctrl/Cmd + K for search focus
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        searchInput?.focus();
    }

    // Ctrl/Cmd + U for upload
    if ((e.ctrlKey || e.metaKey) && e.key === 'u') {
        e.preventDefault();
        fabBtn?.click();
    }
});

/* ===========================
   EVENT LISTENERS
   =========================== */

function setupEventListeners() {
    // Avatar click
    const avatar = document.querySelector('.avatar');
    avatar?.addEventListener('click', () => {
        alert('👤 Profile coming soon!');
    });

    // Logout button
    const logoutBtn = document.querySelector('.logout-btn');
    logoutBtn?.addEventListener('click', () => {
        if (confirm('Are you sure you want to sign out?')) {
            alert('👋 See you later!');
            window.location.href = 'login.html';
        }
    });
}

/* ===========================
   UTILITY FUNCTIONS
   =========================== */

function addNote(newNote) {
    notesData.unshift({
        id: notesData.length + 1,
        ...newNote,
        date: 'Today'
    });
    renderNotes(notesData);
}

function deleteNote(noteId) {
    const index = notesData.findIndex(note => note.id === noteId);
    if (index > -1) {
        notesData.splice(index, 1);
        renderNotes(notesData);
    }
}

/* ===========================
   SCROLL BEHAVIOR
   =========================== */

document.addEventListener('scroll', () => {
    const navbar = document.querySelector('.top-navbar');
    if (window.scrollY > 10) {
        navbar?.style.boxShadow = '0 4px 15px rgba(0, 0, 0, 0.2)';
    } else {
        navbar?.style.boxShadow = '';
    }
});

/* ===========================
   INITIALIZE ON LOAD
   =========================== */

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

