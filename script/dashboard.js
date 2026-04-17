// ===== STORAGE =====
const StorageManager = {
  getCurrentUser() {
    return localStorage.getItem("currentUser");
  },
  clearCurrentUser() {
    localStorage.removeItem("currentUser");
  },
  getNotes(username) {
    return JSON.parse(localStorage.getItem("notes_" + username)) || [];
  },
  saveNotes(username, notes) {
    localStorage.setItem("notes_" + username, JSON.stringify(notes));
  }
};

// ===== ELEMENTS =====
const userDisplay = document.getElementById("userDisplay");
const totalNotes = document.getElementById("totalNotes");
const uploadCount = document.getElementById("uploadCount");
const sharedCount = document.getElementById("sharedCount");
const notesList = document.getElementById("notesList");
const fileInput = document.getElementById("fileInput");
const uploadBtn = document.getElementById("uploadBtn");
const uploadMessage = document.getElementById("uploadMessage");

let currentUsername = null; // Track current user

// ===== INIT =====
window.addEventListener("DOMContentLoaded", () => {
  initDashboard();
});

function initDashboard() {
  const user = StorageManager.getCurrentUser();

  // If no user logged in, redirect to login page
  if (!user) {
    window.location.href = "login.html";
    return;
  }

  currentUsername = user;

  // Load user dashboard
  loadDashboard();

  // Setup event listeners
  setupEventListeners();
}

// ===== LOAD DASHBOARD =====
function loadDashboard() {
  // Update UI with username
  userDisplay.innerHTML = `👤 ${currentUsername}`;

  // Load user's notes
  renderNotes();
  updateStats();
}

// ===== EVENT LISTENERS =====
function setupEventListeners() {
  if (uploadBtn) {
    uploadBtn.addEventListener("click", handleUpload);
  }

  if (fileInput) {
    fileInput.addEventListener("keypress", (e) => {
      if (e.key === "Enter") handleUpload();
    });
  }
}

// ===== UPLOAD =====
function handleUpload() {
  const file = fileInput.files[0];

  if (!file) {
    showMessage("Please select a file", "error");
    return;
  }

  const user = currentUsername || StorageManager.getCurrentUser();
  if (!user) {
    showMessage("No user logged in", "error");
    return;
  }

  let notes = StorageManager.getNotes(user);

  const newNote = {
    id: Date.now(),
    name: file.name,
    uploadDate: new Date().toLocaleDateString()
  };

  notes.push(newNote);
  StorageManager.saveNotes(user, notes);

  showMessage(`✓ "${file.name}" uploaded successfully!`, "success");
  fileInput.value = "";
  renderNotes();
}

// ===== SHOW MESSAGE =====
function showMessage(message, type) {
  uploadMessage.textContent = message;
  uploadMessage.className = `upload-message ${type}`;

  // Auto-hide after 3 seconds
  setTimeout(() => {
    uploadMessage.className = "upload-message";
    uploadMessage.textContent = "";
  }, 3000);
}

// ===== RENDER NOTES =====
function renderNotes() {
  const user = currentUsername || StorageManager.getCurrentUser();

  if (!user) {
    notesList.innerHTML = '<div class="empty-message">Please login first</div>';
    return;
  }

  let notes = StorageManager.getNotes(user);

  notesList.innerHTML = "";

  if (notes.length === 0) {
    notesList.innerHTML = '<div class="empty-message">No notes uploaded yet. Upload your first file!</div>';
    return;
  }

  notes.forEach(note => {
    const div = document.createElement("div");
    div.className = "note";

    div.innerHTML = `
      <span class="note-name">${escapeHtml(note.name)}</span>
      <button class="btn-delete" onclick="deleteNote(${note.id})">Delete</button>
    `;

    notesList.appendChild(div);
  });
}

// ===== UPDATE STATS =====
function updateStats() {
  const user = currentUsername || StorageManager.getCurrentUser();

  if (!user) {
    totalNotes.textContent = "0";
    uploadCount.textContent = "0";
    sharedCount.textContent = "0";
    return;
  }

  let notes = StorageManager.getNotes(user);

  totalNotes.textContent = notes.length;
  uploadCount.textContent = notes.length;
  sharedCount.textContent = "0";
}

// ===== DELETE NOTE =====
function deleteNote(id) {
  const user = currentUsername || StorageManager.getCurrentUser();

  if (!user) {
    showMessage("No user logged in", "error");
    return;
  }

  let notes = StorageManager.getNotes(user);

  const deletedNote = notes.find(n => n.id === id);
  notes = notes.filter(n => n.id !== id);
  StorageManager.saveNotes(user, notes);

  if (deletedNote) {
    showMessage(`✓ "${deletedNote.name}" deleted successfully!`, "success");
  }

  renderNotes();
}

// ===== LOGOUT =====
function logout() {
  if (confirm("Are you sure you want to logout?")) {
    StorageManager.clearCurrentUser();
    currentUsername = null;
    window.location.href = "login.html";
  }
}

// ===== HELPER: ESCAPE HTML =====
function escapeHtml(text) {
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, m => map[m]);
}