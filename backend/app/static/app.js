/**
 * Aplicação Frontend - Sistema de Manuais e Procedimentos Corporativos
 * MVP Portável e Auto-Hospedado
 */

// Simple robust Markdown Parser & Serializer for Round-Trip
const MarkdownConverter = {
  toHtml(md) {
    if (!md) return "";
    let html = md;

    // Code blocks
    html = html.replace(/```([a-z]*)\n([\s\S]*?)```/g, (match, lang, code) => {
      return `<pre><code class="language-${lang}">${escapeHtml(code.trim())}</code></pre>`;
    });

    // Inline code
    html = html.replace(/`([^`]+)`/g, "<code>$1</code>");

    // Images: ![alt](url) -> Deve ser processado ANTES de links normais
    html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (match, alt, src) => {
      const cleanAlt = escapeHtml(alt || "Imagem do procedimento");
      return `<div class="doc-img-wrapper"><img src="${src}" alt="${cleanAlt}" class="doc-inline-img" loading="lazy" /><span class="doc-img-caption">${cleanAlt}</span></div>`;
    });

    // Links: [text](url)
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

    // Headings
    html = html.replace(/^### (.*$)/gim, "<h3>$1</h3>");
    html = html.replace(/^## (.*$)/gim, "<h2>$1</h2>");
    html = html.replace(/^# (.*$)/gim, "<h1>$1</h1>");

    // Blockquotes & Callouts
    html = html.replace(/^\> (.*$)/gim, "<blockquote>$1</blockquote>");

    // Bold & Italic
    html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    html = html.replace(/\*([^*]+)\*/g, "<em>$1</em>");

    // Horizontal Rule
    html = html.replace(/^---$/gim, "<hr/>");

    // Tables
    html = html.replace(/((?:\|[^\n]+\|\r?\n)+)/g, (tableText) => {
      const rows = tableText.trim().split(/\r?\n/).map(r => r.trim()).filter(Boolean);
      if (rows.length < 2) return tableText;

      let tableHtml = "<table>";
      let isHeader = true;

      for (let i = 0; i < rows.length; i++) {
        // Skip separator row |---|---|
        if (rows[i].match(/^\|(?:\s*:?-+:?\s*\|)+$/)) {
          isHeader = false;
          continue;
        }

        const cols = rows[i].split("|").slice(1, -1).map(c => c.trim());
        tableHtml += "<tr>";
        cols.forEach(col => {
          tableHtml += isHeader ? `<th>${col}</th>` : `<td>${col}</td>`;
        });
        tableHtml += "</tr>";
      }
      tableHtml += "</table>";
      return tableHtml;
    });

    // Unordered Lists
    html = html.replace(/^\s*[-*]\s+(.*$)/gim, "<li>$1</li>");
    html = html.replace(/((?:<li>.*<\/li>\s*)+)/gim, "<ul>$1</ul>");

    // Paragraphs (lines separated by double break)
    html = html.split(/\n{2,}/).map(para => {
      para = para.trim();
      if (!para) return "";
      if (
        para.startsWith("<h") ||
        para.startsWith("<pre") ||
        para.startsWith("<ul") ||
        para.startsWith("<table") ||
        para.startsWith("<blockquote") ||
        para.startsWith("<hr") ||
        para.startsWith("<div class=\"doc-img-wrapper\"") ||
        para.startsWith("<img")
      ) {
        return para;
      }
      return `<p>${para.replace(/\n/g, "<br/>")}</p>`;
    }).join("\n");

    return html;
  },

  toMarkdown(html) {
    if (!html) return "";
    let md = html;

    // Convert Images before stripping tags
    md = md.replace(/<div[^>]*class=["']doc-img-wrapper["'][^>]*>[\s\S]*?<img[^>]*src=["']([^"']+)["'][^>]*alt=["']([^"']*)["'][^>]*>[\s\S]*?<\/div>/gi, '\n![$2]($1)\n');
    md = md.replace(/<img[^>]*src=["']([^"']+)["'][^>]*alt=["']([^"']*)["'][^>]*>/gi, '\n![$2]($1)\n');
    md = md.replace(/<img[^>]*alt=["']([^"']*)["'][^>]*src=["']([^"']+)["'][^>]*>/gi, '\n![$1]($2)\n');
    md = md.replace(/<img[^>]*src=["']([^"']+)["'][^>]*>/gi, '\n![Imagem do procedimento]($1)\n');

    // Convert Headings
    md = md.replace(/<h1>(.*?)<\/h1>/gi, "\n# $1\n");
    md = md.replace(/<h2>(.*?)<\/h2>/gi, "\n## $1\n");
    md = md.replace(/<h3>(.*?)<\/h3>/gi, "\n### $1\n");

    // Convert Bold & Italic
    md = md.replace(/<strong>(.*?)<\/strong>/gi, "**$1**");
    md = md.replace(/<b>(.*?)<\/b>/gi, "**$1**");
    md = md.replace(/<em>(.*?)<\/em>/gi, "*$1*");
    md = md.replace(/<i>(.*?)<\/i>/gi, "*$1*");

    // Convert Blockquote
    md = md.replace(/<blockquote>(.*?)<\/blockquote>/gi, (m, c) => `\n> ${c.replace(/<br\s*\/?>/gi, " ")}\n`);

    // Convert Code Blocks
    md = md.replace(/<pre><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, (m, c) => `\n\`\`\`\n${unescapeHtml(c.trim())}\n\`\`\`\n`);
    md = md.replace(/<code>(.*?)<\/code>/gi, "`$1`");

    // Convert Tables
    md = md.replace(/<table>([\s\S]*?)<\/table>/gi, (m, tableContent) => {
      let result = "\n";
      const trs = tableContent.match(/<tr>([\s\S]*?)<\/tr>/gi) || [];
      trs.forEach((tr, idx) => {
        const ths = tr.match(/<th[^>]*>([\s\S]*?)<\/th>/gi);
        const tds = tr.match(/<td[^>]*>([\s\S]*?)<\/td>/gi);
        const cells = ths || tds || [];
        const cellTexts = cells.map(c => c.replace(/<\/?[^>]+(>|$)/g, "").trim());
        result += `| ${cellTexts.join(" | ")} |\n`;

        if (idx === 0) {
          result += `| ${cellTexts.map(() => "---").join(" | ")} |\n`;
        }
      });
      return result + "\n";
    });

    // Convert Lists
    md = md.replace(/<li>(.*?)<\/li>/gi, "- $1\n");
    md = md.replace(/<ul>([\s\S]*?)<\/ul>/gi, "$1\n");
    md = md.replace(/<ol>([\s\S]*?)<\/ol>/gi, "$1\n");

    // Line breaks and paragraphs
    md = md.replace(/<p>(.*?)<\/p>/gi, "\n$1\n");
    md = md.replace(/<br\s*\/?>/gi, "\n");
    md = md.replace(/<hr\s*\/?>/gi, "\n---\n");

    // Remove remaining HTML tags
    md = md.replace(/<[^>]+>/g, "");
    md = unescapeHtml(md);

    return md.trim();
  }
};

function escapeHtml(str) {
  if (str == null) return "";
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function unescapeHtml(str) {
  return str.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

// ==========================================================================
// DS Conhecimento — Modern Custom Select Component (Linear / Slite Style)
// ==========================================================================
const ModernSelect = {
  registry: new Map(),

  init(selectId) {
    const select = document.getElementById(selectId);
    if (!select) return;

    let existingWrapper = select.parentNode.querySelector(`.modern-select-wrapper[data-for="${selectId}"]`);
    if (existingWrapper) {
      this.sync(selectId);
      return;
    }

    // Hide native select visually while maintaining accessibility & form data
    select.style.position = "absolute";
    select.style.opacity = "0";
    select.style.pointerEvents = "none";
    select.style.width = "0";
    select.style.height = "0";
    select.style.margin = "0";
    select.style.padding = "0";
    select.style.border = "none";
    select.tabIndex = -1;

    const wrapper = document.createElement("div");
    wrapper.className = "modern-select-wrapper";
    wrapper.setAttribute("data-for", selectId);

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "modern-select-trigger";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");

    const labelSpan = document.createElement("span");
    labelSpan.className = "modern-select-label";

    const chevronSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    chevronSvg.setAttribute("class", "modern-select-chevron");
    chevronSvg.setAttribute("viewBox", "0 0 24 24");
    chevronSvg.setAttribute("width", "16");
    chevronSvg.setAttribute("height", "16");
    chevronSvg.setAttribute("fill", "none");
    chevronSvg.setAttribute("stroke", "currentColor");
    chevronSvg.setAttribute("stroke-width", "2");
    chevronSvg.setAttribute("stroke-linecap", "round");
    chevronSvg.setAttribute("stroke-linejoin", "round");
    chevronSvg.innerHTML = '<polyline points="6 9 12 15 18 9"/>';

    trigger.appendChild(labelSpan);
    trigger.appendChild(chevronSvg);

    const dropdown = document.createElement("div");
    dropdown.className = "modern-select-dropdown";
    dropdown.setAttribute("role", "listbox");

    wrapper.appendChild(trigger);
    wrapper.appendChild(dropdown);

    select.parentNode.insertBefore(wrapper, select.nextSibling);

    trigger.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const isOpen = wrapper.classList.contains("open");
      ModernSelect.closeAll();
      if (!isOpen) {
        wrapper.classList.add("open");
        trigger.setAttribute("aria-expanded", "true");
        // Ajusta direção de abertura (upwards se estiver próximo à borda inferior)
        const rect = trigger.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        if (spaceBelow < 220 && rect.top > 220) {
          dropdown.style.top = "auto";
          dropdown.style.bottom = "calc(100% + 4px)";
        } else {
          dropdown.style.top = "calc(100% + 4px)";
          dropdown.style.bottom = "auto";
        }
        const selOpt = dropdown.querySelector(".modern-select-option.selected");
        if (selOpt) {
          selOpt.scrollIntoView({ block: "nearest" });
        }
      }
    });

    trigger.addEventListener("keydown", (e) => {
      const isOpen = wrapper.classList.contains("open");
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!isOpen) {
          wrapper.classList.add("open");
          trigger.setAttribute("aria-expanded", "true");
          return;
        }
        const options = Array.from(dropdown.querySelectorAll(".modern-select-option"));
        const currentIndex = options.findIndex(o => o.classList.contains("selected"));
        let nextIndex = e.key === "ArrowDown" ? currentIndex + 1 : currentIndex - 1;
        if (nextIndex < 0) nextIndex = 0;
        if (nextIndex >= options.length) nextIndex = options.length - 1;
        if (options[nextIndex]) {
          options[nextIndex].click();
        }
      } else if (e.key === "Escape") {
        ModernSelect.closeAll();
      }
    });

    this.registry.set(selectId, { select, wrapper, trigger, labelSpan, dropdown });
    this.sync(selectId);
  },

  sync(selectId) {
    let entry = this.registry.get(selectId);
    if (!entry) {
      this.init(selectId);
      entry = this.registry.get(selectId);
      if (!entry) return;
    }

    const { select, trigger, labelSpan, dropdown, wrapper } = entry;
    dropdown.innerHTML = "";

    const options = Array.from(select.options);
    if (options.length === 0) {
      labelSpan.textContent = "Nenhuma opção disponível";
      return;
    }

    const formatLabelHtml = (text) => {
      const match = text.match(/^(.*?)(?:\s*\(([^)]+)\))?$/);
      if (match && match[2]) {
        return `<span class="option-title">${escapeHtml(match[1].trim())}</span><span class="option-badge">${escapeHtml(match[2].trim())}</span>`;
      }
      return `<span class="option-title">${escapeHtml(text)}</span>`;
    };

    let selectedOption = options.find(o => o.value === select.value) || options.find(o => o.selected) || options[0];
    labelSpan.innerHTML = formatLabelHtml(selectedOption.textContent);

    options.forEach((opt) => {
      const isSelected = opt.value === select.value || (!select.value && opt === selectedOption);
      const optDiv = document.createElement("div");
      optDiv.className = `modern-select-option ${isSelected ? "selected" : ""}`;
      optDiv.setAttribute("role", "option");
      optDiv.setAttribute("aria-selected", isSelected ? "true" : "false");
      optDiv.setAttribute("data-value", opt.value);

      const contentDiv = document.createElement("div");
      contentDiv.className = "option-content";
      contentDiv.innerHTML = formatLabelHtml(opt.textContent);

      const checkSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      checkSvg.setAttribute("class", "option-check");
      checkSvg.setAttribute("viewBox", "0 0 24 24");
      checkSvg.setAttribute("width", "14");
      checkSvg.setAttribute("height", "14");
      checkSvg.setAttribute("fill", "none");
      checkSvg.setAttribute("stroke", "currentColor");
      checkSvg.setAttribute("stroke-width", "2.5");
      checkSvg.setAttribute("stroke-linecap", "round");
      checkSvg.setAttribute("stroke-linejoin", "round");
      checkSvg.innerHTML = '<polyline points="20 6 9 17 4 12"/>';

      optDiv.appendChild(contentDiv);
      optDiv.appendChild(checkSvg);

      optDiv.addEventListener("click", (e) => {
        e.stopPropagation();
        select.value = opt.value;
        labelSpan.innerHTML = formatLabelHtml(opt.textContent);

        dropdown.querySelectorAll(".modern-select-option").forEach(el => {
          el.classList.remove("selected");
          el.setAttribute("aria-selected", "false");
        });
        optDiv.classList.add("selected");
        optDiv.setAttribute("aria-selected", "true");

        wrapper.classList.remove("open");
        trigger.setAttribute("aria-expanded", "false");
        trigger.focus();

        select.dispatchEvent(new Event("change", { bubbles: true }));
      });

      dropdown.appendChild(optDiv);
    });
  },

  closeAll() {
    document.querySelectorAll(".modern-select-wrapper.open").forEach(wrapper => {
      wrapper.classList.remove("open");
      const trig = wrapper.querySelector(".modern-select-trigger");
      if (trig) trig.setAttribute("aria-expanded", "false");
    });
  }
};

document.addEventListener("click", (e) => {
  if (!e.target.closest(".modern-select-wrapper")) {
    ModernSelect.closeAll();
  }
});

class AppState {
  constructor() {
    this.currentUser = null;
    this.allUsers = [];
    this.departments = [];
    this.categories = [];
    this.documents = [];
    
    this.selectedDeptSlug = null;
    this.selectedCatSlug = null;
    this.selectedStatus = "";
    this.searchQuery = "";

    this.currentDoc = null;
    this.currentDocDeptSlug = null;
    this.currentDocSlug = null;

    this.editorMode = "wysiwyg"; // 'wysiwyg' | 'markdown' | 'split'
    this.editorMarkdownContent = "";
    this.tiptapEditor = null;
    this.layoutProposal = "slite"; // Default definido como Slite

    this.navTree = [];
    this.expandedDepts = new Set();
    this.expandedCats = new Set();

    // Estado da Busca Global e Spotlight (Fase 5)
    this.spotlightSelectedIdx = 0;
    this.spotlightDept = "";
    this.spotlightResults = [];
    this.searchDebounceTimer = null;
  }

  getAuthToken() {
    return localStorage.getItem("ds_conhecimento_token");
  }

  setAuthToken(token) {
    if (token) {
      localStorage.setItem("ds_conhecimento_token", token);
    } else {
      localStorage.removeItem("ds_conhecimento_token");
    }
  }

  async apiFetch(url, options = {}) {
    options = options || {};
    options.headers = options.headers || {};
    const token = this.getAuthToken();
    if (token) {
      if (options.headers instanceof Headers) {
        options.headers.set("Authorization", `Bearer ${token}`);
      } else {
        options.headers["Authorization"] = `Bearer ${token}`;
      }
    }
    options.credentials = "same-origin";

    const res = await fetch(url, options);
    if (res.status === 401 && !url.includes("/api/auth/login")) {
      this.currentUser = null;
      this.setAuthToken(null);
      this.showLoginScreen();
      throw new Error("Sessão não autorizada ou expirada.");
    }
    return res;
  }

  showLoginScreen() {
    const el = document.getElementById("app-login-screen");
    if (el) el.style.display = "flex";
  }

  hideLoginScreen() {
    const el = document.getElementById("app-login-screen");
    if (el) el.style.display = "none";
    const alertBox = document.getElementById("login-error-alert");
    if (alertBox) {
      alertBox.style.display = "none";
      alertBox.textContent = "";
    }
  }

  toggleLoginPasswordVisibility() {
    const input = document.getElementById("login-password");
    if (!input) return;
    input.type = input.type === "password" ? "text" : "password";
  }

  quickFillLogin(username, roleLabel) {
    const uInput = document.getElementById("login-username");
    const pInput = document.getElementById("login-password");
    if (uInput) uInput.value = username;
    if (pInput) pInput.value = "Demo1234!";
    this.login(username, "Demo1234!");
  }

  async handleLoginFormSubmit(e) {
    if (e) e.preventDefault();
    const uInput = document.getElementById("login-username");
    const pInput = document.getElementById("login-password");
    const username = uInput ? uInput.value.trim() : "";
    const password = pInput ? pInput.value : "";
    if (!username || !password) return;
    await this.login(username, password);
  }

  async login(username, password) {
    const submitBtn = document.getElementById("btn-login-submit");
    const alertBox = document.getElementById("login-error-alert");
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span>Verificando credenciais...</span>';
    }
    if (alertBox) alertBox.style.display = "none";

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Usuário ou senha inválidos.");
      }

      const data = await res.json();
      this.setAuthToken(data.access_token);
      this.currentUser = data.user;
      this.hideLoginScreen();
      await this.init();
    } catch (err) {
      if (alertBox) {
        alertBox.textContent = err.message || "Erro ao efetuar login. Verifique suas credenciais.";
        alertBox.style.display = "block";
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<span>Entrar</span>';
      }
    }
  }

  async logout() {
    try {
      await this.apiFetch("/api/auth/logout", { method: "POST" });
    } catch (e) {
      // Ignora falhas em logout de rede
    }
    this.setAuthToken(null);
    this.currentUser = null;
    const userMenu = document.getElementById("slite-user-menu");
    if (userMenu) userMenu.classList.remove("open");
    this.showLoginScreen();
  }

  toggleUserMenu(e) {
    if (e) e.stopPropagation();
    const menu = document.getElementById("slite-user-menu");
    if (menu) menu.classList.toggle("open");
  }

  setLayoutProposal(mode) {
    this.layoutProposal = mode;
    ["linear", "slite", "outline"].forEach(m => {
      const btn = document.getElementById(`layout-btn-${m}`);
      if (btn) btn.classList.toggle("active", m === mode);
    });
    this.showCatalog();
    this.renderDocumentGrid();
  }

  async init() {
    try {
      const token = this.getAuthToken();
      if (!token) {
        this.showLoginScreen();
        return;
      }
      const currRes = await this.apiFetch("/api/auth/current-user");
      if (!currRes.ok) {
        this.showLoginScreen();
        return;
      }
      this.currentUser = await currRes.json();
      this.hideLoginScreen();
      await this.loadUsers();
      await this.loadNavigationTree();
      await this.loadDepartments();
      await this.loadCategories();
      await this.loadDocuments();
    } catch (e) {
      console.error("Erro na inicialização:", e);
      if (!this.currentUser) {
        this.showLoginScreen();
      }
    }
  }

  async loadNavigationTree() {
    try {
      const res = await this.apiFetch("/api/navigation/tree");
      if (!res.ok) return;
      this.navTree = await res.json();

      // Na primeira carga, expande automaticamente os departamentos com documentos
      if (this.expandedDepts.size === 0) {
        this.navTree.forEach(d => {
          if (d.document_count > 0) {
            this.expandedDepts.add(d.slug);
            // Expande também as categorias com documentos
            if (d.categories) {
              d.categories.forEach(c => {
                if (c.document_count > 0) {
                  this.expandedCats.add(`${d.slug}:${c.slug}`);
                }
              });
            }
          }
        });
      }

      this.renderNavigationTree();
    } catch (e) {
      console.error("Erro ao carregar árvore de navegação:", e);
    }
  }

  renderNavigationTree() {
    const container = document.getElementById("sidebar-tree");
    if (!container) return;
    container.innerHTML = "";

    let totalDocs = 0;

    this.navTree.forEach(dept => {
      totalDocs += dept.document_count;

      const isDeptOpen = this.expandedDepts.has(dept.slug);
      const isDeptActive = this.selectedDeptSlug === dept.slug && !this.selectedCatSlug && !this.currentDocSlug;

      const deptNode = document.createElement("div");
      deptNode.className = "tree-node";
      deptNode.id = `tree-dept-node-${dept.slug}`;

      // Linha do Departamento (Pai Nível 1)
      const deptRow = document.createElement("div");
      deptRow.className = `tree-row tree-dept-row ${isDeptActive ? 'active' : ''}`;
      
      const hasCategories = dept.categories && dept.categories.length > 0;
      deptRow.innerHTML = `
        <button class="tree-chevron ${isDeptOpen ? 'expanded' : ''} ${!hasCategories ? 'hidden' : ''}" title="Expandir/Recolher ${escapeHtml(dept.name)}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="9 18 15 12 9 6"/></svg>
        </button>
        <svg class="tree-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
        <span class="tree-title" title="${escapeHtml(dept.name)}">${escapeHtml(dept.name)}</span>
        <span class="tree-count">${dept.document_count}</span>
      `;

      // Clique no chevron: expande/recolhe apenas
      const chevronBtn = deptRow.querySelector(".tree-chevron");
      if (chevronBtn) {
        chevronBtn.onclick = (e) => {
          e.stopPropagation();
          this.toggleDeptExpansion(dept.slug);
        };
      }

      // Clique na linha do departamento: filtra catálogo e garante aberto
      deptRow.onclick = (e) => {
        this.filterByDepartment(dept.slug);
        if (!this.expandedDepts.has(dept.slug)) {
          this.toggleDeptExpansion(dept.slug, true);
        }
      };

      deptNode.appendChild(deptRow);

      // Filhos do Departamento: Sistemas & Áreas (Categorias)
      const deptChildren = document.createElement("div");
      deptChildren.className = `tree-children ${isDeptOpen ? 'open' : ''}`;
      deptChildren.id = `tree-dept-children-${dept.slug}`;

      if (dept.categories && dept.categories.length > 0) {
        dept.categories.forEach(cat => {
          const catKey = `${dept.slug}:${cat.slug}`;
          const isCatOpen = this.expandedCats.has(catKey);
          const isCatActive = this.selectedCatSlug === cat.slug && !this.currentDocSlug;

          const catNode = document.createElement("div");
          catNode.className = "tree-node";

          // Linha da Categoria / Sistema (Pai Nível 2 / Filho Nível 1)
          const catRow = document.createElement("div");
          catRow.className = `tree-row tree-cat-row ${isCatActive ? 'active' : ''}`;
          
          const hasDocs = cat.documents && cat.documents.length > 0;
          catRow.innerHTML = `
            <button class="tree-chevron ${isCatOpen ? 'expanded' : ''} ${!hasDocs ? 'hidden' : ''}" title="Expandir/Recolher pasta ${escapeHtml(cat.name)}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
            <svg class="tree-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
            <span class="tree-title" title="${escapeHtml(cat.name)}">${escapeHtml(cat.name)}</span>
            <span class="tree-count">${cat.document_count}</span>
          `;

          const catChevron = catRow.querySelector(".tree-chevron");
          if (catChevron) {
            catChevron.onclick = (e) => {
              e.stopPropagation();
              this.toggleCatExpansion(catKey);
            };
          }

          // Clique na Categoria/Sistema: expande a cascata abaixo E filtra o catálogo
          catRow.onclick = (e) => {
            this.selectedDeptSlug = dept.slug;
            this.filterByCategory(cat.slug);
            this.toggleCatExpansion(catKey, true); // Garante aberto
          };

          catNode.appendChild(catRow);

          // Filhos da Categoria: Documentos (Filho Nível 3 - Cascata logo abaixo da pasta!)
          const catChildren = document.createElement("div");
          catChildren.className = `tree-children ${isCatOpen ? 'open' : ''}`;
          catChildren.id = `tree-cat-children-${catKey}`;

          if (cat.documents && cat.documents.length > 0) {
            cat.documents.forEach(doc => {
              const isDocActive = this.currentDocSlug === doc.slug;
              const docRow = document.createElement("div");
              docRow.className = `tree-doc-row ${isDocActive ? 'active' : ''}`;
              docRow.id = `tree-doc-item-${doc.id}`;
              docRow.innerHTML = `
                <svg class="tree-doc-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                <span class="tree-doc-title" title="${escapeHtml(doc.title)}">${escapeHtml(doc.title)}</span>
                <span class="tree-doc-ver">${doc.version}</span>
              `;

              docRow.onclick = (e) => {
                e.stopPropagation();
                // Destaca documento ativo na árvore
                document.querySelectorAll(".tree-doc-row").forEach(r => r.classList.remove("active"));
                docRow.classList.add("active");
                this.openReader(doc.department_slug, doc.slug);
              };

              catChildren.appendChild(docRow);
            });
          }

          catNode.appendChild(catChildren);
          deptChildren.appendChild(catNode);
        });
      }

      deptNode.appendChild(deptChildren);
      container.appendChild(deptNode);
    });

    const badgeAll = document.getElementById("badge-all-count");
    if (badgeAll) badgeAll.textContent = totalDocs;
  }

  toggleDeptExpansion(deptSlug, forceOpen = false) {
    if (forceOpen) {
      this.expandedDepts.add(deptSlug);
    } else {
      if (this.expandedDepts.has(deptSlug)) {
        this.expandedDepts.delete(deptSlug);
      } else {
        this.expandedDepts.add(deptSlug);
      }
    }
    this.renderNavigationTree();
  }

  toggleCatExpansion(catKey, forceOpen = false) {
    if (forceOpen) {
      this.expandedCats.add(catKey);
    } else {
      if (this.expandedCats.has(catKey)) {
        this.expandedCats.delete(catKey);
      } else {
        this.expandedCats.add(catKey);
      }
    }
    this.renderNavigationTree();
  }

  async loadUsers() {
    try {
      const res = await this.apiFetch("/api/auth/users");
      if (res.ok) {
        this.allUsers = await res.json();
      }
      this.renderUserSwitcher();
    } catch (e) {
      console.warn("Não foi possível carregar lista de usuários:", e);
    }
  }

  renderUserSwitcher() {
    if (!this.currentUser) return;

    // Iniciais do Usuário
    const parts = (this.currentUser.display_name || "Usuário").split(" ");
    const initials = parts.length > 1 ? (parts[0][0] + parts[1][0]).toUpperCase() : parts[0].slice(0, 2).toUpperCase();

    const avatarText = document.getElementById("slite-user-avatar-text");
    if (avatarText) avatarText.textContent = initials;

    const displayName = document.getElementById("slite-user-display-name");
    if (displayName) displayName.textContent = (this.currentUser.display_name || this.currentUser.username).split("(")[0].trim();

    const roleLabel = document.getElementById("slite-user-role-label");
    const roleStr = this.currentUser.is_admin ? "Administrador Geral" : ((this.currentUser.global_roles && this.currentUser.global_roles[0]) || "Colaborador");
    if (roleLabel) roleLabel.textContent = roleStr;

    // Popover
    const popName = document.getElementById("slite-popover-name");
    if (popName) popName.textContent = this.currentUser.display_name || this.currentUser.username;

    const popEmail = document.getElementById("slite-popover-email");
    if (popEmail) popEmail.textContent = this.currentUser.email || `${this.currentUser.username}@disantinni.com.br`;

    const popBadge = document.getElementById("slite-popover-badge");
    if (popBadge) {
      if (this.currentUser.is_admin) {
        popBadge.textContent = "Administrador Geral";
      } else if (this.currentUser.department_roles && typeof this.currentUser.department_roles === "object" && Object.keys(this.currentUser.department_roles).length > 0) {
        const deptKeys = Object.keys(this.currentUser.department_roles);
        const firstRoles = this.currentUser.department_roles[deptKeys[0]];
        const roleName = Array.isArray(firstRoles) ? firstRoles[0] : String(firstRoles);
        popBadge.textContent = roleName;
      } else {
        popBadge.textContent = roleStr;
      }
    }

    // Bloco de Simulação exclusivo para Admin
    const adminBlock = document.getElementById("slite-admin-simulator-block");
    const menuList = document.getElementById("slite-user-menu-list");
    if (adminBlock && menuList) {
      if (this.currentUser.is_admin) {
        adminBlock.style.display = "block";
        menuList.innerHTML = "";
        (this.allUsers || []).forEach(u => {
          const item = document.createElement("div");
          item.className = `slite-menu-item ${u.username === this.currentUser.username ? "active" : ""}`;
          item.onclick = (e) => {
            e.stopPropagation();
            const pop = document.getElementById("slite-user-menu");
            if (pop) pop.classList.remove("open");
            this.switchUser(u.username);
          };

          const uParts = (u.display_name || "U").split(" ");
          const uInitials = uParts.length > 1 ? (uParts[0][0] + uParts[1][0]).toUpperCase() : uParts[0].slice(0, 2).toUpperCase();

          item.innerHTML = `
            <div style="display:flex; align-items:center; gap:8px;">
              <span style="width:22px; height:22px; border-radius:4px; background:var(--brand-gray-light); display:flex; align-items:center; justify-content:center; font-size:0.65rem; font-weight:600; color:var(--brand-black);">${uInitials}</span>
              <span style="font-size:0.78rem;">${escapeHtml(u.display_name)}</span>
            </div>
            ${u.username === this.currentUser.username ? '<span style="color:var(--brand-black); font-size:0.75rem; font-weight:700;">✓</span>' : ''}
          `;
          menuList.appendChild(item);
        });
      } else {
        adminBlock.style.display = "none";
      }
    }

    const btnAudit = document.getElementById("btn-audit");
    if (btnAudit) {
      btnAudit.style.display = this.currentUser.is_admin ? "inline-flex" : "none";
    }

    const adminGovWrapper = document.getElementById("slite-admin-governance-btn-wrapper");
    if (adminGovWrapper) {
      adminGovWrapper.style.display = this.currentUser.is_admin ? "block" : "none";
    }
  }

  async switchUser(username) {
    const res = await this.apiFetch("/api/auth/switch-user", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.access_token) {
        this.setAuthToken(data.access_token);
      }
    }

    this.expandedDepts.clear();
    this.expandedCats.clear();
    this.selectedDeptSlug = null;
    this.selectedCatSlug = null;
    this.currentDocSlug = null;

    await this.init();

    // Se estiver lendo um documento, recarrega para testar permissão
    if (this.currentDocSlug) {
      try {
        await this.openReader(this.currentDocDeptSlug, this.currentDocSlug);
      } catch (e) {
        this.showCatalog();
      }
    } else {
      this.showCatalog();
    }
  }

  async loadDepartments() {
    const res = await this.apiFetch("/api/departments");
    this.departments = await res.json();
    this.renderDepartments();
  }

  renderDepartments() {
    const container = document.getElementById("dept-menu-list");
    if (container) {
      container.innerHTML = "";
      this.departments.forEach(d => {
        const li = document.createElement("li");
        li.className = `sidebar-item ${this.selectedDeptSlug === d.slug ? "active" : ""}`;
        li.onclick = () => this.filterByDepartment(d.slug, li);
        li.innerHTML = `
          <span class="sidebar-item-label">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
            ${d.name}
          </span>
          <span class="count-badge">${d.document_count}</span>
        `;
        container.appendChild(li);
      });
    }

    // Atualiza modal novo doc
    const selectDept = document.getElementById("new-doc-dept");
    if (selectDept) {
      selectDept.innerHTML = "";
      this.departments.forEach(d => {
        const opt = document.createElement("option");
        opt.value = d.id;
        opt.textContent = d.name;
        selectDept.appendChild(opt);
      });
      ModernSelect.sync("new-doc-dept");
    }

    const docxDept = document.getElementById("docx-target-dept");
    if (docxDept) {
      docxDept.innerHTML = "";
      this.departments.forEach(d => {
        const opt = document.createElement("option");
        opt.value = d.id;
        opt.textContent = d.name;
        docxDept.appendChild(opt);
      });
      ModernSelect.sync("docx-target-dept");
    }
  }

  async loadCategories() {
    const res = await this.apiFetch("/api/categories");
    this.categories = await res.json();
    this.renderCategories();
  }

  renderCategories() {
    const container = document.getElementById("cat-menu-list");
    if (container) {
      container.innerHTML = "";
      this.categories.forEach(c => {
        const li = document.createElement("li");
        li.className = `sidebar-item ${this.selectedCatSlug === c.slug ? "active" : ""}`;
        li.onclick = () => this.filterByCategory(c.slug, li);
        li.innerHTML = `
          <span class="sidebar-item-label">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
            ${c.name}
          </span>
        `;
        container.appendChild(li);
      });
    }

    const selectCat = document.getElementById("new-doc-cat");
    if (selectCat) {
      selectCat.innerHTML = "<option value=''>Sem Categoria</option>";
      this.categories.forEach(c => {
        const opt = document.createElement("option");
        opt.value = c.id;
        opt.textContent = `${c.name} (${c.department_name})`;
        selectCat.appendChild(opt);
      });
      ModernSelect.sync("new-doc-cat");
    }

    const docxCat = document.getElementById("docx-target-cat");
    if (docxCat) {
      docxCat.innerHTML = "<option value=''>Sem Categoria</option>";
      this.categories.forEach(c => {
        const opt = document.createElement("option");
        opt.value = c.id;
        opt.textContent = `${c.name} (${c.department_name})`;
        docxCat.appendChild(opt);
      });
      ModernSelect.sync("docx-target-cat");
    }
  }

  async loadDocuments() {
    let url;
    if (this.searchQuery) {
      url = `/api/search?q=${encodeURIComponent(this.searchQuery)}&`;
      if (this.selectedDeptSlug) url += `dept=${encodeURIComponent(this.selectedDeptSlug)}&`;
      if (this.selectedCatSlug) url += `cat=${encodeURIComponent(this.selectedCatSlug)}&`;
      if (this.selectedStatus) url += `status=${encodeURIComponent(this.selectedStatus)}&`;
      const res = await this.apiFetch(url);
      const data = await res.json();
      this.documents = data.results || [];
    } else {
      url = "/api/documents?";
      if (this.selectedDeptSlug) url += `dept=${encodeURIComponent(this.selectedDeptSlug)}&`;
      if (this.selectedCatSlug) url += `cat=${encodeURIComponent(this.selectedCatSlug)}&`;
      if (this.selectedStatus) url += `status=${encodeURIComponent(this.selectedStatus)}&`;
      const res = await this.apiFetch(url);
      this.documents = await res.json();
    }
    this.renderDocumentGrid();
  }

  renderDocumentGrid() {
    const container = document.getElementById("doc-grid-container");
    const empty = document.getElementById("catalog-empty");
    container.innerHTML = "";

    if (this.documents.length === 0) {
      empty.style.display = "block";
      return;
    }
    empty.style.display = "none";

    const statusMap = {
      published: { label: "Publicado", class: "status-published" },
      in_review: { label: "Em Revisão", class: "status-in_review" },
      draft: { label: "Rascunho", class: "status-draft" },
      archived: { label: "Arquivado", class: "status-archived" }
    };

    // PROPOSTA 1: LINEAR PRECISION (Lista Tabular de Alta Densidade)
    if (this.layoutProposal === "linear") {
      const tableWrap = document.createElement("div");
      tableWrap.className = "doc-table-list";

      tableWrap.innerHTML = `
        <div class="doc-table-header">
          <div class="col-title">Procedimento / Manual</div>
          <div class="col-dept">Departamento</div>
          <div class="col-category">Categoria</div>
          <div class="col-status">Status</div>
          <div class="col-version">Versão</div>
          <div class="col-updated">Atualizado</div>
        </div>
      `;

      this.documents.forEach(doc => {
        const st = statusMap[doc.status] || { label: doc.status, class: "" };
        const row = document.createElement("div");
        row.className = "doc-table-row";
        row.onclick = () => this.openReader(doc.department_slug, doc.slug);

        row.innerHTML = `
          <div class="col-title">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            ${escapeHtml(doc.title)}
          </div>
          <div class="col-dept">${escapeHtml(doc.department_name)}</div>
          <div class="col-category">${escapeHtml(doc.category_name)}</div>
          <div class="col-status"><span class="badge-status ${st.class}">${st.label}</span></div>
          <div class="col-version">v${doc.published_version_number || doc.latest_version_number}</div>
          <div class="col-updated">${doc.updated_at.split(" ")[0]}</div>
        `;
        tableWrap.appendChild(row);
      });

      container.appendChild(tableWrap);
    } 
    // PROPOSTA 2: SLITE CLARITY (Segmentado por Sistemas Corporativos)
    else if (this.layoutProposal === "slite") {
      const sliteWrap = document.createElement("div");

      // Agrupa documentos por Sistema / Segmento (Categoria)
      const systemsMap = {};
      this.documents.forEach(doc => {
        const sys = doc.category_name || "Geral";
        if (!systemsMap[sys]) {
          systemsMap[sys] = {
            name: sys,
            dept: doc.department_name,
            docs: []
          };
        }
        systemsMap[sys].docs.push(doc);
      });

      // Renderiza cada Sistema Corporativo como um Hub Elegante do Slite
      Object.values(systemsMap).forEach(sys => {
        const sysBox = document.createElement("div");
        sysBox.className = "slite-system-box";

        sysBox.innerHTML = `
          <div class="slite-system-header">
            <div class="slite-system-title-row">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
              <span class="slite-system-title">${escapeHtml(sys.name)}</span>
              <span class="count-badge">${sys.docs.length} manual${sys.docs.length > 1 ? "is" : ""}</span>
            </div>
            <span class="tag-dept">${escapeHtml(sys.dept)}</span>
          </div>
          <div class="slite-system-docs">
            ${sys.docs.map(doc => {
              const st = statusMap[doc.status] || { label: doc.status, class: "" };
              return `
                <div class="slite-doc-row" onclick="app.openReader('${doc.department_slug}', '${doc.slug}')">
                  <div class="slite-doc-info">
                    <span class="slite-doc-title">${escapeHtml(doc.title)}</span>
                    <span class="slite-doc-desc">${escapeHtml(doc.description || "Procedimento operacional homologado")}</span>
                    ${doc.snippet ? `<div class="search-snippet-preview">${doc.snippet}</div>` : ""}
                  </div>
                  <div style="display:flex; align-items:center; gap:8px;">
                    <span class="badge-status ${st.class}">${st.label}</span>
                    <span style="font-size:0.75rem; color:var(--notion-text-light); font-family:var(--font-mono);">v${doc.published_version_number || doc.latest_version_number}</span>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        `;
        sliteWrap.appendChild(sysBox);
      });

      container.appendChild(sliteWrap);
    }
    // PROPOSTA 3: OUTLINE MASTER-DETAIL (Navegação em Árvore com Preview Imediato)
    else if (this.layoutProposal === "outline") {
      const wrap = document.createElement("div");
      wrap.style = "display: flex; gap: 24px; border: 1px solid var(--notion-border); border-radius: 6px; overflow: hidden;";

      // Painel Esquerdo: Lista Compacta
      const leftPane = document.createElement("div");
      leftPane.style = "width: 380px; border-right: 1px solid var(--notion-border); background: var(--notion-sidebar); max-height: 650px; overflow-y: auto;";

      this.documents.forEach((doc, idx) => {
        const st = statusMap[doc.status] || { label: doc.status, class: "" };
        const row = document.createElement("div");
        row.style = `padding: 12px 16px; border-bottom: 1px solid var(--notion-border); cursor: pointer; transition: background 0.1s; ${idx === 0 ? "background:#ffffff; border-left:3px solid var(--primary);" : ""}`;
        row.onclick = () => {
          leftPane.querySelectorAll("div").forEach(d => d.style.background = "");
          row.style.background = "#ffffff";
          this.renderOutlinePreview(doc);
        };
        row.innerHTML = `
          <div style="font-weight:600; font-size:0.85rem; color:var(--notion-text); margin-bottom:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(doc.title)}</div>
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.75rem;">
            <span style="color:var(--notion-text-muted);">${doc.department_name}</span>
            <span class="badge-status ${st.class}">${st.label}</span>
          </div>
        `;
        leftPane.appendChild(row);
      });

      // Painel Direito: Preview Imediato
      const rightPane = document.createElement("div");
      rightPane.id = "outline-preview-pane";
      rightPane.style = "flex: 1; padding: 24px 32px; background: #ffffff; max-height: 650px; overflow-y: auto;";

      wrap.appendChild(leftPane);
      wrap.appendChild(rightPane);
      container.appendChild(wrap);

      // Carrega preview do primeiro documento
      if (this.documents.length > 0) {
        this.renderOutlinePreview(this.documents[0]);
      }
    }
  }

  async renderOutlinePreview(doc) {
    const pane = document.getElementById("outline-preview-pane");
    if (!pane) return;
    try {
      const res = await this.apiFetch(`/api/documents/${doc.department_slug}/${doc.slug}`);
      if (!res.ok) return;
      const data = await res.json();
      pane.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
          <span class="tag-dept">${data.department.name}</span>
          <button class="btn btn-outline btn-sm" onclick="app.openReader('${data.department.slug}', '${data.slug}')">Abrir em Tela Cheia ↗</button>
        </div>
        <h2 style="font-size:1.4rem; font-weight:700; color:var(--notion-text); margin-bottom:12px;">${escapeHtml(data.title)}</h2>
        <div style="font-size:0.8rem; color:var(--notion-text-muted); margin-bottom:20px;">
          Versão v${data.current_version.version_number} • Atualizado por ${escapeHtml(data.owner)} em ${data.current_version.created_at}
        </div>
        <hr style="border:none; border-top:1px solid var(--notion-border); margin-bottom:20px;"/>
        <div class="markdown-body" style="font-size:0.9rem;">
          ${MarkdownConverter.toHtml(data.current_version.content_markdown)}
        </div>
      `;
    } catch (e) {
      console.error(e);
    }
  }

  filterByDepartment(slug, el) {
    this.selectedDeptSlug = slug;
    this.selectedCatSlug = null;
    this.currentDocSlug = null;
    document.querySelectorAll(".sidebar-item").forEach(item => item.classList.remove("active"));
    document.querySelectorAll(".tree-row").forEach(r => r.classList.remove("active"));
    document.querySelectorAll(".tree-doc-row").forEach(r => r.classList.remove("active"));
    if (el) {
      el.classList.add("active");
    } else if (!slug) {
      document.getElementById("nav-item-all")?.classList.add("active");
    }
    this.renderNavigationTree();
    this.showCatalog();
    this.loadDocuments();
  }

  filterByCategory(slug, el) {
    if (this.selectedCatSlug === slug) {
      this.selectedCatSlug = null;
    } else {
      this.selectedCatSlug = slug;
    }
    this.currentDocSlug = null;
    document.querySelectorAll(".sidebar-item").forEach(item => item.classList.remove("active"));
    document.querySelectorAll(".tree-row").forEach(r => r.classList.remove("active"));
    document.querySelectorAll(".tree-doc-row").forEach(r => r.classList.remove("active"));
    this.renderNavigationTree();
    this.showCatalog();
    this.loadDocuments();
  }

  filterByStatus(status, el) {
    this.selectedStatus = status;
    document.querySelectorAll(".status-tab").forEach(tab => tab.classList.remove("active"));
    if (el) el.classList.add("active");
    this.loadDocuments();
  }

  handleSearch(val) {
    this.searchQuery = val.trim();
    this.showCatalog();
    this.loadDocuments();
  }

  // ========================================================================
  // SPOTLIGHT COMMAND PALETTE & BUSCA GLOBAL (FASE 5)
  // ========================================================================
  openSpotlight() {
    const modal = document.getElementById("spotlight-modal");
    if (!modal) return;
    modal.classList.add("open");

    // Preenche filtros rápidos de departamentos
    const bar = document.getElementById("spotlight-filters-bar");
    if (bar && this.departments && this.departments.length > 0) {
      let pillsHtml = `<span class="spotlight-filter-pill ${!this.spotlightDept ? 'active' : ''}" onclick="app.setSpotlightDept('', this)">Todos os Departamentos</span>`;
      this.departments.forEach(d => {
        pillsHtml += `<span class="spotlight-filter-pill ${this.spotlightDept === d.slug ? 'active' : ''}" onclick="app.setSpotlightDept('${d.slug}', this)">${escapeHtml(d.name)}</span>`;
      });
      bar.innerHTML = pillsHtml;
    }

    const input = document.getElementById("spotlight-input");
    if (input) {
      input.value = this.searchQuery || "";
      setTimeout(() => {
        input.focus();
        input.select();
      }, 60);
      if (input.value) {
        this.executeSpotlightSearch(input.value);
      }
    }
  }

  closeSpotlight() {
    const modal = document.getElementById("spotlight-modal");
    if (modal) modal.classList.remove("open");
  }

  closeSpotlightIfBackdrop(e) {
    if (e.target.id === "spotlight-modal") {
      this.closeSpotlight();
    }
  }

  setSpotlightDept(slug, el) {
    this.spotlightDept = slug;
    document.querySelectorAll(".spotlight-filter-pill").forEach(p => p.classList.remove("active"));
    if (el) el.classList.add("active");
    const input = document.getElementById("spotlight-input");
    this.executeSpotlightSearch(input ? input.value : "");
  }

  onSpotlightInput(val) {
    clearTimeout(this.searchDebounceTimer);
    this.searchDebounceTimer = setTimeout(() => {
      this.executeSpotlightSearch(val);
    }, 200);
  }

  async executeSpotlightSearch(query) {
    const container = document.getElementById("spotlight-results-container");
    const countEl = document.getElementById("spotlight-count");
    const q = (query || "").trim();

    if (!q && !this.spotlightDept) {
      this.spotlightResults = [];
      if (container) {
        container.innerHTML = `
          <div class="spotlight-empty">
            <p>Digite para buscar em todos os manuais, POPs e procedimentos corporativos.</p>
            <span style="font-size:0.75rem; color:var(--text-muted);">Dica: use <kbd>↑</kbd> <kbd>↓</kbd> para navegar e <kbd>Enter</kbd> para abrir</span>
          </div>
        `;
      }
      if (countEl) countEl.textContent = "Pronto para buscar";
      return;
    }

    try {
      let url = `/api/search?q=${encodeURIComponent(q)}&`;
      if (this.spotlightDept) url += `dept=${encodeURIComponent(this.spotlightDept)}&`;
      const res = await this.apiFetch(url);
      if (!res.ok) return;
      const data = await res.json();
      this.spotlightResults = data.results || [];
      this.spotlightSelectedIdx = 0;

      if (countEl) {
        countEl.textContent = `${data.total} resultado${data.total === 1 ? '' : 's'} encontrado${data.total === 1 ? '' : 's'}`;
      }

      if (this.spotlightResults.length === 0) {
        container.innerHTML = `
          <div class="spotlight-empty">
            <p>Nenhum procedimento encontrado para "<strong>${escapeHtml(q)}</strong>"</p>
            <span style="font-size:0.75rem; color:var(--text-muted);">Tente termos mais genéricos ou mude o filtro departamental.</span>
          </div>
        `;
        return;
      }

      container.innerHTML = this.spotlightResults.map((r, idx) => {
        const isSel = idx === this.spotlightSelectedIdx;
        return `
          <div class="spotlight-item ${isSel ? 'active' : ''}" data-idx="${idx}" onclick="app.selectSpotlightItem(${idx})">
            <div class="spotlight-item-header">
              <span class="spotlight-item-title">${escapeHtml(r.title)}</span>
              <div class="spotlight-item-badges">
                <span class="tag-dept" style="font-size:0.65rem;">${escapeHtml(r.department_name)}</span>
                <span class="badge-status status-${r.status}" style="font-size:0.65rem;">v${r.version_number}</span>
              </div>
            </div>
            ${r.snippet ? `<div class="spotlight-item-snippet">${r.snippet}</div>` : `<div style="font-size:0.75rem; color:var(--text-muted);">${escapeHtml(r.description || "")}</div>`}
          </div>
        `;
      }).join("");

    } catch (e) {
      console.error("Erro na busca spotlight:", e);
    }
  }

  onSpotlightKeyDown(e) {
    if (e.key === "Escape") {
      this.closeSpotlight();
      return;
    }

    if (this.spotlightResults.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      this.spotlightSelectedIdx = (this.spotlightSelectedIdx + 1) % this.spotlightResults.length;
      this.updateSpotlightSelection();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      this.spotlightSelectedIdx = (this.spotlightSelectedIdx - 1 + this.spotlightResults.length) % this.spotlightResults.length;
      this.updateSpotlightSelection();
    } else if (e.key === "Enter") {
      e.preventDefault();
      this.selectSpotlightItem(this.spotlightSelectedIdx);
    }
  }

  updateSpotlightSelection() {
    const items = document.querySelectorAll(".spotlight-item");
    items.forEach((item, idx) => {
      const isSel = idx === this.spotlightSelectedIdx;
      item.classList.toggle("active", isSel);
      if (isSel) {
        item.scrollIntoView({ block: "nearest" });
      }
    });
  }

  selectSpotlightItem(idx) {
    const doc = this.spotlightResults[idx];
    if (!doc) return;
    this.closeSpotlight();
    this.openReader(doc.department_slug, doc.slug);
  }

  showCatalog() {
    document.getElementById("catalog-view").style.display = "block";
    document.getElementById("reader-view").style.display = "none";
    document.getElementById("editor-view").style.display = "none";
    this.currentDocSlug = null;

    // Alterna ações na barra superior unificada
    const catActions = document.getElementById("topbar-catalog-actions");
    const rdrActions = document.getElementById("topbar-reader-actions");
    const edtActions = document.getElementById("topbar-editor-actions");
    if (catActions) catActions.style.display = "flex";
    if (rdrActions) rdrActions.style.display = "none";
    if (edtActions) edtActions.style.display = "none";

    // Atualiza breadcrumb no topbar
    const bc = document.getElementById("topbar-breadcrumb");
    if (bc) {
      let html = `<span class="breadcrumb-item ${!this.selectedDeptSlug && !this.selectedCatSlug ? 'current' : ''}" onclick="app.filterByDepartment(null)">Acervo Corporativo</span>`;
      if (this.selectedDeptSlug) {
        const d = this.departments.find(x => x.slug === this.selectedDeptSlug);
        if (d) html += ` <span class="sep">›</span> <span class="current">${escapeHtml(d.name)}</span>`;
      } else if (this.selectedCatSlug) {
        const c = this.categories.find(x => x.slug === this.selectedCatSlug);
        if (c) html += ` <span class="sep">›</span> <span class="current">${escapeHtml(c.name)}</span>`;
      }
      bc.innerHTML = html;
    }
  }

  async openReader(deptSlug, docSlug) {
    try {
      const res = await this.apiFetch(`/api/documents/${deptSlug}/${docSlug}`);
      if (!res.ok) {
        const err = await res.json();
        alert(err.detail || "Erro ao carregar documento.");
        return;
      }

      this.currentDoc = await res.json();
      this.currentDocDeptSlug = deptSlug;
      this.currentDocSlug = docSlug;

      // Expande automaticamente os nós pais na árvore e renderiza
      this.expandedDepts.add(deptSlug);
      if (this.currentDoc.category && this.currentDoc.category.slug) {
        this.expandedCats.add(`${deptSlug}:${this.currentDoc.category.slug}`);
      }
      this.renderNavigationTree();

      document.getElementById("catalog-view").style.display = "none";
      document.getElementById("reader-view").style.display = "block";
      document.getElementById("editor-view").style.display = "none";

      // Alterna ações na barra superior unificada
      const catActions = document.getElementById("topbar-catalog-actions");
      const rdrActions = document.getElementById("topbar-reader-actions");
      const edtActions = document.getElementById("topbar-editor-actions");
      if (catActions) catActions.style.display = "none";
      if (rdrActions) rdrActions.style.display = "flex";
      if (edtActions) edtActions.style.display = "none";

      // Preenche breadcrumb no topbar unificado
      const bc = document.getElementById("topbar-breadcrumb");
      if (bc) {
        bc.innerHTML = `
          <a class="breadcrumb-item" onclick="app.showCatalog()">Acervo</a>
          <span class="sep">›</span>
          <a class="breadcrumb-item" onclick="app.filterByDepartment('${this.currentDoc.department.slug}')">${escapeHtml(this.currentDoc.department.name)}</a>
          <span class="sep">›</span>
          <span class="current">${escapeHtml(this.currentDoc.category.name)}</span>
        `;
      }
      document.getElementById("reader-doc-title").textContent = this.currentDoc.title;
      
      const statusMap = {
        published: { label: "Publicado", class: "status-published" },
        in_review: { label: "Em Revisão", class: "status-in_review" },
        draft: { label: "Rascunho", class: "status-draft" },
        archived: { label: "Arquivado", class: "status-archived" }
      };
      const st = statusMap[this.currentDoc.status] || { label: this.currentDoc.status, class: "" };
      const stBadge = document.getElementById("reader-doc-status");
      stBadge.textContent = st.label;
      stBadge.className = `badge-status ${st.class}`;

      // Propriedades do Notion
      document.getElementById("reader-doc-dept").innerHTML = `<span class="tag-dept">${escapeHtml(this.currentDoc.department.name)}</span>`;
      document.getElementById("reader-doc-category").innerHTML = `<span class="tag-pill">${escapeHtml(this.currentDoc.category.name)}</span>`;
      document.getElementById("reader-doc-owner").textContent = this.currentDoc.owner;
      document.getElementById("reader-doc-date").textContent = this.currentDoc.current_version.created_at;
      document.getElementById("reader-version-badge").textContent = `v${this.currentDoc.current_version.version_number}`;
      document.getElementById("reader-comments-count").textContent = this.currentDoc.comments.length;

      const tagsContainer = document.getElementById("reader-doc-tags");
      if (tagsContainer) {
        if (this.currentDoc.tags && this.currentDoc.tags.length > 0) {
          tagsContainer.style.display = "flex";
          tagsContainer.innerHTML = this.currentDoc.tags.map(t => `<span class="tag-pill">#${escapeHtml(t)}</span>`).join("");
        } else {
          tagsContainer.style.display = "none";
        }
      }

      // Renderiza corpo do Markdown
      const mdContent = this.currentDoc.current_version.content_markdown;
      const contentEl = document.getElementById("reader-content-body");
      contentEl.innerHTML = MarkdownConverter.toHtml(mdContent);

      // Constrói Sumário Lateral Dinâmico (ToC)
      const tocLinks = document.getElementById("reader-toc-links");
      if (tocLinks) {
        tocLinks.innerHTML = "";
        const headings = contentEl.querySelectorAll("h2, h3");
        if (headings.length > 0) {
          headings.forEach((h, idx) => {
            h.id = `section-heading-${idx}`;
            const item = document.createElement("a");
            item.className = "toc-item";
            item.textContent = h.textContent;
            item.href = `#section-heading-${idx}`;
            if (h.tagName === "H3") item.style.paddingLeft = "12px";
            tocLinks.appendChild(item);
          });
        } else {
          tocLinks.innerHTML = `<span style="font-size:0.75rem; color:var(--notion-text-light);">Documento contínuo</span>`;
        }
      }

      // Botões de ação conforme permissões
      const btnEdit = document.getElementById("btn-edit-current-doc");
      btnEdit.style.display = this.currentDoc.can_edit ? "inline-flex" : "none";

      const btnPublish = document.getElementById("btn-publish-current-doc");
      btnPublish.style.display = (this.currentDoc.can_publish && this.currentDoc.status !== "published") ? "inline-flex" : "none";

    } catch (e) {
      console.error(e);
      alert("Falha ao abrir leitor de documentos.");
    }
  }

  // --- EDITOR METHODS ---
  openEditorForCurrentDoc() {
    if (!this.currentDoc) return;
    this.openEditorWithContent({
      docId: this.currentDoc.id,
      title: this.currentDoc.title,
      deptName: this.currentDoc.department.name,
      markdown: this.currentDoc.current_version.content_markdown,
      versionNumber: this.currentDoc.current_version.version_number
    });
  }

  initTiptapEditor() {
    if (this.tiptapEditor) return;
    if (typeof window.Tiptap === "undefined" || !window.Tiptap.Editor) {
      console.warn("Tiptap bundle not yet loaded. Using raw editor fallback.");
      return;
    }

    const { Editor, StarterKit, Table, TableRow, TableCell, TableHeader, Image, Link, Placeholder, Markdown } = window.Tiptap;

    const editorEl = document.getElementById("wysiwyg-editor");
    if (!editorEl) return;

    this.selectedSlashIndex = 0;

    this.tiptapEditor = new Editor({
      element: editorEl,
      extensions: [
        StarterKit.configure({
          heading: {
            levels: [1, 2, 3],
          },
        }),
        Table.configure({
          resizable: true,
        }),
        TableRow,
        TableHeader,
        TableCell,
        Image.configure({
          inline: false,
          allowBase64: true,
        }),
        Link.configure({
          openOnClick: false,
        }),
        Placeholder.configure({
          placeholder: 'Digite "/" para comandos rápidos ou comece a escrever seu manual...',
        }),
        Markdown.configure({
          html: true,
          tightLists: true,
          bulletListMarker: '-',
          linkify: true,
          breaks: false,
          transformPastedText: true,
          transformCopiedText: true,
        }),
      ],
      content: this.editorMarkdownContent || '',
      editorProps: {
        handleKeyDown: (view, event) => {
          if (event.key === '/') {
            setTimeout(() => this.checkSlashTrigger(), 15);
          } else if (event.key === 'Escape') {
            this.hideSlashMenu();
          } else if (this.isSlashMenuOpen()) {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              this.navigateSlashMenu(1);
              return true;
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              this.navigateSlashMenu(-1);
              return true;
            } else if (event.key === 'Enter') {
              event.preventDefault();
              this.executeSelectedSlashItem();
              return true;
            }
          }
          return false;
        }
      },
      onUpdate: ({ editor }) => {
        if (editor.storage && editor.storage.markdown) {
          this.editorMarkdownContent = editor.storage.markdown.getMarkdown();
        } else {
          this.editorMarkdownContent = editor.getHTML();
        }
        const rawEl = document.getElementById("raw-markdown-input");
        if (rawEl) rawEl.value = this.editorMarkdownContent;
        const splitEl = document.getElementById("split-preview-content");
        if (splitEl) splitEl.innerHTML = MarkdownConverter.toHtml(this.editorMarkdownContent);
        setTimeout(() => this.checkSlashTrigger(), 15);
      },
      onSelectionUpdate: () => {
        this.updateToolbarActiveStates();
      },
    });
  }

  checkSlashTrigger() {
    if (!this.tiptapEditor) return;
    try {
      const { state } = this.tiptapEditor;
      const { selection } = state;
      const { $from } = selection;
      const lineText = $from.parent ? $from.parent.textContent : "";
      
      if (lineText === "/" || lineText.endsWith(" /") || lineText.startsWith("/")) {
        const coords = this.tiptapEditor.view.coordsAtPos($from.pos);
        const menu = document.getElementById("slash-command-menu");
        if (menu && coords) {
          menu.style.top = `${Math.min(window.innerHeight - 380, coords.bottom + 8)}px`;
          menu.style.left = `${Math.min(window.innerWidth - 340, Math.max(20, coords.left))}px`;
          menu.style.display = "block";
          this.selectedSlashIndex = 0;
          this.highlightSlashItem();
        }
      } else {
        this.hideSlashMenu();
      }
    } catch (e) {
      // safe fallback
    }
  }

  hideSlashMenu() {
    const menu = document.getElementById("slash-command-menu");
    if (menu) menu.style.display = "none";
  }

  isSlashMenuOpen() {
    const menu = document.getElementById("slash-command-menu");
    return menu && menu.style.display === "block";
  }

  navigateSlashMenu(dir) {
    const items = document.querySelectorAll("#slash-menu-list .slash-menu-item");
    if (!items.length) return;
    this.selectedSlashIndex = (this.selectedSlashIndex + dir + items.length) % items.length;
    this.highlightSlashItem();
  }

  highlightSlashItem() {
    const items = document.querySelectorAll("#slash-menu-list .slash-menu-item");
    items.forEach((item, idx) => {
      item.classList.toggle("selected", idx === this.selectedSlashIndex);
      if (idx === this.selectedSlashIndex) {
        item.scrollIntoView({ block: "nearest" });
      }
    });
  }

  executeSelectedSlashItem() {
    const items = document.querySelectorAll("#slash-menu-list .slash-menu-item");
    if (items[this.selectedSlashIndex]) {
      items[this.selectedSlashIndex].click();
    }
  }

  slashExecute(type) {
    if (!this.tiptapEditor) return;
    try {
      const { state } = this.tiptapEditor;
      const { $from } = state.selection;
      const lineText = $from.parent ? $from.parent.textContent : "";
      const slashPos = lineText.lastIndexOf('/');
      if (slashPos !== -1) {
        const deleteStart = $from.start() + slashPos;
        const deleteEnd = $from.pos;
        this.tiptapEditor.chain().focus().deleteRange({ from: deleteStart, to: deleteEnd }).run();
      }
    } catch (e) {}

    this.hideSlashMenu();

    if (type === 'h1') this.editorToggleHeading(1);
    else if (type === 'h2') this.editorToggleHeading(2);
    else if (type === 'h3') this.editorToggleHeading(3);
    else if (type === 'bulletList') this.editorToggleBulletList();
    else if (type === 'orderedList') this.editorToggleOrderedList();
    else if (type === 'callout') this.editorToggleBlockquote();
    else if (type === 'table') this.editorInsertTable();
    else if (type === 'codeBlock') this.editorToggleCodeBlock();
    else if (type === 'image') this.editorInsertImage();
  }

  toggleTableMenu(e) {
    if (e) e.stopPropagation();
    const menu = document.getElementById("tool-table-menu");
    if (menu) {
      const isVisible = menu.style.display === "block";
      menu.style.display = isVisible ? "none" : "block";
    }
  }

  updateToolbarActiveStates() {
    if (!this.tiptapEditor) return;
    const isAct = (name, attrs) => {
      try {
        return this.tiptapEditor.isActive(name, attrs);
      } catch (e) {
        return false;
      }
    };

    const toggle = (id, active) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle("is-active", !!active);
    };

    toggle("tb-bold", isAct("bold"));
    toggle("tb-italic", isAct("italic"));
    toggle("tb-strike", isAct("strike"));
    toggle("tb-h1", isAct("heading", { level: 1 }));
    toggle("tb-h2", isAct("heading", { level: 2 }));
    toggle("tb-h3", isAct("heading", { level: 3 }));
    toggle("tb-bullet", isAct("bulletList"));
    toggle("tb-ordered", isAct("orderedList"));
    toggle("tb-blockquote", isAct("blockquote"));
    toggle("tb-codeblock", isAct("codeBlock"));
  }

  openEditorWithContent({ docId, title, deptName, markdown, versionNumber }) {
    this.editingDocId = docId;
    this.editingDocExpectedVersion = versionNumber;
    this.editorMarkdownContent = markdown || "";

    document.getElementById("catalog-view").style.display = "none";
    document.getElementById("reader-view").style.display = "none";
    document.getElementById("editor-view").style.display = "block";

    // Alterna ações na barra superior unificada
    const catActions = document.getElementById("topbar-catalog-actions");
    const rdrActions = document.getElementById("topbar-reader-actions");
    const edtActions = document.getElementById("topbar-editor-actions");
    if (catActions) catActions.style.display = "none";
    if (rdrActions) rdrActions.style.display = "none";
    if (edtActions) edtActions.style.display = "flex";

    const bc = document.getElementById("topbar-breadcrumb");
    if (bc) {
      bc.innerHTML = `
        <a class="breadcrumb-item" onclick="app.showCatalog()">Acervo</a>
        <span class="sep">›</span>
        <span class="current">Editando: ${escapeHtml(title)}</span>
      `;
    }

    const badge = document.getElementById("editor-doc-badge");
    if (badge) badge.textContent = deptName;
    const label = document.getElementById("editor-doc-title-label");
    if (label) label.textContent = title;
    
    const summaryInput = document.getElementById("editor-change-summary");
    if (summaryInput) summaryInput.value = "";

    // Sincroniza visualizador raw e split
    document.getElementById("raw-markdown-input").value = this.editorMarkdownContent;
    document.getElementById("split-preview-content").innerHTML = MarkdownConverter.toHtml(this.editorMarkdownContent);

    // Inicializa ou atualiza o Tiptap Editor oficial
    this.initTiptapEditor();
    if (this.tiptapEditor) {
      this.tiptapEditor.commands.setContent(this.editorMarkdownContent);
    } else {
      document.getElementById("wysiwyg-editor").innerHTML = MarkdownConverter.toHtml(this.editorMarkdownContent);
    }

    this.setEditorMode("wysiwyg", document.querySelector(".editor-mode-tab"));
  }

  setEditorMode(mode, btn) {
    this.editorMode = mode;
    document.querySelectorAll(".editor-mode-tab").forEach(b => b.classList.remove("active"));
    if (btn) {
      btn.classList.add("active");
    } else {
      const tabBtns = document.querySelectorAll(".editor-mode-tab");
      if (mode === "wysiwyg" && tabBtns[0]) tabBtns[0].classList.add("active");
      else if (mode === "markdown" && tabBtns[1]) tabBtns[1].classList.add("active");
      else if (mode === "split" && tabBtns[2]) tabBtns[2].classList.add("active");
    }

    const wysiwygPane = document.getElementById("editor-wysiwyg-pane");
    const markdownPane = document.getElementById("editor-markdown-pane");
    const splitPane = document.getElementById("editor-split-pane");
    const toolbar = document.getElementById("editor-toolbar");
    const formattingTools = document.getElementById("editor-formatting-tools");

    // A barra do editor permanece sempre visível para permitir alternar entre os modos
    if (toolbar) toolbar.style.display = "flex";

    if (mode === "wysiwyg") {
      this.syncEditorMarkdown();
      wysiwygPane.style.display = "block";
      markdownPane.style.display = "none";
      splitPane.style.display = "none";
      if (formattingTools) formattingTools.style.display = "inline-flex";
      if (this.tiptapEditor) {
        this.tiptapEditor.commands.setContent(this.editorMarkdownContent);
      } else {
        document.getElementById("wysiwyg-editor").innerHTML = MarkdownConverter.toHtml(this.editorMarkdownContent);
      }
    } else if (mode === "markdown") {
      this.syncEditorMarkdown();
      wysiwygPane.style.display = "none";
      markdownPane.style.display = "block";
      splitPane.style.display = "none";
      if (formattingTools) formattingTools.style.display = "none";
      document.getElementById("raw-markdown-input").value = this.editorMarkdownContent;
    } else if (mode === "split") {
      this.syncEditorMarkdown();
      wysiwygPane.style.display = "none";
      markdownPane.style.display = "block";
      splitPane.style.display = "block";
      if (formattingTools) formattingTools.style.display = "none";
      document.getElementById("raw-markdown-input").value = this.editorMarkdownContent;
      document.getElementById("split-preview-content").innerHTML = MarkdownConverter.toHtml(this.editorMarkdownContent);
    }
  }

  syncEditorMarkdown() {
    if (this.editorMode === "wysiwyg") {
      if (this.tiptapEditor && this.tiptapEditor.storage && this.tiptapEditor.storage.markdown) {
        this.editorMarkdownContent = this.tiptapEditor.storage.markdown.getMarkdown();
      }
    } else {
      const rawEl = document.getElementById("raw-markdown-input");
      if (rawEl) {
        this.editorMarkdownContent = rawEl.value;
      }
    }
  }

  onMarkdownInput() {
    this.editorMarkdownContent = document.getElementById("raw-markdown-input").value;
    document.getElementById("split-preview-content").innerHTML = MarkdownConverter.toHtml(this.editorMarkdownContent);
  }

  // Tiptap Commands
  editorUndo() {
    if (this.tiptapEditor) this.tiptapEditor.chain().focus().undo().run();
  }

  editorRedo() {
    if (this.tiptapEditor) this.tiptapEditor.chain().focus().redo().run();
  }

  editorToggleBold() {
    if (this.tiptapEditor) this.tiptapEditor.chain().focus().toggleBold().run();
  }

  editorToggleItalic() {
    if (this.tiptapEditor) this.tiptapEditor.chain().focus().toggleItalic().run();
  }

  editorToggleStrike() {
    if (this.tiptapEditor) this.tiptapEditor.chain().focus().toggleStrike().run();
  }

  editorToggleHeading(level) {
    if (this.tiptapEditor) this.tiptapEditor.chain().focus().toggleHeading({ level }).run();
  }

  editorToggleBulletList() {
    if (this.tiptapEditor) this.tiptapEditor.chain().focus().toggleBulletList().run();
  }

  editorToggleOrderedList() {
    if (this.tiptapEditor) this.tiptapEditor.chain().focus().toggleOrderedList().run();
  }

  editorToggleBlockquote() {
    if (this.tiptapEditor) this.tiptapEditor.chain().focus().toggleBlockquote().run();
  }

  editorToggleCodeBlock() {
    if (this.tiptapEditor) this.tiptapEditor.chain().focus().toggleCodeBlock().run();
  }

  editorInsertTable() {
    if (this.tiptapEditor) {
      this.tiptapEditor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
    }
  }

  editorAddRow() {
    if (this.tiptapEditor) this.tiptapEditor.chain().focus().addRowAfter().run();
  }

  editorDeleteRow() {
    if (this.tiptapEditor) this.tiptapEditor.chain().focus().deleteRow().run();
  }

  editorAddColumn() {
    if (this.tiptapEditor) this.tiptapEditor.chain().focus().addColumnAfter().run();
  }

  editorDeleteColumn() {
    if (this.tiptapEditor) this.tiptapEditor.chain().focus().deleteColumn().run();
  }

  editorDeleteTable() {
    if (this.tiptapEditor) this.tiptapEditor.chain().focus().deleteTable().run();
  }

  editorInsertImage(url) {
    if (!url) {
      url = prompt("Insira a URL ou o caminho da imagem corporativa (ex: /api/media/...):");
    }
    if (url && this.tiptapEditor) {
      this.tiptapEditor.chain().focus().setImage({ src: url }).run();
    }
  }

  cancelEditor() {
    if (confirm("Deseja sair do editor? Alterações não salvas serão descartadas.")) {
      if (this.currentDoc) {
        this.openReader(this.currentDocDeptSlug, this.currentDocSlug);
      } else {
        this.showCatalog();
      }
    }
  }

  async saveDraftOnly() {
    this.syncEditorMarkdown();
    const summary = document.getElementById("editor-change-summary").value || "Atualização de rascunho";
    const res = await this.apiFetch(`/api/documents/${this.editingDocId}/save-draft`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content_markdown: this.editorMarkdownContent,
        change_summary: summary,
        expected_version: this.editingDocExpectedVersion
      })
    });

    if (!res.ok) {
      const err = await res.json();
      alert(`Aviso: ${err.detail}`);
      return;
    }

    const data = await res.json();
    alert(`Rascunho salvo com sucesso! Versão ${data.version_number} gerada.`);
    await this.loadDocuments();
    await this.openReader(this.currentDocDeptSlug, this.currentDocSlug);
  }

  async submitForReview() {
    await this.saveDraftOnly();
    await this.apiFetch(`/api/documents/${this.editingDocId}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target_status: "in_review" })
    });
    alert("Documento submetido para revisão da gerência com sucesso!");
    await this.loadDocuments();
    await this.openReader(this.currentDocDeptSlug, this.currentDocSlug);
  }

  async publishFromEditor() {
    await this.saveDraftOnly();
    await this.publishCurrentDoc();
  }

  async publishCurrentDoc() {
    const docId = this.editingDocId || (this.currentDoc && this.currentDoc.id);
    if (!docId) return;

    if (!confirm("Confirmar a publicação desta versão? Ela ficará disponível para todos os leitores autorizados.")) return;

    const res = await this.apiFetch(`/api/documents/${docId}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target_status: "published" })
    });

    if (!res.ok) {
      const err = await res.json();
      alert(err.detail || "Erro ao publicar versão.");
      return;
    }

    alert("Documento publicado com sucesso!");
    await this.loadDepartments();
    await this.loadDocuments();
    if (this.currentDocDeptSlug && this.currentDocSlug) {
      await this.openReader(this.currentDocDeptSlug, this.currentDocSlug);
    } else {
      this.showCatalog();
    }
  }

  // --- DRAWERS & MODALS ---
  openVersionsDrawer() {
    if (!this.currentDoc) return;
    const container = document.getElementById("versions-list-container");
    container.innerHTML = "";

    this.currentDoc.versions.forEach(v => {
      const card = document.createElement("div");
      card.style = `border: 1px solid ${v.is_published ? "var(--primary)" : "var(--border-color)"}; border-radius: 8px; padding: 12px; margin-bottom: 12px; background: ${v.is_published ? "var(--primary-light)" : "#ffffff"};`;
      card.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
          <strong style="color: #0f172a;">Versão v${v.version_number}</strong>
          ${v.is_published ? '<span class="badge-status status-published">Publicada Ativa</span>' : ''}
        </div>
        <div style="font-size: 0.82rem; color: #475569; margin-bottom: 6px;">${escapeHtml(v.change_summary || "Sem descrição.")}</div>
        <div style="font-size: 0.75rem; color: var(--text-muted); display:flex; justify-content:space-between; align-items:center;">
          <span>Por: ${escapeHtml(v.created_by)} • ${v.created_at}</span>
          <button class="btn btn-outline btn-sm" onclick="app.viewHistoricalSnapshot('${v.version_number}')">Visualizar</button>
        </div>
      `;
      container.appendChild(card);
    });

    document.getElementById("versions-drawer").classList.add("open");
  }

  closeVersionsDrawer() {
    document.getElementById("versions-drawer").classList.remove("open");
  }

  async exportCurrentDocPdf() {
    if (!this.currentDoc || !this.currentDocDeptSlug || !this.currentDocSlug) {
      alert("Nenhum documento selecionado para exportação.");
      return;
    }

    const btn = document.getElementById("btn-export-pdf");
    const originalHtml = btn ? btn.innerHTML : "";
    if (btn) {
      btn.innerHTML = `<span>Gerando PDF...</span>`;
      btn.disabled = true;
    }

    try {
      const url = `/api/documents/${this.currentDocDeptSlug}/${this.currentDocSlug}/export/pdf`;
      const res = await this.apiFetch(url);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Erro ao gerar PDF corporativo.");
      }

      const blob = await res.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = `${this.currentDocSlug}-v${this.currentDoc.current_version.version_number}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(downloadUrl);
    } catch (e) {
      console.error(e);
      alert(e.message || "Falha ao exportar PDF.");
    } finally {
      if (btn) {
        btn.innerHTML = originalHtml;
        btn.disabled = false;
      }
    }
  }

  async viewHistoricalSnapshot(verNum) {
    const res = await this.apiFetch(`/api/documents/${this.currentDoc.id}/version/${verNum}`);
    if (!res.ok) return;
    const snap = await res.json();
    
    document.getElementById("reader-content-body").innerHTML = `
      <div style="background: #fef9c3; border: 1px solid #fde047; padding: 12px 16px; border-radius: 8px; margin-bottom: 24px; color: #854d0e;">
        <strong>⚠️ Modo de Visualização de Snapshot Histórico: Versão v${snap.version_number}</strong><br/>
        Gravada em ${snap.created_at} por ${snap.created_by}. Resumo: "${snap.change_summary}".
      </div>
      ${MarkdownConverter.toHtml(snap.content_markdown)}
    `;
    this.closeVersionsDrawer();
  }

  openCommentsDrawer() {
    if (!this.currentDoc) return;
    this.renderCommentsList();
    document.getElementById("comments-drawer").classList.add("open");
  }

  closeCommentsDrawer() {
    document.getElementById("comments-drawer").classList.remove("open");
  }

  renderCommentsList() {
    const container = document.getElementById("comments-list-container");
    container.innerHTML = "";

    if (this.currentDoc.comments.length === 0) {
      container.innerHTML = "<div style='font-size:0.85rem; color:var(--text-muted); text-align:center;'>Nenhum comentário registrado ainda.</div>";
      return;
    }

    this.currentDoc.comments.forEach(c => {
      const div = document.createElement("div");
      div.style = `border: 1px solid var(--border-color); border-radius: 8px; padding: 12px; background: ${c.is_resolved ? "#f8fafc" : "#ffffff"};`;
      div.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 4px;">
          <strong style="font-size: 0.85rem; color: #1e293b;">${escapeHtml(c.author)}</strong>
          <span style="font-size: 0.72rem; color: var(--text-muted);">${c.created_at}</span>
        </div>
        <p style="font-size: 0.85rem; color: #334155; margin-bottom: 8px;">${escapeHtml(c.body)}</p>
        <div style="display:flex; justify-content:flex-end;">
          <button class="btn btn-outline btn-sm" onclick="app.toggleResolveComment('${c.id}')">
            ${c.is_resolved ? "↩️ Reabrir" : "✓ Marcar Resolvido"}
          </button>
        </div>
      `;
      container.appendChild(div);
    });
  }

  async submitNewComment() {
    const bodyInput = document.getElementById("new-comment-body");
    const text = bodyInput.value.trim();
    if (!text) return;

    await this.apiFetch(`/api/documents/${this.currentDoc.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: text })
    });

    bodyInput.value = "";
    await this.openReader(this.currentDocDeptSlug, this.currentDocSlug);
    this.renderCommentsList();
  }

  async toggleResolveComment(commentId) {
    await this.apiFetch(`/api/comments/${commentId}/resolve`, { method: "POST" });
    await this.openReader(this.currentDocDeptSlug, this.currentDocSlug);
    this.renderCommentsList();
  }

  // --- NEW DOC MODAL ---
  openNewDocModal() {
    document.getElementById("modal-new-doc").classList.add("open");
    ModernSelect.sync("new-doc-dept");
    ModernSelect.sync("new-doc-cat");
  }

  closeNewDocModal() {
    document.getElementById("modal-new-doc").classList.remove("open");
    ModernSelect.closeAll();
  }

  async confirmCreateNewDoc() {
    const title = document.getElementById("new-doc-title").value.trim();
    const slug = document.getElementById("new-doc-slug").value.trim();
    const deptId = document.getElementById("new-doc-dept").value;
    const catId = document.getElementById("new-doc-cat").value || null;
    const desc = document.getElementById("new-doc-desc").value.trim();
    const tagsRaw = document.getElementById("new-doc-tags").value.trim();
    const tags = tagsRaw ? tagsRaw.split(",").map(t => t.trim()) : [];

    if (!title || !slug || !deptId) {
      alert("Preencha título, slug e departamento.");
      return;
    }

    const initialMd = `# ${title}\n\n> **Responsável:** ${this.currentUser.display_name}  \n> **Status:** Rascunho Inicial\n\n## 1. Objetivo\nDescreva a finalidade deste procedimento...\n\n## 2. Instruções de Execução\n1. Passo um\n2. Passo dois\n`;

    const res = await this.apiFetch("/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        slug,
        department_id: deptId,
        category_id: catId,
        description: desc,
        tags,
        content_markdown: initialMd
      })
    });

    if (!res.ok) {
      const err = await res.json();
      alert(`Erro: ${err.detail}`);
      return;
    }

    const data = await res.json();
    this.closeNewDocModal();
    await this.loadDepartments();
    await this.loadDocuments();
    await this.openReader(data.dept_slug, data.slug);
  }

  // --- DOCX IMPORT PIPELINE REAL ---
  openImportModal() {
    document.getElementById("modal-import-docx").classList.add("open");
    document.getElementById("docx-preview-box").style.display = "none";
    document.getElementById("docx-file-meta").style.display = "none";
    document.getElementById("docx-selected-name").textContent = "Nenhum arquivo selecionado";
    document.getElementById("docx-target-title").value = "";
    document.getElementById("docx-target-slug").value = "";
    const btn = document.getElementById("btn-confirm-import");
    btn.disabled = true;
    btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="20 6 9 17 4 12"/></svg> <span>Criar Rascunho para Revisão</span>`;
    this.uploadedDocxData = null;
    ModernSelect.sync("docx-target-dept");
    ModernSelect.sync("docx-target-cat");
  }

  closeImportModal() {
    document.getElementById("modal-import-docx").classList.remove("open");
    this.uploadedDocxData = null;
    ModernSelect.closeAll();
  }

  async handleDocxFileSelected(input) {
    if (!input.files || !input.files[0]) return;
    const file = input.files[0];
    if (!file.name.toLowerCase().endsWith(".docx")) {
      alert("Por favor, selecione um arquivo válido do Microsoft Word (.docx).");
      return;
    }

    const nameEl = document.getElementById("docx-selected-name");
    nameEl.textContent = `Carregando e analisando ${file.name}...`;

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await this.apiFetch("/api/imports/docx-upload", {
        method: "POST",
        body: formData
      });

      if (!res.ok) {
        const err = await res.json();
        alert(err.detail || "Erro ao processar arquivo DOCX.");
        nameEl.textContent = "Erro ao carregar arquivo.";
        return;
      }

      const data = await res.json();
      this.uploadedDocxData = data;

      nameEl.textContent = `Arquivo carregado: ${data.original_filename}`;
      const metaEl = document.getElementById("docx-file-meta");
      metaEl.style.display = "block";
      metaEl.textContent = `SHA-256: ${data.sha256.substring(0, 16)}... | Tamanho: ${(data.size_bytes / 1024).toFixed(1)} KB`;

      // Preenche sugestão de título e slug
      document.getElementById("docx-target-title").value = data.suggested_title || "";
      document.getElementById("docx-target-slug").value = data.suggested_slug || "";

      // Exibe prévia do Markdown e alertas
      document.getElementById("docx-preview-box").style.display = "block";
      const warningsList = document.getElementById("docx-warnings-list");
      warningsList.innerHTML = (data.warnings || []).map(w => `<li>${escapeHtml(w)}</li>`).join("");
      document.getElementById("docx-preview-text").textContent = data.markdown;

      // Habilita botão de confirmação
      document.getElementById("btn-confirm-import").disabled = false;
    } catch (e) {
      console.error(e);
      alert("Falha na comunicação com o servidor ao enviar o arquivo DOCX.");
      nameEl.textContent = "Erro de conexão.";
    }
  }

  async confirmDocxImport() {
    if (!this.uploadedDocxData) return;

    const title = document.getElementById("docx-target-title").value.trim();
    const slug = document.getElementById("docx-target-slug").value.trim();
    const deptId = document.getElementById("docx-target-dept").value;
    const catId = document.getElementById("docx-target-cat").value || null;

    if (!title || !slug || !deptId) {
      alert("Preencha o título oficial, o identificador (slug) e o departamento de destino.");
      return;
    }

    const btnConfirm = document.getElementById("btn-confirm-import");
    btnConfirm.disabled = true;
    btnConfirm.textContent = "Gravando Rascunho...";

    try {
      const res = await this.apiFetch("/api/imports/docx-confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          file_token: this.uploadedDocxData.file_token,
          title: title,
          slug: slug,
          department_id: deptId,
          category_id: catId,
          content_markdown: this.uploadedDocxData.markdown,
          change_summary: "Importação e conversão de acervo original DOCX"
        })
      });

      if (!res.ok) {
        const err = await res.json();
        alert(err.detail || "Erro ao confirmar importação do documento.");
        btnConfirm.disabled = false;
        btnConfirm.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="20 6 9 17 4 12"/></svg> <span>Criar Rascunho para Revisão</span>`;
        return;
      }

      const created = await res.json();
      this.closeImportModal();

      // Recarrega árvore de navegação e acervo
      await this.loadNavigationTree();
      await this.loadDepartments();
      await this.loadDocuments();

      // Abre imediatamente no leitor e depois entra no editor para revisão humana
      await this.openReader(created.department_slug, created.slug);
      this.openEditorForCurrentDoc();

      alert("Documento importado com sucesso! O rascunho está aberto no editor para sua conferência e revisão humana.");
    } catch (e) {
      console.error(e);
      alert("Erro ao confirmar importação.");
      btnConfirm.disabled = false;
      btnConfirm.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="20 6 9 17 4 12"/></svg> <span>Criar Rascunho para Revisão</span>`;
    }
  }

  // ========================================================================
  // --- FASE 7: PAINEL ADMINISTRATIVO & GOVERNANÇA CORPORATIVA ---
  // ========================================================================
  closeUserMenu() {
    const m = document.getElementById("slite-user-menu");
    if (m) m.classList.remove("open");
  }

  async openAdminGovernance() {
    if (!this.currentUser || !this.currentUser.is_admin) {
      alert("Acesso exclusivo para administradores corporativos.");
      return;
    }
    const modal = document.getElementById("modal-admin-governance");
    if (modal) {
      modal.classList.add("open");
      this.switchAdminTab("users");
    }
  }

  closeAdminGovernance() {
    const modal = document.getElementById("modal-admin-governance");
    if (modal) modal.classList.remove("open");
    ModernSelect.closeAll();
  }

  openAuditModal() {
    this.openAdminGovernance();
    this.switchAdminTab("audit");
  }

  closeAuditModal() {
    this.closeAdminGovernance();
  }

  switchAdminTab(tab) {
    const tabUsers = document.getElementById("admin-tab-users");
    const tabAudit = document.getElementById("admin-tab-audit");
    const btnUsers = document.getElementById("tab-nav-users");
    const btnAudit = document.getElementById("tab-nav-audit");

    ModernSelect.closeAll();

    if (tab === "users") {
      if (tabUsers) tabUsers.style.display = "flex";
      if (tabAudit) tabAudit.style.display = "none";
      if (btnUsers) btnUsers.classList.add("active");
      if (btnAudit) btnAudit.classList.remove("active");
      this.loadAdminUsers();
    } else {
      if (tabUsers) tabUsers.style.display = "none";
      if (tabAudit) tabAudit.style.display = "flex";
      if (btnUsers) btnUsers.classList.remove("active");
      if (btnAudit) btnAudit.classList.add("active");
      ModernSelect.sync("admin-audit-action");
      this.loadAdminAudit();
    }
  }

  async loadAdminUsers() {
    try {
      const res = await this.apiFetch("/api/admin/users");
      if (!res.ok) {
        if (res.status === 403) alert("Acesso negado: apenas administradores podem gerenciar usuários.");
        return;
      }
      this.adminUsersCache = await res.json();
      this.renderAdminUsers(this.adminUsersCache);
    } catch (e) {
      console.error("Erro ao carregar colaboradores:", e);
    }
  }

  filterAdminUsers(query) {
    if (!this.adminUsersCache) return;
    const q = (query || "").toLowerCase().trim();
    if (!q) {
      this.renderAdminUsers(this.adminUsersCache);
      return;
    }
    const filtered = this.adminUsersCache.filter(u => {
      const uname = (u.username || "").toLowerCase();
      const dname = (u.display_name || "").toLowerCase();
      const email = (u.email || "").toLowerCase();
      const matchDept = (u.departments || []).some(d => {
        const name = typeof d === 'object' ? (d.name || d.slug || '') : String(d);
        return name.toLowerCase().includes(q);
      });
      return uname.includes(q) || dname.includes(q) || email.includes(q) || matchDept;
    });
    this.renderAdminUsers(filtered);
  }

  renderAdminUsers(users) {
    const tbody = document.getElementById("admin-users-tbody");
    if (!tbody) return;
    if (!users || users.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 24px; color: var(--text-muted);">Nenhum colaborador encontrado</td></tr>`;
      return;
    }

    tbody.innerHTML = users.map(u => {
      const initials = (u.display_name || u.username).split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase();
      const isAdmin = u.is_admin;
      const globalRole = (u.global_roles && u.global_roles[0]) || (isAdmin ? "administrador" : "leitor");
      let roleBadgeClass = "admin-badge-leitor";
      if (isAdmin || globalRole.toLowerCase() === "administrador") roleBadgeClass = "admin-badge-admin";
      else if (globalRole.toLowerCase() === "editor") roleBadgeClass = "admin-badge-editor";
      else if (globalRole.toLowerCase() === "revisor" || globalRole.toLowerCase() === "aprovador") roleBadgeClass = "admin-badge-revisor";

      const rawDepts = u.departments || [];
      const deptsHtml = rawDepts.length > 0
        ? rawDepts.map(d => {
            const name = typeof d === 'object' ? (d.name || d.slug || '') : String(d);
            return `<span class="admin-dept-tag">${escapeHtml(name)}</span>`;
          }).join("")
        : `<span style="font-size:0.75rem; color:var(--text-muted);">Geral / Todos</span>`;

      const isSelf = this.currentUser && String(this.currentUser.id) === String(u.id);

      return `
        <tr>
          <td>
            <div class="admin-user-cell">
              <div class="admin-user-avatar">${initials}</div>
              <div class="admin-user-meta">
                <span class="admin-user-name">${escapeHtml(u.display_name)} ${isSelf ? '<span style="font-size:0.7rem; color:var(--text-muted);">(Você)</span>' : ''}</span>
                <span class="admin-user-sub">@${escapeHtml(u.username)} • ${escapeHtml(u.email || "")}</span>
              </div>
            </div>
          </td>
          <td>
            <span class="admin-badge ${roleBadgeClass}">
              ${isAdmin ? "Administrador" : escapeHtml(globalRole.toUpperCase())}
            </span>
          </td>
          <td>${deptsHtml}</td>
          <td>
            <label class="admin-status-toggle" title="${isSelf ? 'Você não pode desativar seu próprio acesso' : (u.is_active ? 'Conta Ativa' : 'Conta Inativa')}">
              <input type="checkbox" ${u.is_active ? 'checked' : ''} ${isSelf ? 'disabled' : ''} onchange="app.toggleAdminUserStatus('${u.id}', this.checked, this)">
              <div class="admin-toggle-track">
                <div class="admin-toggle-thumb"></div>
              </div>
              <span style="font-size:0.75rem; color: ${u.is_active ? '#10B981' : 'var(--text-muted)'}; font-weight:500;">
                ${u.is_active ? 'Ativo' : 'Inativo'}
              </span>
            </label>
          </td>
          <td style="text-align: right;">
            <button class="btn btn-outline btn-sm" onclick="app.openAdminUserModal('${u.id}')" style="padding: 4px 10px; font-size: 0.75rem;">
              Editar
            </button>
          </td>
        </tr>
      `;
    }).join("");
  }

  async toggleAdminUserStatus(userId, isChecked, checkboxElement) {
    try {
      const res = await this.apiFetch(`/api/admin/users/${userId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: isChecked })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.detail || "Não foi possível atualizar o status do colaborador.");
        if (checkboxElement) checkboxElement.checked = !isChecked;
        return;
      }
      const updated = await res.json();
      if (this.adminUsersCache) {
        const u = this.adminUsersCache.find(x => String(x.id) === String(userId));
        if (u) u.is_active = updated.is_active;
        this.renderAdminUsers(this.adminUsersCache);
      }
    } catch (e) {
      console.error("Erro ao alterar status:", e);
      if (checkboxElement) checkboxElement.checked = !isChecked;
    }
  }

  async openAdminUserModal(userId = null) {
    if (!this.departments || this.departments.length === 0) {
      await this.loadDepartments();
    }

    const modal = document.getElementById("modal-admin-user-form");
    if (!modal) return;

    const titleEl = document.getElementById("admin-user-modal-title");
    const idInput = document.getElementById("admin-form-user-id");
    const userInput = document.getElementById("admin-form-username");
    const userHelp = document.getElementById("admin-form-username-help");
    const nameInput = document.getElementById("admin-form-name");
    const emailInput = document.getElementById("admin-form-email");
    const passInput = document.getElementById("admin-form-password");
    const passLabel = document.getElementById("admin-form-password-label");
    const passHelp = document.getElementById("admin-form-password-help");
    const adminCheck = document.getElementById("admin-form-is-admin");
    const globalRoleSel = document.getElementById("admin-form-global-role");
    const deptRoleSel = document.getElementById("admin-form-dept-role");
    const activeCheck = document.getElementById("admin-form-is-active");
    const deptsContainer = document.getElementById("admin-form-depts-container");

    // Renderiza departamentos com estilo idêntico aos inputs padrão
    if (deptsContainer && this.departments) {
      deptsContainer.innerHTML = this.departments.map(d => `
        <label class="admin-dept-check-item">
          <input type="checkbox" name="admin-form-dept" value="${escapeHtml(d.id)}" id="admin-dept-chk-${escapeHtml(d.id)}" data-slug="${escapeHtml(d.slug)}" data-name="${escapeHtml(d.name)}">
          <span>${escapeHtml(d.name)}</span>
        </label>
      `).join("");
    }

    if (userId) {
      const user = this.adminUsersCache ? this.adminUsersCache.find(u => String(u.id) === String(userId)) : null;
      if (!user) {
        alert("Colaborador não encontrado.");
        return;
      }

      titleEl.textContent = "Editar Colaborador";
      idInput.value = user.id;
      userInput.value = user.username;
      userInput.disabled = true;
      if (userHelp) userHelp.textContent = "O identificador de login corporativo não pode ser alterado";
      nameInput.value = user.display_name || "";
      emailInput.value = user.email || "";
      passInput.value = "";
      if (passLabel) passLabel.textContent = "Redefinir Senha";
      if (passHelp) passHelp.style.display = "inline";

      adminCheck.checked = !!user.is_admin;
      const gRole = (user.global_roles && user.global_roles[0]) || (user.is_admin ? "administrador" : "editor");
      if (globalRoleSel) globalRoleSel.value = gRole.toLowerCase();

      const dRole = (user.department_roles && typeof user.department_roles === 'object')
        ? (Object.values(user.department_roles)[0] || "editor")
        : "editor";
      if (deptRoleSel) deptRoleSel.value = dRole.toLowerCase();

      activeCheck.checked = !!user.is_active;

      // Coleta identificadores de departamentos vinculados
      const userDeptKeys = new Set();
      if (user.departments) {
        user.departments.forEach(x => userDeptKeys.add(typeof x === 'object' ? x.name : String(x)));
      }
      if (user.department_slugs) {
        user.department_slugs.forEach(x => userDeptKeys.add(String(x)));
      }
      if (user.department_ids) {
        user.department_ids.forEach(x => userDeptKeys.add(String(x)));
      }
      if (user.department_objects) {
        user.department_objects.forEach(x => {
          if (x.id) userDeptKeys.add(String(x.id));
          if (x.slug) userDeptKeys.add(String(x.slug));
          if (x.name) userDeptKeys.add(String(x.name));
        });
      }

      this.departments.forEach(d => {
        const chk = document.getElementById(`admin-dept-chk-${d.id}`);
        if (chk) {
          chk.checked = userDeptKeys.has(String(d.id)) || userDeptKeys.has(String(d.slug)) || userDeptKeys.has(String(d.name));
        }
      });
    } else {
      titleEl.textContent = "Novo Colaborador";
      idInput.value = "";
      userInput.value = "";
      userInput.disabled = false;
      if (userHelp) userHelp.textContent = "Usado para autenticação corporativa";
      nameInput.value = "";
      emailInput.value = "";
      passInput.value = "";
      if (passLabel) passLabel.textContent = "Senha de Acesso *";
      if (passHelp) passHelp.style.display = "none";
      adminCheck.checked = false;
      if (globalRoleSel) globalRoleSel.value = "editor";
      if (deptRoleSel) deptRoleSel.value = "editor";
      activeCheck.checked = true;
    }

    modal.classList.add("open");
    ModernSelect.sync("admin-form-global-role");
    ModernSelect.sync("admin-form-dept-role");
  }

  closeAdminUserModal() {
    const modal = document.getElementById("modal-admin-user-form");
    if (modal) modal.classList.remove("open");
    ModernSelect.closeAll();
  }

  onAdminCheckboxChange() {
    const adminCheck = document.getElementById("admin-form-is-admin");
    const globalRoleSel = document.getElementById("admin-form-global-role");
    if (adminCheck && globalRoleSel) {
      if (adminCheck.checked) {
        globalRoleSel.value = "administrador";
      } else if (globalRoleSel.value === "administrador") {
        globalRoleSel.value = "editor";
      }
      ModernSelect.sync("admin-form-global-role");
    }
  }

  async saveAdminUser() {
    const idInput = document.getElementById("admin-form-user-id");
    const userInput = document.getElementById("admin-form-username");
    const nameInput = document.getElementById("admin-form-name");
    const emailInput = document.getElementById("admin-form-email");
    const passInput = document.getElementById("admin-form-password");
    const adminCheck = document.getElementById("admin-form-is-admin");
    const globalRoleSel = document.getElementById("admin-form-global-role");
    const deptRoleSel = document.getElementById("admin-form-dept-role");
    const activeCheck = document.getElementById("admin-form-is-active");

    const userId = idInput ? idInput.value : null;
    const isEdit = !!userId;

    const username = userInput ? userInput.value.trim() : "";
    const displayName = nameInput ? nameInput.value.trim() : "";
    const email = emailInput ? emailInput.value.trim() : "";
    const password = passInput ? passInput.value : "";
    const isAdmin = adminCheck ? adminCheck.checked : false;
    const roleName = globalRoleSel ? globalRoleSel.value : "editor";
    const deptRoleName = deptRoleSel ? deptRoleSel.value : "editor";
    const isActive = activeCheck ? activeCheck.checked : true;

    if (!isEdit && !username) {
      alert("Por favor informe o nome de usuário.");
      return;
    }
    if (!displayName) {
      alert("Por favor informe o nome completo do colaborador.");
      return;
    }
    if (!email) {
      alert("Por favor informe o e-mail corporativo.");
      return;
    }
    if (!isEdit && !password) {
      alert("Por favor defina uma senha inicial para o colaborador.");
      return;
    }

    const checkedBoxes = document.querySelectorAll('input[name="admin-form-dept"]:checked');
    const departmentIds = Array.from(checkedBoxes).map(cb => cb.value);

    const btnSave = document.getElementById("btn-save-admin-user");
    if (btnSave) {
      btnSave.disabled = true;
      btnSave.innerHTML = `<span>Salvando...</span>`;
    }

    try {
      const globalRoleCapitalized = isAdmin 
        ? "Administrador" 
        : roleName.charAt(0).toUpperCase() + roleName.slice(1);
      const deptRoleCapitalized = deptRoleName.charAt(0).toUpperCase() + deptRoleName.slice(1);

      const deptRoles = {};
      departmentIds.forEach(id => {
        deptRoles[id] = deptRoleCapitalized;
      });

      let res;
      if (isEdit) {
        const payload = {
          display_name: displayName,
          email: email,
          is_admin: isAdmin,
          is_active: isActive,
          global_role: globalRoleCapitalized,
          departments: departmentIds,
          department_roles: deptRoles
        };
        if (password && password.trim()) {
          payload.password = password.trim();
        }
        res = await this.apiFetch(`/api/admin/users/${userId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
      } else {
        const payload = {
          username: username,
          display_name: displayName,
          email: email,
          password: password,
          is_admin: isAdmin,
          is_active: isActive,
          global_role: globalRoleCapitalized,
          departments: departmentIds,
          department_roles: deptRoles
        };
        res = await this.apiFetch("/api/admin/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.detail || "Erro ao salvar colaborador.");
        return;
      }

      this.closeAdminUserModal();
      await this.loadAdminUsers();
      await this.loadUsers();
      if (this.currentUser && String(this.currentUser.id) === String(userId)) {
        await this.loadCurrentUser();
      }
    } catch (e) {
      console.error("Erro ao salvar colaborador:", e);
      alert("Falha na comunicação com o servidor.");
    } finally {
      if (btnSave) {
        btnSave.disabled = false;
        btnSave.innerHTML = `<span>Salvar Colaborador</span>`;
      }
    }
  }

  async loadAdminAudit() {
    const actionEl = document.getElementById("admin-audit-action");
    const actorEl = document.getElementById("admin-audit-actor");
    const countEl = document.getElementById("admin-audit-count");
    const tbody = document.getElementById("admin-audit-tbody");

    const action = actionEl ? actionEl.value : "";
    const actor = actorEl ? actorEl.value.trim() : "";

    const params = new URLSearchParams({ limit: "50", offset: "0" });
    if (action) params.append("action", action);
    if (actor) params.append("actor_username", actor);

    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 20px; color:var(--text-muted);">Consultando registros criptográficos de auditoria...</td></tr>`;
    }

    try {
      const res = await this.apiFetch(`/api/admin/audit/logs?${params.toString()}`);
      if (!res.ok) {
        if (tbody) tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 20px; color:var(--tag-red-text);">Acesso negado à auditoria corporativa.</td></tr>`;
        return;
      }
      const data = await res.json();
      const logs = data.items || [];

      if (countEl) {
        countEl.textContent = `Exibindo ${logs.length} de ${data.total} registros auditados`;
      }

      if (!tbody) return;
      if (logs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 24px; color: var(--text-muted);">Nenhum registro de auditoria corresponde aos filtros aplicados.</td></tr>`;
        return;
      }

      tbody.innerHTML = logs.map(l => {
        let actionBadgeClass = "admin-badge-leitor";
        if (l.action.startsWith("auth.")) actionBadgeClass = "admin-badge-editor";
        else if (l.action.startsWith("document.")) actionBadgeClass = "admin-badge-revisor";
        else if (l.action.startsWith("admin.")) actionBadgeClass = "admin-badge-admin";

        const dtStr = l.created_at ? l.created_at.replace("T", " ").substring(0, 19) : "";
        const detailsStr = l.details ? (typeof l.details === "object" ? JSON.stringify(l.details) : l.details) : "-";

        return `
          <tr>
            <td style="font-family:var(--font-mono); font-size:0.75rem; color:var(--text-muted);">${escapeHtml(dtStr)}</td>
            <td style="font-weight:600; color:var(--brand-black);">@${escapeHtml(l.actor_username || "sistema")}</td>
            <td><span class="admin-badge ${actionBadgeClass}">${escapeHtml(l.action)}</span></td>
            <td style="font-size:0.78rem; font-family:var(--font-mono);">${escapeHtml(l.target_type || "-")}${l.target_id ? ` #${l.target_id}` : ''}</td>
            <td style="font-family:var(--font-mono); font-size:0.72rem; max-width:320px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(detailsStr)}">
              ${escapeHtml(detailsStr)}
            </td>
          </tr>
        `;
      }).join("");
    } catch (e) {
      console.error("Erro ao carregar auditoria:", e);
      if (tbody) tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 20px; color:var(--tag-red-text);">Erro ao consultar trilha de auditoria.</td></tr>`;
    }
  }

  exportAdminAuditCsv() {
    const actionEl = document.getElementById("admin-audit-action");
    const actorEl = document.getElementById("admin-audit-actor");
    const action = actionEl ? actionEl.value : "";
    const actor = actorEl ? actorEl.value.trim() : "";

    const params = new URLSearchParams();
    if (action) params.append("action", action);
    if (actor) params.append("actor_username", actor);

    const token = this.getAuthToken();
    if (token) params.append("token", token);

    const url = `/api/admin/audit/export/csv?${params.toString()}`;
    window.open(url, "_blank");
  }
}

const app = new AppState();
document.addEventListener("DOMContentLoaded", () => {
  app.init();
  document.addEventListener("click", (e) => {
    const m = document.getElementById("slite-user-menu");
    if (m && (!e.target || !e.target.closest(".slite-user-trigger"))) {
      m.classList.remove("open");
    }
    const tm = document.getElementById("tool-table-menu");
    if (tm && (!e.target || !e.target.closest(".tool-dropdown-wrapper"))) {
      tm.style.display = "none";
    }
    const sm = document.getElementById("slash-command-menu");
    if (sm && (!e.target || !e.target.closest("#slash-command-menu"))) {
      sm.style.display = "none";
    }
  });

  // Atalhos Globais de Teclado (Fase 5 - Spotlight)
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      app.openSpotlight();
      return;
    }
    const tag = (document.activeElement && document.activeElement.tagName) || "";
    const isEditing = tag === "INPUT" || tag === "TEXTAREA" || (document.activeElement && document.activeElement.isContentEditable);
    if (e.key === "/" && !isEditing) {
      e.preventDefault();
      app.openSpotlight();
      return;
    }
    if (e.key === "Escape") {
      app.closeSpotlight();
    }
  });
});
