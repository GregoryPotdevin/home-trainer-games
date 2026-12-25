/** Ce que le trou noir avale : nom, masse (kg), taille à l'écran, commentaires. */
export interface Bouchee {
  id: string;
  nom: string;
  masse: number;
  /** Taille affichée (unités de scène). */
  taille: number;
  /** Hauteur de flottement au-dessus du sol (échelles spatiales). */
  haut?: number;
  mots: string[];
}

export interface GrosMorceau extends Bouchee {
  /** Phrase d'annonce. */
  defi: string;
}

export interface Menu {
  bouchees: Bouchee[];
  morceaux: GrosMorceau[];
}

export const MENUS: Menu[] = [
  // ----------------------------------------------------------------- Jardin
  {
    bouchees: [
      { id: 'caillou', nom: 'Un caillou', masse: 0.004, taille: 0.6, mots: ['Goût : caillou.', 'Croustillant, mais un peu minéral.', 'Premier souvenir gastronomique.'] },
      { id: 'gland', nom: 'Un gland', masse: 0.006, taille: 0.6, mots: ['Un chêne de moins, un futur philosophe de moins.', 'L’écureuil a porté plainte.'] },
      { id: 'champignon', nom: 'Un champignon', masse: 0.04, taille: 0.8, mots: ['Comestible ? Trop tard.', 'Légère hallucination de l’espace-temps.'] },
      { id: 'pomme', nom: 'Une pomme', masse: 0.18, taille: 0.75, mots: ['Newton approuve.', 'Un fruit. Équilibre alimentaire atteint.'] },
      { id: 'canard', nom: 'Un canard en plastique', masse: 0.3, taille: 0.95, mots: ['Il a fait « couic » jusqu’au bout.', 'La baignoire est en deuil.'] },
      { id: 'pot', nom: 'Un pot de fleurs', masse: 2, taille: 1.1, mots: ['Avec la fleur. On n’est pas des sauvages.', 'Terre cuite, puis recuite.'] },
      { id: 'arrosoir', nom: 'Un arrosoir', masse: 3, taille: 1.2, mots: ['Hydratation : validée.', 'Le bec est passé en dernier.'] },
      { id: 'ballon', nom: 'Un ballon perdu', masse: 0.45, taille: 0.9, mots: ['Le voisin ne le rendra jamais non plus.', 'But.'] },
      { id: 'nain', nom: 'Un nain de jardin', masse: 12, taille: 1.5, mots: ['Il souriait encore.', 'Il vous regardait depuis 1987.'] },
      { id: 'brouette', nom: 'Une brouette', masse: 18, taille: 1.7, mots: ['La roue a tourné.', 'Livrée avec son grincement.'] },
      { id: 'chaise', nom: 'Une chaise longue', masse: 9, taille: 1.6, mots: ['Repliée du premier coup. Exploit.', 'Fin des vacances.'] },
    ],
    morceaux: [
      { id: 'barbecue', nom: 'Le barbecue', masse: 35, taille: 2.7, defi: 'Il est lourd, gras et sentimental.', mots: ['Cuisson : au-delà de bien cuit.', 'Les merguez ont fusionné.'] },
      { id: 'tondeuse', nom: 'La tondeuse', masse: 40, taille: 2.6, defi: 'Elle s’accroche à la pelouse de toutes ses lames.', mots: ['Silence dans le quartier. Enfin.', 'Le dimanche matin est sauvé.'] },
      { id: 'cabane', nom: 'La cabane de jardin', masse: 90, taille: 3.6, defi: 'Personne ne sait ce qu’il y a dedans. Bientôt, personne ne le saura.', mots: ['Contenait 14 râteaux et un ancêtre.', 'Meuble suédois, digestion suédoise.'] },
    ],
  },
  // ----------------------------------------------------------------- Rue
  {
    bouchees: [
      { id: 'poubelle', nom: 'Une poubelle', masse: 110, taille: 1.1, mots: ['Le tri est fait.', 'Jour de collecte avancé.'] },
      { id: 'trottinette', nom: 'Une trottinette', masse: 140, taille: 1.1, mots: ['Garée n’importe où. Plus maintenant.', 'La mairie vous remercie.'] },
      { id: 'velo', nom: 'Un vélo', masse: 150, taille: 1.3, mots: ['Un petit pincement au cœur, quand même.', 'Cannibalisme ? Vous pédalez, je vous rappelle.'] },
      { id: 'boite', nom: 'Une boîte aux lettres', masse: 180, taille: 1.2, mots: ['Vos factures sont réglées.', 'Accusé de réception impossible.'] },
      { id: 'lampadaire', nom: 'Un lampadaire', masse: 400, taille: 2.8, mots: ['Spaghetti lumineux.', 'La lumière n’en sort pas. C’est le principe.'] },
      { id: 'scooter', nom: 'Un scooter', masse: 300, taille: 1.3, mots: ['Pot percé, trou noir ému.', 'La pizza est arrivée.'] },
      { id: 'voiture', nom: 'Une voiture', masse: 1400, taille: 2.2, mots: ['Garée en double file. Justice.', 'Contrôle technique : refusé.', 'Le GPS dit : « recalcul ».'] },
      { id: 'taxi', nom: 'Un taxi', masse: 1700, taille: 2.2, mots: ['Le compteur tourne encore.', 'Course terminée. Très terminée.'] },
      { id: 'arbre', nom: 'Un platane', masse: 6000, taille: 2.8, mots: ['Cinq fruits et légumes par jour.', 'Les pigeons ont déménagé à temps.'] },
      { id: 'camionnette', nom: 'Une camionnette', masse: 3000, taille: 2.5, mots: ['Votre colis a été remis à un voisin.', 'Livraison express.'] },
      { id: 'maison', nom: 'Un pavillon', masse: 1.2e5, taille: 3.2, mots: ['Beau volume. Vue imprenable, puis prise.', 'L’agence dit « à rafraîchir ».'] },
    ],
    morceaux: [
      { id: 'bus', nom: 'Le bus 42', masse: 1.4e4, taille: 4, defi: 'Terminus. Il freine des quatre essieux.', mots: ['Vide, rassurez-vous. Il est toujours vide.', 'Pour une fois, il est passé.'] },
      { id: 'grue', nom: 'La grue de chantier', masse: 1e5, taille: 5, defi: 'Elle est là depuis six ans. Elle refuse de partir.', mots: ['Les travaux sont finis.', 'Al dente.'] },
      { id: 'eglise', nom: 'L’église du quartier', masse: 9e5, taille: 5, defi: 'Fondations du XIIe siècle. Ça tient.', mots: ['Les cloches ont sonné à l’envers.', 'Un miracle, dans le mauvais sens.'] },
    ],
  },
  // ----------------------------------------------------------------- Ville
  {
    bouchees: [
      { id: 'immeuble', nom: 'Un immeuble', masse: 8e6, taille: 2.6, mots: ['La fête du quatrième est terminée.', 'Ascenseur en panne, puis en chute.'] },
      { id: 'station', nom: 'Une station-service', masse: 2e6, taille: 1.8, mots: ['Le plein, s’il vous plaît.', 'Petit reflux inflammable.'] },
      { id: 'metro', nom: 'Une rame de métro', masse: 3e6, taille: 2.8, mots: ['Trafic perturbé sur l’ensemble de la ligne.', 'Attention à la marche.'] },
      { id: 'grandroue', nom: 'La grande roue', masse: 5e6, taille: 3, mots: ['Un dernier tour gratuit.', 'La barbe à papa est restée collée.'] },
      { id: 'supermarche', nom: 'Un hypermarché', masse: 6e7, taille: 2.6, mots: ['Deux planètes achetées, la troisième offerte.', 'Vous aviez la carte de fidélité ?'] },
      { id: 'bureaux', nom: 'Une tour de bureaux', masse: 2e8, taille: 3.4, mots: ['La réunion aurait pu être un mail.', 'Tous les tableurs en un seul point.'] },
      { id: 'usine', nom: 'Une usine à crêpes', masse: 1e8, taille: 2.6, mots: ['Chaleur, beurre, singularité.', 'Enfin un vrai repas.'] },
      { id: 'stade', nom: 'Un stade', masse: 5e8, taille: 3.2, mots: ['Prolongations annulées.', 'La ola n’est jamais revenue.'] },
      { id: 'gratteciel', nom: 'Un gratte-ciel', masse: 1.5e9, taille: 4, mots: ['Il grattait. Ça ne gratte plus.', 'Avalé par le bout pointu.'] },
      { id: 'quartier', nom: 'Un arrondissement', masse: 2e10, taille: 3.4, mots: ['Le plus cher au mètre carré. Zéro mètre carré désormais.', 'Les loyers baissent enfin.'] },
    ],
    morceaux: [
      { id: 'eiffel', nom: 'La tour Eiffel', masse: 1.01e7, taille: 6, defi: '18 038 pièces de fer qui disent non.', mots: ['Un arrière-goût de rivet.', 'La file d’attente a disparu, elle aussi.'] },
      { id: 'pont', nom: 'Le grand pont suspendu', masse: 8e8, taille: 6, defi: 'Suspendu, et tendu.', mots: ['Le péage aussi. Surtout le péage.', 'Joli claquement de câbles.'] },
      { id: 'fusee', nom: 'La base spatiale', masse: 3e9, taille: 5, defi: 'Elle essaie de décoller. C’est mignon.', mots: ['Compte à rebours : moins l’infini.', 'Elle voulait voir l’espace. C’est fait.'] },
    ],
  },
  // ----------------------------------------------------------------- Continent
  {
    bouchees: [
      { id: 'foret', nom: 'Une forêt', masse: 5e11, taille: 2.4, mots: ['Salade verte.', 'Des fibres, enfin.'] },
      { id: 'lac', nom: 'Un lac', masse: 9e12, taille: 2.4, mots: ['Glou.', 'Légèrement tourbé, notes de truite.'] },
      { id: 'colline', nom: 'Une colline', masse: 4e11, taille: 2, mots: ['Avec les moutons. Ils n’ont rien remarqué.', 'Un joli faux plat, devenu très plat.'] },
      { id: 'metropole', nom: 'Une mégapole', masse: 3e13, taille: 2.6, mots: ['Les embouteillages sont résolus.', 'Beaucoup de néons, peu de vitamines.'] },
      { id: 'montagne', nom: 'Une montagne', masse: 2e14, taille: 3, mots: ['Le sommet a été plus facile que prévu.', 'Les skieurs hors-piste, vraiment hors-piste.'] },
      { id: 'iceberg', nom: 'Un iceberg', masse: 6e13, taille: 2.2, mots: ['La vengeance d’un paquebot.', 'Servi bien frais.'] },
      { id: 'ile', nom: 'Une île déserte', masse: 5e15, taille: 2.6, mots: ['Le naufragé allait justement finir son radeau.', 'Une noix de coco flotte encore.'] },
      { id: 'desert', nom: 'Un désert', masse: 8e16, taille: 2.8, mots: ['Ça croque sous la dent.', 'Du sable jusque dans la singularité.'] },
      { id: 'pays', nom: 'Un pays moyen', masse: 2e18, taille: 3, mots: ['Son hymne était très long.', 'L’ONU a changé la moquette.'] },
      { id: 'banquise', nom: 'Une calotte glaciaire', masse: 9e17, taille: 2.8, mots: ['Un sorbet d’un million de kilomètres carrés.', 'Cerveau gelé. Horizon gelé.'] },
    ],
    morceaux: [
      { id: 'volcan', nom: 'Le grand volcan', masse: 7e14, taille: 5, defi: 'Il est chaud, il est vexé.', mots: ['Fondant au cœur.', 'Prévoir un antiacide.'] },
      { id: 'montblanc', nom: 'Le toit du monde', masse: 3e15, taille: 5.5, defi: 'Huit mille mètres de mauvaise volonté.', mots: ['Ascension en 0,3 seconde, sans oxygène.', 'Le drapeau planté au sommet a tenu longtemps.'] },
      { id: 'chaine', nom: 'La cordillère', masse: 4e18, taille: 6, defi: 'Sept mille kilomètres. On tire par un bout.', mots: ['Avalée comme une tagliatelle.', 'Les lamas ont craché. C’est leur droit.'] },
    ],
  },
  // ----------------------------------------------------------------- Planète
  {
    bouchees: [
      { id: 'satellite', nom: 'Tous les satellites', masse: 1.2e19, taille: 1.6, haut: 1.5, mots: ['Plus de réseau.', 'La météo de demain : aucune.'] },
      { id: 'asteroide', nom: 'Un astéroïde', masse: 3e19, taille: 1.7, haut: 1, mots: ['Le caillou du début, en plus ambitieux.', 'Les dinosaures auraient aimé vous connaître avant.'] },
      { id: 'stationspatiale', nom: 'La station spatiale', masse: 2e19, taille: 2.4, haut: 2, mots: ['Loyer : 0 €. Charges : infinies.', 'Équipage rentré hier. Ouf.'] },
      { id: 'comete', nom: 'Une comète', masse: 6e19, taille: 1.6, haut: 2, mots: ['Un glaçon avec de l’ambition.', 'Faites un vœu. Trop tard.'] },
      { id: 'vesta', nom: 'Vesta', masse: 2.6e20, taille: 1.9, haut: 1, mots: ['Patatoïde. Prononcez-le, c’est agréable.', 'Une pomme de terre sidérale.'] },
      { id: 'ceres', nom: 'Cérès', masse: 9.4e20, taille: 2, haut: 1.4, mots: ['Planète naine, entrée de saison.', 'Bonne source de calcium cosmique.'] },
      { id: 'pluton', nom: 'Pluton', masse: 1.3e22, taille: 2.1, haut: 1.2, mots: ['Déclassée en 2006, digérée aujourd’hui.', 'Elle avait un cœur. Vraiment.'] },
      { id: 'mercure', nom: 'Mercure', masse: 3.3e23, taille: 2.3, haut: 1.2, mots: ['Rétrograde ? Définitivement.', 'Les astrologues cherchent un coupable.'] },
      { id: 'mars', nom: 'Mars', masse: 6.4e23, taille: 2.6, haut: 1.4, mots: ['Et ça repart. Non.', 'Quelques robots en croûtons.'] },
      { id: 'venus', nom: 'Vénus', masse: 4.9e24, taille: 2.9, haut: 1.5, mots: ['460 °C à cœur. Soufflez avant.', 'Très acide, finale persistante.'] },
    ],
    morceaux: [
      { id: 'lune', nom: 'La Lune', masse: 7.35e22, taille: 4.4, haut: 3, defi: 'Elle tourne là depuis quatre milliards d’années, elle a ses habitudes.', mots: ['Ce n’était pas du fromage. Déception.', 'Marée basse, partout, pour toujours.'] },
      { id: 'terre', nom: 'La Terre', masse: 5.97e24, taille: 5, haut: 2.6, defi: 'Ne pensez pas à l’endroit où vous avez garé votre vélo.', mots: ['Votre salon reste, par convention, intact.', 'Bleue comme une orange, moelleuse aussi.'] },
    ],
  },
  // ----------------------------------------------------------------- Système solaire
  {
    bouchees: [
      { id: 'ceinture', nom: 'La ceinture d’astéroïdes', masse: 1.1e25, taille: 2.4, haut: 1, mots: ['Des céréales au petit-déjeuner.', 'Un cran de plus à la ceinture.'] },
      { id: 'uranus', nom: 'Uranus', masse: 8.7e25, taille: 2.7, haut: 1.4, mots: ['On ne fera pas la blague.', 'Elle roulait sur le côté. Pratique à gober.'] },
      { id: 'neptune', nom: 'Neptune', masse: 1e26, taille: 2.7, haut: 1.4, mots: ['Vents à 2 000 km/h : elle soufflait sur sa propre soupe.', 'Bleu profond, fraîcheur garantie.'] },
      { id: 'saturne', nom: 'Saturne', masse: 5.7e26, taille: 3.8, haut: 1.6, mots: ['Les anneaux d’abord, comme des chips.', 'Elle flotterait dans une baignoire. Pas dans vous.'] },
      { id: 'jupiter', nom: 'Jupiter', masse: 1.9e27, taille: 3.5, haut: 1.6, mots: ['La grande tache rouge est partie au lavage.', 'Quatre-vingt-quinze lunes en apéritif.'] },
      { id: 'nainebrune', nom: 'Une naine brune', masse: 8e28, taille: 2.8, haut: 1.4, mots: ['Une étoile qui n’a pas eu le bac.', 'Tiède. Dommage.'] },
      { id: 'nainerouge', nom: 'Une naine rouge', masse: 4e29, taille: 2.8, haut: 1.4, mots: ['Elle devait durer mille milliards d’années.', 'Petit piment.'] },
      { id: 'naineblanche', nom: 'Une naine blanche', masse: 1.2e30, taille: 2.2, haut: 1.4, mots: ['Une tonne par petite cuillère.', 'Dense. Très dense.'] },
      { id: 'etoilebleue', nom: 'Une étoile bleue', masse: 6e30, taille: 3.4, haut: 1.8, mots: ['Vingt mille degrés : attention à la langue.', 'Bleu piscine, chaleur sauna.'] },
    ],
    morceaux: [
      { id: 'soleil', nom: 'Le Soleil', masse: 1.99e30, taille: 5.6, haut: 2.8, defi: 'Cinq milliards d’années de réserve. Il n’est pas d’accord.', mots: ['Il est 14 h et il fait nuit.', 'La crème solaire est en promotion.'] },
      { id: 'geanterouge', nom: 'Une géante rouge', masse: 5e30, taille: 6, haut: 2.8, defi: 'Énorme, molle, susceptible.', mots: ['Un flan stellaire.', 'Elle allait exploser de toute façon.'] },
    ],
  },
  // ----------------------------------------------------------------- Galaxie
  {
    bouchees: [
      { id: 'pulsar', nom: 'Un pulsar', masse: 4e31, taille: 2.4, haut: 1.4, mots: ['Il bat la mesure : 700 tours par minute. Essayez.', 'Le métronome s’est arrêté.'] },
      { id: 'etoilesdoubles', nom: 'Deux étoiles amoureuses', masse: 9e31, taille: 2.6, haut: 1.4, mots: ['Ensemble jusqu’au bout.', 'Un dîner en tête à tête, vu de la fourchette.'] },
      { id: 'amasouvert', nom: 'Un amas d’étoiles', masse: 2e33, taille: 3, haut: 1.4, mots: ['Une poignée de paillettes.', 'Les Pléiades étaient six, ou sept. Zéro.'] },
      { id: 'nebuleuse', nom: 'Une nébuleuse', masse: 6e34, taille: 3.6, haut: 1.4, mots: ['Barbe à papa, dix années-lumière.', 'Une maternité d’étoiles. Oups.'] },
      { id: 'amasglobulaire', nom: 'Un amas globulaire', masse: 1e36, taille: 3, haut: 1.4, mots: ['Un chou-fleur d’un million de soleils.', 'Ça pétille.'] },
      { id: 'supernova', nom: 'Une supernova', masse: 3e35, taille: 3.4, haut: 1.4, mots: ['Pop.', 'Elle voulait partir en beauté. Partie en vous.'] },
      { id: 'bras', nom: 'Un bras spiral', masse: 6e40, taille: 4, haut: 1.4, mots: ['On vous donne la main, vous prenez le bras.', 'Coupé en rondelles de mille années-lumière.'] },
      { id: 'galaxienaine', nom: 'Une galaxie naine', masse: 4e39, taille: 3.2, haut: 1.4, mots: ['Un amuse-bouche.', 'Petite, mais trois milliards d’étoiles.'] },
    ],
    morceaux: [
      { id: 'sgra', nom: 'Un trou noir rival', masse: 8.6e36, taille: 4, haut: 2.6, defi: 'Quatre millions de Soleils, et il a faim aussi.', mots: ['Il n’en reste qu’un.', 'La fusion s’est entendue jusqu’aux détecteurs. Tous.'] },
      { id: 'andromede', nom: 'La galaxie d’Andromède', masse: 2.4e42, taille: 6.5, haut: 2.6, defi: 'Mille milliards d’étoiles, chacune accrochée aux autres.', mots: ['Elle devait nous percuter dans quatre milliards d’années. Réglé.', 'Un plat à partager. Non partagé.'] },
    ],
  },
  // ----------------------------------------------------------------- Univers
  {
    bouchees: [
      { id: 'spirale', nom: 'Une galaxie spirale', masse: 3e42, taille: 3, haut: 1.4, mots: ['Un escargot de lumière. Avec du beurre.', 'Cent milliards d’étoiles, une bouchée.'] },
      { id: 'elliptique', nom: 'Une galaxie elliptique', masse: 2e43, taille: 3, haut: 1.4, mots: ['Vieille, ronde, calme. Une compote.', 'Sans arêtes.'] },
      { id: 'quasar', nom: 'Un quasar', masse: 8e43, taille: 3.4, haut: 1.4, mots: ['Ébloui, mais rassasié.', 'La lumière la plus chère de l’univers. Éteinte.'] },
      { id: 'amasgalaxies', nom: 'Un amas de galaxies', masse: 2e45, taille: 3.8, haut: 1.4, mots: ['Un sachet de mille galaxies. Il n’en reste jamais.', 'Assortiment.'] },
      { id: 'matierenoire', nom: 'De la matière noire', masse: 6e46, taille: 3.4, haut: 1.4, mots: ['Personne ne sait ce que c’est. Vous, oui. Poulet.', 'Invisible, mais bourrative.'] },
      { id: 'superamas', nom: 'Un superamas', masse: 3e47, taille: 4, haut: 1.4, mots: ['Il était super.', 'Cent mille galaxies et une petite faim.'] },
      { id: 'filament', nom: 'Un filament cosmique', masse: 4e49, taille: 4.4, haut: 1.4, mots: ['Le plus long spaghetti qui existe.', 'Aspiré dans un bruit très impoli.'] },
      { id: 'vide', nom: 'Un grand vide', masse: 2e50, taille: 3.4, haut: 1.4, mots: ['Ça ne compte pas, c’est du vide.', 'Zéro calorie sur trois cents millions d’années-lumière.'] },
    ],
    morceaux: [
      { id: 'attracteur', nom: 'Le Grand Attracteur', masse: 1e47, taille: 6, haut: 2.6, defi: 'Il attire tout le monde. Sauf que vous aussi.', mots: ['Il s’est fait attirer.', 'Une question d’attitude.'] },
      { id: 'mur', nom: 'Le Grand Mur', masse: 4e52, taille: 7, haut: 2.6, defi: 'Un milliard d’années-lumière de galaxies en rang.', mots: ['Tout mur finit par tomber.', 'Vous l’avez mangé. Le mur.'] },
    ],
  },
];

/** Petites phrases sans objet précis, pour la croisière et la récupération. */
export const MOTS_DIGESTION = [
  'Digestion en cours. Ne pas incliner le trou noir.',
  'Petit rot gravitationnel. Pardon.',
  'Récupérez : il mastique.',
  'Le disque fait la vaisselle.',
  'Respirez. Lui, il n’en a pas besoin.',
];

export const MOTS_ARRET = [
  'Il attend. Il n’est pas pressé, le temps ne passe pas chez lui.',
  'Rien n’est perdu. Tout est compacté.',
  'Buvez un coup. Lui, il boit des lacs.',
];
