export const ANNONCES_CSV_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vQX3IYO1dprCvh8tm78gMRA0Ovfk4WHBDBx3tPSgLD6KA2ZBBemWf4XH9wSGjim99i4_fPrsZHOA1uZ/pub?gid=112304126&single=true&output=csv";

export function normalizeKey(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function escapeHTML(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === '"' && inQuotes && next === '"') {
      cell += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      row.push(cell.trim());
      cell = "";
    } else if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && next === "\n") i++;
      row.push(cell.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length || row.length) {
    row.push(cell.trim());
    if (row.some((c) => c !== "")) rows.push(row);
  }
  if (rows.length < 2) return [];

  const headers = rows[0].map(normalizeKey);
  return rows.slice(1).map((vals) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? "";
    });
    return obj;
  });
}

function pick(item, keys) {
  for (const k of keys) {
    if (item[k]) return item[k];
  }
  return "";
}

function parseDateFr(val) {
  if (!val) return 0;
  const frMatch = String(val)
    .trim()
    .match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (frMatch) {
    const [, j, m, a, h = "0", min = "0", s = "0"] = frMatch;
    return new Date(Number(a), Number(m) - 1, Number(j), Number(h), Number(min), Number(s)).getTime() || 0;
  }
  return Date.parse(val) || 0;
}

function getHorodateurMs(item) {
  return parseDateFr(pick(item, ["horodateur", "timestamp"]));
}

export async function chargerAnnonces(slugEglise = "", csvUrl = ANNONCES_CSV_URL) {
  const res = await fetch(csvUrl, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const rows = parseCSV(await res.text());

  const cible = normalizeKey(slugEglise);
  const filtrees = rows.filter((item) => {
    if (!cible) return true;
    const val = normalizeKey(pick(item, ["eglise locale", "eglise", "slug", "paroisse"]));
    return val === cible;
  });

  return filtrees
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const da = getHorodateurMs(a.item);
      const db = getHorodateurMs(b.item);
      if (db !== da) return db - da;
      return b.index - a.index;
    })
    .map(({ item }) => item);
}

export function afficherBandeauAnnonce({ titreId, texteId, dateId, slugEglise = "" }) {
  const titreEl = document.getElementById(titreId);
  const texteEl = document.getElementById(texteId);
  const dateEl = dateId ? document.getElementById(dateId) : null;
  if (!titreEl || !texteEl) return;

  chargerAnnonces(slugEglise)
    .then((liste) => {
      if (!liste.length) {
        titreEl.textContent = "Aucune annonce disponible";
        texteEl.textContent = "Les prochaines publications apparaîtront ici.";
        return;
      }
      const derniere = liste[0];
      titreEl.textContent = pick(derniere, ["titre", "objet", "categorie"]) || "Annonce";
      texteEl.textContent = pick(derniere, ["message", "contenu", "texte"]) || "";
      if (dateEl) {
        dateEl.textContent = pick(derniere, ["date de l'evenement", "date", "horodateur"]);
      }
    })
    .catch((err) => {
      console.error(err);
      titreEl.textContent = "Annonce indisponible";
      texteEl.textContent = "Impossible de charger le flux pour le moment.";
    });
}

function renderCarteAnnonce(a, { isDerniere = false, masquerEglise = false } = {}) {
  const titre = escapeHTML(pick(a, ["titre", "objet", "categorie"]) || "Annonce");
  const message = escapeHTML(pick(a, ["message", "contenu", "texte"]));
  const categorie = escapeHTML(pick(a, ["categorie"]));
  const eglise = escapeHTML(pick(a, ["eglise locale", "eglise", "paroisse"]) || "Église locale");

  const dateEv = escapeHTML(pick(a, ["date de l'evenement", "date"]));
  const horaire = escapeHTML(pick(a, ["horaire"]));
  const lieu = escapeHTML(pick(a, ["lieu"]));
  const publieLe = escapeHTML(pick(a, ["horodateur"]));

  const eventText = [dateEv, horaire].filter(Boolean).join(" à ") || "Date à préciser";
  const lieuText = lieu || "Lieu à préciser";

  const wrapperClass = isDerniere ? "annonce-banner" : "card eglise-card";
  const bodyOpen = isDerniere ? "" : `<div class="card-body">`;
  const bodyClose = isDerniere ? "" : `</div>`;

  return `
    <article class="${wrapperClass}">
      ${bodyOpen}
        <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
          <div class="d-flex flex-wrap gap-1">
            ${isDerniere ? `<span class="badge text-bg-success">Dernière annonce</span>` : ""}
            ${categorie ? `<span class="badge text-bg-secondary">${categorie}</span>` : ""}
          </div>
          ${masquerEglise ? "" : `<span class="small text-muted">${eglise}</span>`}
        </div>

        <h${isDerniere ? "2" : "3"} class="h6 fw-bold mb-1">${titre}</h${isDerniere ? "2" : "3"}>
        <p class="small text-secondary mb-2">${message}</p>

        <div class="small fw-semibold text-dark mb-2">
          <i class="bi bi-calendar-event text-success me-1" aria-hidden="true"></i>${eventText}
          <span class="mx-2 text-muted">·</span>
          <i class="bi bi-geo-alt text-success me-1" aria-hidden="true"></i>${lieuText}
        </div>

        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 small text-muted">
          <span>${masquerEglise ? "" : `Publié par : ${eglise}`}</span>
          <span>${publieLe ? `Publié le : ${publieLe}` : ""}</span>
        </div>
      ${bodyClose}
    </article>
  `;
}

export function afficherPageAnnonces({ derniereId, listeId, titrePageId, slugEglise = "" }) {
  const derniereEl = document.getElementById(derniereId);
  const listeEl = document.getElementById(listeId);
  const titrePageEl = titrePageId ? document.getElementById(titrePageId) : null;

  if (titrePageEl && slugEglise) {
    titrePageEl.textContent = `Annonces — ${slugEglise}`;
  }

  chargerAnnonces(slugEglise)
    .then((liste) => {
      if (!liste.length) {
        if (derniereEl) {
          derniereEl.innerHTML = `<div class="alert bg-white border shadow-sm mb-0">Aucune annonce pour cette église.</div>`;
        }
        if (listeEl) listeEl.innerHTML = "";
        return;
      }

      const [derniere, ...archives] = liste;
      if (derniereEl) {
        derniereEl.innerHTML = renderCarteAnnonce(derniere, {
          isDerniere: true,
          masquerEglise: Boolean(slugEglise)
        });
      }
      if (listeEl) {
        listeEl.innerHTML = archives.length
          ? archives.map((a) => renderCarteAnnonce(a, { masquerEglise: Boolean(slugEglise) })).join("")
          : `<p class="text-muted small mb-0">Pas d'autres annonces archivées pour cette église.</p>`;
      }
    })
    .catch((err) => {
      console.error(err);
      if (derniereEl) {
        derniereEl.innerHTML = `<div class="alert alert-danger mb-0">Erreur lors du chargement des annonces.</div>`;
      }
    });
}

export function afficherPageAnnoncesAvecFiltres({
  derniereId,
  listeId,
  titrePageId,
  rechercheId,
  filtreEgliseId,
  filtreCategorieId,
  slugEglise = ""
}) {
  const derniereEl = document.getElementById(derniereId);
  const listeEl = document.getElementById(listeId);
  const titrePageEl = titrePageId ? document.getElementById(titrePageId) : null;
  const rechercheEl = rechercheId ? document.getElementById(rechercheId) : null;
  const egliseEl = filtreEgliseId ? document.getElementById(filtreEgliseId) : null;
  const categorieEl = filtreCategorieId ? document.getElementById(filtreCategorieId) : null;

  chargerAnnonces("")
    .then((toutes) => {
      if (egliseEl) {
        const eglises = [...new Set(toutes.map((a) => pick(a, ["eglise locale", "eglise", "paroisse"])).filter(Boolean))];
        eglises.forEach((eg) => {
          const opt = document.createElement("option");
          opt.value = eg;
          opt.textContent = eg;
          egliseEl.appendChild(opt);
        });
        if (slugEglise) {
          const match = eglises.find((eg) => normalizeKey(eg) === normalizeKey(slugEglise));
          if (match) egliseEl.value = match;
        }
      }

      if (categorieEl) {
        const cats = [...new Set(toutes.map((a) => pick(a, ["categorie"])).filter(Boolean))];
        cats.forEach((c) => {
          const opt = document.createElement("option");
          opt.value = c;
          opt.textContent = c;
          categorieEl.appendChild(opt);
        });
      }

      const rendre = () => {
        const q = normalizeKey(rechercheEl?.value || "");
        const egFiltre = normalizeKey(egliseEl?.value || (!egliseEl ? slugEglise : ""));
        const catFiltre = normalizeKey(categorieEl?.value || "");

        if (titrePageEl) {
          titrePageEl.textContent = egFiltre ? `Annonces — ${egliseEl?.value || slugEglise}` : "Toutes les annonces";
        }

        const filtrees = toutes.filter((a) => {
          const valEg = normalizeKey(pick(a, ["eglise locale", "eglise", "slug", "paroisse"]));
          const valCat = normalizeKey(pick(a, ["categorie"]));
          if (egFiltre && valEg !== egFiltre) return false;
          if (catFiltre && valCat !== catFiltre) return false;
          if (q) {
            const blob = normalizeKey([
              pick(a, ["titre", "objet"]),
              pick(a, ["message", "contenu", "texte"]),
              pick(a, ["lieu"]),
              pick(a, ["horodateur"]),
              pick(a, ["eglise locale", "eglise"])
            ].join(" "));
            if (!blob.includes(q)) return false;
          }
          return true;
        });

        if (!filtrees.length) {
          if (derniereEl) {
            derniereEl.innerHTML = `<div class="alert bg-white border shadow-sm mb-0">Aucune annonce ne correspond aux filtres.</div>`;
          }
          if (listeEl) listeEl.innerHTML = "";
          return;
        }

        const [derniere, ...archives] = filtrees;
        const masquerEglise = Boolean(egFiltre);

        if (derniereEl) {
          derniereEl.innerHTML = renderCarteAnnonce(derniere, { isDerniere: true, masquerEglise });
        }
        if (listeEl) {
          listeEl.innerHTML = archives.length
            ? archives.map((a) => renderCarteAnnonce(a, { masquerEglise })).join("")
            : `<p class="text-muted small mb-0">Pas d'autres annonces pour cette sélection.</p>`;
        }
      };

      rechercheEl?.addEventListener("input", rendre);
      egliseEl?.addEventListener("change", rendre);
      categorieEl?.addEventListener("change", rendre);
      rendre();
    })
    .catch((err) => {
      console.error(err);
      if (derniereEl) {
        derniereEl.innerHTML = `<div class="alert alert-danger mb-0">Erreur lors du chargement des annonces.</div>`;
      }
    });
}

export function renderAnnonceCard(annonce, { isDerniere = false, nomEglise = "", masquerEglise = false } = {}) {
  const copie = {
    ...annonce,
    "eglise locale": nomEglise || annonce["eglise locale"] || annonce.eglise || ""
  };
  return renderCarteAnnonce(copie, { isDerniere, masquerEglise });
}