/** Balises de l'interface. Les identifiants sont préfixés « dz- » pour ne rien croiser dans l'application. */
const TRACES = {
  jardin:
    '<path d="M12 21v-9M12 12c0-4 3-6 7-6 0 4-3 6-7 6zM12 15c0-3-2.5-5-6-5 0 3 2.5 5 6 5z"/>',
  carnet: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6"/>',
  reglages:
    '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  soir: '<path d="M3 18h18M6 18a6 6 0 0 1 12 0M12 5v3M5 9l2 2M19 9l-2 2"/>',
};
const icone = (n: keyof typeof TRACES) => `<svg class="dz-i" viewBox="0 0 24 24" aria-hidden="true">${TRACES[n]}</svg>`;

export const GABARIT = `
<canvas id="dz-jeu"></canvas>
<div id="dz-hud" hidden>
  <div class="dz-haut">
    <div id="dz-lieu"></div>
    <svg id="dz-relief" viewBox="0 0 240 44" preserveAspectRatio="none" aria-hidden="true"><path class="passe"/><path class="suite"/><circle r="4"/></svg>
    <div id="dz-etat"></div>
  </div>
  <div class="dz-bas">
    <div class="dz-val dz-watts"><b id="dz-w">0</b><span>W</span></div>
    <div class="dz-val dz-ftp"><b id="dz-f">0</b><span>% FTP</span></div>
    <div class="dz-val dz-temps"><b id="dz-t">0:00</b></div>
  </div>
</div>
<div id="dz-message" role="status" aria-live="polite"></div>
<div id="dz-etiq" hidden></div>
<div id="dz-pause"><h2></h2><p></p><button id="dz-pfin" class="dz-gros">Terminer la séance</button></div>
<nav id="dz-outils" hidden aria-label="Commandes du jeu">
  <button data-o="jardin" aria-label="Le jardin" title="Le jardin">${icone('jardin')}</button>
  <button data-o="carnet" aria-label="Le carnet" title="Le carnet">${icone('carnet')}</button>
  <button data-o="reglages" aria-label="Réglages du jeu" title="Réglages du jeu">${icone('reglages')}</button>
  <button data-o="soir" aria-label="Rentrer" title="Rentrer">${icone('soir')}</button>
</nav>
<main id="dz-accueil" hidden>
  <div><h1>Reverdir</h1><p class="dz-sous" id="dz-asous"></p><div class="dz-jauge" id="dz-ajauge"><i></i></div></div>
  <div class="dz-pied">
    <div class="dz-rang" id="dz-aduree" role="group" aria-label="Durée de la séance"></div>
    <div class="dz-rang dz-depart"><button id="dz-areprise" class="dz-fort dz-gros" hidden></button><button id="dz-ago" class="dz-fort dz-gros">Commencer</button></div>
    <p id="dz-anote" class="dz-note"></p>
    <div class="dz-rang dz-liens"><button data-o="jardin">Le jardin</button><button data-o="carnet">Le carnet</button><button data-o="reglages">Réglages</button></div>
  </div>
</main>
<section id="dz-jardin" class="dz-panneau" aria-label="Le jardin"></section>
<section id="dz-carnet" class="dz-panneau dz-large" aria-label="Le carnet"></section>
<section id="dz-reglages" class="dz-panneau" aria-label="Réglages du jeu"></section>
<section id="dz-bilan" aria-label="Bilan de la séance">
  <div class="dz-comp"><canvas id="dz-apres"></canvas><canvas id="dz-avant"></canvas>
    <input type="range" id="dz-cp" min="0" max="100" value="50" aria-label="Comparer avant et après">
    <span class="g">Avant</span><span class="d">Après</span>
    <div class="dz-poignee"><svg class="dz-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M3 12h18"/></svg></div>
  </div>
  <div class="dz-corps" id="dz-bcorps"></div>
</section>
<div id="dz-dialogue" hidden><div role="dialog" aria-modal="true" id="dz-dcorps"></div></div>
<div id="dz-charge">Reverdir</div>`;
