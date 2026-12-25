(() => {
  const DEFAULT_PARAMS = {
    systemPrompt: "You are Logic AI, a helpful, clear, and thoughtful assistant.",
    temperature: 0.7,
    maxTokens: 2000,
    topK: 4,
    searchType: "similarity",
    chunkSize: 500,
    chunkOverlap: 80,
  };

  const state = {
    sessionId: localStorage.getItem("logic_ai_session_id") || generateUuid(),
    threadId: generateUuid(),
    draftTitle: null,
    threads: [],
    messages: [],
    activeView: "chat",
    ragState: { active: false, documents: [], enabled_count: 0, total_chunks: 0 },
    useRag: true,
    latestSources: [],
    isStreaming: false,
    streamStatusLabel: "",
    abortController: null,
    params: loadParams(),
    theme: localStorage.getItem("logic_ai_theme_v2") || "light",
    paletteOpen: false,
    paletteSelection: 0,
  };
  localStorage.setItem("logic_ai_session_id", state.sessionId);

  const el = {
    appShell: document.getElementById("app-shell"),
    sidebar: document.getElementById("sidebar"),
    mobileBackdrop: document.getElementById("mobile-backdrop"),
    btnCollapseSidebar: document.getElementById("btn-collapse-sidebar"),
    btnExpandSidebar: document.getElementById("btn-expand-sidebar"),
    btnNewChat: document.getElementById("btn-new-chat"),
    btnOpenPalette: document.getElementById("btn-open-palette"),
    navItems: document.querySelectorAll(".nav-item[data-view]"),
    btnSidebarHistory: document.getElementById("btn-sidebar-history"),
    navRagDot: document.getElementById("nav-rag-dot"),
    btnResetDb: document.getElementById("btn-reset-db"),
    // Topbar
    topbarGreeting: document.getElementById("topbar-greeting"),
    greetingText: document.getElementById("greeting-text"),
    topbarSessionBar: document.getElementById("topbar-session-bar"),
    btnBackHome: document.getElementById("btn-back-home"),
    activeSessionTitle: document.getElementById("active-session-title"),
    btnRenameActive: document.getElementById("btn-rename-active"),
    activeThreadBadge: document.getElementById("active-thread-badge"),
    pillModel: document.getElementById("pill-model"),
    modelLabel: document.getElementById("model-label"),
    btnExportChat: document.getElementById("btn-export-chat"),
    btnThemeToggle: document.getElementById("btn-theme-toggle"),
    iconSun: document.getElementById("icon-sun"),
    iconMoon: document.getElementById("icon-moon"),
    btnToggleInspector: document.getElementById("btn-toggle-inspector"),
    inspector: document.getElementById("inspector"),
    btnCloseInspector: document.getElementById("btn-close-inspector"),
    // Views & Bento Home
    viewChat: document.getElementById("view-chat"),
    viewKnowledge: document.getElementById("view-knowledge"),
    viewSettings: document.getElementById("view-settings"),
    chatScroll: document.getElementById("chat-scroll"),
    emptyState: document.getElementById("empty-state"),
    messagesList: document.getElementById("messages-list"),
    heroStatusChip: document.getElementById("hero-status-chip"),
    heroSubStatus: document.getElementById("hero-sub-status"),
    btnHeroKbJump: document.getElementById("btn-hero-kb-jump"),
    heroDisplaySub: document.getElementById("hero-display-sub"),
    btnHeroStartChat: document.getElementById("btn-hero-start-chat"),
    btnHomeBrowse: document.getElementById("btn-home-browse"),
    btnHeroPalette: document.getElementById("btn-hero-palette"),
    bentoTotalQueries: document.getElementById("bento-total-queries"),
    bentoTotalTokens: document.getElementById("bento-total-tokens"),
    bentoSavedChats: document.getElementById("bento-saved-chats"),
    bentoActiveDocs: document.getElementById("bento-active-docs"),
    bentoTotalChunks: document.getElementById("bento-total-chunks"),
    bentoAvgLatency: document.getElementById("bento-avg-latency"),
    homeBreakdownRows: document.getElementById("home-breakdown-rows"),
    homeDropzone: document.getElementById("home-dropzone"),
    btnHomeDropBrowse: document.getElementById("btn-home-drop-browse"),
    btnViewAllChats: document.getElementById("btn-view-all-chats"),
    recentActivityList: document.getElementById("recent-activity-list"),
    // Composer
    composerDocBar: document.getElementById("composer-doc-bar"),
    composerDocName: document.getElementById("composer-doc-name"),
    composerDocChunks: document.getElementById("composer-doc-chunks"),
    toggleUseRag: document.getElementById("toggle-use-rag"),
    btnManageDocsInline: document.getElementById("btn-manage-docs-inline"),
    quickRagChips: document.querySelectorAll(".quick-rag-chip"),
    fileInput: document.getElementById("file-input"),
    btnAttach: document.getElementById("btn-attach"),
    promptInput: document.getElementById("prompt-input"),
    btnSend: document.getElementById("btn-send"),
    iconSend: document.getElementById("icon-send"),
    iconStop: document.getElementById("icon-stop"),
    // Knowledge view
    btnKnowledgeUpload: document.getElementById("btn-knowledge-upload"),
    knowledgeDropzone: document.getElementById("knowledge-dropzone"),
    knowledgeActiveSection: document.getElementById("knowledge-active-section"),
    knowledgeChunkSummary: document.getElementById("knowledge-chunk-summary"),
    knowledgeSearchSummary: document.getElementById("knowledge-search-summary"),
    statDocCount: document.getElementById("stat-doc-count"),
    statChunks: document.getElementById("stat-chunks"),
    statSize: document.getElementById("stat-size"),
    statEmbed: document.getElementById("stat-embed"),
    btnKnowledgeClear: document.getElementById("btn-knowledge-clear"),
    knowledgeDocsList: document.getElementById("knowledge-docs-list"),
    ragSearchInput: document.getElementById("rag-search-input"),
    btnRagSearch: document.getElementById("btn-rag-search"),
    ragSearchResults: document.getElementById("rag-search-results"),
    knowledgeSampleChunks: document.getElementById("knowledge-sample-chunks"),
    segBtns: document.querySelectorAll(".seg-btn"),
    // Settings & Usage
    btnResetParams: document.getElementById("btn-reset-params"),
    settingSystemPrompt: document.getElementById("setting-system-prompt"),
    settingTemperature: document.getElementById("setting-temperature"),
    settingMaxTokens: document.getElementById("setting-max-tokens"),
    settingTopK: document.getElementById("setting-top-k"),
    settingChunkSize: document.getElementById("setting-chunk-size"),
    settingChunkOverlap: document.getElementById("setting-chunk-overlap"),
    valTemperature: document.getElementById("val-temperature"),
    valMaxTokens: document.getElementById("val-max-tokens"),
    valTopK: document.getElementById("val-top-k"),
    valSearchType: document.getElementById("val-search-type"),
    valChunkSize: document.getElementById("val-chunk-size"),
    valChunkOverlap: document.getElementById("val-chunk-overlap"),
    telModel: document.getElementById("tel-model"),
    telEmbed: document.getElementById("tel-embed"),
    telDb: document.getElementById("tel-db"),
    telThreads: document.getElementById("tel-threads"),
    btnResetUsage: document.getElementById("btn-reset-usage"),
    usageTotalTokens: document.getElementById("usage-total-tokens"),
    usageInputTokens: document.getElementById("usage-input-tokens"),
    usageOutputTokens: document.getElementById("usage-output-tokens"),
    usageReasoningTokens: document.getElementById("usage-reasoning-tokens"),
    usageTotalTurns: document.getElementById("usage-total-turns"),
    usageChatSummary: document.getElementById("usage-chat-summary"),
    usageRagSummary: document.getElementById("usage-rag-summary"),
    usageAvgLatency: document.getElementById("usage-avg-latency"),
    usageThreadsTbody: document.getElementById("usage-threads-tbody"),
    // Inspector
    btnInsViewFile: document.getElementById("btn-ins-view-file"),
    inspectorDropzone: document.getElementById("inspector-dropzone"),
    inspectorDocsList: document.getElementById("inspector-docs-list"),
    inspectorDocFooter: document.getElementById("inspector-doc-footer"),
    inspectorRagCheckbox: document.getElementById("inspector-rag-checkbox"),
    btnInspectorClearAll: document.getElementById("btn-inspector-clear-all"),
    inspectorSources: document.getElementById("inspector-sources"),
    insChatTokens: document.getElementById("ins-chat-tokens"),
    insChatIo: document.getElementById("ins-chat-io"),
    insLifetimeTokens: document.getElementById("ins-lifetime-tokens"),
    insStrategy: document.getElementById("ins-strategy"),
    insTemp: document.getElementById("ins-temp"),
    insTokens: document.getElementById("ins-tokens"),
    // Modals & Overlays
    conversationsModal: document.getElementById("conversations-modal"),
    btnCloseConversations: document.getElementById("btn-close-conversations"),
    threadCount: document.getElementById("thread-count"),
    threadSearch: document.getElementById("thread-search"),
    threadsList: document.getElementById("threads-list"),
    commandPalette: document.getElementById("command-palette"),
    paletteInput: document.getElementById("palette-input"),
    paletteList: document.getElementById("palette-list"),
    renameModal: document.getElementById("rename-modal"),
    renameInput: document.getElementById("rename-input"),
    renameCancel: document.getElementById("rename-cancel"),
    renameSave: document.getElementById("rename-save"),
    dropOverlay: document.getElementById("drop-overlay"),
    confirmModal: document.getElementById("confirm-modal"),
    modalTitle: document.getElementById("modal-title"),
    modalMessage: document.getElementById("modal-message"),
    modalCancel: document.getElementById("modal-cancel"),
    modalConfirm: document.getElementById("modal-confirm"),
    toastContainer: document.getElementById("toast-container"),
  };

  function generateUuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function loadParams() {
    try {
      const raw = localStorage.getItem("logic_ai_params");
      return raw ? { ...DEFAULT_PARAMS, ...JSON.parse(raw) } : { ...DEFAULT_PARAMS };
    } catch {
      return { ...DEFAULT_PARAMS };
    }
  }

  function saveParams() {
    localStorage.setItem("logic_ai_params", JSON.stringify(state.params));
    syncParamsUI();
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function injectCitationChips(html, sourcesCount) {
    if (!sourcesCount) return html;
    const container = document.createElement("div");
    container.innerHTML = html;
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
      const parentTag = node.parentElement?.tagName;
      if (parentTag && ["CODE", "PRE", "SCRIPT", "STYLE", "BUTTON"].includes(parentTag)) continue;
      if (/\[\d+\]/.test(node.nodeValue)) textNodes.push(node);
    }
    textNodes.forEach((tn) => {
      const span = document.createElement("span");
      span.innerHTML = escapeHtml(tn.nodeValue).replace(/\[(\d+)\]/g, (match, num) => {
        const idx = parseInt(num, 10);
        if (idx >= 1 && idx <= sourcesCount) {
          return `<button type="button" class="cite-chip" data-cite-index="${idx}" title="View source #${idx}">${idx}</button>`;
        }
        return match;
      });
      tn.replaceWith(...span.childNodes);
    });
    return container.innerHTML;
  }

  function renderMarkdown(text, sourcesCount = 0) {
    if (!text) return "";
    let html;
    if (typeof marked !== "undefined") {
      const renderer = new marked.Renderer();
      renderer.code = ({ text: codeText, lang }) => {
        const language = (lang || "").trim();
        let highlighted = escapeHtml(codeText);
        if (typeof hljs !== "undefined") {
          try {
            highlighted = language && hljs.getLanguage(language)
              ? hljs.highlight(codeText, { language }).value
              : hljs.highlightAuto(codeText).value;
          } catch {
            highlighted = escapeHtml(codeText);
          }
        }
        const label = escapeHtml(language || "text");
        return `
          <div class="code-block-wrap">
            <div class="code-block-header">
              <span>${label}</span>
              <button class="code-copy-btn" type="button">Copy</button>
            </div>
            <pre><code class="hljs">${highlighted}</code></pre>
          </div>
        `;
      };
      html = marked.parse(text, { renderer, breaks: true, gfm: true });
    } else {
      html = `<p>${escapeHtml(text).replace(/\n/g, "<br>")}</p>`;
    }
    return injectCitationChips(html, sourcesCount);
  }

  function showToast(message, type = "info") {
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    el.toastContainer.appendChild(toast);
    setTimeout(() => toast.remove(), 3600);
  }

  function confirmDialog({ title, message, confirmLabel = "Confirm" }) {
    return new Promise((resolve) => {
      el.modalTitle.textContent = title;
      el.modalMessage.textContent = message;
      el.modalConfirm.textContent = confirmLabel;
      el.confirmModal.classList.remove("hidden");
      const cleanup = (result) => {
        el.confirmModal.classList.add("hidden");
        el.modalCancel.removeEventListener("click", onCancel);
        el.modalConfirm.removeEventListener("click", onConfirm);
        resolve(result);
      };
      const onCancel = () => cleanup(false);
      const onConfirm = () => cleanup(true);
      el.modalCancel.addEventListener("click", onCancel);
      el.modalConfirm.addEventListener("click", onConfirm);
    });
  }

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("logic_ai_theme_v2", theme);
    const darkSheet = document.getElementById("hljs-theme-dark");
    const lightSheet = document.getElementById("hljs-theme-light");
    if (darkSheet && lightSheet) {
      darkSheet.disabled = theme !== "dark";
      lightSheet.disabled = theme === "dark";
    }
    el.iconSun.classList.toggle("hidden", theme === "dark");
    el.iconMoon.classList.toggle("hidden", theme === "light");
  }

  function switchView(viewName) {
    state.activeView = viewName;
    el.navItems.forEach((btn) => btn.classList.toggle("active", btn.dataset.view === viewName));
    el.viewChat.classList.toggle("hidden", viewName !== "chat");
    el.viewKnowledge.classList.toggle("hidden", viewName !== "knowledge");
    el.viewSettings.classList.toggle("hidden", viewName !== "settings");
    updateTopbarState();
  }

  function updateTopbarState() {
    const onHomeDashboard = state.activeView === "chat" && state.messages.length === 0;
    el.topbarGreeting.classList.toggle("hidden", !onHomeDashboard);
    el.topbarSessionBar.classList.toggle("hidden", onHomeDashboard);
    el.btnExportChat.classList.toggle("hidden", state.messages.length === 0);
  }

  function syncParamsUI() {
    el.settingSystemPrompt.value = state.params.systemPrompt;
    el.settingTemperature.value = state.params.temperature;
    el.settingMaxTokens.value = state.params.maxTokens;
    el.settingTopK.value = state.params.topK;
    el.settingChunkSize.value = state.params.chunkSize;
    el.settingChunkOverlap.value = state.params.chunkOverlap;

    el.valTemperature.textContent = Number(state.params.temperature).toFixed(1);
    el.valMaxTokens.textContent = state.params.maxTokens;
    el.valTopK.textContent = state.params.topK;
    el.valSearchType.textContent = state.params.searchType;
    el.valChunkSize.textContent = state.params.chunkSize;
    el.valChunkOverlap.textContent = state.params.chunkOverlap;

    el.insStrategy.textContent = state.params.searchType;
    el.insTemp.textContent = Number(state.params.temperature).toFixed(1);
    el.insTokens.textContent = state.params.maxTokens;

    el.knowledgeChunkSummary.textContent = `${state.params.chunkSize} chars / ${state.params.chunkOverlap} overlap`;
    el.knowledgeSearchSummary.textContent = `${state.params.searchType.toUpperCase()} (k=${state.params.topK})`;

    el.segBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.searchType === state.params.searchType);
    });
  }

  function formatBytes(bytes) {
    if (!bytes) return "0 B";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function syncRagUI() {
    const { documents = [], enabled_count = 0, total_chunks = 0 } = state.ragState;
    const hasDocs = documents.length > 0;
    const hasEnabled = enabled_count > 0;

    el.toggleUseRag.checked = state.useRag;
    el.inspectorRagCheckbox.checked = state.useRag;

    el.navRagDot.classList.toggle("hidden", !hasDocs);
    el.navRagDot.textContent = `${enabled_count}/${documents.length}`;

    el.bentoActiveDocs.textContent = enabled_count;
    el.bentoTotalChunks.textContent = total_chunks;
    el.heroStatusChip.textContent = hasEnabled ? "RAG Ready" : "Ready";
    el.heroSubStatus.textContent = hasEnabled
      ? `${enabled_count} doc${enabled_count > 1 ? "s" : ""} · ${total_chunks} chunks indexed`
      : "LangGraph + FAISS Workspace";
    el.heroDisplaySub.textContent = hasEnabled && state.useRag
      ? `Querying ${enabled_count} active document${enabled_count > 1 ? "s" : ""}`
      : "Chat · Multi-Doc RAG · SQLite";

    el.composerDocBar.classList.toggle("hidden", !hasEnabled);
    el.knowledgeActiveSection.classList.toggle("hidden", !hasDocs);
    el.btnKnowledgeClear.classList.toggle("hidden", !hasDocs);
    el.inspectorDocFooter.classList.toggle("hidden", !hasDocs);

    if (hasEnabled) {
      const names = documents.filter((d) => d.enabled).map((d) => d.filename);
      el.composerDocName.textContent = names.length <= 2 ? names.join(", ") : `${names[0]} + ${names.length - 1} more`;
      el.composerDocChunks.textContent = `${total_chunks} chunks`;
    }

    el.statDocCount.textContent = `${enabled_count} / ${documents.length}`;
    el.statChunks.textContent = total_chunks;
    const totalChars = documents.reduce((acc, d) => acc + (d.stats?.char_count || 0), 0);
    el.statSize.textContent = totalChars.toLocaleString();
    el.statEmbed.textContent = documents[0]?.stats?.embedding_model || "gemini-embedding-001";

    renderKnowledgeDocs(documents);
    renderInspectorDocs(documents);
    renderSampleChunks(documents);
    renderInspectorSources();
    renderBreakdownCard();
  }

  function updateGreeting() {
    const hour = new Date().getHours();
    const prefix = hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : "Good Evening";
    el.greetingText.textContent = `${prefix}, Hemanth`;
  }

  function renderBreakdownCard(usageData = null) {
    if (usageData) state.lastUsage = usageData;
    const u = state.lastUsage || { total_tokens: 0, by_mode: {} };
    const docs = state.ragState.documents || [];
    const totalTok = Math.max(1, Number(u.total_tokens || 0));
    const chatTok = Number(u.by_mode?.chat?.total_tokens || 0);
    const ragTok = Number(u.by_mode?.rag?.total_tokens || 0);

    const ICONS = {
      chat: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
      rag: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>`,
      pdf: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
      file: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
      folder: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`,
    };

    const rows = [
      {
        ico: ICONS.chat,
        bg: "var(--bg-lilac)",
        label: "Chat Mode",
        pct: u.total_tokens ? Math.round((chatTok / totalTok) * 100) : 0,
        val: `${chatTok.toLocaleString()} tok`,
      },
      {
        ico: ICONS.rag,
        bg: "var(--bg-mint)",
        label: "RAG Mode",
        pct: u.total_tokens ? Math.round((ragTok / totalTok) * 100) : 0,
        val: `${ragTok.toLocaleString()} tok`,
      },
    ];

    const totalChunks = Math.max(1, Number(state.ragState.total_chunks || 0));
    docs.slice(0, 3).forEach((d) => {
      const c = Number(d.stats?.chunk_count || 0);
      rows.push({
        ico: d.ext === "PDF" ? ICONS.pdf : ICONS.file,
        bg: d.ext === "PDF" ? "var(--bg-yellow)" : "var(--bg-sky)",
        label: d.filename,
        pct: state.ragState.total_chunks ? Math.round((c / totalChunks) * 100) : 0,
        val: `${c} ch`,
      });
    });

    if (docs.length === 0) {
      rows.push({
        ico: ICONS.folder,
        bg: "var(--bg-peach)",
        label: "No Docs Indexed",
        pct: 0,
        val: "0 ch",
      });
    }

    el.homeBreakdownRows.innerHTML = rows
      .map(
        (r) => `
        <div class="bd-row">
          <span class="bd-dot-ico" style="background:${r.bg}">${r.ico}</span>
          <span class="bd-label" title="${escapeHtml(r.label)}">${escapeHtml(r.label)}</span>
          <div class="bd-track"><div class="bd-fill" style="width:${r.pct}%"></div></div>
          <span class="bd-val">${escapeHtml(r.val)}</span>
          <span class="bd-pct">${r.pct}%</span>
        </div>`
      )
      .join("");
  }

  function renderKnowledgeDocs(documents) {
    el.knowledgeDocsList.innerHTML = "";
    documents.forEach((doc) => {
      const tile = document.createElement("div");
      tile.className = `doc-card-tile ${doc.enabled ? "" : "disabled"}`;
      tile.innerHTML = `
        <div class="doc-tile-top">
          <span class="ext-badge ${doc.ext === "PDF" ? "pdf" : ""}">${escapeHtml(doc.ext)}</span>
          <span class="doc-tile-name" title="${escapeHtml(doc.filename)}">${escapeHtml(doc.filename)}</span>
          <button class="icon-btn-xs doc-del-btn" title="Remove document">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 4l8 8M12 4l-8 8" stroke-linecap="round"/></svg>
          </button>
        </div>
        <div class="doc-tile-bottom">
          <span class="mono-text">${doc.stats.chunk_count} chunks · ${formatBytes(doc.size_bytes)}</span>
          <label class="toggle-chip">
            <input type="checkbox" class="doc-toggle-cb" ${doc.enabled ? "checked" : ""} />
            <span>${doc.enabled ? "Active" : "Paused"}</span>
          </label>
        </div>
      `;
      tile.querySelector(".doc-toggle-cb").addEventListener("change", (e) => toggleDoc(doc.doc_id, e.target.checked));
      tile.querySelector(".doc-del-btn").addEventListener("click", () => deleteDoc(doc.doc_id, doc.filename));
      el.knowledgeDocsList.appendChild(tile);
    });
  }

  function renderInspectorDocs(documents) {
    el.inspectorDocsList.innerHTML = "";
    documents.forEach((doc) => {
      const row = document.createElement("div");
      row.className = `inspector-doc-item ${doc.enabled ? "" : "disabled"}`;
      row.innerHTML = `
        <input type="checkbox" class="ins-doc-cb" ${doc.enabled ? "checked" : ""} title="Include in queries" />
        <div class="inspector-doc-info">
          <div class="doc-card-name" title="${escapeHtml(doc.filename)}">${escapeHtml(doc.filename)}</div>
          <div class="doc-card-meta">${escapeHtml(doc.ext)} · ${doc.stats.chunk_count} chunks</div>
        </div>
        <button class="icon-btn-xs ins-doc-del" title="Remove">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 4l8 8M12 4l-8 8" stroke-linecap="round"/></svg>
        </button>
      `;
      row.querySelector(".ins-doc-cb").addEventListener("change", (e) => toggleDoc(doc.doc_id, e.target.checked));
      row.querySelector(".ins-doc-del").addEventListener("click", () => deleteDoc(doc.doc_id, doc.filename));
      el.inspectorDocsList.appendChild(row);
    });
  }

  function renderSampleChunks(documents) {
    const samples = [];
    documents.filter((d) => d.enabled).forEach((d) => {
      (d.stats?.sample_chunks || []).slice(0, 3).forEach((sc) => samples.push(sc));
    });
    el.knowledgeSampleChunks.innerHTML = samples.length
      ? samples
          .map(
            (s, i) => `
          <div class="chunk-card">
            <div class="chunk-card-meta">
              <span>${escapeHtml(s.source)}${s.page ? ` · p.${s.page}` : ""}</span>
              <span>Sample #${i + 1}</span>
            </div>
            <div>${escapeHtml(s.content)}</div>
          </div>`
          )
          .join("")
      : `<div class="inspector-empty">Enable at least one document to preview indexed chunks.</div>`;
  }

  function renderInspectorSources() {
    if (!state.latestSources.length) {
      el.inspectorSources.innerHTML = `<div class="inspector-empty">When RAG answers a question, numbered source excerpts will appear here.</div>`;
      return;
    }
    el.inspectorSources.innerHTML = state.latestSources
      .map((src) => {
        const pageTag = src.page ? ` · p.${src.page}` : "";
        const scoreTag = src.score !== null && src.score !== undefined ? `dist ${src.score}` : "MMR";
        return `
        <div class="source-snippet" data-source-index="${src.index}">
          <div class="source-snippet-head">
            <span>[${src.index}] ${escapeHtml(src.source || "Document")}${pageTag}</span>
            <span>${scoreTag}</span>
          </div>
          <div>${escapeHtml(src.content)}</div>
        </div>`;
      })
      .join("");
  }

  function focusCitationInInspector(citeIndex) {
    if (el.inspector.classList.contains("collapsed")) {
      el.inspector.classList.remove("collapsed");
      el.btnToggleInspector.classList.add("active");
    }
    const target = el.inspectorSources.querySelector(`[data-source-index="${citeIndex}"]`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.classList.remove("flash");
      void target.offsetWidth;
      target.classList.add("flash");
      setTimeout(() => target.classList.remove("flash"), 1400);
    }
  }

  function updateHeaderSession() {
    const existing = state.threads.find((t) => t.thread_id === state.threadId);
    let title = existing ? existing.title : (state.draftTitle || "New Session");
    if (!existing && !state.draftTitle && state.messages.length > 0) {
      const firstUser = state.messages.find((m) => m.role === "user");
      if (firstUser) {
        title = firstUser.content.slice(0, 48) + (firstUser.content.length > 48 ? "..." : "");
      }
    }
    el.activeSessionTitle.textContent = title;
    el.activeThreadBadge.textContent = state.threadId.slice(0, 8);
  }

  function openRenameDialog(threadId, currentTitle) {
    return new Promise((resolve) => {
      el.renameInput.value = currentTitle === "New Session" ? "" : (currentTitle || "");
      el.renameModal.classList.remove("hidden");
      setTimeout(() => {
        el.renameInput.focus();
        el.renameInput.select();
      }, 10);

      const cleanup = (value) => {
        el.renameModal.classList.add("hidden");
        el.renameCancel.removeEventListener("click", onCancel);
        el.renameSave.removeEventListener("click", onSave);
        el.renameInput.removeEventListener("keydown", onKey);
        el.renameModal.removeEventListener("click", onBackdrop);
        resolve(value);
      };
      const onCancel = () => cleanup(null);
      const onSave = () => cleanup(el.renameInput.value);
      const onKey = (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          onSave();
        } else if (e.key === "Escape") {
          onCancel();
        }
      };
      const onBackdrop = (e) => {
        if (e.target === el.renameModal) onCancel();
      };
      el.renameCancel.addEventListener("click", onCancel);
      el.renameSave.addEventListener("click", onSave);
      el.renameInput.addEventListener("keydown", onKey);
      el.renameModal.addEventListener("click", onBackdrop);
    });
  }

  async function renameThreadFlow(threadId, currentTitle) {
    const nextTitle = await openRenameDialog(threadId, currentTitle);
    if (nextTitle === null) return;
    try {
      const res = await fetch(`/api/threads/${encodeURIComponent(threadId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: nextTitle }),
      });
      if (!res.ok) throw new Error("Rename failed");
      const data = await res.json();
      if (threadId === state.threadId) state.draftTitle = data.title || null;
      await Promise.all([fetchThreads(), fetchUsage()]);
      updateHeaderSession();
      showToast(nextTitle.trim() ? "Conversation renamed" : "Restored automatic title", "success");
    } catch {
      showToast("Failed to rename conversation", "error");
    }
  }

  function updateActiveChatTokenCounters() {
    let input = 0;
    let output = 0;
    let total = 0;
    state.messages.forEach((m) => {
      if (m.role === "assistant" && m.usage) {
        input += m.usage.input_tokens || 0;
        output += m.usage.output_tokens || 0;
        total += m.usage.total_tokens || 0;
      }
    });
    el.insChatTokens.textContent = `${total.toLocaleString()} tok`;
    el.insChatIo.textContent = `${input.toLocaleString()} / ${output.toLocaleString()}`;
  }

  function renderRecentActivity() {
    const top = state.threads.slice(0, 3);
    if (!top.length) {
      el.recentActivityList.innerHTML = `<div class="threads-empty">No recent chats yet — send a message below to start!</div>`;
      return;
    }
    el.recentActivityList.innerHTML = "";
    top.forEach((t) => {
      const row = document.createElement("div");
      row.className = "recent-row";
      const tok = t.total_tokens ? `${t.total_tokens.toLocaleString()} tok` : `${t.message_count} msgs`;
      row.innerHTML = `
        <span class="recent-row-icon" aria-hidden="true">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 5.5A2 2 0 016 3.5h8a2 2 0 012 2v5.8a2 2 0 01-2 2H8.5l-3.2 2.6v-2.6H6a2 2 0 01-2-2V5.5z" stroke-linejoin="round"/><circle cx="7.8" cy="8.4" r=".8" fill="currentColor"/><circle cx="10" cy="8.4" r=".8" fill="currentColor"/><circle cx="12.2" cy="8.4" r=".8" fill="currentColor"/></svg>
        </span>
        <span class="recent-row-title">${escapeHtml(t.title)}</span>
        <span class="recent-row-meta">${escapeHtml(tok)}</span>
      `;
      row.addEventListener("click", () => selectThread(t.thread_id));
      el.recentActivityList.appendChild(row);
    });
  }

  function renderThreads() {
    renderRecentActivity();
    const query = el.threadSearch.value.trim().toLowerCase();
    const filtered = state.threads.filter(
      (t) =>
        t.title.toLowerCase().includes(query) ||
        t.preview.toLowerCase().includes(query) ||
        t.thread_id.toLowerCase().includes(query)
    );
    el.threadCount.textContent = state.threads.length;
    el.telThreads.textContent = state.threads.length;
    el.bentoSavedChats.textContent = state.threads.length;

    if (!filtered.length) {
      el.threadsList.innerHTML = `<div class="threads-empty">${
        state.threads.length ? "No matching sessions" : "No saved conversations yet"
      }</div>`;
      return;
    }

    el.threadsList.innerHTML = "";
    filtered.forEach((thread) => {
      const item = document.createElement("div");
      item.className = `thread-item ${thread.thread_id === state.threadId ? "active" : ""}`;
      item.setAttribute("role", "listitem");

      const body = document.createElement("div");
      body.className = "thread-item-body";
      const tokText = thread.total_tokens ? ` · ${thread.total_tokens.toLocaleString()} tok` : "";
      body.innerHTML = `
        <div class="thread-item-title">${escapeHtml(thread.title)}</div>
        <div class="thread-item-meta">${thread.message_count} msgs${tokText}</div>
      `;
      body.addEventListener("click", () => {
        closeConversationsModal();
        selectThread(thread.thread_id);
      });

      const actions = document.createElement("div");
      actions.className = "thread-actions";

      const renameBtn = document.createElement("button");
      renameBtn.className = "thread-action-btn";
      renameBtn.title = "Rename conversation";
      renameBtn.innerHTML = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M11.3 2.7a1.4 1.4 0 012 2L5.6 12.4l-2.8.8.8-2.8 7.7-7.7z" stroke-linejoin="round"/></svg>`;
      renameBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        renameThreadFlow(thread.thread_id, thread.title);
      });

      const delBtn = document.createElement("button");
      delBtn.className = "thread-action-btn danger";
      delBtn.title = "Delete conversation";
      delBtn.innerHTML = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3.5 4.5h9M6.5 4.5V3h3v1.5M5 4.5l.6 8.2h4.8l.6-8.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
      delBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const ok = await confirmDialog({
          title: "Delete Conversation",
          message: `Remove "${thread.title}" from the local SQLite database?`,
          confirmLabel: "Delete",
        });
        if (!ok) return;
        await fetch(`/api/threads/${encodeURIComponent(thread.thread_id)}`, { method: "DELETE" });
        if (state.threadId === thread.thread_id) startNewChat();
        await Promise.all([fetchThreads(), fetchUsage()]);
        showToast("Conversation deleted");
      });

      actions.appendChild(renameBtn);
      actions.appendChild(delBtn);
      item.appendChild(body);
      item.appendChild(actions);
      el.threadsList.appendChild(item);
    });
  }

  function openConversationsModal() {
    el.threadSearch.value = "";
    renderThreads();
    el.conversationsModal.classList.remove("hidden");
    el.threadSearch.focus();
  }

  function closeConversationsModal() {
    el.conversationsModal.classList.add("hidden");
  }

  function renderMessages() {
    const hasMessages = state.messages.length > 0;
    el.emptyState.classList.toggle("hidden", hasMessages);
    el.messagesList.classList.toggle("hidden", !hasMessages);
    updateHeaderSession();
    updateTopbarState();
    updateActiveChatTokenCounters();

    if (!hasMessages) {
      el.messagesList.innerHTML = "";
      return;
    }

    el.messagesList.innerHTML = "";
    state.messages.forEach((msg, index) => {
      const isLast = index === state.messages.length - 1;
      el.messagesList.appendChild(buildMessageNode(msg, isLast && state.isStreaming, isLast));
    });
    scrollToBottom();
  }

  function buildMessageNode(msg, isStreamingTarget = false, isLastMessage = false) {
    const row = document.createElement("div");
    row.className = `msg-row ${msg.role}`;

    if (msg.role === "user") {
      row.innerHTML = `
        <div class="msg-header">
          <span class="msg-role-badge">You</span>
        </div>
        <div class="msg-bubble-user">${escapeHtml(msg.content)}</div>
      `;
      return row;
    }

    const modeBadge = msg.mode === "rag"
      ? `<span class="msg-mode-pill rag">RAG${msg.sources?.length ? ` · ${msg.sources.length} sources` : ""}</span>`
      : `<span class="msg-mode-pill">Chat</span>`;

    const latencyBadge = msg.durationMs
      ? `<span class="msg-latency">${(msg.durationMs / 1000).toFixed(2)}s</span>`
      : "";

    const tokenBadge = msg.usage && msg.usage.total_tokens
      ? `<span class="msg-tokens" title="Input: ${msg.usage.input_tokens || 0} · Output: ${msg.usage.output_tokens || 0}${msg.usage.reasoning_tokens ? ` · Reasoning: ${msg.usage.reasoning_tokens}` : ""}">${msg.usage.total_tokens.toLocaleString()} tok</span>`
      : "";

    const traceHtml = isStreamingTarget && state.streamStatusLabel
      ? `<div class="status-trace"><span class="trace-dot"></span><span>${escapeHtml(state.streamStatusLabel)}</span></div>`
      : "";

    const card = document.createElement("div");
    card.className = "msg-assistant-card";
    card.innerHTML = `
      <div class="msg-header">
        <span class="msg-role-badge">Logic AI</span>
        ${modeBadge}
        ${latencyBadge}
        ${tokenBadge}
      </div>
      ${traceHtml}
      <div class="msg-content ${isStreamingTarget ? "typing-cursor" : ""}">${renderMarkdown(msg.content, msg.sources?.length || 0)}</div>
    `;

    if (msg.sources && msg.sources.length) {
      const details = document.createElement("details");
      details.className = "msg-sources-details";
      details.innerHTML = `
        <summary>Retrieved ${msg.sources.length} source excerpt${msg.sources.length > 1 ? "s" : ""}</summary>
        <div class="msg-sources-list">
          ${msg.sources
            .map((s) => {
              const pageTag = s.page ? ` · p.${s.page}` : "";
              const scoreTag = s.score !== null && s.score !== undefined ? `dist ${s.score}` : "MMR";
              return `
              <div class="source-snippet">
                <div class="source-snippet-head"><span>[${s.index}] ${escapeHtml(s.source || "Document")}${pageTag}</span><span>${scoreTag}</span></div>
                <div>${escapeHtml(s.content)}</div>
              </div>`;
            })
            .join("")}
        </div>
      `;
      card.appendChild(details);
    }

    if (!isStreamingTarget && msg.content) {
      const actions = document.createElement("div");
      actions.className = "msg-actions";

      const copyBtn = document.createElement("button");
      copyBtn.className = "msg-action-btn";
      copyBtn.textContent = "Copy response";
      copyBtn.addEventListener("click", () => {
        navigator.clipboard.writeText(msg.content);
        copyBtn.textContent = "Copied";
        setTimeout(() => (copyBtn.textContent = "Copy response"), 1500);
      });
      actions.appendChild(copyBtn);

      if (isLastMessage && state.messages.length >= 2) {
        const regenBtn = document.createElement("button");
        regenBtn.className = "msg-action-btn";
        regenBtn.textContent = "Regenerate";
        regenBtn.addEventListener("click", regenerateLastTurn);
        actions.appendChild(regenBtn);
      }

      card.appendChild(actions);
    }

    row.appendChild(card);
    return row;
  }

  function scrollToBottom() {
    el.chatScroll.scrollTop = el.chatScroll.scrollHeight;
  }

  async function fetchHealth() {
    try {
      const res = await fetch("/api/health");
      if (!res.ok) return;
      const data = await res.json();
      el.modelLabel.textContent = data.model;
      el.telModel.textContent = data.model;
      el.telEmbed.textContent = data.embedding_model;
      el.telDb.textContent = `${data.db_path} (SQLite)`;
    } catch {
      // ignore
    }
  }

  async function fetchThreads() {
    try {
      const res = await fetch("/api/threads");
      if (!res.ok) return;
      const data = await res.json();
      state.threads = data.threads || [];
      renderThreads();
      updateHeaderSession();
    } catch {
      showToast("Failed to load conversation history", "error");
    }
  }

  async function fetchRagStatus() {
    try {
      const res = await fetch(`/api/rag/status?session_id=${encodeURIComponent(state.sessionId)}`);
      if (!res.ok) return;
      state.ragState = await res.json();
      syncRagUI();
    } catch {
      // ignore
    }
  }

  async function fetchUsage() {
    try {
      const res = await fetch("/api/usage");
      if (!res.ok) return;
      renderUsageDashboard(await res.json());
    } catch {
      // ignore
    }
  }

  function renderUsageDashboard(data) {
    const total = Number(data.total_tokens || 0);
    const input = Number(data.input_tokens || 0);
    const output = Number(data.output_tokens || 0);
    const reasoning = Number(data.reasoning_tokens || 0);
    const turns = Number(data.total_turns || 0);
    const avgMs = Number(data.avg_duration_ms || 0);

    el.bentoTotalQueries.textContent = turns.toLocaleString();
    el.bentoTotalTokens.textContent = total >= 1000 ? `${(total / 1000).toFixed(1)}k` : total.toLocaleString();
    el.bentoAvgLatency.textContent = avgMs > 0 ? `${(avgMs / 1000).toFixed(1)}s` : "—";
    renderBreakdownCard(data);

    el.usageTotalTokens.textContent = total.toLocaleString();
    el.usageInputTokens.textContent = input.toLocaleString();
    el.usageOutputTokens.textContent = output.toLocaleString();
    el.usageReasoningTokens.textContent = reasoning.toLocaleString();
    el.usageTotalTurns.textContent = turns.toLocaleString();
    el.insLifetimeTokens.textContent = `${total.toLocaleString()} tok`;

    const chatMode = data.by_mode?.chat || { turns: 0, total_tokens: 0 };
    const ragMode = data.by_mode?.rag || { turns: 0, total_tokens: 0 };
    el.usageChatSummary.textContent = `${chatMode.turns} turns · ${Number(chatMode.total_tokens).toLocaleString()} tok`;
    el.usageRagSummary.textContent = `${ragMode.turns} turns · ${Number(ragMode.total_tokens).toLocaleString()} tok`;
    el.usageAvgLatency.textContent = avgMs > 0 ? `${(avgMs / 1000).toFixed(2)}s` : "—";

    const rows = data.by_thread || [];
    if (!rows.length) {
      el.usageThreadsTbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:14px;">No token usage recorded yet</td></tr>`;
      return;
    }
    el.usageThreadsTbody.innerHTML = rows
      .map(
        (r) => `
        <tr>
          <td>${escapeHtml(r.title)}</td>
          <td class="num">${r.turns}</td>
          <td class="num">${Number(r.input_tokens).toLocaleString()}</td>
          <td class="num">${Number(r.output_tokens).toLocaleString()}</td>
          <td class="num">${Number(r.reasoning_tokens).toLocaleString()}</td>
          <td class="num"><strong>${Number(r.total_tokens).toLocaleString()}</strong></td>
        </tr>`
      )
      .join("");
  }

  async function selectThread(threadId) {
    if (state.isStreaming) return;
    state.threadId = threadId;
    state.draftTitle = null;
    switchView("chat");
    closeMobileSidebar();
    try {
      const res = await fetch(`/api/threads/${encodeURIComponent(threadId)}`);
      const data = await res.json();
      state.messages = (data.messages || []).map((m) => ({
        role: m.role,
        content: m.content,
        mode: "chat",
        usage: m.usage || null,
      }));
      renderThreads();
      renderMessages();
    } catch {
      showToast("Could not load conversation", "error");
    }
  }

  function startNewChat() {
    if (state.isStreaming) return;
    state.threadId = generateUuid();
    state.draftTitle = null;
    state.messages = [];
    switchView("chat");
    renderThreads();
    renderMessages();
    el.promptInput.focus();
  }

  async function uploadDocuments(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    for (const file of files) {
      const ext = file.name.split(".").pop().toLowerCase();
      if (!["pdf", "txt", "md"].includes(ext)) {
        showToast(`Skipped ${file.name} (PDF, TXT, MD only)`, "error");
        continue;
      }

      const formData = new FormData();
      formData.append("file", file);
      formData.append("session_id", state.sessionId);
      formData.append("chunk_size", String(state.params.chunkSize));
      formData.append("chunk_overlap", String(state.params.chunkOverlap));

      showToast(`Indexing ${file.name}...`);

      try {
        const res = await fetch("/api/rag/upload", { method: "POST", body: formData });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Indexing failed");
        state.ragState = data;
        state.useRag = true;
        syncRagUI();
        showToast(`Added ${file.name} (${data.total_chunks} active chunks)`, "success");
      } catch (err) {
        await fetchRagStatus();
        showToast(err.message || `Failed to index ${file.name}`, "error");
      }
    }
  }

  async function toggleDoc(docId, enabled) {
    try {
      const res = await fetch(`/api/rag/docs/${encodeURIComponent(docId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: state.sessionId, enabled }),
      });
      if (!res.ok) throw new Error("Toggle failed");
      state.ragState = await res.json();
      syncRagUI();
    } catch {
      showToast("Failed to update document status", "error");
    }
  }

  async function deleteDoc(docId, filename) {
    try {
      const res = await fetch(
        `/api/rag/docs/${encodeURIComponent(docId)}?session_id=${encodeURIComponent(state.sessionId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error("Delete failed");
      state.ragState = await res.json();
      syncRagUI();
      showToast(`Removed ${filename}`);
    } catch {
      showToast("Failed to remove document", "error");
    }
  }

  async function clearAllDocuments() {
    try {
      const res = await fetch(`/api/rag?session_id=${encodeURIComponent(state.sessionId)}`, { method: "DELETE" });
      state.ragState = await res.json();
      state.latestSources = [];
      syncRagUI();
      showToast("Knowledge Base cleared");
    } catch {
      showToast("Failed to clear Knowledge Base", "error");
    }
  }

  async function runRagExplorerSearch() {
    const query = el.ragSearchInput.value.trim();
    if (!query || state.ragState.enabled_count === 0) return;
    el.ragSearchResults.innerHTML = `<div class="inspector-empty">Searching active documents...</div>`;
    try {
      const res = await fetch("/api/rag/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query,
          session_id: state.sessionId,
          k: Number(state.params.topK),
          search_type: state.params.searchType,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Search failed");
      if (!data.results.length) {
        el.ragSearchResults.innerHTML = `<div class="inspector-empty">No matching chunks found.</div>`;
        return;
      }
      el.ragSearchResults.innerHTML = data.results
        .map((r) => {
          const pageTag = r.page ? ` · p.${r.page}` : "";
          const scoreTag = r.score !== null && r.score !== undefined ? `L2 Distance: ${r.score}` : "MMR Ranked";
          return `
          <div class="chunk-card">
            <div class="chunk-card-meta"><span>[${r.index}] ${escapeHtml(r.source)}${pageTag}</span><span>${scoreTag}</span></div>
            <div>${escapeHtml(r.content)}</div>
          </div>`;
        })
        .join("");
    } catch (err) {
      el.ragSearchResults.innerHTML = `<div class="inspector-empty">${escapeHtml(err.message)}</div>`;
    }
  }

  function setStreamingState(streaming) {
    state.isStreaming = streaming;
    el.appShell.classList.toggle("is-streaming", streaming);
    el.btnSend.classList.toggle("streaming", streaming);
    el.iconSend.classList.toggle("hidden", streaming);
    el.iconStop.classList.toggle("hidden", !streaming);
    el.btnSend.title = streaming ? "Stop generating" : "Send message";
  }

  async function sendMessage(overrideText = null) {
    if (state.isStreaming) {
      state.abortController?.abort();
      return;
    }

    const text = (overrideText !== null ? overrideText : el.promptInput.value).trim();
    if (!text) return;

    if (overrideText === null) {
      el.promptInput.value = "";
      autoResizeTextarea();
    }

    const usingRag = Boolean(state.ragState.enabled_count > 0 && state.useRag);
    state.messages.push({ role: "user", content: text });
    const assistantMsg = {
      role: "assistant",
      content: "",
      mode: usingRag ? "rag" : "chat",
      sources: [],
      durationMs: null,
      usage: null,
    };
    state.messages.push(assistantMsg);
    state.streamStatusLabel = usingRag ? "Searching Knowledge Base..." : "Connecting to LangGraph...";

    setStreamingState(true);
    renderMessages();

    const controller = new AbortController();
    state.abortController = controller;

    try {
      const res = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          thread_id: state.threadId,
          message: text,
          use_rag: usingRag,
          session_id: state.sessionId,
          temperature: Number(state.params.temperature),
          max_tokens: Number(state.params.maxTokens),
          system_prompt: state.params.systemPrompt,
          top_k: Number(state.params.topK),
          search_type: state.params.searchType,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Server error (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let streamDone = false;

      while (!streamDone) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() || "";

        for (const frame of frames) {
          const lines = frame.split(/\r?\n/);
          let eventType = "message";
          let dataStr = "";
          for (const line of lines) {
            if (line.startsWith("event:")) eventType = line.slice(6).trim();
            else if (line.startsWith("data:")) dataStr += line.slice(5).trim();
          }
          if (!dataStr) continue;

          const payload = JSON.parse(dataStr);
          if (eventType === "status") {
            state.streamStatusLabel = payload.label || "";
            updateStreamingStatusDom();
          } else if (eventType === "sources") {
            assistantMsg.sources = payload.sources || [];
            state.latestSources = assistantMsg.sources;
            renderInspectorSources();
          } else if (eventType === "token") {
            assistantMsg.content += payload.delta || "";
            updateStreamingMessageDom(assistantMsg);
          } else if (eventType === "done") {
            assistantMsg.durationMs = payload.duration_ms || null;
            if (payload.usage && payload.usage.total_tokens > 0) {
              assistantMsg.usage = payload.usage;
            }
            streamDone = true;
            reader.cancel().catch(() => {});
            break;
          } else if (eventType === "error") {
            throw new Error(payload.detail || "Generation failed");
          }
        }
      }
    } catch (err) {
      if (err.name === "AbortError") {
        if (!assistantMsg.content) assistantMsg.content = "*Generation stopped.*";
      } else {
        assistantMsg.content = assistantMsg.content
          ? `${assistantMsg.content}\n\n> **Error:** ${err.message}`
          : `> **Error:** ${err.message}`;
        showToast(err.message, "error");
      }
    } finally {
      state.streamStatusLabel = "";
      setStreamingState(false);
      state.abortController = null;
      renderMessages();
      await Promise.all([fetchThreads(), fetchUsage()]);
    }
  }

  function regenerateLastTurn() {
    if (state.isStreaming || state.messages.length < 2) return;
    const lastUser = [...state.messages].reverse().find((m) => m.role === "user");
    if (!lastUser) return;
    sendMessage(lastUser.content);
  }

  function updateStreamingStatusDom() {
    const rows = el.messagesList.querySelectorAll(".msg-row.assistant");
    const lastRow = rows[rows.length - 1];
    if (!lastRow) return;
    const traceEl = lastRow.querySelector(".status-trace span:last-child");
    if (traceEl) traceEl.textContent = state.streamStatusLabel;
  }

  function updateStreamingMessageDom(assistantMsg) {
    const rows = el.messagesList.querySelectorAll(".msg-row.assistant");
    const lastRow = rows[rows.length - 1];
    if (!lastRow) return;
    const contentNode = lastRow.querySelector(".msg-content");
    if (contentNode) {
      contentNode.innerHTML = renderMarkdown(assistantMsg.content, assistantMsg.sources?.length || 0);
    }
    scrollToBottom();
  }

  function exportConversation(format = "md") {
    if (!state.messages.length) {
      showToast("Start a conversation before exporting.");
      return;
    }
    const title = el.activeSessionTitle.textContent || "logic-ai-session";
    const safeName = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "session";
    let content;
    let mime;
    let ext;
    if (format === "json") {
      content = JSON.stringify({ thread_id: state.threadId, title, messages: state.messages }, null, 2);
      mime = "application/json";
      ext = "json";
    } else {
      const lines = [`# ${title}`, `Thread ID: \`${state.threadId}\``, ""];
      state.messages.forEach((m) => {
        lines.push(m.role === "user" ? "## You" : `## Logic AI (${(m.mode || "chat").toUpperCase()})`);
        lines.push(m.content || "");
        lines.push("");
      });
      content = lines.join("\n");
      mime = "text/markdown";
      ext = "md";
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeName}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${safeName}.${ext}`, "success");
  }

  function getPaletteEntries(query) {
    const commands = [
      { label: "New Chat Session", tag: "Action", run: startNewChat },
      { label: "Browse All Conversations", tag: "History", run: openConversationsModal },
      { label: "Rename Current Conversation", tag: "Action", run: () => renameThreadFlow(state.threadId, el.activeSessionTitle.textContent) },
      { label: "Upload Documents to Knowledge Base", tag: "RAG", run: () => el.fileInput.click() },
      { label: "Switch to Chat Workspace", tag: "View", run: () => switchView("chat") },
      { label: "Switch to Knowledge Base", tag: "View", run: () => switchView("knowledge") },
      { label: "Switch to Settings & Token Usage", tag: "View", run: () => switchView("settings") },
      { label: "Export Conversation as Markdown", tag: "Export", run: () => exportConversation("md") },
      { label: "Export Conversation as JSON", tag: "Export", run: () => exportConversation("json") },
      { label: "Toggle Light / Dark Theme", tag: "Theme", run: () => applyTheme(state.theme === "dark" ? "light" : "dark") },
    ];
    if (state.ragState.enabled_count > 0) {
      commands.unshift({
        label: "Summarize Active Knowledge Base Documents",
        tag: "Quick RAG",
        run: () => {
          switchView("chat");
          sendMessage("Provide a structured executive summary of the active documents with citations.");
        },
      });
    }
    const threadEntries = state.threads.map((t) => ({
      label: `Open: ${t.title}`,
      tag: `${t.message_count} msgs`,
      run: () => selectThread(t.thread_id),
    }));
    const all = [...commands, ...threadEntries];
    const q = query.trim().toLowerCase();
    return q ? all.filter((item) => item.label.toLowerCase().includes(q) || item.tag.toLowerCase().includes(q)) : all;
  }

  function renderPalette() {
    const entries = getPaletteEntries(el.paletteInput.value);
    state.paletteSelection = Math.min(state.paletteSelection, Math.max(0, entries.length - 1));
    el.paletteList.innerHTML = "";
    if (!entries.length) {
      el.paletteList.innerHTML = `<div class="threads-empty">No matching commands or conversations</div>`;
      return;
    }
    entries.forEach((entry, idx) => {
      const btn = document.createElement("button");
      btn.className = `palette-item ${idx === state.paletteSelection ? "selected" : ""}`;
      btn.innerHTML = `<span>${escapeHtml(entry.label)}</span><span class="palette-item-tag">${escapeHtml(entry.tag)}</span>`;
      btn.addEventListener("click", () => {
        closePalette();
        entry.run();
      });
      el.paletteList.appendChild(btn);
    });
  }

  function openPalette() {
    state.paletteOpen = true;
    state.paletteSelection = 0;
    el.paletteInput.value = "";
    el.commandPalette.classList.remove("hidden");
    renderPalette();
    el.paletteInput.focus();
  }

  function closePalette() {
    state.paletteOpen = false;
    el.commandPalette.classList.add("hidden");
  }

  function autoResizeTextarea() {
    el.promptInput.style.height = "auto";
    el.promptInput.style.height = `${Math.min(el.promptInput.scrollHeight, 150)}px`;
  }

  const MOBILE_BREAKPOINT = 860;
  const PHONE_BREAKPOINT = 560;
  let lastIsMobile = window.innerWidth <= MOBILE_BREAKPOINT;

  function syncResponsiveLayout(force = false) {
    if (el.promptInput) {
      el.promptInput.placeholder =
        window.innerWidth <= PHONE_BREAKPOINT
          ? "Enter your message here!"
          : "Ask Logic AI anything... (Enter to send, Shift+Enter for newline)";
    }

    const isMobile = window.innerWidth <= MOBILE_BREAKPOINT;
    if (!force && isMobile === lastIsMobile) return;
    lastIsMobile = isMobile;

    if (isMobile) {
      el.sidebar.classList.add("collapsed");
      el.mobileBackdrop.classList.add("hidden");
      el.btnExpandSidebar.classList.remove("hidden");
    } else {
      el.sidebar.classList.remove("collapsed");
      el.mobileBackdrop.classList.add("hidden");
      el.btnExpandSidebar.classList.add("hidden");
    }
  }

  function closeMobileSidebar() {
    if (window.innerWidth <= MOBILE_BREAKPOINT) {
      el.sidebar.classList.add("collapsed");
      el.mobileBackdrop.classList.add("hidden");
      el.btnExpandSidebar.classList.remove("hidden");
    }
  }

  function setupEventListeners() {
    el.btnCollapseSidebar.addEventListener("click", () => {
      el.sidebar.classList.add("collapsed");
      el.btnExpandSidebar.classList.remove("hidden");
      el.mobileBackdrop.classList.add("hidden");
    });

    el.btnExpandSidebar.addEventListener("click", () => {
      el.sidebar.classList.remove("collapsed");
      el.btnExpandSidebar.classList.add("hidden");
      if (window.innerWidth <= MOBILE_BREAKPOINT) el.mobileBackdrop.classList.remove("hidden");
    });

    window.addEventListener("resize", () => syncResponsiveLayout(false));

    el.mobileBackdrop.addEventListener("click", closeMobileSidebar);
    el.btnNewChat.addEventListener("click", startNewChat);
    el.btnBackHome.addEventListener("click", startNewChat);
    el.btnOpenPalette.addEventListener("click", openPalette);
    el.btnExportChat.addEventListener("click", () => exportConversation("md"));
    el.pillModel.addEventListener("click", () => switchView("settings"));

    el.btnRenameActive.addEventListener("click", () =>
      renameThreadFlow(state.threadId, el.activeSessionTitle.textContent)
    );
    el.activeSessionTitle.addEventListener("click", () =>
      renameThreadFlow(state.threadId, el.activeSessionTitle.textContent)
    );

    // Bento Home Dashboard Actions
    el.btnHeroStartChat.addEventListener("click", () => el.promptInput.focus());
    el.btnHeroKbJump.addEventListener("click", () => switchView("knowledge"));
    el.btnHeroPalette.addEventListener("click", openPalette);
    el.btnSidebarHistory.addEventListener("click", () => {
      closeMobileSidebar();
      openConversationsModal();
    });

    el.btnViewAllChats.addEventListener("click", openConversationsModal);
    el.btnCloseConversations.addEventListener("click", closeConversationsModal);
    el.conversationsModal.addEventListener("click", (e) => {
      if (e.target === el.conversationsModal) closeConversationsModal();
    });

    el.navItems.forEach((btn) => {
      btn.addEventListener("click", () => {
        switchView(btn.dataset.view);
        closeMobileSidebar();
      });
    });

    el.threadSearch.addEventListener("input", renderThreads);

    el.btnResetDb.addEventListener("click", async () => {
      const ok = await confirmDialog({
        title: "Reset Local Database",
        message: "This will permanently delete all saved conversations from data/chatbot.db. Continue?",
        confirmLabel: "Wipe Database",
      });
      if (!ok) return;
      await fetch("/api/threads", { method: "DELETE" });
      state.threads = [];
      startNewChat();
      await Promise.all([fetchThreads(), fetchUsage()]);
      showToast("Database cleared", "success");
    });

    el.btnResetUsage.addEventListener("click", async () => {
      const ok = await confirmDialog({
        title: "Reset Token Usage Stats",
        message: "Clear recorded token usage history from the analytics dashboard? Saved chats will not be deleted.",
        confirmLabel: "Reset Stats",
      });
      if (!ok) return;
      const res = await fetch("/api/usage", { method: "DELETE" });
      if (res.ok) renderUsageDashboard(await res.json());
      showToast("Usage stats cleared", "success");
    });

    el.btnThemeToggle.addEventListener("click", () => {
      applyTheme(state.theme === "dark" ? "light" : "dark");
    });

    const toggleInspector = () => {
      const collapsed = el.inspector.classList.toggle("collapsed");
      el.btnToggleInspector.classList.toggle("active", !collapsed);
    };
    el.btnToggleInspector.addEventListener("click", toggleInspector);
    el.btnCloseInspector.addEventListener("click", toggleInspector);
    el.btnInsViewFile.addEventListener("click", () => switchView("knowledge"));
    el.btnManageDocsInline.addEventListener("click", () => switchView("knowledge"));

    el.quickRagChips.forEach((chip) => {
      chip.addEventListener("click", () => sendMessage(chip.dataset.ragPrompt));
    });

    el.btnAttach.addEventListener("click", () => el.fileInput.click());
    el.btnHomeBrowse.addEventListener("click", (e) => {
      e.stopPropagation();
      el.fileInput.click();
    });
    el.btnHomeDropBrowse.addEventListener("click", (e) => {
      e.stopPropagation();
      el.fileInput.click();
    });
    el.homeDropzone.addEventListener("click", () => el.fileInput.click());
    el.btnKnowledgeUpload.addEventListener("click", () => el.fileInput.click());
    el.knowledgeDropzone.addEventListener("click", () => el.fileInput.click());
    el.inspectorDropzone.addEventListener("click", () => el.fileInput.click());

    el.fileInput.addEventListener("change", (e) => {
      if (e.target.files?.length) uploadDocuments(e.target.files);
      el.fileInput.value = "";
    });

    const syncRagToggle = (checked) => {
      state.useRag = checked;
      syncRagUI();
    };
    el.toggleUseRag.addEventListener("change", (e) => syncRagToggle(e.target.checked));
    el.inspectorRagCheckbox.addEventListener("change", (e) => syncRagToggle(e.target.checked));

    el.btnKnowledgeClear.addEventListener("click", clearAllDocuments);
    el.btnInspectorClearAll.addEventListener("click", clearAllDocuments);

    el.btnRagSearch.addEventListener("click", runRagExplorerSearch);
    el.ragSearchInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") runRagExplorerSearch();
    });

    el.segBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.params.searchType = btn.dataset.searchType;
        saveParams();
        syncRagUI();
      });
    });

    el.promptInput.addEventListener("input", autoResizeTextarea);
    el.promptInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });
    el.btnSend.addEventListener("click", () => sendMessage());

    el.messagesList.addEventListener("click", (e) => {
      const copyBtn = e.target.closest(".code-copy-btn");
      if (copyBtn) {
        const codeEl = copyBtn.closest(".code-block-wrap")?.querySelector("pre code");
        if (!codeEl) return;
        navigator.clipboard.writeText(codeEl.textContent || "");
        copyBtn.textContent = "Copied";
        setTimeout(() => (copyBtn.textContent = "Copy"), 1500);
        return;
      }
      const citeBtn = e.target.closest(".cite-chip");
      if (citeBtn) {
        const idx = citeBtn.dataset.citeIndex;
        if (idx) focusCitationInInspector(idx);
      }
    });

    el.settingSystemPrompt.addEventListener("input", (e) => {
      state.params.systemPrompt = e.target.value;
      saveParams();
    });
    el.settingTemperature.addEventListener("input", (e) => {
      state.params.temperature = parseFloat(e.target.value);
      saveParams();
    });
    el.settingMaxTokens.addEventListener("input", (e) => {
      state.params.maxTokens = parseInt(e.target.value, 10);
      saveParams();
    });
    el.settingTopK.addEventListener("input", (e) => {
      state.params.topK = parseInt(e.target.value, 10);
      saveParams();
    });
    el.settingChunkSize.addEventListener("input", (e) => {
      state.params.chunkSize = parseInt(e.target.value, 10);
      saveParams();
    });
    el.settingChunkOverlap.addEventListener("input", (e) => {
      state.params.chunkOverlap = parseInt(e.target.value, 10);
      saveParams();
    });
    el.btnResetParams.addEventListener("click", () => {
      state.params = { ...DEFAULT_PARAMS };
      saveParams();
      syncRagUI();
      showToast("Parameters restored to defaults");
    });

    el.commandPalette.addEventListener("click", (e) => {
      if (e.target === el.commandPalette) closePalette();
    });
    el.paletteInput.addEventListener("input", () => {
      state.paletteSelection = 0;
      renderPalette();
    });
    el.paletteInput.addEventListener("keydown", (e) => {
      const entries = getPaletteEntries(el.paletteInput.value);
      if (e.key === "ArrowDown") {
        e.preventDefault();
        state.paletteSelection = (state.paletteSelection + 1) % Math.max(1, entries.length);
        renderPalette();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        state.paletteSelection = (state.paletteSelection - 1 + Math.max(1, entries.length)) % Math.max(1, entries.length);
        renderPalette();
      } else if (e.key === "Enter" && entries[state.paletteSelection]) {
        e.preventDefault();
        closePalette();
        entries[state.paletteSelection].run();
      } else if (e.key === "Escape") {
        closePalette();
      }
    });

    let dragCounter = 0;
    window.addEventListener("dragenter", (e) => {
      if (e.dataTransfer?.types?.includes("Files")) {
        dragCounter++;
        el.dropOverlay.classList.remove("hidden");
      }
    });
    window.addEventListener("dragleave", () => {
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) el.dropOverlay.classList.add("hidden");
    });
    window.addEventListener("dragover", (e) => e.preventDefault());
    window.addEventListener("drop", (e) => {
      e.preventDefault();
      dragCounter = 0;
      el.dropOverlay.classList.add("hidden");
      if (e.dataTransfer?.files?.length) uploadDocuments(e.dataTransfer.files);
    });

    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        state.paletteOpen ? closePalette() : openPalette();
      } else if (e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        startNewChat();
      } else if (e.key === "Escape") {
        if (state.paletteOpen) closePalette();
        closeConversationsModal();
      }
    });
  }

  async function init() {
    updateGreeting();
    applyTheme(state.theme);
    syncResponsiveLayout(true);
    syncParamsUI();
    setupEventListeners();
    await Promise.all([fetchHealth(), fetchThreads(), fetchRagStatus(), fetchUsage()]);
    renderBreakdownCard();
    renderMessages();
  }

  init();
})();
