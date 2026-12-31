export function monterFooterNonOfficiel() {
  if (document.querySelector("footer.site-footer")) return;

  const footer = document.createElement("footer");
  footer.className = "site-footer border-top py-3 mt-5";
  footer.innerHTML = `
    <div class="container text-center small text-muted" style="max-width: 760px;">
      <p class="mb-1">
        Ceci n'est pas le site officiel de l'EEPM. Ce site est un portail vitrine non officiel
        rassemblant des liens utiles pour améliorer la visibilité des églises locales sur la toile.
      </p>
      <p class="mb-0">
        Les annonces et contributions affichées proviennent de soumissions communautaires
        (<a href="contact.html" class="link-secondary">Contact / Signalement</a>).
      </p>
    </div>
  `;
  document.body.appendChild(footer);
}