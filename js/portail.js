const DATA_URL = "data/eglises.json";

function escapeHTML(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalize(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function renderCards(container, eglises) {
  if (!eglises.length) {
    container.innerHTML = `<div class="col-12"><p class="text-muted small mb-0">Aucune église trouvée.</p></div>`;
    return;
  }

  container.innerHTML = eglises.map((e) => {
    const slug = encodeURIComponent(e.slug || "");
    const nom = escapeHTML(e.nom || "Église");
    const ville = escapeHTML(e.ville || "");
    const horaires = escapeHTML(e.horaires || "");
    const photo = escapeHTML(e.photo || "images/logo-eepm.png");

    return `
      <div class="col">
        <div class="card h-100 eglise-card">
          <div class="eglise-media">
            <img src="${photo}" class="card-img-top" alt="${nom}" loading="lazy">
          </div>
          <div class="card-body d-flex flex-column">
            <span class="badge text-bg-success align-self-start mb-2">${ville}</span>
            <h2 class="h6 fw-bold mb-1">${nom}</h2>
            <p class="small text-muted mb-3">${horaires}</p>
            <a href="eglise.html?eglise=${slug}" class="btn btn-outline-success btn-sm mt-auto">Voir l'église</a>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

async function init() {
  const container = document.getElementById("liste-eglises");
  const recherche = document.getElementById("recherche");
  const filtreVille = document.getElementById("filtre-ville");

  try {
    const res = await fetch(DATA_URL, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const eglises = await res.json();

    const villes = [...new Set(eglises.map((e) => e.ville).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
    villes.forEach((v) => {
      const opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      filtreVille.appendChild(opt);
    });

    const filtrer = () => {
      const q = normalize(recherche.value);
      const ville = filtreVille.value;
      const resultat = eglises.filter((e) => {
        const okVille = !ville || e.ville === ville;
        const okTexte = !q || normalize(`${e.nom} ${e.ville}`).includes(q);
        return okVille && okTexte;
      });
      renderCards(container, resultat);
    };

    recherche.addEventListener("input", filtrer);
    filtreVille.addEventListener("change", filtrer);
    renderCards(container, eglises);
  } catch (err) {
    console.error(err);
    container.innerHTML = `<div class="col-12"><div class="alert alert-danger mb-0">Chargement impossible.</div></div>`;
  }
}

document.addEventListener("DOMContentLoaded", init);