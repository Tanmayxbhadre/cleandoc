(function () {
  const dropzone = document.getElementById("dropzone");
  const fileInput = document.getElementById("file-input");
  const uploadState = document.getElementById("upload-state");
  const subjectList = document.getElementById("subject-list");
  const emptyState = document.getElementById("empty-state");
  const refreshButton = document.getElementById("refresh-button");
  const toast = document.getElementById("toast");
  const totalFilesEl = document.getElementById("total-files");
  const sortedFilesEl = document.getElementById("sorted-files");
  const unsortedFilesEl = document.getElementById("unsorted-files");

  let files = [];
  let toastTimer = null;

  function formatBytes(bytes) {
    const value = Number(bytes || 0);

    if (value < 1024) return `${value} B`;
    if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;

    return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  }

  function formatDate(value) {
    try {
      return new Intl.DateTimeFormat("en", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit"
      }).format(new Date(value));
    } catch (error) {
      return "Just now";
    }
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function showToast(message, type) {
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.className = `toast show ${type || ""}`.trim();
    toastTimer = setTimeout(() => {
      toast.className = "toast";
    }, 2600);
  }

  function setUploadState(message, type) {
    uploadState.textContent = message || "";
    uploadState.className = `upload-state ${type || ""}`.trim();
  }

  function groupFilesBySubject(fileList) {
    return fileList.reduce((groups, file) => {
      const key = file.subjectKey || "unsorted";

      if (!groups[key]) {
        groups[key] = {
          key,
          name: file.subjectName || "Unsorted",
          code: file.subjectCode || "",
          files: []
        };
      }

      groups[key].files.push(file);
      return groups;
    }, {});
  }

  function practicalLabel(file) {
    return file.practicalNumber ? `Practical ${file.practicalNumber}` : "General";
  }

  function renderStats() {
    const total = files.length;
    const unsorted = files.filter(file => file.subjectKey === "unsorted").length;
    const sorted = total - unsorted;

    totalFilesEl.textContent = total;
    sortedFilesEl.textContent = sorted;
    unsortedFilesEl.textContent = unsorted;
  }

  function renderFiles() {
    renderStats();

    if (!files.length) {
      emptyState.classList.remove("hidden");
      subjectList.innerHTML = "";
      return;
    }

    emptyState.classList.add("hidden");
    const groups = Object.values(groupFilesBySubject(files)).sort((a, b) => {
      if (a.key === "unsorted") return 1;
      if (b.key === "unsorted") return -1;
      return a.name.localeCompare(b.name);
    });

    subjectList.innerHTML = groups.map(group => {
      const practicalGroups = group.files.reduce((acc, file) => {
        const label = practicalLabel(file);

        if (!acc[label]) acc[label] = [];
        acc[label].push(file);
        return acc;
      }, {});

      const practicalSections = Object.entries(practicalGroups)
        .sort(([a], [b]) => {
          if (a === "General") return 1;
          if (b === "General") return -1;
          return Number(a.replace(/\D/g, "")) - Number(b.replace(/\D/g, ""));
        })
        .map(([label, sectionFiles]) => `
          <div class="practical-section">
            <div class="practical-heading">
              <span>${escapeHtml(label)}</span>
              <small>${sectionFiles.length} file${sectionFiles.length === 1 ? "" : "s"}</small>
            </div>
            <div class="file-list">
              ${sectionFiles.map(renderFileRow).join("")}
            </div>
          </div>
        `)
        .join("");

      return `
        <article class="subject-card">
          <div class="subject-heading">
            <div>
              <h3>${escapeHtml(group.name)}</h3>
              <p>${group.code ? escapeHtml(group.code) : "Could not detect the subject from file name"}</p>
            </div>
            <span>${group.files.length}</span>
          </div>
          ${practicalSections}
        </article>
      `;
    }).join("");
  }

  function renderFileRow(file) {
    const routedText = file.subjectKey === "unsorted"
      ? "Needs clearer filename"
      : `${Math.round(Number(file.confidence || 0) * 100)}% matched`;

    return `
      <div class="file-row">
        <div class="file-icon" aria-hidden="true">${escapeHtml(file.fileType || "file").slice(0, 3).toUpperCase()}</div>
        <div class="file-info">
          <strong title="${escapeHtml(file.originalName)}">${escapeHtml(file.originalName)}</strong>
          <span>${escapeHtml(file.fileType)} · ${formatBytes(file.fileSize)} · ${formatDate(file.uploadedAt)} · ${routedText}</span>
        </div>
        <a class="download-button" href="${escapeHtml(file.downloadUrl)}">Download</a>
      </div>
    `;
  }

  async function loadFiles() {
    refreshButton.disabled = true;

    try {
      const response = await fetch("/api/dropbox/files");
      const data = await response.json();

      if (!response.ok || data.status !== "success") {
        throw new Error(data.message || "Could not load files");
      }

      files = Array.isArray(data.files) ? data.files : [];
      renderFiles();
    } catch (error) {
      showToast(error.message || "Could not load files", "error");
    } finally {
      refreshButton.disabled = false;
    }
  }

  async function uploadFiles(selectedFiles) {
    const uploadFiles = Array.from(selectedFiles || []);

    if (!uploadFiles.length) return;

    const formData = new FormData();
    uploadFiles.forEach(file => formData.append("files", file));

    dropzone.classList.add("is-uploading");
    setUploadState(`Uploading ${uploadFiles.length} file${uploadFiles.length === 1 ? "" : "s"}...`, "busy");

    try {
      const response = await fetch("/api/dropbox/upload", {
        method: "POST",
        body: formData
      });
      const data = await response.json();

      if (!response.ok || data.status !== "success") {
        throw new Error(data.message || "Upload failed");
      }

      const uploaded = Array.isArray(data.files) ? data.files : [];
      const unsorted = uploaded.filter(file => file.subjectKey === "unsorted").length;

      setUploadState(data.message || "Upload complete", "success");
      showToast(
        unsorted ? `${uploaded.length} uploaded, ${unsorted} need clearer names` : `${uploaded.length} uploaded and sorted`,
        unsorted ? "warning" : "success"
      );
      fileInput.value = "";
      await loadFiles();
    } catch (error) {
      setUploadState(error.message || "Upload failed", "error");
      showToast(error.message || "Upload failed", "error");
    } finally {
      dropzone.classList.remove("is-uploading");
    }
  }

  function openFilePicker() {
    fileInput.click();
  }

  dropzone.addEventListener("click", openFilePicker);
  dropzone.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openFilePicker();
    }
  });

  fileInput.addEventListener("change", event => uploadFiles(event.target.files));

  ["dragenter", "dragover"].forEach(eventName => {
    dropzone.addEventListener(eventName, event => {
      event.preventDefault();
      dropzone.classList.add("is-dragover");
    });
  });

  ["dragleave", "drop"].forEach(eventName => {
    dropzone.addEventListener(eventName, event => {
      event.preventDefault();
      dropzone.classList.remove("is-dragover");
    });
  });

  dropzone.addEventListener("drop", event => {
    uploadFiles(event.dataTransfer.files);
  });

  refreshButton.addEventListener("click", loadFiles);

  loadFiles();
})();
