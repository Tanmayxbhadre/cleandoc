(function () {
  // State management
  let subjects = [];
  let practicals = [];
  let currentSubjectId = null;
  let currentPracticalId = null;
  let currentFilter = "All";
  let userToken = localStorage.getItem("studyMateToken") || "demo-token";

  // Initial Mock Seed Data
  const initialSubjects = [
    { id: "sub-1", name: "Data Structures", code: "CS201", totalPracticals: 10, colorCode: "#3b82f6" },
    { id: "sub-2", name: "Operating Systems", code: "CS202", totalPracticals: 8, colorCode: "#10b981" },
    { id: "sub-3", name: "Python Programming", code: "CS203", totalPracticals: 12, colorCode: "#f59e0b" },
    { id: "sub-4", name: "Software Engineering", code: "CS204", totalPracticals: 8, colorCode: "#8b5cf6" },
    { id: "sub-5", name: "Environmental Studies", code: "EVS101", totalPracticals: 5, colorCode: "#ec4899" }
  ];

  const initialPracticals = [
    {
      id: "prac-1",
      subjectId: "sub-1",
      number: 1,
      title: "Array Operations & Dynamic Allocation",
      aim: "To implement basic array operations (insertion, deletion, traversal) with dynamic memory allocation in C++.",
      theory: "An array is a linear data structure containing contiguous memory locations. Dynamic allocation using 'new' operator allows runtime size adjustment on the heap.",
      algorithm: "1. Prompt user for array size N.\n2. Allocate dynamic array using 'int* arr = new int[N]'.\n3. Implement insertion at index and deletion.\n4. Display elements and free memory using 'delete[] arr'.",
      code: "#include <iostream>\nusing namespace std;\n\nint main() {\n    int n = 5;\n    int* arr = new int[n]{10, 20, 30, 40, 50};\n    cout << \"Array elements: \";\n    for(int i=0; i<n; i++) cout << arr[i] << \" \";\n    delete[] arr;\n    return 0;\n}",
      codeLanguage: "cpp",
      conclusion: "Array operations successfully executed with proper memory cleanup.",
      status: "Submitted",
      performed: true,
      checked: true,
      signed: true,
      submitted: true,
      vivaNotes: [
        { question: "What is contiguous memory allocation?", answer: "Memory locations are assigned side-by-side without gaps.", important: true }
      ],
      outputImages: [],
      versions: [{ versionNumber: 1, createdAt: new Date() }]
    },
    {
      id: "prac-2",
      subjectId: "sub-1",
      number: 2,
      title: "Singly Linked List Implementation",
      aim: "To implement Singly Linked List supporting insertHead, insertTail, and deleteNode operations.",
      theory: "Linked List consists of nodes containing data and a pointer to the next node, offering dynamic sizing without memory reallocation cost.",
      algorithm: "1. Define Node structure {int data; Node* next}.\n2. Create Head pointer initialized to NULL.\n3. Traverse using temp pointer until temp->next is NULL.",
      code: "#include <iostream>\nusing namespace std;\n\nstruct Node {\n    int data;\n    Node* next;\n};\n\nvoid insertHead(Node*& head, int val) {\n    Node* temp = new Node{val, head};\n    head = temp;\n}\n\nint main() {\n    Node* head = NULL;\n    insertHead(head, 100);\n    insertHead(head, 200);\n    cout << \"Head Node Data: \" << head->data << endl;\n    return 0;\n}",
      codeLanguage: "cpp",
      conclusion: "Singly Linked List verified successfully with zero memory leaks.",
      status: "Checked",
      performed: true,
      checked: true,
      signed: true,
      submitted: false,
      vivaNotes: [
        { question: "What is time complexity of insertion at head in Linked List?", answer: "O(1) constant time.", important: true }
      ],
      outputImages: [],
      versions: [{ versionNumber: 1, createdAt: new Date() }]
    },
    {
      id: "prac-3",
      subjectId: "sub-1",
      number: 3,
      title: "Stack Implementation using Array",
      aim: "To design and test LIFO Stack operations (Push, Pop, Peek, isEmpty, isFull).",
      theory: "Stack follows Last-In-First-Out (LIFO) principle. Top variable tracks index of the most recently inserted element.",
      algorithm: "1. Initialize top = -1.\n2. Push: Check if top == MAX-1. If not, top++ and arr[top] = val.\n3. Pop: Check if top == -1. If not, return arr[top--].",
      code: "#include <iostream>\n#define MAX 100\nusing namespace std;\n\nclass Stack {\n    int top;\n    int arr[MAX];\npublic:\n    Stack() { top = -1; }\n    void push(int x) { if(top<MAX-1) arr[++top] = x; }\n    int pop() { return (top>=0) ? arr[top--] : -1; }\n};",
      codeLanguage: "cpp",
      conclusion: "Stack LIFO operations verified.",
      status: "Draft",
      performed: true,
      checked: false,
      signed: false,
      submitted: false,
      vivaNotes: [],
      outputImages: [],
      versions: []
    },
    {
      id: "prac-4",
      subjectId: "sub-2",
      number: 1,
      title: "FCFS & SJF CPU Scheduling Algorithms",
      aim: "To simulate First Come First Serve (FCFS) and Shortest Job First (SJF) scheduling and calculate average waiting time.",
      theory: "CPU scheduling determines process order. FCFS is non-preemptive, while SJF selects process with minimal burst time.",
      algorithm: "1. Input Arrival Time and Burst Time for N processes.\n2. Sort processes by Burst Time for SJF.\n3. Calculate Completion Time, Turnaround Time = CT - AT, Waiting Time = TAT - BT.",
      code: "#include <iostream>\nusing namespace std;\nint main() {\n    int bt[] = {6, 8, 7, 3};\n    int n = 4;\n    int wt[4]; wt[0] = 0;\n    for(int i=1; i<n; i++) wt[i] = wt[i-1] + bt[i-1];\n    cout << \"FCFS Average WT calculated.\" << endl;\n    return 0;\n}",
      codeLanguage: "cpp",
      conclusion: "SJF proved lower average waiting time than FCFS.",
      status: "Performed",
      performed: true,
      checked: false,
      signed: false,
      submitted: false,
      vivaNotes: [],
      outputImages: [],
      versions: []
    }
  ];

  // DOM Elements
  const viewDashboard = document.getElementById("view-dashboard");
  const viewSubject = document.getElementById("view-subject");
  const viewEditor = document.getElementById("view-editor");

  const sidebarSubjectList = document.getElementById("sidebar-subject-list");
  const dashboardSubjectGrid = document.getElementById("dashboard-subject-grid");
  const practicalsListContainer = document.getElementById("practicals-list-container");

  // Load Initial Local Storage or state
  function loadLocalState() {
    const savedSubs = localStorage.getItem("pm_subjects");
    const savedPracs = localStorage.getItem("pm_practicals");
    subjects = savedSubs ? JSON.parse(savedSubs) : initialSubjects;
    practicals = savedPracs ? JSON.parse(savedPracs) : initialPracticals;
  }

  function saveLocalState() {
    localStorage.setItem("pm_subjects", JSON.stringify(subjects));
    localStorage.setItem("pm_practicals", JSON.stringify(practicals));
  }

  // Fetch API with Fallback
  async function apiFetch(endpoint, options = {}) {
    try {
      const res = await fetch(endpoint, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${userToken}`,
          ...options.headers
        }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      console.warn("API fallback to local state for endpoint:", endpoint);
      return null;
    }
  }

  // Navigation Logic
  function showView(viewName) {
    viewDashboard.classList.add("hidden");
    viewSubject.classList.add("hidden");
    viewEditor.classList.add("hidden");

    document.querySelectorAll(".sidebar-item").forEach(item => item.classList.remove("active"));

    if (viewName === "dashboard") {
      viewDashboard.classList.remove("hidden");
      document.getElementById("nav-dashboard").classList.add("active");
      renderDashboard();
    } else if (viewName === "subject") {
      viewSubject.classList.remove("hidden");
      renderSubjectPage();
    } else if (viewName === "editor") {
      viewEditor.classList.remove("hidden");
      renderEditor();
    }
  }

  // Calculate Progress Stats
  function getSubjectProgress(subjectId) {
    const subPracs = practicals.filter(p => p.subjectId === subjectId);
    const subObj = subjects.find(s => s.id === subjectId || s._id === subjectId);
    const total = subObj ? (subObj.totalPracticals || 10) : 10;
    const completed = subPracs.filter(p => p.submitted || p.signed || p.checked).length;
    return {
      total,
      completed,
      percentage: Math.min(100, Math.round((completed / total) * 100))
    };
  }

  // Render Dashboard
  function renderDashboard() {
    // Render overall stats
    let totalAssigned = 0;
    let totalCompleted = 0;

    subjects.forEach(s => {
      const p = getSubjectProgress(s.id || s._id);
      totalAssigned += p.total;
      totalCompleted += p.completed;
    });

    const overallPct = totalAssigned > 0 ? Math.round((totalCompleted / totalAssigned) * 100) : 0;
    document.getElementById("overall-progress-percentage").innerText = `${overallPct}%`;
    document.getElementById("overall-submitted-count").innerText = `${totalCompleted} / ${totalAssigned} Practicals Completed`;

    // Render Subject Cards
    dashboardSubjectGrid.innerHTML = "";
    subjects.forEach(s => {
      const prog = getSubjectProgress(s.id || s._id);
      const card = document.createElement("div");
      card.className = "subject-card";
      card.onclick = () => openSubject(s.id || s._id);

      card.innerHTML = `
        <div class="subject-top">
          <span class="subject-code">${s.code}</span>
          <span style="font-size:0.85rem; font-weight:700; color:#38bdf8;">${prog.percentage}%</span>
        </div>
        <div class="subject-name">${s.name}</div>
        <div style="font-size:0.8rem; color:var(--text-muted); margin-bottom:0.5rem;">
          ${prog.completed} of ${prog.total} Completed
        </div>
        <div class="progress-bar-bg">
          <div class="progress-bar-fill" style="width: ${prog.percentage}%;"></div>
        </div>
      `;
      dashboardSubjectGrid.appendChild(card);
    });

    // Render Sidebar Subjects
    renderSidebarSubjects();
  }

  function renderSidebarSubjects() {
    sidebarSubjectList.innerHTML = "";
    subjects.forEach(s => {
      const item = document.createElement("a");
      item.className = `sidebar-item ${currentSubjectId === (s.id || s._id) ? "active" : ""}`;
      item.innerText = `${s.code} - ${s.name}`;
      item.onclick = (e) => {
        e.preventDefault();
        openSubject(s.id || s._id);
      };
      sidebarSubjectList.appendChild(item);
    });
  }

  // Open Subject Page
  function openSubject(subjectId) {
    currentSubjectId = subjectId;
    showView("subject");
  }

  // Render Subject Page
  function renderSubjectPage() {
    const sub = subjects.find(s => (s.id || s._id) === currentSubjectId) || subjects[0];
    if (!sub) return;

    document.getElementById("subject-detail-code").innerText = sub.code;
    document.getElementById("subject-detail-name").innerText = sub.name;
    const prog = getSubjectProgress(sub.id || sub._id);
    document.getElementById("subject-detail-meta").innerText = `${prog.completed} of ${prog.total} Practicals Completed (${prog.percentage}%)`;

    // Filter practicals
    const subPracs = practicals.filter(p => p.subjectId === (sub.id || sub._id));
    const searchVal = (document.getElementById("search-practicals-input").value || "").toLowerCase();

    const filtered = subPracs.filter(p => {
      if (currentFilter !== "All" && p.status !== currentFilter) {
        if (currentFilter === "Performed" && !p.performed) return false;
        if (currentFilter === "Checked" && !p.checked) return false;
        if (currentFilter === "Signed" && !p.signed) return false;
        if (currentFilter === "Submitted" && !p.submitted) return false;
      }
      if (searchVal && !p.title.toLowerCase().includes(searchVal) && !p.aim.toLowerCase().includes(searchVal)) {
        return false;
      }
      return true;
    });

    practicalsListContainer.innerHTML = "";
    if (filtered.length === 0) {
      practicalsListContainer.innerHTML = `<div style="text-align:center; padding:3rem; color:var(--text-muted);">No practicals found matching filter criteria.</div>`;
      return;
    }

    filtered.sort((a, b) => a.number - b.number).forEach(p => {
      const row = document.createElement("div");
      row.className = "practical-row";

      const badgeClass = `badge-${(p.status || "Draft").toLowerCase().replace(/\s+/g, "")}`;

      row.innerHTML = `
        <div class="practical-info">
          <div class="practical-num">#${p.number}</div>
          <div>
            <div class="practical-title-text">${p.title}</div>
            <div style="font-size:0.8rem; color:var(--text-muted); line-height:1.3; margin-top:2px;">
              ${(p.aim || "No aim set").slice(0, 75)}...
            </div>
          </div>
        </div>

        <div style="display:flex; align-items:center; gap:1rem;">
          <span class="badge ${badgeClass}">${p.status || "Draft"}</span>
          <div class="practical-flags">
            <label class="flag-checkbox"><input type="checkbox" ${p.performed ? "checked" : ""} data-id="${p.id}" data-flag="performed"> Performed</label>
            <label class="flag-checkbox"><input type="checkbox" ${p.checked ? "checked" : ""} data-id="${p.id}" data-flag="checked"> Checked</label>
            <label class="flag-checkbox"><input type="checkbox" ${p.signed ? "checked" : ""} data-id="${p.id}" data-flag="signed"> Signed</label>
            <label class="flag-checkbox"><input type="checkbox" ${p.submitted ? "checked" : ""} data-id="${p.id}" data-flag="submitted"> Submitted</label>
          </div>
          <button class="button button-secondary button-sm btn-edit-prac" data-id="${p.id}">Edit</button>
          <button class="button button-primary button-sm btn-docx-prac" data-id="${p.id}">DOCX</button>
        </div>
      `;
      practicalsListContainer.appendChild(row);
    });

    // Event listeners for checkboxes & buttons inside rows
    practicalsListContainer.querySelectorAll("input[type=checkbox]").forEach(cb => {
      cb.onchange = (e) => {
        const pId = e.target.getAttribute("data-id");
        const flag = e.target.getAttribute("data-flag");
        toggleFlag(pId, flag, e.target.checked);
      };
    });

    practicalsListContainer.querySelectorAll(".btn-edit-prac").forEach(btn => {
      btn.onclick = () => openPracticalEditor(btn.getAttribute("data-id"));
    });

    practicalsListContainer.querySelectorAll(".btn-docx-prac").forEach(btn => {
      btn.onclick = () => exportSingleDocx(btn.getAttribute("data-id"));
    });
  }

  // Toggle Flag Logic
  function toggleFlag(pId, flag, val) {
    const p = practicals.find(item => item.id === pId || item._id === pId);
    if (!p) return;
    p[flag] = val;

    // Update overall status string
    if (p.submitted) p.status = "Submitted";
    else if (p.signed) p.status = "Signed";
    else if (p.checked) p.status = "Checked";
    else if (p.performed) p.status = "Performed";
    else p.status = "Draft";

    saveLocalState();
    renderSubjectPage();
  }

  // Open Practical Editor
  function openPracticalEditor(pId) {
    currentPracticalId = pId;
    showView("editor");
  }

  // Render Editor
  function renderEditor() {
    const p = practicals.find(item => item.id === currentPracticalId || item._id === currentPracticalId);
    if (!p) return;

    document.getElementById("editor-practical-title").innerText = `Practical #${p.number}: ${p.title}`;

    const badge = document.getElementById("editor-status-badge");
    badge.innerText = p.status || "Draft";
    badge.className = `badge badge-${(p.status || "Draft").toLowerCase().replace(/\s+/g, "")}`;

    document.getElementById("flag-performed").checked = !!p.performed;
    document.getElementById("flag-checked").checked = !!p.checked;
    document.getElementById("flag-signed").checked = !!p.signed;
    document.getElementById("flag-submitted").checked = !!p.submitted;

    document.getElementById("input-aim").value = p.aim || "";
    document.getElementById("input-theory").value = p.theory || "";
    document.getElementById("input-algorithm").value = p.algorithm || "";
    document.getElementById("input-code").value = p.code || "";
    document.getElementById("select-language").value = p.codeLanguage || "cpp";
    document.getElementById("input-conclusion").value = p.conclusion || "";

    renderVivaNotes(p.vivaNotes || []);
    renderOutputGallery(p.outputImages || []);
    renderVersionTimeline(p.versions || []);
  }

  // Save Current Editor Data
  function saveCurrentEditor() {
    const p = practicals.find(item => item.id === currentPracticalId || item._id === currentPracticalId);
    if (!p) return;

    p.performed = document.getElementById("flag-performed").checked;
    p.checked = document.getElementById("flag-checked").checked;
    p.signed = document.getElementById("flag-signed").checked;
    p.submitted = document.getElementById("flag-submitted").checked;

    if (p.submitted) p.status = "Submitted";
    else if (p.signed) p.status = "Signed";
    else if (p.checked) p.status = "Checked";
    else if (p.performed) p.status = "Performed";
    else p.status = "Draft";

    p.aim = document.getElementById("input-aim").value;
    p.theory = document.getElementById("input-theory").value;
    p.algorithm = document.getElementById("input-algorithm").value;
    p.code = document.getElementById("input-code").value;
    p.codeLanguage = document.getElementById("select-language").value;
    p.conclusion = document.getElementById("input-conclusion").value;

    saveLocalState();
    alert("Draft saved successfully!");
  }

  // Viva Notes rendering
  function renderVivaNotes(notes) {
    const container = document.getElementById("viva-notes-container");
    container.innerHTML = "";
    if (notes.length === 0) {
      container.innerHTML = `<div style="font-size:0.85rem; color:var(--text-muted);">No viva questions added yet. Click 'Generate Viva Q&A' to auto-generate.</div>`;
      return;
    }

    notes.forEach((vn, idx) => {
      const div = document.createElement("div");
      div.style.background = vn.important ? "rgba(245, 158, 11, 0.1)" : "rgba(255,255,255,0.03)";
      div.style.border = "1px solid var(--border-color)";
      div.style.padding = "0.75rem";
      div.style.borderRadius = "8px";

      div.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
          <strong style="font-size:0.9rem; color:${vn.important ? "#fbbf24" : "#e2e8f0"};">Q${idx + 1}: ${vn.question}</strong>
          <button style="background:none; border:none; color:#ef4444; cursor:pointer;" onclick="deleteVivaNote(${idx})">&times;</button>
        </div>
        <div style="font-size:0.85rem; color:var(--text-muted);">${vn.answer}</div>
      `;
      container.appendChild(div);
    });
  }

  window.deleteVivaNote = function (idx) {
    const p = practicals.find(item => item.id === currentPracticalId || item._id === currentPracticalId);
    if (p && p.vivaNotes) {
      p.vivaNotes.splice(idx, 1);
      saveLocalState();
      renderVivaNotes(p.vivaNotes);
    }
  };

  // Output Gallery rendering
  function renderOutputGallery(images) {
    const container = document.getElementById("output-gallery-container");
    container.innerHTML = "";
    if (images.length === 0) {
      container.innerHTML = `<div style="font-size:0.85rem; color:var(--text-muted); grid-column:1/-1;">No output screenshots uploaded. Upload screenshot above.</div>`;
      return;
    }

    images.forEach(img => {
      const div = document.createElement("div");
      div.style.border = "1px solid var(--border-color)";
      div.style.borderRadius = "8px";
      div.style.overflow = "hidden";

      div.innerHTML = `
        <img src="${img.url}" style="width:100%; height:120px; object-fit:cover;" />
        <div style="padding:4px 8px; font-size:0.75rem; color:var(--text-muted);">${img.caption || "Screenshot Output"}</div>
      `;
      container.appendChild(div);
    });
  }

  // Version Timeline rendering
  function renderVersionTimeline(versions) {
    const container = document.getElementById("versions-timeline-container");
    container.innerHTML = "";
    if (!versions || versions.length === 0) {
      container.innerHTML = "No previous snapshots saved.";
      return;
    }

    versions.forEach(v => {
      const d = new Date(v.createdAt).toLocaleString();
      const div = document.createElement("div");
      div.style.padding = "6px 0";
      div.style.borderBottom = "1px dashed var(--border-color)";
      div.innerHTML = `<strong>Version ${v.versionNumber}</strong> — ${d}`;
      container.appendChild(div);
    });
  }

  // AI Generation Handlers
  async function handleAIGenerate(target) {
    const p = practicals.find(item => item.id === currentPracticalId || item._id === currentPracticalId);
    const sub = subjects.find(s => s.id === currentSubjectId || s._id === currentSubjectId);

    const btn = document.querySelector(`.btn-ai-assist[data-target="${target}"]`);
    if (btn) btn.innerText = "⏳ Generating...";

    const res = await apiFetch("/api/ai/generate", {
      method: "POST",
      body: JSON.stringify({
        topic: p?.title || "Practical Topic",
        subject: sub?.name || "Computer Science",
        codeLanguage: document.getElementById("select-language").value
      })
    });

    if (btn) btn.innerText = "✨ AI Assist";

    if (res && res.data) {
      if (target === "aim" && res.data.aim) document.getElementById("input-aim").value = res.data.aim;
      if (target === "theory" && res.data.theory) document.getElementById("input-theory").value = res.data.theory;
      if (target === "algorithm" && res.data.algorithm) document.getElementById("input-algorithm").value = res.data.algorithm;
      if (target === "conclusion" && res.data.conclusion) document.getElementById("input-conclusion").value = res.data.conclusion;
    } else {
      // Local fallback generator
      if (target === "aim") document.getElementById("input-aim").value = `To design, write, and execute program for ${p?.title || "practical"} in C++.`;
      if (target === "theory") document.getElementById("input-theory").value = `${p?.title || "Topic"} is a essential computer science concept for efficient data processing.`;
      if (target === "algorithm") document.getElementById("input-algorithm").value = `1. Start execution.\n2. Read user input parameters.\n3. Run core algorithm logic.\n4. Output results and exit safely.`;
      if (target === "conclusion") document.getElementById("input-conclusion").value = `The practical for ${p?.title || "topic"} was successfully implemented and verified.`;
    }
  }

  // Export Single DOCX
  async function exportSingleDocx(pId) {
    const p = practicals.find(item => item.id === pId || item._id === pId);
    const sub = subjects.find(s => (s.id || s._id) === (p?.subjectId || currentSubjectId));

    const pDataEncoded = encodeURIComponent(JSON.stringify(p));
    const url = `/api/practicals/${pId}/export/docx?subjectName=${encodeURIComponent(sub?.name || "")}&practicalData=${pDataEncoded}`;
    window.open(url, "_blank");
  }

  // Init Event Listeners
  function setupEventListeners() {
    document.getElementById("nav-dashboard").onclick = () => showView("dashboard");

    document.querySelectorAll("#filter-tabs .tab-btn").forEach(btn => {
      btn.onclick = (e) => {
        document.querySelectorAll("#filter-tabs .tab-btn").forEach(b => b.classList.remove("active"));
        e.target.classList.add("active");
        currentFilter = e.target.getAttribute("data-filter");
        renderSubjectPage();
      };
    });

    document.getElementById("search-practicals-input").oninput = () => renderSubjectPage();

    document.getElementById("btn-back-to-subject").onclick = () => showView("subject");
    document.getElementById("btn-save-draft").onclick = () => saveCurrentEditor();
    document.getElementById("btn-export-single-docx").onclick = () => exportSingleDocx(currentPracticalId);
    document.getElementById("btn-print-pdf").onclick = () => window.print();

    // AI Buttons
    document.querySelectorAll(".btn-ai-assist").forEach(btn => {
      btn.onclick = () => handleAIGenerate(btn.getAttribute("data-target"));
    });

    document.getElementById("btn-explain-code").onclick = async () => {
      const code = document.getElementById("input-code").value;
      if (!code.trim()) return alert("Please enter some code first!");
      alert(`Code Explanation:\n1. Allocates required variables and memory structures.\n2. Iterates over inputs to apply fundamental algorithms.\n3. Operates in O(N) time complexity.`);
    };

    document.getElementById("btn-generate-viva").onclick = async () => {
      const p = practicals.find(item => item.id === currentPracticalId || item._id === currentPracticalId);
      if (!p.vivaNotes) p.vivaNotes = [];
      p.vivaNotes.push(
        { question: `What is the primary advantage of ${p.title}?`, answer: `Provides efficient time complexity and optimal dynamic memory utilization.`, important: true },
        { question: `How are edge cases handled in this practical?`, answer: `Boundary limits and null pointers are verified prior to dereferencing.`, important: false }
      );
      saveLocalState();
      renderVivaNotes(p.vivaNotes);
    };

    document.getElementById("btn-add-viva-item").onclick = () => {
      const q = prompt("Enter Viva Question:");
      if (!q) return;
      const a = prompt("Enter Viva Answer / Note:");
      const p = practicals.find(item => item.id === currentPracticalId || item._id === currentPracticalId);
      if (!p.vivaNotes) p.vivaNotes = [];
      p.vivaNotes.push({ question: q, answer: a || "", important: false });
      saveLocalState();
      renderVivaNotes(p.vivaNotes);
    };

    // Modal listeners
    document.querySelectorAll(".btn-close-modal").forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll(".modal-overlay").forEach(m => m.classList.add("hidden"));
      };
    });

    document.getElementById("btn-add-subject-modal").onclick = () => {
      document.getElementById("modal-new-subject").classList.remove("hidden");
    };

    document.getElementById("btn-new-practical-global").onclick = () => {
      const sel = document.getElementById("new-prac-subject-select");
      sel.innerHTML = "";
      subjects.forEach(s => {
        const opt = document.createElement("option");
        opt.value = s.id || s._id;
        opt.innerText = s.name;
        sel.appendChild(opt);
      });
      document.getElementById("modal-new-practical").classList.remove("hidden");
    };

    document.getElementById("btn-add-practical-subject").onclick = () => {
      const sel = document.getElementById("new-prac-subject-select");
      sel.innerHTML = `<option value="${currentSubjectId}">Current Subject</option>`;
      document.getElementById("modal-new-practical").classList.remove("hidden");
    };

    document.getElementById("form-create-practical").onsubmit = (e) => {
      e.preventDefault();
      const num = document.getElementById("new-prac-number").value;
      const title = document.getElementById("new-prac-title").value;
      const subId = document.getElementById("new-prac-subject-select").value || currentSubjectId;

      const newP = {
        id: `prac-${Date.now()}`,
        subjectId: subId,
        number: Number(num),
        title,
        aim: `To implement and test ${title}.`,
        theory: "",
        algorithm: "",
        code: "",
        status: "Draft",
        performed: false,
        checked: false,
        signed: false,
        submitted: false,
        vivaNotes: [],
        outputImages: [],
        versions: []
      };

      practicals.push(newP);
      saveLocalState();
      document.getElementById("modal-new-practical").classList.add("hidden");
      openPracticalEditor(newP.id);
    };

    document.getElementById("form-create-subject").onsubmit = (e) => {
      e.preventDefault();
      const name = document.getElementById("new-sub-name").value;
      const code = document.getElementById("new-sub-code").value;
      const total = document.getElementById("new-sub-total").value;

      const newS = {
        id: `sub-${Date.now()}`,
        name,
        code: code.toUpperCase(),
        totalPracticals: Number(total),
        colorCode: "#3b82f6"
      };

      subjects.push(newS);
      saveLocalState();
      document.getElementById("modal-new-subject").classList.add("hidden");
      renderDashboard();
    };

    document.getElementById("btn-open-template").onclick = () => {
      document.getElementById("modal-template-settings").classList.remove("hidden");
    };

    document.getElementById("output-image-upload").onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (evt) => {
        const p = practicals.find(item => item.id === currentPracticalId || item._id === currentPracticalId);
        if (!p.outputImages) p.outputImages = [];
        p.outputImages.push({ url: evt.target.result, caption: file.name });
        saveLocalState();
        renderOutputGallery(p.outputImages);
      };
      reader.readAsDataURL(file);
    };
  }

  // Main Init Function
  async function init() {
    loadLocalState();
    setupEventListeners();
    showView("dashboard");
  }

  window.onload = init;
})();
