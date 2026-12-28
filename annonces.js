const SHEET_CSV_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vQX3IYO1dprCvh8tm78gMRA0Ovfk4WHBDBx3tPSgLD6KA2ZBBemWf4XH9wSGjim99i4_fPrsZHOA1uZ/pub?gid=112304126&single=true&output=csv";

function parseCSVLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCSV(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = parseCSVLine(lines[0]).map((h) => h.toLowerCase());
  return lines.slice(1).map((line) => {
    const cols = parseCSVLine(line);
    const row = {};
    headers.forEach((h, idx) => {
      row[h] = cols[idx] || "";
    });
    return {
      horodateur: row["horodateur"] || row["timestamp"] || "",
      date: row["date"] || "",
      horaire: row["horaire"] || row["heure"] || "",
      titre: row["titre"] || "Annonce",
      categorie: row["categorie"] || row["catégorie"] || "Divers",
      lieu: row["lieu"] || row["emplacement"] || "",
      message: row["message"] || "",
      image: row["image"] || "",
      publier: (row["publier"] || "oui").toLowerCase(),
    };
  });
}

function escapeHTML(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function isSafeImageURL(url) {
  return /^https?:\/\/[^\s]+$/i.test((url || "").trim());
}

function parseDateToTimestamp(raw) {
  const s = (raw || "").trim();
  if (!s) return 0;

  // Format JJ/MM/AAAA (avec optionnellement HH:MM:SS)
  const frMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (frMatch) {
    const [, d, m, y, hh = "0", mm = "0", ss = "0"] = frMatch;
    const ts = Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss));
    if (!Number.isNaN(ts)) return ts;
  }

  const parsed = Date.parse(s);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function getPublicationDayKey(horodateur) {
  const s = (horodateur || "").trim();
  if (!s) return "Date inconnue";

  const frMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (frMatch) {
    const d = frMatch[1].padStart(2, "0");
    const m = frMatch[2].padStart(2, "0");
    return `${d}/${m}/${frMatch[3]}`;
  }

  const ts = Date.parse(s);
  if (!Number.isNaN(ts)) {
    const dt = new Date(ts);
    const d = String(dt.getDate()).padStart(2, "0");
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    return `${d}/${m}/${dt.getFullYear()}`;
  }

  return s.split(" ")[0] || "Date inconnue";
}

const CATEGORIES_AUTORISEES = new Set([
  "culte",
  "jeunesse",
  "priere",
  "prière",
  "divers",
]);

const MOTS_SPAM = [
  "casino",
  "crypto",
  "forex",
  "loan",
  "viagra",
  "free money",
  "telegram.me",
  "t.me/",
];

function escapeHTML(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getSafeImageURL(url) {
  const raw = (url || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
    return "";
  } catch {
    return "";
  }
}

function estAnnonceValideEtModeree(annonce) {
  // 1. Modération explicite via colonne "Publier" (si présente dans le Sheet)
  const statut = (annonce.publier || "oui").trim().toLowerCase();
  if (["non", "false", "0", "brouillon", "rejete", "rejeté", "spam"].includes(statut)) {
    return false;
  }

  // 2. Contenu minimal et limites anti-abus
  const titre = (annonce.titre || "").trim();
  const message = (annonce.message || "").trim();
  if (!titre && !message) return false;
  if (titre.length > 160 || message.length > 2000) return false;

  // 3. Normalisation de catégorie (repli doux si inconnue)
  const catLower = (annonce.categorie || "divers").trim().toLowerCase();
  if (!CATEGORIES_AUTORISEES.has(catLower)) {
    annonce.categorie = "Divers";
  }

  // 4. Détection basique de liens suspects / spam textuel
  const texteComplet = `${titre} ${message} ${annonce.lieu || ""}`.toLowerCase();
  const contientSpam = MOTS_SPAM.some((mot) => texteComplet.includes(mot));
  if (contientSpam) return false;

  // 5. Nettoyage de l'image : si l'URL n'est pas HTTP/HTTPS valide, on l'ignore
  annonce.image = getSafeImageURL(annonce.image);

  return true;
}

async function chargerAnnonces() {
  if (!SHEET_CSV_URL || SHEET_CSV_URL.startsWith("COLLE_ICI")) {
    return [];
  }
  const response = await fetch(SHEET_CSV_URL, { cache: "no-store" });
  if (!response.ok) throw new Error("Impossible de charger les annonces");
  const csvText = await response.text();
  const rows = parseCSV(csvText).filter(estAnnonceValideEtModeree);    

  // Tri par date de publication (horodateur) du plus récent au plus ancien
  rows.sort((a, b) => parseDateToTimestamp(b.horodateur) - parseDateToTimestamp(a.horodateur));
  return rows;
}

function formatDateHoraire(annonce) {
  const parts = [];
  if (annonce.date) parts.push(annonce.date);
  if (annonce.horaire) parts.push(annonce.horaire);
  if (!parts.length && annonce.horodateur) parts.push(annonce.horodateur);
  return parts.join(" • ");
}

async function initAnnonceDuJour() {
  const container = document.getElementById("annonce-du-jour");
  if (!container) return;

  try {
    const annonces = await chargerAnnonces();
    if (!annonces.length) {
      container.innerHTML = `
        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
          <div>
            <span class="badge bg-secondary me-2">Annonce du jour</span>
            <span class="text-muted small">Aucune annonce publiée pour le moment.</span>
          </div>
          <a href="annonces.html" class="small fw-semibold text-decoration-none">Historique →</a>
        </div>
      `;
      return;
    }

    const latest = annonces[0];
    const meta = formatDateHoraire(latest);
    const lieuHtml = latest.lieu
      ? `<div class="small text-muted mb-1"><i class="bi bi-geo-alt"></i> ${escapeHTML(latest.lieu)}</div>`
      : "";
    const imgHtml = isSafeImageURL(latest.image)
      ? `<img src="${escapeHTML(latest.image)}" alt="${escapeHTML(latest.titre)}" class="rounded mb-2 w-100" style="max-height: 220px; object-fit: cover;">`
      : "";

    container.innerHTML = `
      ${imgHtml}
      <div class="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-1">
        <div>
          <span class="badge bg-success me-2">Annonce du jour</span>
          <span class="badge bg-light text-dark border">${escapeHTML(latest.categorie)}</span>
        </div>
        <small class="text-muted">${escapeHTML(meta)}</small>
      </div>
      <h6 class="fw-bold mb-1">${escapeHTML(latest.titre)}</h6>
      ${lieuHtml}
      <p class="mb-2 small text-dark">${escapeHTML(latest.message)}</p>
      <div class="text-end">
        <a href="annonces.html" class="small fw-semibold text-decoration-none">Voir tout l'historique →</a>
      </div>
    `;
  } catch (err) {
    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
        <span class="small text-muted">Annonces temporairement indisponibles.</span>
        <a href="annonces.html" class="small fw-semibold text-decoration-none">Historique →</a>
      </div>
    `;
  }
}

function grouperParDatePublication(annonces) {
  const groupes = new Map();

  for (const annonce of annonces) {
    const cle = getPublicationDayKey(annonce.horodateur);
    if (!groupes.has(cle)) {
      groupes.set(cle, {
        datePublication: cle,
        sortKey: parseDateToTimestamp(cle),
        items: [],
      });
    }
    groupes.get(cle).items.push(annonce);
  }

  return Array.from(groupes.values()).sort((a, b) => b.sortKey - a.sortKey);
}

async function initHistoriqueAnnonces() {
  const listEl = document.getElementById("liste-annonces");
  const filterEl = document.getElementById("filtre-categorie");
  const searchEl = document.getElementById("recherche-annonce");
  if (!listEl) return;

  let toutes = [];
  try {
    toutes = await chargerAnnonces();
  } catch (err) {
    listEl.innerHTML = `<div class="alert alert-warning">Impossible de charger l'historique des annonces.</div>`;
    return;
  }

  function render() {
    const cat = filterEl ? filterEl.value : "Toutes";
    const q = searchEl ? searchEl.value.trim().toLowerCase() : "";

    const filtered = toutes.filter((a) => {
      const matchCat =
        cat === "Toutes" || a.categorie.toLowerCase() === cat.toLowerCase();
      const matchText =
        !q ||
        a.titre.toLowerCase().includes(q) ||
        a.message.toLowerCase().includes(q) ||
        a.lieu.toLowerCase().includes(q) ||
        a.date.toLowerCase().includes(q) ||
        a.horaire.toLowerCase().includes(q) ||
        a.horodateur.toLowerCase().includes(q);
      return matchCat && matchText;
    });

    if (!filtered.length) {
      listEl.innerHTML = `<div class="alert alert-light border">Aucune annonce correspondante.</div>`;
      return;
    }

    const groupes = grouperParDatePublication(filtered);
    let isFirstOverall = true;

    listEl.innerHTML = groupes
      .map((groupe) => {
        const cartesHtml = groupe.items
          .map((a) => {
            const meta = formatDateHoraire(a);
            const badgeUne =
              isFirstOverall && cat === "Toutes" && !q
                ? '<span class="badge bg-success me-2">À la une</span>'
                : "";
            isFirstOverall = false;

            const lieuHtml = a.lieu
              ? `<p class="text-muted small mb-2"><i class="bi bi-geo-alt"></i> ${escapeHTML(a.lieu)}</p>`
              : "";
            const imgHtml = isSafeImageURL(a.image)
              ? `<img src="${escapeHTML(a.image)}" alt="${escapeHTML(a.titre)}" class="card-img-top" style="max-height: 280px; object-fit: cover;">`
              : "";

            return `
              <article class="card shadow-sm border-0 overflow-hidden">
                ${imgHtml}
                <div class="card-body">
                  <div class="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-2">
                    <div>
                      ${badgeUne}
                      <span class="badge bg-primary-subtle text-primary-emphasis">${escapeHTML(a.categorie)}</span>
                    </div>
                    <small class="text-muted"><i class="bi bi-calendar3"></i> ${escapeHTML(meta)}</small>
                  </div>
                  <h5 class="card-title mb-1">${escapeHTML(a.titre)}</h5>
                  ${lieuHtml}
                  <p class="card-text mb-0">${escapeHTML(a.message)}</p>
                </div>
              </article>
            `;
          })
          .join("");

        return `
          <section class="mb-4">
            <div class="d-flex align-items-center justify-content-between px-3 py-2 rounded bg-white bg-opacity-95 shadow-sm border-start border-4 border-success mb-3">
              <h6 class="fw-bold text-dark mb-0">
                <i class="bi bi-clock-history me-1 text-success"></i> Publié le ${escapeHTML(groupe.datePublication)}
              </h6>
              <span class="badge bg-dark text-white">${groupe.items.length}</span>
            </div>
            <div class="d-flex flex-column gap-3">
              ${cartesHtml}
            </div>
          </section>
        `;
      })
      .join("");
  }

  if (filterEl) filterEl.addEventListener("change", render);
  if (searchEl) searchEl.addEventListener("input", render);
  render();
}

document.addEventListener("DOMContentLoaded", () => {
  initAnnonceDuJour();
  initHistoriqueAnnonces();
});