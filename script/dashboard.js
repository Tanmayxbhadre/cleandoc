const isLocalEnvironment =
  window.location.protocol === "file:" ||
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";

const DEFAULT_REMOTE_API_ORIGIN = "https://study-mate-production-9634.up.railway.app";
const API_ORIGIN = getConfiguredApiOrigin();
const BASE_URL = isLocalEnvironment ? "http://localhost:3001/api" : `${API_ORIGIN}/api`;

const STORAGE_KEYS = {
  userProfile: "studyMateUser",
  sessionToken: "studyMateToken",
  currentUser: "currentUser"
};

const appState = {
  user: null,
  token: "",
  notes: [],
  activeNoteId: null,
  activePreviewUrl: "",
  isLoading: true,
  loadError: "",
  searchQuery: "",
  filterMode: "all",
  sortOrder: "latest"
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
  notesSearchInput: document.getElementById("notesSearchInput"),
  notesFilter: document.getElementById("notesFilter"),
  notesSort: document.getElementById("notesSort"),
  createNoteForm: document.getElementById("createNoteForm"),
  noteTitle: document.getElementById("noteTitle"),
  noteContent: document.getElementById("noteContent"),
  noteFavorite: document.getElementById("noteFavorite"),
  createNoteButton: document.getElementById("createNoteButton"),
  uploadForm: document.getElementById("uploadForm"),
  uploadTitle: document.getElementById("uploadTitle"),
  uploadFavorite: document.getElementById("uploadFavorite"),
  uploadDropzone: document.getElementById("uploadDropzone"),
  uploadFileInput: document.getElementById("uploadFileInput"),
  chooseFileButton: document.getElementById("chooseFileButton"),
  uploadFileButton: document.getElementById("uploadFileButton"),
  uploadFileHint: document.getElementById("uploadFileHint"),
  uploadMessage: document.getElementById("uploadMessage"),
  aiQuestion: document.getElementById("aiQuestion"),
  askAiButton: document.getElementById("askAiButton"),
  aiResponse: document.getElementById("aiResponse"),
  noteModal: document.getElementById("noteModal"),
  modalTitle: document.getElementById("modalTitle"),
  modalDate: document.getElementById("modalDate"),
  modalTypeBadge: document.getElementById("modalTypeBadge"),
  modalFileMeta: document.getElementById("modalFileMeta"),
  modalFileName: document.getElementById("modalFileName"),
  modalFileInfo: document.getElementById("modalFileInfo"),
  modalPreviewBody: document.getElementById("modalPreviewBody"),
  modalMessage: document.getElementById("modalMessage"),
  modalFavoriteButton: document.getElementById("modalFavoriteButton"),
  modalOpenFileButton: document.getElementById("modalOpenFileButton"),
  modalDownloadButton: document.getElementById("modalDownloadButton"),
  closeModalButton: document.getElementById("closeModalButton"),
  closeEditorButton: document.getElementById("closeEditorButton"),
  toastStack: document.getElementById("toastStack"),
  statCards: Array.from(document.querySelectorAll("[data-stat-card]"))
};

console.log("[dashboard] Using API base URL:", BASE_URL);

window.addEventListener("DOMContentLoaded", () => {
  initDashboard().catch(error => {
    console.error("[dashboard] Failed to initialize dashboard:", error);
    appState.isLoading = false;
    appState.loadError = "Unable to load notes";
    renderDashboard();
    renderAiPlaceholder();
    showStatus(elements.notesMessage, error.message || "Unable to load notes right now.", "error", {
      persist: true
    });
  });
});

window.addEventListener("beforeunload", () => {
  revokeActivePreviewUrl();
});

async function initDashboard() {
  const user = getActiveUser();
  const token = getSessionToken();

  if (!user || !user.id || !token) {
    handleSessionExpired("Please log in to continue.");
    return;
  }

  appState.user = user;
  appState.token = token;

  bindEvents();
  renderUserProfile();
  renderAiPlaceholder();
  renderLoadingState();
  await fetchNotes({ showLoader: true });
}

function bindEvents() {
  elements.menuToggle?.addEventListener("click", toggleSidebar);
  elements.overlay?.addEventListener("click", closeSidebar);
  elements.logoutButton?.addEventListener("click", handleLogout);
  elements.refreshNotesButton?.addEventListener("click", () => {
    void fetchNotes({
      showLoader: true,
      toastMessage: "Notes refreshed successfully."
    });
  });

  elements.notesSearchInput?.addEventListener("input", event => {
    appState.searchQuery = String(event.target.value || "").trim().toLowerCase();
    renderNotes();
  });

  elements.notesFilter?.addEventListener("change", event => {
    appState.filterMode = String(event.target.value || "all");
    renderNotes();
  });

  elements.notesSort?.addEventListener("change", event => {
    appState.sortOrder = String(event.target.value || "latest");
    renderNotes();
  });

  elements.createNoteForm?.addEventListener("submit", event => {
    void handleCreateNote(event);
  });

  elements.uploadForm?.addEventListener("submit", event => {
    void handleUploadFile(event);
  });

  elements.chooseFileButton?.addEventListener("click", () => {
    elements.uploadFileInput?.click();
  });

  elements.uploadFileInput?.addEventListener("change", () => {
    updateSelectedFileHint(elements.uploadFileInput.files[0] || null);
  });

  elements.uploadDropzone?.addEventListener("click", event => {
    const clickedButton = event.target.closest("button");

    if (!clickedButton) {
      elements.uploadFileInput?.click();
    }
  });

  for (const eventName of ["dragenter", "dragover"]) {
    elements.uploadDropzone?.addEventListener(eventName, event => {
      event.preventDefault();
      elements.uploadDropzone.classList.add("is-dragover");
    });
  }

  for (const eventName of ["dragleave", "dragend", "drop"]) {
    elements.uploadDropzone?.addEventListener(eventName, event => {
      event.preventDefault();
      elements.uploadDropzone.classList.remove("is-dragover");
    });
  }

  elements.uploadDropzone?.addEventListener("drop", event => {
    const files = Array.from(event.dataTransfer?.files || []);
    const firstFile = files[0] || null;

    if (!firstFile || !elements.uploadFileInput) {
      return;
    }

    const transfer = new DataTransfer();
    transfer.items.add(firstFile);
    elements.uploadFileInput.files = transfer.files;
    updateSelectedFileHint(firstFile);
  });

  elements.notesList?.addEventListener("click", event => {
    void handleNotesListClick(event);
  });

  for (const item of elements.navItems) {
    item.addEventListener("click", () => handleNavigation(item));
  }

  elements.askAiButton?.addEventListener("click", handleAskAi);
  elements.aiQuestion?.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      handleAskAi();
    }
  });

  elements.closeModalButton?.addEventListener("click", closeNoteModal);
  elements.closeEditorButton?.addEventListener("click", closeNoteModal);
  elements.modalFavoriteButton?.addEventListener("click", () => {
    if (appState.activeNoteId) {
      void toggleFavorite(appState.activeNoteId, elements.modalFavoriteButton);
    }
  });
  elements.modalOpenFileButton?.addEventListener("click", () => {
    void openPreviewInNewTab();
  });
  elements.modalDownloadButton?.addEventListener("click", () => {
    if (appState.activeNoteId) {
      const note = findNoteById(appState.activeNoteId);

      if (note) {
        void downloadNote(note.id, elements.modalDownloadButton);
      }
    }
  });
  elements.noteModal?.addEventListener("cancel", event => {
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

function getSessionToken() {
  return String(localStorage.getItem(STORAGE_KEYS.sessionToken) || "").trim();
}

function renderUserProfile() {
  const displayName = appState.user?.name || "Student";
  const email = appState.user?.email || "";

  if (elements.userDisplay) {
    elements.userDisplay.textContent = displayName;
  }

  if (elements.userMeta) {
    elements.userMeta.textContent = email || "Workspace owner";
  }

  if (elements.settingsUserName) {
    elements.settingsUserName.textContent = email ? `${displayName} (${email})` : displayName;
  }

  if (elements.settingsStorage) {
    elements.settingsStorage.textContent = "Protected Notes API + MongoDB";
  }

  if (elements.userAvatar) {
    elements.userAvatar.textContent = displayName.charAt(0).toUpperCase();
  }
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
      <div class="skeleton-line" style="width:${74 - index * 4}%; margin-bottom: 16px;"></div>
      <div class="skeleton-line" style="width:42%; margin-bottom: 12px;"></div>
      <div class="skeleton-line" style="width:94%; margin-bottom: 10px;"></div>
      <div class="skeleton-line" style="width:84%; margin-bottom: 18px;"></div>
      <div class="skeleton-line" style="width:100%;"></div>
    </article>
  `).join("");

  if (elements.notesList) {
    elements.notesList.innerHTML = skeletonCards;
  }
}

async function fetchNotes(options = {}) {
  const {
    showLoader = true,
    toastMessage = ""
  } = options;
  const previousNotes = [...appState.notes];

  if (showLoader) {
    renderLoadingState();
  }

  try {
    const data = await apiRequest("/notes");

    if (!Array.isArray(data.notes)) {
      throw new Error("The server returned an invalid notes response.");
    }

    appState.notes = data.notes
      .map(normalizeNote)
      .filter(note => Boolean(note.id));
    appState.isLoading = false;
    appState.loadError = "";
    clearStatus(elements.notesMessage);
    renderDashboard();

    if (toastMessage) {
      showToast(toastMessage, "success");
    }
  } catch (error) {
    console.error("[dashboard] Failed to fetch notes:", error);
    appState.notes = previousNotes;
    appState.isLoading = false;
    appState.loadError = error.message || "Unable to load notes";
    renderDashboard();
    showStatus(elements.notesMessage, appState.loadError, "error", { persist: true });
  }
}

function renderDashboard() {
  toggleNotesLoader(false);
  updateStats();
  renderNotes();

  for (const card of elements.statCards) {
    card.classList.remove("is-loading");
  }
}

function updateStats() {
  const totalNotes = appState.notes.length;
  const uploadCount = appState.notes.filter(note => Boolean(note.fileUrl)).length;
  const favoriteCount = appState.notes.filter(note => Boolean(note.isFavorite)).length;
  const activityCount = countRecentActivity(appState.notes);

  if (elements.totalNotes) {
    elements.totalNotes.textContent = String(totalNotes);
  }

  if (elements.uploadCount) {
    elements.uploadCount.textContent = String(uploadCount);
  }

  if (elements.favoriteCount) {
    elements.favoriteCount.textContent = String(favoriteCount);
  }

  if (elements.activityCount) {
    elements.activityCount.textContent = String(activityCount);
  }

  if (elements.heroNotesCount) {
    elements.heroNotesCount.textContent = String(totalNotes);
  }

  if (elements.heroFavoriteCount) {
    elements.heroFavoriteCount.textContent = String(favoriteCount);
  }

  if (elements.heroActivityCount) {
    elements.heroActivityCount.textContent = String(activityCount);
  }
}

function getVisibleNotes() {
  const query = appState.searchQuery;

  return [...appState.notes]
    .filter(note => {
      if (appState.filterMode === "favorites" && !note.isFavorite) {
        return false;
      }

      if (query && !String(note.title || "").toLowerCase().includes(query)) {
        return false;
      }

      return true;
    })
    .sort((firstNote, secondNote) => {
      const firstDate = new Date(firstNote.createdAt).getTime();
      const secondDate = new Date(secondNote.createdAt).getTime();

      return appState.sortOrder === "oldest"
        ? firstDate - secondDate
        : secondDate - firstDate;
    });
}

function renderNotes() {
  if (!elements.notesList || appState.isLoading) {
    return;
  }

  const visibleNotes = getVisibleNotes();

  if (appState.notes.length === 0) {
    const title = appState.loadError ? "Unable to load notes" : "No notes yet";
    const message = appState.loadError
      ? "We could not fetch your notes from the backend. Try refreshing in a moment."
      : "No notes yet. Upload or create one.";

    elements.notesList.innerHTML = `
      <div class="empty-state">
        <svg><use href="#icon-file"></use></svg>
        <strong>${title}</strong>
        <p>${message}</p>
      </div>
    `;
    return;
  }

  if (visibleNotes.length === 0) {
    elements.notesList.innerHTML = `
      <div class="empty-state">
        <svg><use href="#icon-notes"></use></svg>
        <strong>No matching notes found</strong>
        <p>Try a different search term or switch back to all notes.</p>
      </div>
    `;
    return;
  }

  elements.notesList.innerHTML = visibleNotes.map(note => {
    const hasFile = Boolean(note.fileUrl);
    const typeLabel = getNoteTypeLabel(note);
    const summary = hasFile
      ? escapeHtml(note.fileName || "Uploaded file")
      : escapeHtml(createExcerpt(note.content, 165) || "No preview available yet.");

    return `
      <article class="note-card" data-note-id="${escapeHtml(note.id)}">
        ${note.isFavorite ? `
          <div class="note-card__top">
            <span class="note-card__badge">
              <svg><use href="#icon-heart"></use></svg>
              <span>Favorite</span>
            </span>
          </div>
        ` : ""}

        <div>
          <h4>${escapeHtml(note.title)}</h4>
          <p class="note-card__date">${escapeHtml(formatDate(note.createdAt))}</p>
        </div>

        <p class="note-card__meta">
          <strong>${escapeHtml(typeLabel)}</strong>
          ${hasFile ? `<span>${escapeHtml(formatFileSize(note.fileSize))}</span>` : ""}
        </p>

        ${hasFile
          ? `<p class="note-card__file">${summary}</p>`
          : `<p class="note-card__summary">${summary}</p>`}

        ${hasFile ? `
          <a
            class="note-card__link"
            href="${escapeHtml(note.fileUrl)}"
            target="_blank"
            rel="noopener noreferrer"
          >
            Open uploaded file
          </a>
        ` : ""}

        <div class="note-card__actions">
          <button class="ghost-button" type="button" data-note-action="view" data-note-id="${escapeHtml(note.id)}">
            <svg><use href="#icon-eye"></use></svg>
            <span>View</span>
          </button>
          ${hasFile ? `
            <button class="ghost-button" type="button" data-note-action="download" data-note-id="${escapeHtml(note.id)}">
              <svg><use href="#icon-download"></use></svg>
              <span>Download</span>
            </button>
          ` : ""}
          <button
            class="ghost-button favorite-button ${note.isFavorite ? "is-active" : ""}"
            type="button"
            data-note-action="favorite"
            data-note-id="${escapeHtml(note.id)}"
          >
            <svg><use href="#icon-star"></use></svg>
            <span>${note.isFavorite ? "Favorited" : "Favorite"}</span>
          </button>
          <button class="danger-button" type="button" data-note-action="delete" data-note-id="${escapeHtml(note.id)}">
            <svg><use href="#icon-trash"></use></svg>
            <span>Delete</span>
          </button>
        </div>
      </article>
    `;
  }).join("");
}

async function handleCreateNote(event) {
  event.preventDefault();

  if (!elements.createNoteForm?.reportValidity()) {
    return;
  }

  const title = String(elements.noteTitle?.value || "").trim();
  const content = String(elements.noteContent?.value || "").trim();
  const isFavorite = Boolean(elements.noteFavorite?.checked);

  if (!title || !content) {
    showToast("Please enter both a title and note content.", "error");
    return;
  }

  if (elements.createNoteButton) {
    elements.createNoteButton.disabled = true;
  }

  try {
    const data = await apiRequest("/notes/create", {
      method: "POST",
      body: JSON.stringify({ title, content, isFavorite })
    });

    const savedNote = normalizeNote(data.note);

    if (!savedNote.id) {
      throw new Error("The server did not return the saved note.");
    }

    upsertNote(savedNote);
    showNewestNotes();
    appState.loadError = "";
    clearStatus(elements.notesMessage);
    renderDashboard();
    elements.createNoteForm.reset();
    showToast(data.message || "Note created successfully.", "success");
    document.getElementById("notes")?.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    console.error("[dashboard] Failed to create note:", error);
    showToast(error.message || "Unable to create note.", "error");
  } finally {
    if (elements.createNoteButton) {
      elements.createNoteButton.disabled = false;
    }
  }
}

async function handleUploadFile(event) {
  event.preventDefault();

  const selectedFile = elements.uploadFileInput?.files?.[0] || null;

  if (!selectedFile) {
    showStatus(elements.uploadMessage, "Choose a file before uploading.", "error");
    return;
  }

  const formData = new FormData();
  formData.append("file", selectedFile);
  formData.append("title", String(elements.uploadTitle?.value || "").trim());
  formData.append("isFavorite", String(Boolean(elements.uploadFavorite?.checked)));

  if (elements.uploadFileButton) {
    elements.uploadFileButton.disabled = true;
  }

  if (elements.chooseFileButton) {
    elements.chooseFileButton.disabled = true;
  }

  try {
    const data = await apiRequest("/notes/upload", {
      method: "POST",
      body: formData
    });

    const uploadedNote = normalizeNote(data.note);

    if (!uploadedNote.id) {
      throw new Error("The server did not return the uploaded note.");
    }

    upsertNote(uploadedNote);
    showNewestNotes();
    appState.loadError = "";
    clearStatus(elements.notesMessage);
    clearStatus(elements.uploadMessage);
    renderDashboard();
    elements.uploadForm?.reset();
    updateSelectedFileHint(null);
    showToast(data.message || "File uploaded successfully.", "success");
    document.getElementById("notes")?.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    console.error("[dashboard] Failed to upload file:", error);
    showStatus(elements.uploadMessage, error.message || "Unable to upload file.", "error");
    showToast(error.message || "Unable to upload file.", "error");
  } finally {
    if (elements.uploadFileButton) {
      elements.uploadFileButton.disabled = false;
    }

    if (elements.chooseFileButton) {
      elements.chooseFileButton.disabled = false;
    }
  }
}

async function handleNotesListClick(event) {
  const button = event.target.closest("[data-note-action]");

  if (!button) {
    return;
  }

  const noteId = String(button.dataset.noteId || "");
  const action = String(button.dataset.noteAction || "");

  if (!noteId || !action) {
    return;
  }

  if (action === "view") {
    await openNoteModal(noteId);
    return;
  }

  if (action === "download") {
    await downloadNote(noteId, button);
    return;
  }

  if (action === "favorite") {
    await toggleFavorite(noteId, button);
    return;
  }

  if (action === "delete") {
    await deleteNote(noteId, button);
  }
}

async function openNoteModal(noteId) {
  const note = findNoteById(noteId);

  if (!note || !elements.noteModal) {
    showToast("The selected note could not be found.", "error");
    return;
  }

  appState.activeNoteId = note.id;
  revokeActivePreviewUrl();
  clearStatus(elements.modalMessage);

  if (elements.modalTitle) {
    elements.modalTitle.textContent = note.title;
  }

  if (elements.modalDate) {
    elements.modalDate.textContent = `Created ${formatDate(note.createdAt)}`;
  }

  if (elements.modalTypeBadge) {
    elements.modalTypeBadge.hidden = false;
    elements.modalTypeBadge.textContent = getNoteTypeLabel(note);
  }

  setModalFavoriteState(note.isFavorite);

  if (!elements.noteModal.open) {
    elements.noteModal.showModal();
  }

  if (!note.fileUrl) {
    if (elements.modalFileMeta) {
      elements.modalFileMeta.hidden = true;
    }

    if (elements.modalOpenFileButton) {
      elements.modalOpenFileButton.hidden = true;
    }

    if (elements.modalDownloadButton) {
      elements.modalDownloadButton.hidden = true;
    }

    renderTextPreview(note);
    return;
  }

  if (elements.modalFileMeta) {
    elements.modalFileMeta.hidden = false;
  }

  if (elements.modalFileName) {
    elements.modalFileName.textContent = note.fileName || "Uploaded file";
  }

  if (elements.modalFileInfo) {
    elements.modalFileInfo.textContent = `${getNoteTypeLabel(note)} • ${formatFileSize(note.fileSize)}`;
  }

  if (elements.modalOpenFileButton) {
    elements.modalOpenFileButton.hidden = false;
  }

  if (elements.modalDownloadButton) {
    elements.modalDownloadButton.hidden = false;
  }

  renderPreviewLoadingState();

  try {
    const fileBlob = await fetchNoteBlob(note.id, "view");

    if (appState.activeNoteId !== note.id) {
      return;
    }

    const objectUrl = window.URL.createObjectURL(fileBlob);
    appState.activePreviewUrl = objectUrl;

    if (note.fileType === "image") {
      renderImagePreview(objectUrl, note);
      return;
    }

    if (note.fileType === "pdf") {
      renderPdfPreview(objectUrl, note);
      return;
    }

    renderDocumentPlaceholder(note);
  } catch (error) {
    console.error("[dashboard] Failed to load preview:", error);
    showStatus(elements.modalMessage, error.message || "Unable to load this file preview.", "error");
    renderDocumentPlaceholder(note, "Preview is not available right now. You can still open or download the file.");
  }
}

function renderTextPreview(note) {
  if (!elements.modalPreviewBody) {
    return;
  }

  elements.modalPreviewBody.innerHTML = "";

  const content = document.createElement("p");
  content.className = "note-modal__text";
  content.textContent = note.content || "This note does not have any text content yet.";
  elements.modalPreviewBody.appendChild(content);
}

function renderPreviewLoadingState() {
  if (!elements.modalPreviewBody) {
    return;
  }

  elements.modalPreviewBody.innerHTML = `
    <div class="assistant-skeleton" aria-hidden="true">
      <span></span>
      <span></span>
      <span></span>
    </div>
  `;
}

function renderPdfPreview(objectUrl, note) {
  if (!elements.modalPreviewBody) {
    return;
  }

  elements.modalPreviewBody.innerHTML = "";

  const frame = document.createElement("iframe");
  frame.className = "note-modal__iframe";
  frame.src = objectUrl;
  frame.title = `Preview of ${note.title}`;

  elements.modalPreviewBody.appendChild(frame);
}

function renderImagePreview(objectUrl, note) {
  if (!elements.modalPreviewBody) {
    return;
  }

  elements.modalPreviewBody.innerHTML = "";

  const image = document.createElement("img");
  image.className = "note-modal__image";
  image.src = objectUrl;
  image.alt = note.title;

  elements.modalPreviewBody.appendChild(image);
}

function renderDocumentPlaceholder(note, message = "This document type opens best in a separate tab or as a download.") {
  if (!elements.modalPreviewBody) {
    return;
  }

  elements.modalPreviewBody.innerHTML = `
    <div class="note-modal__placeholder">
      <svg><use href="#icon-file"></use></svg>
      <strong>${escapeHtml(note.fileName || note.title)}</strong>
      <p>${escapeHtml(message)}</p>
    </div>
  `;
}

function closeNoteModal() {
  appState.activeNoteId = null;
  revokeActivePreviewUrl();
  clearStatus(elements.modalMessage);

  if (elements.noteModal?.open) {
    elements.noteModal.close();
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

  if (button) {
    button.disabled = true;
  }

  try {
    const data = await apiRequest(`/notes/${noteId}`, {
      method: "DELETE"
    });

    appState.notes = appState.notes.filter(item => item.id !== noteId);
    appState.loadError = "";
    clearStatus(elements.notesMessage);

    if (appState.activeNoteId === noteId) {
      closeNoteModal();
    }

    renderDashboard();
    showToast(data.message || "Note deleted successfully.", "success");
  } catch (error) {
    console.error("[dashboard] Failed to delete note:", error);
    showToast(error.message || "Unable to delete note.", "error");
  } finally {
    if (button && document.body.contains(button)) {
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

  if (button) {
    button.disabled = true;
  }

  try {
    const data = await apiRequest(`/notes/favorite/${noteId}`, {
      method: "PUT"
    });

    if (!data.note) {
      throw new Error("The server did not return the updated note.");
    }

    upsertNote(data.note);
    appState.loadError = "";
    clearStatus(elements.notesMessage);
    renderDashboard();

    if (appState.activeNoteId === noteId) {
      setModalFavoriteState(data.note.isFavorite);
    }

    showToast(
      data.note.isFavorite ? "Note added to favorites." : "Note removed from favorites.",
      "success"
    );
  } catch (error) {
    console.error("[dashboard] Failed to toggle favorite:", error);
    showToast(error.message || "Unable to update favorite state.", "error");
  } finally {
    if (button && document.body.contains(button)) {
      button.disabled = false;
    }
  }
}

async function downloadNote(noteId, button) {
  const note = findNoteById(noteId);

  if (!note || !note.fileUrl) {
    showToast("This note does not have a downloadable file.", "error");
    return;
  }

  if (button) {
    button.disabled = true;
  }

  try {
    const fileBlob = await fetchNoteBlob(noteId, "download");
    const objectUrl = window.URL.createObjectURL(fileBlob);
    const link = document.createElement("a");

    link.href = objectUrl;
    link.download = note.fileName || `${note.title}.file`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(objectUrl);
  } catch (error) {
    console.error("[dashboard] Failed to download note:", error);
    showToast(error.message || "Unable to download the selected file.", "error");
  } finally {
    if (button && document.body.contains(button)) {
      button.disabled = false;
    }
  }
}

async function openPreviewInNewTab() {
  const note = appState.activeNoteId ? findNoteById(appState.activeNoteId) : null;

  if (!note) {
    return;
  }

  if (note.fileUrl) {
    window.open(note.fileUrl, "_blank", "noopener,noreferrer");
    return;
  }

  if (!appState.activePreviewUrl) {
    try {
      const fileBlob = await fetchNoteBlob(note.id, "view");
      appState.activePreviewUrl = window.URL.createObjectURL(fileBlob);
    } catch (error) {
      showStatus(elements.modalMessage, error.message || "Unable to open this file.", "error");
      return;
    }
  }

  window.open(appState.activePreviewUrl, "_blank", "noopener,noreferrer");
}

function setModalFavoriteState(isFavorite) {
  if (!elements.modalFavoriteButton) {
    return;
  }

  elements.modalFavoriteButton.classList.toggle("is-active", Boolean(isFavorite));
  elements.modalFavoriteButton.querySelector("span").textContent = isFavorite
    ? "Favorited"
    : "Favorite";
}

async function fetchNoteBlob(noteId, mode) {
  const endpoint = mode === "download"
    ? `/notes/${noteId}/download`
    : `/notes/${noteId}/view`;
  const response = await fetch(buildApiUrl(endpoint), {
    method: "GET",
    headers: {
      "Accept": "application/octet-stream",
      "Authorization": `Bearer ${appState.token}`
    }
  });

  if (response.status === 401) {
    const data = await parseResponseSafely(response);
    const errorMessage = getResponseErrorMessage(
      response,
      data,
      "Your session expired. Please log in again."
    );
    handleSessionExpired(errorMessage || "Your session expired. Please log in again.");
    throw new Error(errorMessage || "Your session expired. Please log in again.");
  }

  if (!response.ok) {
    const errorData = await parseResponseSafely(response);
    throw new Error(
      getResponseErrorMessage(
        response,
        errorData,
        "Unable to load the selected file."
      )
    );
  }

  return response.blob();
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

function renderAiPlaceholder() {
  if (!elements.aiResponse) {
    return;
  }

  elements.aiResponse.innerHTML = `
    <div class="assistant-empty">
      <svg><use href="#icon-sparkles"></use></svg>
      <p>AI answers will appear here once the assistant endpoint is connected.</p>
    </div>
  `;
}

function handleAskAi() {
  const question = String(elements.aiQuestion?.value || "").trim();

  if (!elements.aiResponse || !elements.askAiButton) {
    return;
  }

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
        <p class="assistant-response__text">The AI panel UI is ready, but it is not connected to a live backend route yet. Your notes and uploads are already live and synced.</p>
      </div>
    `;
    elements.askAiButton.disabled = false;
  }, 500);
}

function handleNavigation(item) {
  const sectionId = item.dataset.section;
  const target = sectionId ? document.getElementById(sectionId) : null;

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
  const willOpen = !elements.sidebar?.classList.contains("is-open");
  elements.sidebar?.classList.toggle("is-open", willOpen);
  elements.overlay?.classList.toggle("is-visible", willOpen);
}

function closeSidebar() {
  elements.sidebar?.classList.remove("is-open");
  elements.overlay?.classList.remove("is-visible");
}

function handleLogout() {
  clearStoredSession();
  window.location.href = "login.html";
}

function clearStoredSession() {
  localStorage.removeItem(STORAGE_KEYS.userProfile);
  localStorage.removeItem(STORAGE_KEYS.sessionToken);
  localStorage.removeItem(STORAGE_KEYS.currentUser);
}

function handleSessionExpired(message) {
  clearStoredSession();

  if (message) {
    sessionStorage.setItem("studyMateAuthMessage", message);
  }

  window.location.href = "login.html";
}

function buildApiUrl(path) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${BASE_URL}${normalizedPath}`;
}

async function apiRequest(path, options = {}) {
  const headers = {
    "Accept": "application/json",
    ...(options.headers || {})
  };
  const isFormDataRequest = typeof FormData !== "undefined" && options.body instanceof FormData;

  if (appState.token) {
    headers.Authorization = `Bearer ${appState.token}`;
  }

  if (options.body && !headers["Content-Type"] && !isFormDataRequest) {
    headers["Content-Type"] = "application/json";
  }

  let response;

  try {
    response = await fetch(buildApiUrl(path), {
      method: options.method || "GET",
      headers,
      body: options.body
    });
  } catch (error) {
    console.error("[dashboard] Network error:", error);
    throw new Error("Unable to reach the StudyMate server.");
  }

  const data = await parseResponseSafely(response);
  const errorMessage = getResponseErrorMessage(
    response,
    data,
    "Unable to reach the StudyMate API."
  );

  if (response.status === 401) {
    handleSessionExpired(errorMessage || "Your session expired. Please log in again.");
    throw new Error(errorMessage || "Your session expired. Please log in again.");
  }

  if (!response.ok) {
    throw new Error(errorMessage || `Request failed with status ${response.status}`);
  }

  if (data.status && data.status !== "success") {
    throw new Error(errorMessage || "The server returned an unexpected response.");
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

function getResponseErrorMessage(response, data, fallbackMessage) {
  const rawMessage = String(data?.message || "").trim();
  const contentType = response.headers.get("content-type") || "";

  if (looksLikeHtml(rawMessage) || contentType.includes("text/html")) {
    if (response.status === 404) {
      return "The deployed frontend could not find the StudyMate API route. Redeploy Netlify or point the frontend to Railway.";
    }

    return "The server returned an HTML error page instead of the expected API response.";
  }

  return rawMessage || fallbackMessage;
}

function looksLikeHtml(value) {
  const text = String(value || "");
  return /<!doctype html/i.test(text) || /<html[\s>]/i.test(text);
}

function toggleNotesLoader(isVisible) {
  if (!elements.notesLoader) {
    return;
  }

  elements.notesLoader.hidden = !isVisible;
}

function upsertNote(updatedNote) {
  const normalizedNote = normalizeNote(updatedNote);

  if (!normalizedNote.id) {
    return;
  }

  const existingIndex = appState.notes.findIndex(note => note.id === normalizedNote.id);

  if (existingIndex === -1) {
    appState.notes = [normalizedNote, ...appState.notes];
    return;
  }

  appState.notes[existingIndex] = normalizedNote;
}

function findNoteById(noteId) {
  return appState.notes.find(note => note.id === noteId) || null;
}

function revokeActivePreviewUrl() {
  if (!appState.activePreviewUrl) {
    return;
  }

  window.URL.revokeObjectURL(appState.activePreviewUrl);
  appState.activePreviewUrl = "";
}

function getNoteTypeLabel(note) {
  if (note.fileType === "pdf") {
    return "PDF file";
  }

  if (note.fileType === "doc") {
    return "Document file";
  }

  if (note.fileType === "image") {
    return "Image file";
  }

  return "Text note";
}

function countRecentActivity(notes) {
  const sevenDaysAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);

  return notes.filter(note => {
    const createdAt = new Date(note.createdAt).getTime();
    return Number.isFinite(createdAt) && createdAt >= sevenDaysAgo;
  }).length;
}

function showNewestNotes() {
  appState.searchQuery = "";
  appState.filterMode = "all";
  appState.sortOrder = "latest";

  if (elements.notesSearchInput) {
    elements.notesSearchInput.value = "";
  }

  if (elements.notesFilter) {
    elements.notesFilter.value = "all";
  }

  if (elements.notesSort) {
    elements.notesSort.value = "latest";
  }
}

function normalizeNote(note) {
  const normalizedNote = note && typeof note === "object" ? note : {};
  const id = String(normalizedNote.id || normalizedNote._id || "").trim();
  const file = normalizeFilePath(normalizedNote.file || normalizedNote.storagePath);
  const fileName = String(
    normalizedNote.fileName ||
    (file ? file.split("/").pop() : "") ||
    ""
  ).trim();

  return {
    id,
    _id: id,
    userId: normalizedNote.userId ? String(normalizedNote.userId) : "",
    title: String(normalizedNote.title || fileName || "Untitled note").trim(),
    content: String(normalizedNote.content || ""),
    file,
    fileUrl: normalizeFileUrl(normalizedNote.fileUrl, file),
    fileName,
    fileType: normalizeFileType(normalizedNote.fileType, fileName),
    fileSize: Number(normalizedNote.fileSize || 0),
    isFavorite: Boolean(normalizedNote.isFavorite),
    createdAt: normalizedNote.createdAt || normalizedNote.updatedAt || new Date().toISOString()
  };
}

function normalizeFilePath(filePath) {
  return String(filePath || "").trim().replace(/\\/g, "/").replace(/^\/+/, "");
}

function normalizeFileUrl(fileUrl, filePath) {
  if (filePath) {
    try {
      return new URL(`/${filePath}`, getApiOrigin()).toString();
    } catch (error) {
      return `/${filePath}`;
    }
  }

  const normalizedFileUrl = String(fileUrl || "").trim();

  if (/^https?:\/\//i.test(normalizedFileUrl)) {
    return normalizedFileUrl;
  }

  if (normalizedFileUrl.startsWith("/")) {
    try {
      return new URL(normalizedFileUrl, getApiOrigin()).toString();
    } catch (error) {
      return normalizedFileUrl;
    }
  }

  return "";
}

function getApiOrigin() {
  if (/^https?:\/\//i.test(BASE_URL)) {
    return BASE_URL.replace(/\/api\/?$/, "");
  }

  return window.location.origin;
}

function getConfiguredApiOrigin() {
  const configuredOrigin = normalizeApiOrigin(
    window.STUDYMATE_API_ORIGIN ||
    document.querySelector('meta[name="studymate-api-origin"]')?.content ||
    localStorage.getItem("studyMateApiOrigin")
  );

  return configuredOrigin || DEFAULT_REMOTE_API_ORIGIN;
}

function normalizeApiOrigin(originValue) {
  const rawOrigin = String(originValue || "").trim();

  if (!rawOrigin) {
    return "";
  }

  const normalizedOrigin = /^https?:\/\//i.test(rawOrigin)
    ? rawOrigin
    : `https://${rawOrigin}`;

  try {
    return new URL(normalizedOrigin).origin;
  } catch (error) {
    return "";
  }
}

function normalizeFileType(fileType, fileName) {
  const normalizedFileType = String(fileType || "").trim().toLowerCase();

  if (normalizedFileType === "pdf" || normalizedFileType === "doc" || normalizedFileType === "image") {
    return normalizedFileType;
  }

  const extension = String(fileName || "").toLowerCase().split(".").pop();

  if (extension === "pdf") {
    return "pdf";
  }

  if (extension === "doc" || extension === "docx") {
    return "doc";
  }

  if (["jpg", "jpeg", "png", "gif", "webp"].includes(extension)) {
    return "image";
  }

  return "";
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
