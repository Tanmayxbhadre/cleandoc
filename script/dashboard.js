const isLocalEnvironment =
  window.location.protocol === "file:" ||
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";

const BASE_URL = isLocalEnvironment ? "http://localhost:3001" : "/api";

const STORAGE_KEYS = {
  userProfile: "studyMateUser",
  currentUser: "currentUser"
};

const appState = {
  user: null,
  notes: [],
  uploads: [],
  activeNoteId: null,
  isLoading: true,
  loadError: "",
  uploadsLoadError: ""
};

const elements = {
  sidebar: document.getElementById("sidebar"),
  overlay: document.getElementById("overlay"),
  menuToggle: document.getElementById("menuToggle"),
  navItems: Array.from(document.querySelectorAll(".nav-item")),
  userDisplay: document.getElementById("userDisplay"),
  userMeta: document.getElementById("userMeta"),
  userAvatar: document.getElementById("userAvatar"),
  settingsUserName: document.getElementById("settingsUserName"),
  settingsStorage: document.getElementById("settingsStorage"),
  logoutButton: document.getElementById("logoutButton"),
  totalNotes: document.getElementById("totalNotes"),
  uploadCount: document.getElementById("uploadCount"),
  favoriteCount: document.getElementById("favoriteCount"),
  activityCount: document.getElementById("activityCount"),
  heroNotesCount: document.getElementById("heroNotesCount"),
  heroFavoriteCount: document.getElementById("heroFavoriteCount"),
  heroActivityCount: document.getElementById("heroActivityCount"),
  notesList: document.getElementById("notesList"),
  notesMessage: document.getElementById("notesMessage"),
  notesLoader: document.getElementById("notesLoader"),
  refreshNotesButton: document.getElementById("refreshNotesButton"),
  uploadForm: document.getElementById("uploadForm"),
  uploadDropzone: document.getElementById("uploadDropzone"),
  uploadFileInput: document.getElementById("uploadFileInput"),
  chooseFileButton: document.getElementById("chooseFileButton"),
  uploadFileButton: document.getElementById("uploadFileButton"),
  uploadFileHint: document.getElementById("uploadFileHint"),
  uploadMessage: document.getElementById("uploadMessage"),
  uploadsList: document.getElementById("uploadsList"),
  createNoteForm: document.getElementById("createNoteForm"),
  noteTitle: document.getElementById("noteTitle"),
  noteContent: document.getElementById("noteContent"),
  noteFavorite: document.getElementById("noteFavorite"),
  createNoteButton: document.getElementById("createNoteButton"),
  aiQuestion: document.getElementById("aiQuestion"),
  askAiButton: document.getElementById("askAiButton"),
  aiResponse: document.getElementById("aiResponse"),
  noteModal: document.getElementById("noteModal"),
  editNoteForm: document.getElementById("editNoteForm"),
  modalTitle: document.getElementById("modalTitle"),
  modalDate: document.getElementById("modalDate"),
  modalTitleInput: document.getElementById("modalTitleInput"),
  modalContentInput: document.getElementById("modalContentInput"),
  modalFavoriteInput: document.getElementById("modalFavoriteInput"),
  closeModalButton: document.getElementById("closeModalButton"),
  closeEditorButton: document.getElementById("closeEditorButton"),
  saveNoteButton: document.getElementById("saveNoteButton"),
  modalMessage: document.getElementById("modalMessage"),
  toastStack: document.getElementById("toastStack"),
  statCards: Array.from(document.querySelectorAll("[data-stat-card]"))
};

console.log("[dashboard] Using API base URL:", BASE_URL);

window.addEventListener("DOMContentLoaded", () => {
  initDashboard().catch(error => {
    console.error("[dashboard] Failed to initialize dashboard:", error);
    appState.isLoading = false;
    appState.loadError = "Unable to load notes";
    updateStats();
    renderNotes();
    renderAiPlaceholder();
    showStatus(elements.notesMessage, "Unable to load notes", "error", { persist: true });
    showToast(error.message || "Unable to load notes right now.", "error");
  });
});

async function initDashboard() {
  const user = getActiveUser();

  if (!user || !user.id) {
    console.warn("[dashboard] No active user found. Redirecting to login.");
    window.location.href = "login.html";
    return;
  }

  appState.user = user;

  bindEvents();
  renderUserProfile();
  renderAiPlaceholder();
  renderLoadingState();
  renderUploads();

  await Promise.all([
    fetchNotes({ showLoader: true, suppressRender: true }),
    fetchUploads({ suppressRender: true })
  ]);

  renderDashboard();

  if (appState.loadError) {
    showStatus(elements.notesMessage, "Unable to load notes", "error", { persist: true });
  }

  if (appState.uploadsLoadError) {
    showStatus(elements.uploadMessage, appState.uploadsLoadError, "error", { persist: true });
  }
}

function bindEvents() {
  elements.menuToggle.addEventListener("click", toggleSidebar);
  elements.overlay.addEventListener("click", closeSidebar);
  elements.logoutButton.addEventListener("click", handleLogout);

  elements.refreshNotesButton.addEventListener("click", () => {
    void fetchNotes({
      showLoader: true,
      toastMessage: "Notes refreshed successfully."
    });
  });

  elements.uploadForm.addEventListener("submit", event => {
    void handleUploadFile(event);
  });

  elements.chooseFileButton.addEventListener("click", () => {
    elements.uploadFileInput.click();
  });

  elements.uploadFileInput.addEventListener("change", () => {
    updateSelectedFileHint(elements.uploadFileInput.files[0] || null);
  });

  elements.uploadDropzone.addEventListener("click", event => {
    const clickedInteractiveElement = event.target.closest("button");

    if (!clickedInteractiveElement) {
      elements.uploadFileInput.click();
    }
  });

  elements.uploadsList.addEventListener("click", event => {
    void handleUploadsListClick(event);
  });

  for (const eventName of ["dragenter", "dragover"]) {
    elements.uploadDropzone.addEventListener(eventName, event => {
      event.preventDefault();
      elements.uploadDropzone.classList.add("is-dragover");
    });
  }

  for (const eventName of ["dragleave", "dragend", "drop"]) {
    elements.uploadDropzone.addEventListener(eventName, event => {
      event.preventDefault();
      elements.uploadDropzone.classList.remove("is-dragover");
    });
  }

  elements.uploadDropzone.addEventListener("drop", event => {
    const files = Array.from(event.dataTransfer?.files || []);
    const firstFile = files[0] || null;

    if (!firstFile) {
      return;
    }

    const transfer = new DataTransfer();
    transfer.items.add(firstFile);
    elements.uploadFileInput.files = transfer.files;
    updateSelectedFileHint(firstFile);
  });

  elements.createNoteForm.addEventListener("submit", event => {
    void handleCreateNote(event);
  });

  elements.notesList.addEventListener("click", event => {
    void handleNotesListClick(event);
  });

  for (const item of elements.navItems) {
    item.addEventListener("click", () => handleNavigation(item));
  }

  elements.askAiButton.addEventListener("click", handleAskAi);
  elements.aiQuestion.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      handleAskAi();
    }
  });

  elements.editNoteForm.addEventListener("submit", event => {
    void handleSaveNote(event);
  });

  elements.closeModalButton.addEventListener("click", closeNoteModal);
  elements.closeEditorButton.addEventListener("click", closeNoteModal);
  elements.noteModal.addEventListener("cancel", event => {
    event.preventDefault();
    closeNoteModal();
  });
}

function getActiveUser() {
  const storedProfile = safeJsonParse(localStorage.getItem(STORAGE_KEYS.userProfile));
  const fallbackEmail = localStorage.getItem(STORAGE_KEYS.currentUser);

  if (storedProfile && typeof storedProfile === "object" && storedProfile.id) {
    return {
      id: String(storedProfile.id),
      name: storedProfile.name || buildDisplayName(storedProfile.email || fallbackEmail || "Student"),
      email: storedProfile.email || fallbackEmail || ""
    };
  }

  return null;
}

function renderUserProfile() {
  elements.userDisplay.textContent = appState.user.name;
  elements.userMeta.textContent = appState.user.email;
  elements.settingsUserName.textContent = `${appState.user.name} (${appState.user.email})`;
  elements.settingsStorage.textContent = "Railway API + MongoDB Atlas";
  elements.userAvatar.textContent = appState.user.name.charAt(0).toUpperCase();
}

function renderLoadingState() {
  appState.isLoading = true;
  toggleNotesLoader(true);
  clearStatus(elements.notesMessage);

  for (const card of elements.statCards) {
    card.classList.add("is-loading");
  }

  const skeletonCards = Array.from({ length: 6 }, (_, index) => `
    <article class="note-card is-loading" aria-hidden="true">
      <div class="skeleton-line" style="width:${72 - index * 4}%; margin-bottom: 16px;"></div>
      <div class="skeleton-line" style="width:40%; margin-bottom: 12px;"></div>
      <div class="skeleton-line" style="width:94%; margin-bottom: 10px;"></div>
      <div class="skeleton-line" style="width:84%; margin-bottom: 18px;"></div>
      <div class="skeleton-line" style="width:100%;"></div>
    </article>
  `).join("");

  elements.notesList.innerHTML = skeletonCards;
}

async function fetchNotes(options = {}) {
  const {
    showLoader = true,
    toastMessage = "",
    suppressRender = false
  } = options;

  if (showLoader) {
    renderLoadingState();
  }

  try {
    const data = await apiRequest("/notes");
    const notes = Array.isArray(data.notes) ? data.notes : [];

    appState.notes = sortNotes(notes);
    appState.isLoading = false;
    appState.loadError = "";
  } catch (error) {
    console.error("[dashboard] Failed to fetch notes:", error);
    appState.notes = [];
    appState.isLoading = false;
    appState.loadError = "Unable to load notes";
  }

  if (suppressRender) {
    return;
  }

  if (appState.loadError) {
    renderDashboard();
    showStatus(elements.notesMessage, "Unable to load notes", "error", { persist: true });
    showToast("Unable to load notes right now.", "error");
    return;
  }

  clearStatus(elements.notesMessage);
  renderDashboard();

  if (toastMessage) {
    showToast(toastMessage, "success");
  }
}

function renderDashboard() {
  toggleNotesLoader(false);
  updateStats();
  renderNotes();
  renderUploads();
  renderAiPlaceholder();

  for (const card of elements.statCards) {
    card.classList.remove("is-loading");
  }
}

function updateStats() {
  const totalNotes = appState.notes.length;
  const uploadCount = appState.uploads.length;
  const favoriteCount = appState.notes.filter(note => note.isFavorite).length;
  const activityCount = countRecentActivity([...appState.notes, ...appState.uploads]);

  elements.totalNotes.textContent = String(totalNotes);
  elements.uploadCount.textContent = String(uploadCount);
  elements.favoriteCount.textContent = String(favoriteCount);
  elements.activityCount.textContent = String(activityCount);
  elements.heroNotesCount.textContent = String(totalNotes);
  elements.heroFavoriteCount.textContent = String(favoriteCount);
  elements.heroActivityCount.textContent = String(activityCount);
}

async function fetchUploads(options = {}) {
  const {
    toastMessage = "",
    suppressRender = false
  } = options;

  try {
    const data = await apiRequest("/uploads");
    const uploads = Array.isArray(data.uploads) ? data.uploads : [];

    appState.uploads = sortUploads(uploads);
    appState.uploadsLoadError = "";
  } catch (error) {
    console.error("[dashboard] Failed to fetch uploads:", error);
    appState.uploads = [];
    appState.uploadsLoadError = error.message || "Unable to load uploaded files.";

    if (!suppressRender) {
      renderUploads();
      showStatus(elements.uploadMessage, appState.uploadsLoadError, "error", {
        persist: true
      });
      showToast(appState.uploadsLoadError, "error");
    }

    return;
  }

  if (suppressRender) {
    return;
  }

  clearStatus(elements.uploadMessage);
  updateStats();
  renderUploads();

  if (toastMessage) {
    showToast(toastMessage, "success");
  }
}

function renderUploads() {
  if (!elements.uploadsList) {
    return;
  }

  if (appState.uploads.length === 0) {
    elements.uploadsList.innerHTML = `
      <div class="empty-state empty-state--compact">
        <svg><use href="#icon-upload"></use></svg>
        <strong>No files uploaded yet</strong>
        <p>Upload a PDF or study document and it will appear here with download access.</p>
      </div>
    `;
    return;
  }

  elements.uploadsList.innerHTML = appState.uploads.map(upload => `
    <article class="upload-item" data-upload-id="${escapeHtml(upload.id)}">
      <div class="upload-item__meta">
        <div class="upload-item__icon">
          <svg><use href="#icon-file"></use></svg>
        </div>
        <div>
          <h4>${escapeHtml(upload.fileName)}</h4>
          <p>${escapeHtml(formatFileSize(upload.size))} • ${escapeHtml(formatDate(upload.createdAt))}</p>
        </div>
      </div>
      <div class="upload-item__actions">
        <button class="ghost-button" type="button" data-upload-action="download" data-upload-id="${escapeHtml(upload.id)}">
          <svg><use href="#icon-download"></use></svg>
          <span>Download</span>
        </button>
        <button class="danger-button" type="button" data-upload-action="delete" data-upload-id="${escapeHtml(upload.id)}">
          <svg><use href="#icon-trash"></use></svg>
          <span>Delete</span>
        </button>
      </div>
    </article>
  `).join("");
}

async function handleUploadFile(event) {
  event.preventDefault();

  const selectedFile = elements.uploadFileInput.files[0];

  if (!selectedFile) {
    showStatus(elements.uploadMessage, "Choose a file before uploading.", "error");
    return;
  }

  const formData = new FormData();
  formData.append("file", selectedFile);

  elements.uploadFileButton.disabled = true;
  elements.chooseFileButton.disabled = true;

  try {
    const data = await apiRequest("/uploads", {
      method: "POST",
      body: formData
    });

    if (!data.upload) {
      throw new Error("The server did not return the uploaded file.");
    }

    appState.uploads = sortUploads([data.upload, ...appState.uploads]);
    updateStats();
    renderUploads();
    clearStatus(elements.uploadMessage);
    elements.uploadForm.reset();
    updateSelectedFileHint(null);
    showToast(data.message || "File uploaded successfully.", "success");
  } catch (error) {
    console.error("[dashboard] Failed to upload file:", error);
    showStatus(elements.uploadMessage, error.message || "Unable to upload file.", "error");
    showToast(error.message || "Unable to upload file.", "error");
  } finally {
    elements.uploadFileButton.disabled = false;
    elements.chooseFileButton.disabled = false;
  }
}

async function handleUploadsListClick(event) {
  const button = event.target.closest("[data-upload-action]");

  if (!button) {
    return;
  }

  const uploadId = button.dataset.uploadId;
  const action = button.dataset.uploadAction;

  if (!uploadId || !action) {
    return;
  }

  if (action === "download") {
    await downloadUpload(uploadId, button);
    return;
  }

  if (action === "delete") {
    await deleteUpload(uploadId, button);
  }
}

async function downloadUpload(uploadId, button) {
  const upload = findUploadById(uploadId);

  if (!upload) {
    showToast("The selected file could not be found.", "error");
    return;
  }

  button.disabled = true;

  try {
    const response = await fetch(buildApiUrl(`/uploads/${uploadId}/download`), {
      method: "GET",
      headers: {
        "Accept": "application/octet-stream",
        "X-User-Id": appState.user.id
      }
    });

    if (!response.ok) {
      const errorData = await parseResponseSafely(response);
      throw new Error(errorData.message || "Unable to download file.");
    }

    const fileBlob = await response.blob();
    const objectUrl = window.URL.createObjectURL(fileBlob);
    const link = document.createElement("a");

    link.href = objectUrl;
    link.download = upload.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(objectUrl);
  } catch (error) {
    console.error("[dashboard] Failed to download file:", error);
    showToast(error.message || "Unable to download file.", "error");
  } finally {
    if (document.body.contains(button)) {
      button.disabled = false;
    }
  }
}

async function deleteUpload(uploadId, button) {
  const upload = findUploadById(uploadId);

  if (!upload) {
    showToast("The selected file could not be found.", "error");
    return;
  }

  const confirmed = window.confirm(`Delete "${upload.fileName}"? This action cannot be undone.`);

  if (!confirmed) {
    return;
  }

  button.disabled = true;

  try {
    const data = await apiRequest(`/uploads/${uploadId}`, {
      method: "DELETE"
    });

    appState.uploads = appState.uploads.filter(item => item.id !== uploadId);
    updateStats();
    renderUploads();
    showToast(data.message || "File deleted successfully.", "success");
  } catch (error) {
    console.error("[dashboard] Failed to delete file:", error);
    showToast(error.message || "Unable to delete file.", "error");
  } finally {
    if (document.body.contains(button)) {
      button.disabled = false;
    }
  }
}

function updateSelectedFileHint(file) {
  if (!elements.uploadFileHint) {
    return;
  }

  if (!file) {
    elements.uploadFileHint.textContent = "No file selected yet.";
    return;
  }

  elements.uploadFileHint.textContent = `${file.name} • ${formatFileSize(file.size)}`;
}

function renderNotes() {
  if (appState.isLoading) {
    return;
  }

  if (appState.notes.length === 0) {
    const isErrorState = Boolean(appState.loadError);
    const title = isErrorState ? "Unable to load notes" : "No notes yet";
    const message = isErrorState
      ? "We could not fetch your notes from the backend. Try refreshing in a moment."
      : "Create your first note and it will appear here instantly with live MongoDB data.";

    elements.notesList.innerHTML = `
      <div class="empty-state">
        <svg><use href="#icon-file"></use></svg>
        <strong>${title}</strong>
        <p>${message}</p>
      </div>
    `;
    return;
  }

  elements.notesList.innerHTML = appState.notes.map(note => `
    <article class="note-card" data-note-id="${escapeHtml(note.id)}">
      <div class="note-card__top">
        <span class="note-card__badge">
          <svg><use href="${note.isFavorite ? "#icon-heart" : "#icon-file"}"></use></svg>
          <span>${note.isFavorite ? "Favorite" : "Saved Note"}</span>
        </span>
        <button
          class="icon-button note-card__favorite ${note.isFavorite ? "is-active" : ""}"
          type="button"
          data-action="favorite"
          data-note-id="${escapeHtml(note.id)}"
          aria-label="${note.isFavorite ? "Remove from favorites" : "Add to favorites"}"
        >
          <svg><use href="#icon-star"></use></svg>
        </button>
      </div>

      <div>
        <h4>${escapeHtml(note.title)}</h4>
        <p class="note-card__date">${formatDate(note.createdAt)}</p>
      </div>

      <p class="note-card__summary">${escapeHtml(createExcerpt(note.content, 165))}</p>

      <div class="note-card__actions">
        <button class="ghost-button" type="button" data-action="view" data-note-id="${escapeHtml(note.id)}">
          <svg><use href="#icon-eye"></use></svg>
          <span>View</span>
        </button>
        <button class="danger-button" type="button" data-action="delete" data-note-id="${escapeHtml(note.id)}">
          <svg><use href="#icon-trash"></use></svg>
          <span>Delete</span>
        </button>
      </div>
    </article>
  `).join("");
}

async function handleNotesListClick(event) {
  const button = event.target.closest("[data-action]");

  if (!button) {
    return;
  }

  const noteId = button.dataset.noteId;
  const action = button.dataset.action;

  if (!noteId || !action) {
    return;
  }

  if (action === "view") {
    openNoteModal(noteId);
    return;
  }

  if (action === "delete") {
    await deleteNote(noteId, button);
    return;
  }

  if (action === "favorite") {
    await toggleFavorite(noteId, button);
  }
}

async function handleCreateNote(event) {
  event.preventDefault();

  if (!elements.createNoteForm.reportValidity()) {
    return;
  }

  const title = elements.noteTitle.value.trim();
  const content = elements.noteContent.value.trim();
  const isFavorite = elements.noteFavorite.checked;

  if (!title || !content) {
    showToast("Please enter both a title and note content.", "error");
    return;
  }

  elements.createNoteButton.disabled = true;

  try {
    const data = await apiRequest("/notes", {
      method: "POST",
      body: JSON.stringify({ title, content, isFavorite })
    });

    if (!data.note) {
      throw new Error("The server did not return the created note.");
    }

    elements.createNoteForm.reset();
    showToast(data.message || "Note created successfully.", "success");

    await fetchNotes({ showLoader: false });
    document.getElementById("notes").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    console.error("[dashboard] Failed to create note:", error);
    showToast(error.message || "Unable to create note.", "error");
  } finally {
    elements.createNoteButton.disabled = false;
  }
}

function openNoteModal(noteId) {
  const note = findNoteById(noteId);

  if (!note) {
    showToast("The selected note could not be found.", "error");
    return;
  }

  appState.activeNoteId = note.id;
  elements.modalTitle.textContent = "Edit Note";
  elements.modalDate.textContent = `Created ${formatDate(note.createdAt)}`;
  elements.modalTitleInput.value = note.title;
  elements.modalContentInput.value = note.content;
  elements.modalFavoriteInput.checked = Boolean(note.isFavorite);
  clearStatus(elements.modalMessage);
  elements.noteModal.showModal();
}

function closeNoteModal() {
  appState.activeNoteId = null;
  clearStatus(elements.modalMessage);

  if (elements.noteModal.open) {
    elements.noteModal.close();
  }
}

async function handleSaveNote(event) {
  event.preventDefault();

  if (!appState.activeNoteId) {
    showStatus(elements.modalMessage, "Open a note before saving changes.", "error");
    return;
  }

  if (!elements.editNoteForm.reportValidity()) {
    return;
  }

  const title = elements.modalTitleInput.value.trim();
  const content = elements.modalContentInput.value.trim();
  const isFavorite = elements.modalFavoriteInput.checked;

  if (!title || !content) {
    showStatus(elements.modalMessage, "Title and content are required.", "error");
    return;
  }

  elements.saveNoteButton.disabled = true;

  try {
    const data = await apiRequest(`/notes/${appState.activeNoteId}`, {
      method: "PUT",
      body: JSON.stringify({ title, content, isFavorite })
    });

    if (!data.note) {
      throw new Error("The server did not return the updated note.");
    }

    appState.loadError = "";
    upsertNote(data.note);
    updateStats();
    renderNotes();
    closeNoteModal();
    clearStatus(elements.notesMessage);
    showToast(data.message || "Note updated successfully.", "success");
  } catch (error) {
    console.error("[dashboard] Failed to update note:", error);
    showStatus(elements.modalMessage, error.message || "Unable to update note.", "error");
  } finally {
    elements.saveNoteButton.disabled = false;
  }
}

async function deleteNote(noteId, button) {
  const note = findNoteById(noteId);

  if (!note) {
    showToast("The selected note could not be found.", "error");
    return;
  }

  const confirmed = window.confirm(`Delete "${note.title}"? This action cannot be undone.`);

  if (!confirmed) {
    return;
  }

  button.disabled = true;

  try {
    const data = await apiRequest(`/notes/${noteId}`, {
      method: "DELETE"
    });

    appState.notes = appState.notes.filter(item => item.id !== noteId);

    if (appState.activeNoteId === noteId) {
      closeNoteModal();
    }

    appState.loadError = "";
    clearStatus(elements.notesMessage);
    updateStats();
    renderNotes();
    showToast(data.message || "Note deleted successfully.", "success");
  } catch (error) {
    console.error("[dashboard] Failed to delete note:", error);
    showToast(error.message || "Unable to delete note.", "error");
  } finally {
    if (document.body.contains(button)) {
      button.disabled = false;
    }
  }
}

async function toggleFavorite(noteId, button) {
  const note = findNoteById(noteId);

  if (!note) {
    showToast("The selected note could not be found.", "error");
    return;
  }

  button.disabled = true;

  try {
    const data = await apiRequest(`/notes/${noteId}`, {
      method: "PUT",
      body: JSON.stringify({ isFavorite: !note.isFavorite })
    });

    if (!data.note) {
      throw new Error("The server did not return the updated note.");
    }

    appState.loadError = "";
    upsertNote(data.note);
    updateStats();
    renderNotes();

    if (elements.noteModal.open && appState.activeNoteId === noteId) {
      elements.modalFavoriteInput.checked = Boolean(data.note.isFavorite);
    }

    showToast(
      data.note.isFavorite ? "Note added to favorites." : "Note removed from favorites.",
      "success"
    );
  } catch (error) {
    console.error("[dashboard] Failed to toggle favorite:", error);
    showToast(error.message || "Unable to update favorite state.", "error");
  } finally {
    if (document.body.contains(button)) {
      button.disabled = false;
    }
  }
}

function renderAiPlaceholder() {
  elements.aiResponse.innerHTML = `
    <div class="assistant-empty">
      <svg><use href="#icon-sparkles"></use></svg>
      <p>Your notes are live now. Connect an AI backend route when you are ready to enable real assistant responses.</p>
    </div>
  `;
}

function handleAskAi() {
  const question = elements.aiQuestion.value.trim();

  if (!question) {
    elements.aiResponse.innerHTML = `
      <div class="assistant-response">
        <div class="assistant-response__label">
          <svg><use href="#icon-sparkles"></use></svg>
          <span>AI Connection Needed</span>
        </div>
        <p class="assistant-response__text">Type a question first so it can be sent once your AI API is connected.</p>
      </div>
    `;
    return;
  }

  elements.askAiButton.disabled = true;
  elements.aiResponse.innerHTML = `
    <div class="assistant-skeleton" aria-hidden="true">
      <span></span>
      <span></span>
      <span></span>
    </div>
  `;

  window.setTimeout(() => {
    elements.aiResponse.innerHTML = `
      <div class="assistant-response">
        <div class="assistant-response__label">
          <svg><use href="#icon-sparkles"></use></svg>
          <span>AI Endpoint Pending</span>
        </div>
        <p class="assistant-response__text">The AI panel UI is ready, but it is not connected to a live backend route yet. Your notes are already live and synced; AI just needs its own API integration next.</p>
      </div>
    `;
    elements.askAiButton.disabled = false;
  }, 500);
}

function handleNavigation(item) {
  const sectionId = item.dataset.section;
  const target = document.getElementById(sectionId);

  if (!target) {
    return;
  }

  for (const navItem of elements.navItems) {
    navItem.classList.toggle("is-active", navItem === item);
  }

  closeSidebar();
  target.scrollIntoView({ behavior: "smooth", block: "start" });
}

function toggleSidebar() {
  const willOpen = !elements.sidebar.classList.contains("is-open");
  elements.sidebar.classList.toggle("is-open", willOpen);
  elements.overlay.classList.toggle("is-visible", willOpen);
}

function closeSidebar() {
  elements.sidebar.classList.remove("is-open");
  elements.overlay.classList.remove("is-visible");
}

function handleLogout() {
  localStorage.clear();
  window.location.href = "login.html";
}

function buildApiUrl(path) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${BASE_URL}${normalizedPath}`;
}

async function apiRequest(path, options = {}) {
  const url = buildApiUrl(path);
  const headers = {
    "Accept": "application/json",
    ...(options.headers || {})
  };
  const isFormDataRequest = typeof FormData !== "undefined" && options.body instanceof FormData;

  if (appState.user?.id) {
    headers["X-User-Id"] = appState.user.id;
  }

  if (options.body && !headers["Content-Type"] && !isFormDataRequest) {
    headers["Content-Type"] = "application/json";
  }

  let response;

  try {
    response = await fetch(url, {
      method: options.method || "GET",
      headers,
      body: options.body
    });
  } catch (error) {
    console.error("[dashboard] Network error:", error);
    throw new Error("Unable to reach the StudyMate server.");
  }

  const data = await parseResponseSafely(response);

  if (response.status === 401) {
    localStorage.clear();
    window.location.href = "login.html";
    throw new Error(data.message || "Your session expired. Please log in again.");
  }

  if (!response.ok) {
    throw new Error(data.message || `Request failed with status ${response.status}`);
  }

  if (data.status && data.status !== "success") {
    throw new Error(data.message || "The server returned an unexpected response.");
  }

  return data;
}

async function parseResponseSafely(response) {
  const contentType = response.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    try {
      return await response.json();
    } catch (error) {
      console.error("[dashboard] Failed to parse JSON response:", error);
      return { message: "The server returned invalid JSON." };
    }
  }

  const text = await response.text();
  return { message: text || "The server returned an empty response." };
}

function toggleNotesLoader(isVisible) {
  if (!elements.notesLoader) {
    return;
  }

  elements.notesLoader.hidden = !isVisible;
}

function upsertNote(updatedNote) {
  const existingIndex = appState.notes.findIndex(note => note.id === updatedNote.id);

  if (existingIndex === -1) {
    appState.notes = sortNotes([updatedNote, ...appState.notes]);
    return;
  }

  appState.notes[existingIndex] = updatedNote;
  appState.notes = sortNotes(appState.notes);
}

function findNoteById(noteId) {
  return appState.notes.find(note => note.id === noteId) || null;
}

function findUploadById(uploadId) {
  return appState.uploads.find(upload => upload.id === uploadId) || null;
}

function sortNotes(notes) {
  return [...notes].sort((firstNote, secondNote) => {
    const firstDate = new Date(firstNote.createdAt).getTime();
    const secondDate = new Date(secondNote.createdAt).getTime();
    return secondDate - firstDate;
  });
}

function sortUploads(uploads) {
  return [...uploads].sort((firstUpload, secondUpload) => {
    const firstDate = new Date(firstUpload.createdAt).getTime();
    const secondDate = new Date(secondUpload.createdAt).getTime();
    return secondDate - firstDate;
  });
}

function countRecentActivity(notes) {
  const sevenDaysAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);

  return notes.filter(note => {
    const createdAt = new Date(note.createdAt).getTime();
    return Number.isFinite(createdAt) && createdAt >= sevenDaysAgo;
  }).length;
}

function createExcerpt(text, maxLength) {
  const normalized = String(text || "").replace(/\s+/g, " ").trim();

  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength - 1).trimEnd()}...`;
}

function showStatus(target, message, type, options = {}) {
  if (!target) {
    return;
  }

  const persist = Boolean(options.persist);

  target.textContent = message;
  target.className = `status-banner is-visible ${type === "error" ? "is-error" : "is-success"}`;

  if (target.__statusTimer) {
    window.clearTimeout(target.__statusTimer);
  }

  if (!persist) {
    target.__statusTimer = window.setTimeout(() => {
      clearStatus(target);
    }, 3200);
  }
}

function clearStatus(target) {
  if (!target) {
    return;
  }

  if (target.__statusTimer) {
    window.clearTimeout(target.__statusTimer);
  }

  target.textContent = "";
  target.className = "status-banner";
}

function showToast(message, type = "success") {
  if (!elements.toastStack || !message) {
    return;
  }

  const toast = document.createElement("div");
  toast.className = `toast toast--${type === "error" ? "error" : "success"}`;
  toast.innerHTML = `
    <div class="toast__content">
      <strong class="toast__title">${type === "error" ? "Something went wrong" : "Success"}</strong>
      <p class="toast__message">${escapeHtml(message)}</p>
    </div>
  `;

  elements.toastStack.appendChild(toast);

  window.setTimeout(() => {
    toast.classList.add("is-leaving");
    window.setTimeout(() => {
      toast.remove();
    }, 180);
  }, 3200);
}

function safeJsonParse(value) {
  try {
    return JSON.parse(value);
  } catch (error) {
    return null;
  }
}

function buildDisplayName(email) {
  const localPart = String(email || "Student").split("@")[0];

  return localPart
    .replace(/[._-]+/g, " ")
    .replace(/\b\w/g, match => match.toUpperCase());
}

function formatDate(dateValue) {
  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) {
    return "Recently";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(date);
}

function formatFileSize(sizeInBytes) {
  const size = Number(sizeInBytes);

  if (!Number.isFinite(size) || size <= 0) {
    return "0 KB";
  }

  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function escapeHtml(text) {
  const map = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#039;"
  };

  return String(text).replace(/[&<>"']/g, character => map[character]);
}
