// ============================================================
// ÉDITION MISS FRANCE 2027 — élection du 12 décembre 2026
// Futuroscope Arena (Chasseneuil-du-Poitou, Vienne)
//
// Pour préparer l'édition suivante : copier ce fichier en
// editions/2028.js, le mettre à jour, puis définir la variable
// d'environnement EDITION=2028 (et l'ajouter à la table EDITIONS de src/app.js).
// ============================================================

// Liste des 31 candidates (source : Wikipédia « Miss France 2027 », novembre 2026).
// `name` sert d'identifiant dans les pronostics : ne pas le modifier une fois les pronostics ouverts.
// `photo` : photo principale ; `photos` : galerie (fichiers dans public/img/candidates/, 480 px de large).
// Photos récupérées sur les comptes Instagram des comités régionaux (novembre 2026).
const candidates = [
  { name: "Miss Alsace", person: "Chiara Blazevic", photo: '/img/candidates/alsace-1.jpg', photos: ['/img/candidates/alsace-1.jpg', '/img/candidates/alsace-2.jpg', '/img/candidates/alsace-3.jpg', '/img/candidates/alsace-4.jpg'] },
  { name: "Miss Aquitaine", person: "Solène Videau", photo: '/img/candidates/aquitaine-1.jpg', photos: ['/img/candidates/aquitaine-1.jpg', '/img/candidates/aquitaine-2.jpg', '/img/candidates/aquitaine-3.jpg', '/img/candidates/aquitaine-4.jpg'] },
  { name: "Miss Auvergne", person: "Lina Berthelier", photo: '/img/candidates/auvergne-1.jpg', photos: ['/img/candidates/auvergne-1.jpg', '/img/candidates/auvergne-2.jpg', '/img/candidates/auvergne-3.jpg', '/img/candidates/auvergne-4.jpg'] },
  { name: "Miss Bourgogne", person: "Ilona Perrot", photo: '/img/candidates/bourgogne-1.jpg', photos: ['/img/candidates/bourgogne-1.jpg', '/img/candidates/bourgogne-2.jpg', '/img/candidates/bourgogne-3.jpg', '/img/candidates/bourgogne-4.jpg'] },
  { name: "Miss Bretagne", person: "Margot Ferré-Bernard", photo: '/img/candidates/bretagne-1.jpg', photos: ['/img/candidates/bretagne-1.jpg', '/img/candidates/bretagne-2.jpg', '/img/candidates/bretagne-3.jpg', '/img/candidates/bretagne-4.jpg'] },
  { name: "Miss Centre-Val de Loire", person: "Justine Bourrelier", photo: '/img/candidates/centre-val-de-loire-1.jpg', photos: ['/img/candidates/centre-val-de-loire-1.jpg', '/img/candidates/centre-val-de-loire-2.jpg', '/img/candidates/centre-val-de-loire-3.jpg'] },
  { name: "Miss Champagne-Ardenne", person: "Céline Leduc", photo: '/img/candidates/champagne-ardenne-1.jpg', photos: ['/img/candidates/champagne-ardenne-1.jpg', '/img/candidates/champagne-ardenne-2.jpg', '/img/candidates/champagne-ardenne-3.jpg', '/img/candidates/champagne-ardenne-4.jpg'] },
  { name: "Miss Corse", person: "Satine Nomary", photo: '/img/candidates/corse-1.jpg', photos: ['/img/candidates/corse-1.jpg', '/img/candidates/corse-2.jpg', '/img/candidates/corse-3.jpg'] },
  { name: "Miss Côte d'Azur", person: "May Haoues", photo: '/img/candidates/cote-d-azur-1.jpg', photos: ['/img/candidates/cote-d-azur-1.jpg', '/img/candidates/cote-d-azur-2.jpg', '/img/candidates/cote-d-azur-3.jpg'] },
  { name: "Miss Franche-Comté", person: "Emma Ninot", photo: '/img/candidates/franche-comte-1.jpg', photos: ['/img/candidates/franche-comte-1.jpg', '/img/candidates/franche-comte-2.jpg', '/img/candidates/franche-comte-3.jpg', '/img/candidates/franche-comte-4.jpg'] },
  { name: "Miss Guadeloupe", person: "Julia Désirée", photo: '/img/candidates/guadeloupe-1.jpg', photos: ['/img/candidates/guadeloupe-1.jpg', '/img/candidates/guadeloupe-2.jpg', '/img/candidates/guadeloupe-3.jpg', '/img/candidates/guadeloupe-4.jpg'] },
  { name: "Miss Guyane", person: "Sandra Justine", photo: '/img/candidates/guyane-1.jpg', photos: ['/img/candidates/guyane-1.jpg', '/img/candidates/guyane-2.jpg', '/img/candidates/guyane-3.jpg', '/img/candidates/guyane-4.jpg'] },
  { name: "Miss Île-de-France", person: "Camilla Alash", photo: '/img/candidates/ile-de-france-1.jpg', photos: ['/img/candidates/ile-de-france-1.jpg', '/img/candidates/ile-de-france-2.jpg', '/img/candidates/ile-de-france-3.jpg', '/img/candidates/ile-de-france-4.jpg'] },
  { name: "Miss Languedoc", person: "Candice Gauch", photo: '/img/candidates/languedoc-1.jpg', photos: ['/img/candidates/languedoc-1.jpg', '/img/candidates/languedoc-2.jpg', '/img/candidates/languedoc-3.jpg', '/img/candidates/languedoc-4.jpg'] },
  { name: "Miss Limousin", person: "Élise Escuriol", photo: '/img/candidates/limousin-1.jpg', photos: ['/img/candidates/limousin-1.jpg', '/img/candidates/limousin-2.jpg', '/img/candidates/limousin-3.jpg', '/img/candidates/limousin-4.jpg'] },
  { name: "Miss Lorraine", person: "Léane Froment", photo: '/img/candidates/lorraine-1.jpg', photos: ['/img/candidates/lorraine-1.jpg', '/img/candidates/lorraine-2.jpg', '/img/candidates/lorraine-3.jpg', '/img/candidates/lorraine-4.jpg'] },
  { name: "Miss Martinique", person: "Maureen-Alycia Lucéa-Merlin", photo: '/img/candidates/martinique-1.jpg', photos: ['/img/candidates/martinique-1.jpg', '/img/candidates/martinique-2.jpg', '/img/candidates/martinique-3.jpg', '/img/candidates/martinique-4.jpg'] },
  { name: "Miss Mayotte", person: "Emma Saïd Issouf", photo: '/img/candidates/mayotte-1.jpg', photos: ['/img/candidates/mayotte-1.jpg', '/img/candidates/mayotte-2.jpg', '/img/candidates/mayotte-3.jpg'] },
  { name: "Miss Midi-Pyrénées", person: "Carla Rachail", photo: '/img/candidates/midi-pyrenees-1.jpg', photos: ['/img/candidates/midi-pyrenees-1.jpg', '/img/candidates/midi-pyrenees-2.jpg', '/img/candidates/midi-pyrenees-3.jpg', '/img/candidates/midi-pyrenees-4.jpg'] },
  { name: "Miss Nord-Pas-de-Calais", person: "Shana Mendes", photo: '/img/candidates/nord-pas-de-calais-1.jpg', photos: ['/img/candidates/nord-pas-de-calais-1.jpg', '/img/candidates/nord-pas-de-calais-2.jpg', '/img/candidates/nord-pas-de-calais-3.jpg'] },
  { name: "Miss Normandie", person: "Pauline Gourlez", photo: '/img/candidates/normandie-1.jpg', photos: ['/img/candidates/normandie-1.jpg', '/img/candidates/normandie-2.jpg', '/img/candidates/normandie-3.jpg', '/img/candidates/normandie-4.jpg'] },
  { name: "Miss Nouvelle-Calédonie", person: "Lana Prost", photo: '/img/candidates/nouvelle-caledonie-1.jpg', photos: ['/img/candidates/nouvelle-caledonie-1.jpg', '/img/candidates/nouvelle-caledonie-2.jpg', '/img/candidates/nouvelle-caledonie-3.jpg', '/img/candidates/nouvelle-caledonie-4.jpg'] },
  { name: "Miss Pays de la Loire", person: "Maëlle Hamon", photo: '/img/candidates/pays-de-la-loire-1.jpg', photos: ['/img/candidates/pays-de-la-loire-1.jpg', '/img/candidates/pays-de-la-loire-2.jpg', '/img/candidates/pays-de-la-loire-3.jpg', '/img/candidates/pays-de-la-loire-4.jpg'] },
  { name: "Miss Picardie", person: "Marie Villez", photo: '/img/candidates/picardie-1.jpg', photos: ['/img/candidates/picardie-1.jpg', '/img/candidates/picardie-2.jpg', '/img/candidates/picardie-3.jpg', '/img/candidates/picardie-4.jpg'] },
  { name: "Miss Poitou-Charentes", person: "Mandy Goudal", photo: '/img/candidates/poitou-charentes-1.jpg', photos: ['/img/candidates/poitou-charentes-1.jpg', '/img/candidates/poitou-charentes-2.jpg', '/img/candidates/poitou-charentes-3.jpg', '/img/candidates/poitou-charentes-4.jpg'] },
  { name: "Miss Provence", person: "Ophélie Vitalbo", photo: '/img/candidates/provence-1.jpg', photos: ['/img/candidates/provence-1.jpg', '/img/candidates/provence-2.jpg', '/img/candidates/provence-3.jpg'] },
  { name: "Miss Réunion", person: "Laetitia Roguet", photo: '/img/candidates/reunion-1.jpg', photos: ['/img/candidates/reunion-1.jpg', '/img/candidates/reunion-2.jpg', '/img/candidates/reunion-3.jpg', '/img/candidates/reunion-4.jpg'] },
  { name: "Miss Rhône-Alpes", person: "Julia Grid-Costantino", photo: '/img/candidates/rhone-alpes-1.jpg', photos: ['/img/candidates/rhone-alpes-1.jpg', '/img/candidates/rhone-alpes-2.jpg', '/img/candidates/rhone-alpes-3.jpg', '/img/candidates/rhone-alpes-4.jpg'] },
  { name: "Miss Roussillon", person: "Juliette Gauthier", photo: '/img/candidates/roussillon-1.jpg', photos: ['/img/candidates/roussillon-1.jpg', '/img/candidates/roussillon-2.jpg', '/img/candidates/roussillon-3.jpg', '/img/candidates/roussillon-4.jpg'] },
  { name: "Miss Saint-Martin & Saint-Barthélemy", person: "Naïla Parotte", photo: '/img/candidates/saint-martin-saint-barthelemy-1.jpg', photos: ['/img/candidates/saint-martin-saint-barthelemy-1.jpg', '/img/candidates/saint-martin-saint-barthelemy-2.jpg', '/img/candidates/saint-martin-saint-barthelemy-3.jpg', '/img/candidates/saint-martin-saint-barthelemy-4.jpg'] },
  { name: "Miss Tahiti", person: "Leia Diard", photo: '/img/candidates/tahiti-1.jpg', photos: ['/img/candidates/tahiti-1.jpg', '/img/candidates/tahiti-2.jpg', '/img/candidates/tahiti-3.jpg', '/img/candidates/tahiti-4.jpg'] }
];

// Portraits (rubrique « Les candidates ») : âge publié lors de l'élection régionale, ville, activité, courte bio.
// Sources (novembre 2026) : Wikipédia « Miss France 2027 », portraits Purepeople/Orange, presse régionale.
const profiles = {
  "Miss Alsace": { age: 24, city: "Rantzwiller (Haut-Rhin)", job: "Licence événementiel en alternance", bio: "Quatrième dauphine de Miss Alsace 2021, elle a retenté sa chance cinq ans plus tard et décroché l'écharpe au Royal Palace de Kirrwiller. De mère italienne et de père croate, elle annonce viser « au minimum le top 5 »." },
  "Miss Aquitaine": { age: 22, city: "Mérignac (Gironde)", job: "Étudiante en école de mode", bio: "Miss Bordeaux 2025 et première dauphine régionale l'an dernier, elle a été élue à sa troisième tentative. Elle se destine au métier de styliste." },
  "Miss Auvergne": { age: 24, city: "Commentry (Allier)", job: "Ingénieure commerciale en alternance", bio: "En master 2 d'école de commerce, cette Miss Allier a été sacrée à l'Opéra de Vichy. Elle avait déjà été deuxième dauphine de Miss Île-de-France en 2021 et se décrit comme « déterminée, entière et engagée »." },
  "Miss Bourgogne": { age: 23, city: "La Fermeté (Nièvre)", job: "Infirmière en psychiatrie", bio: "Miss Nièvre 2024, élue à Autun à sa deuxième participation. Elle défend la cause de la santé mentale, qu'elle côtoie chaque jour dans son métier, et danse depuis l'enfance." },
  "Miss Bretagne": { age: 20, city: "Guipavas (Finistère)", job: "Étudiante en 3e année de droit", bio: "Étudiante à Brest, elle veut devenir juge pour enfants et fait de la protection de l'enfance son combat. On la décrit comme sportive et engagée." },
  "Miss Centre-Val de Loire": { age: 25, city: "Dammarie (Eure-et-Loir)", job: "Manager marketing", bio: "Première candidate qualifiée pour Miss France 2027, élue à Dreux à sa troisième participation. Grande voyageuse, elle s'est fait tatouer « Viva la vida » aux Philippines, devenu son mantra." },
  "Miss Champagne-Ardenne": { age: 23, city: "Tagnon (Ardennes)", job: "", bio: "Du haut de son 1,83 m, c'est la plus grande des 31 candidates. Première dauphine de Miss Ardennes 2026 et troisième dauphine régionale en 2024, elle a été couronnée à Reims." },
  "Miss Corse": { age: 19, city: "Porticcio (Corse-du-Sud)", job: "Hôtesse de l'air", bio: "Née en région parisienne et arrivée en Corse enfant, elle vole pour Air Corsica. Volleyeuse en club et pianiste, elle dit avoir « mis longtemps avant d'oser participer »." },
  "Miss Côte d'Azur": { age: 19, city: "Cagnes-sur-Mer (Alpes-Maritimes)", job: "Étudiante à l'EDHEC Nice", bio: "Titulaire d'un double bac franco-espagnol, elle a passé son permis bateau à 16 ans. Elle défend la cause animale et la lutte contre le cancer." },
  "Miss Franche-Comté": { age: 21, city: "Doubs", job: "Infirmière", bio: "Sauveteuse en mer chaque été depuis cinq ans, adepte de course à pied et de vélo. Elle envisage une passerelle vers des études de médecine et résume sa candidature par « l'envie d'oser »." },
  "Miss Guadeloupe": { age: 20, city: "Les Abymes (Guadeloupe)", job: "Conseillère en parfumerie", bio: "Ambassadrice officielle des Îles de Guadeloupe, elle s'engage contre les violences faites aux femmes et veut être « la voix des femmes ». Côté loisirs : la plongée sous-marine." },
  "Miss Guyane": { age: 23, city: "Kourou (Guyane)", job: "Infirmière coordinatrice en petite enfance", bio: "Partie étudier à Paris à 18 ans, elle est revenue vivre en Guyane. Dyslexique et dysorthographique, elle veut sensibiliser aux troubles DYS et valoriser la diversité culturelle guyanaise." },
  "Miss Île-de-France": { age: 23, city: "Clichy (Hauts-de-Seine)", job: "Étudiante en journalisme", bio: "Ancienne joueuse de tennis de haut niveau, passée par le circuit international. Elle avait terminé troisième dauphine de Miss Île-de-France 2023." },
  "Miss Languedoc": { city: "Mende (Lozère)", job: "Consultante", bio: "Élue le jour de son anniversaire, elle fut Miss Mende à 16 ans puis Miss Paris en 2025. Elle parle occitan et a déjà nagé avec des requins." },
  "Miss Limousin": { age: 22, city: "Brive-la-Gaillarde (Corrèze)", job: "Étudiante en BUT gestion des entreprises", bio: "Elle s'est lancée dans les concours sur les conseils de son grand-père. Première dauphine de Miss Limousin 2025, elle a été couronnée à Aubusson." },
  "Miss Lorraine": { age: 21, city: "Gondreville (Meurthe-et-Moselle)", job: "BTS commerce en alternance", bio: "En alternance dans une boutique de seconde main de luxe, cette cavalière et grande voyageuse a été élue au zoo d'Amnéville, devant un jury présidé par Sophie Thalmann." },
  "Miss Martinique": { age: 24, city: "Fort-de-France (Martinique)", job: "Responsable hébergement en EHPAD", bio: "Diplômée d'un master en direction d'établissements de santé, elle s'engage auprès des personnes âgées isolées. Première dauphine de Miss Martinique 2020, elle veut porter la culture et l'identité martiniquaises." },
  "Miss Mayotte": { age: 24, city: "Mamoudzou (Mayotte)", job: "Licence de lettres modernes", bio: "Future professeure des écoles et basketteuse, elle dit que parler en public est son « plus grand combat ». Elle s'engage contre les violences faites aux femmes." },
  "Miss Midi-Pyrénées": { age: 23, city: "Toulouse (Haute-Garonne)", job: "Future sous-officier de gendarmerie", bio: "Ancienne troisième ligne du Stade toulousain, championne de France avec les Espoirs. Licenciée en management du sport, elle a réussi le concours de gendarmerie et veut casser les stéréotypes sur les métiers dits masculins." },
  "Miss Nord-Pas-de-Calais": { age: 18, city: "Hem (Nord)", job: "Étudiante en langues étrangères appliquées", bio: "D'origine portugaise, elle monte en compétition avec sa jument Chelsea. Elle s'engage auprès des personnes isolées et en situation de handicap." },
  "Miss Normandie": { age: 21, city: "Giberville (Calvados)", job: "Comptable", bio: "Née dans le Nord et arrivée en Normandie à 7 ans, elle défend l'inclusion des personnes en situation de handicap, en hommage à son cousin. Ses passions : l'équitation et la photographie." },
  "Miss Nouvelle-Calédonie": { age: 18, city: "Le Mont-Dore (Nouvelle-Calédonie)", job: "Lycéenne en terminale", bio: "Benjamine de la promotion, elle passe son bac cette année à Nouméa. Couronnée par Maëva Coucke, Miss France 2018, elle veut représenter la diversité calédonienne et aider à relancer le tourisme." },
  "Miss Pays de la Loire": { age: 23, city: "Nantes (Loire-Atlantique)", job: "Accompagnante d'élèves en situation de handicap", bio: "Miss Loire-Atlantique 2022 et deuxième dauphine régionale l'an dernier, elle travaille dans un lycée nantais et prépare le concours de professeure des écoles." },
  "Miss Picardie": { age: 26, city: "Amiens (Somme)", job: "Chargée de communication en alternance", bio: "Miss Somme 2024, elle a été élue à Beauvais. Cavalière depuis l'âge de 3 ans, elle étudie à Sup de Com." },
  "Miss Poitou-Charentes": { age: 38, city: "Saintes (Charente-Maritime)", job: "Cheffe d'entreprise", bio: "Doyenne de la promotion et candidate la plus âgée de l'histoire du concours, c'est aussi la première mère de famille à concourir. Maman de deux enfants, elle tient une boutique de robes de mariée." },
  "Miss Provence": { age: 27, city: "Velleron (Vaucluse)", job: "Kinésithérapeute", bio: "Spécialisée dans les pathologies féminines, elle défend la santé des femmes et la sensibilisation au handicap. Elle fut deuxième dauphine de Miss Provence 2022." },
  "Miss Réunion": { age: 20, city: "Sainte-Anne (La Réunion)", job: "Préparatrice en pharmacie en formation", bio: "Future pharmacienne, elle s'engage pour la santé mentale, qu'elle juge encore taboue. Peu sûre d'elle avant l'élection, elle dit que 2026 était « l'année où il fallait que j'ose »." },
  "Miss Rhône-Alpes": { age: 23, city: "Lyon (Rhône)", job: "Cheffe de projet marketing", bio: "Miss Grand Lyon puis Miss Rhône, cette diplômée d'un master en marketing stratégique a été sacrée à Villefranche-sur-Saône. Elle avait été troisième dauphine régionale en 2023." },
  "Miss Roussillon": { age: 22, city: "Le Boulou (Pyrénées-Orientales)", job: "Kinésithérapeute", bio: "Elle a vécu en fauteuil roulant à cause d'une maladie de naissance et s'engage aujourd'hui pour les enfants en situation de handicap. Élue à sa troisième tentative, avec le prix de culture générale." },
  "Miss Saint-Martin & Saint-Barthélemy": { age: 22, city: "Saint-Martin", job: "Gestionnaire dans l'automobile", bio: "Du haut de son 1,82 m, elle pratique le mannequinat et a remporté les prix de la photogénie et des réseaux sociaux. Son projet : un refuge pour les chiens errants de Saint-Martin." },
  "Miss Tahiti": { age: 22, city: "Arue (Tahiti)", job: "Professeure de 'ori tahiti", bio: "Née à Tours, elle a grandi à Tahiti et danse depuis l'âge de 10 ans. Couronnée par Hinaupoko Devèze, Miss France 2026, elle s'engage contre l'endométriose, dont souffre sa mère." }
};
candidates.forEach(c => Object.assign(c, profiles[c.name]));

// Quiz « univers Miss France »
const quizQuestions = [
  { id: 1, question: "En quelle année a eu lieu la première élection de Miss France ?", answers: ["1920", "1927", "1935", "1945"], correct: 1, points: 2, difficulty: "moyen" },
  { id: 2, question: "Quelle Miss France est devenue actrice dans James Bond ?", answers: ["Mareva Galanter", "Marine Lorphelin", "Iris Mittenaere", "Laury Thilleman"], correct: 0, points: 3, difficulty: "difficile" },
  { id: 3, question: "Combien de fois Jean-Pierre Foucault a-t-il présenté Miss France ?", answers: ["Plus de 20 fois", "Plus de 25 fois", "Plus de 30 fois", "Plus de 35 fois"], correct: 2, points: 2, difficulty: "moyen" },
  { id: 4, question: "Quelle Miss France a remporté Miss Univers en 2016 ?", answers: ["Flora Coquerel", "Iris Mittenaere", "Camille Cerf", "Marine Lorphelin"], correct: 1, points: 1, difficulty: "facile" },
  { id: 5, question: "Dans quelle ville se déroule généralement l'élection de Miss France ?", answers: ["Paris", "Nice", "Une ville différente chaque année", "Lille"], correct: 2, points: 1, difficulty: "facile" },
  { id: 6, question: "Quelle est la taille minimum requise pour participer à Miss France ?", answers: ["1m65", "1m70", "1m75", "Aucune restriction"], correct: 1, points: 2, difficulty: "moyen" },
  { id: 7, question: "Qui a créé le concours Miss France ?", answers: ["Maurice de Waleffe", "Jean-Pierre Foucault", "Geneviève de Fontenay", "Louis de Funès"], correct: 0, points: 3, difficulty: "difficile" },
  { id: 8, question: "Quelle Miss France est devenue Miss Univers en 1953 ?", answers: ["Christiane Martel", "Sylvie Tellier", "Muguette Fabris", "Denise Perrier"], correct: 0, points: 3, difficulty: "difficile" },
  { id: 9, question: "Combien y a-t-il de candidates en moyenne chaque année ?", answers: ["20", "25", "30", "35"], correct: 2, points: 1, difficulty: "facile" },
  { id: 10, question: "Qui présentait Miss France avant Jean-Pierre Foucault ?", answers: ["Patrick Sabatier", "Michel Drucker", "Yves Mourousi", "Patrick Sébastien"], correct: 2, points: 3, difficulty: "difficile" },
  { id: 11, question: "Quelle Miss France a eu le règne le plus long ?", answers: ["Iris Mittenaere", "Marine Lorphelin", "Malika Ménard", "Eve Gilles"], correct: 3, points: 2, difficulty: "moyen" },
  { id: 12, question: "Sur quelle chaîne est diffusé Miss France ?", answers: ["TF1", "France 2", "M6", "France 3"], correct: 0, points: 1, difficulty: "facile" },
  { id: 13, question: "Quelle est la durée du règne d'une Miss France ?", answers: ["6 mois", "1 an", "2 ans", "18 mois"], correct: 1, points: 1, difficulty: "facile" },
  { id: 14, question: "Qui est l'actuelle présidente de la société Miss France ?", answers: ["Geneviève de Fontenay", "Sylvie Tellier", "Alexia Laroche-Joubert", "Cindy Fabre"], correct: 2, points: 2, difficulty: "moyen" },
  { id: 15, question: "Quelle Miss France a participé à Danse avec les Stars ?", answers: ["Plusieurs", "Aucune", "Marine Lorphelin uniquement", "Iris Mittenaere uniquement"], correct: 0, points: 1, difficulty: "facile" },
  { id: 16, question: "Quel âge maximum peut avoir une candidate ?", answers: ["24 ans", "25 ans", "26 ans", "Pas de limite"], correct: 3, points: 2, difficulty: "moyen" },
  { id: 17, question: "Quelle région a gagné le plus de fois ?", answers: ["Île-de-France", "Provence", "Nord-Pas-de-Calais", "Normandie"], correct: 2, points: 3, difficulty: "difficile" },
  { id: 18, question: "Combien de Miss France ont remporté Miss Univers ?", answers: ["1", "2", "3", "4"], correct: 1, points: 3, difficulty: "difficile" },
  { id: 19, question: "Quelle Miss France est devenue chroniqueuse TV ?", answers: ["Plusieurs", "Aucune", "Malika Ménard uniquement", "Marine Lorphelin uniquement"], correct: 0, points: 1, difficulty: "facile" },
  { id: 20, question: "Quelle est la récompense principale de Miss France ?", answers: ["De l'argent", "Une voiture", "Un appartement", "Des cadeaux et contrats publicitaires"], correct: 3, points: 2, difficulty: "moyen" },
  { id: 21, question: "Qui était Miss France 2023 ?", answers: ["Indira Ampiot", "Eve Gilles", "Diane Leyre", "Amandine Petit"], correct: 0, points: 1, difficulty: "facile" },
  { id: 22, question: "Combien de dauphines sont élues ?", answers: ["1", "2", "3", "4"], correct: 3, points: 2, difficulty: "moyen" },
  { id: 23, question: "Quelle Miss France a chanté à l'Eurovision ?", answers: ["Amandine Petit", "Aucune", "Marine Lorphelin", "Laury Thilleman"], correct: 1, points: 2, difficulty: "moyen" },
  { id: 24, question: "Dans quel mois a lieu l'élection de Miss France ?", answers: ["Novembre", "Décembre", "Janvier", "Février"], correct: 1, points: 1, difficulty: "facile" },
  { id: 25, question: "Quelle Miss France a créé une association caritative ?", answers: ["Plusieurs", "Aucune", "Marine Lorphelin uniquement", "Iris Mittenaere uniquement"], correct: 0, points: 2, difficulty: "moyen" },
  { id: 26, question: "Combien de costumes portent les candidates pendant l'émission ?", answers: ["2", "3", "4", "5"], correct: 1, points: 2, difficulty: "moyen" },
  { id: 27, question: "Quelle Miss France a posé pour Playboy ?", answers: ["Aucune", "Une seule", "Plusieurs", "Toutes"], correct: 2, points: 3, difficulty: "difficile" },
  { id: 28, question: "Qui choisit Miss France ?", answers: ["Le jury uniquement", "Le public uniquement", "Le public et le jury", "Jean-Pierre Foucault"], correct: 2, points: 1, difficulty: "facile" },
  { id: 29, question: "Quelle est la marque de la couronne Miss France ?", answers: ["Chaumet", "Cartier", "Boucheron", "Van Cleef & Arpels"], correct: 0, points: 3, difficulty: "difficile" },
  { id: 30, question: "Combien de spectateurs en moyenne devant la TV ?", answers: ["3 millions", "5 millions", "7 millions", "10 millions"], correct: 2, points: 2, difficulty: "moyen" },
  { id: 31, question: "Qui a été élue Miss France 2026 ?", answers: ["Juliette Collet", "Hinaupoko Devèze", "Angélique Angarni-Filopon", "Victoire Dupuis"], correct: 1, points: 1, difficulty: "facile" },
  { id: 32, question: "Quelle région représentait Miss France 2026 ?", answers: ["Nouvelle-Calédonie", "Martinique", "Tahiti", "Normandie"], correct: 2, points: 2, difficulty: "moyen" },
  { id: 33, question: "Dans quelle ville a eu lieu l'élection de Miss France 2026 ?", answers: ["Amiens", "Poitiers", "Dijon", "Lille"], correct: 0, points: 2, difficulty: "moyen" },
  { id: 34, question: "Où se déroule l'élection de Miss France 2027 ?", answers: ["Au Zénith d'Amiens", "Au Futuroscope", "Au Puy du Fou", "À Disneyland Paris"], correct: 1, points: 2, difficulty: "moyen" }
];

// ============================================================
// QUESTIONNAIRE CULTURE G — test officiel passé par les candidates Miss France 2027
// (publié le 20 novembre 2026 ; questions : 75secondes.fr, corrigé : alouette.fr).
// Écarts avec le test officiel (80 points) :
//  - la question des 4 silhouettes d'actrices (images) n'est pas reprise ;
//  - seules 5 des 10 énigmes de logique ont été publiées ;
//  - les corrigés Anglais et Logique ne sont pas publiés : réponses établies par nos soins.
// Types : "single" (correct = index), "multiple" (correct = [index]), "text" (correct = [réponses acceptées]).
// ============================================================
const cultureGQuestions = {
  actualite: {
    name: "Actualités",
    totalPoints: 11,
    questions: [
      { id: "actu1", question: "Lors des élections de mi-mandat de novembre 2026 aux États-Unis, quel parti a remporté la majorité des sièges à la Chambre des représentants ?", type: "single", answers: ["Le Parti républicain", "Le Parti libertarien", "Le Parti démocrate", "Le Parti vert"], correct: 2, points: 1 },
      { id: "actu2", question: "Pourquoi Emmanuel Macron ne peut-il pas se présenter à l'élection présidentielle de 2027 ?", type: "single", answers: ["Parce qu'il faut avoir moins de 50 ans", "Parce que la Constitution limite à deux les mandats consécutifs", "Parce qu'un ancien président doit attendre dix ans avant de se représenter", "Parce que le président est désormais élu par le Parlement"], correct: 1, points: 1 },
      { id: "actu3", question: "Dans quel département de Nouvelle-Aquitaine un incendie exceptionnel a-t-il parcouru environ 42 000 hectares durant l'été 2026 ?", type: "single", answers: ["La Dordogne", "La Corrèze", "La Charente", "La Gironde"], correct: 3, points: 1 },
      { id: "actu4", question: "Comment s'appelait la mission spatiale de Sophie Adenot en 2026 ?", type: "single", answers: ["Artémis", "Epsilon", "Odysseus", "Spoutnik"], correct: 1, points: 1 },
      { id: "actu5", question: "Quel anniversaire a été commémoré en France le 14 juillet 2026, en hommage aux victimes d'un attentat terroriste ?", type: "single", answers: ["Les cinq ans de l'attentat de Strasbourg", "Les dix ans de l'attentat de Nice", "Les quinze ans des attentats de Paris", "Les vingt ans de l'attentat de Toulouse"], correct: 1, points: 1 },
      { id: "actu6", question: "Qui est le nouveau directeur de la Star Academy ?", type: "single", answers: ["Michael Goldman", "Mosimann", "Nikos", "Florent Pagny"], correct: 1, points: 1 },
      { id: "actu7", question: "Quelle footballeuse a remporté le Ballon d'Or féminin 2026 ?", type: "single", answers: ["Aitana Bonmatí", "Sam Kerr", "Ada Hegerberg", "Alexia Putellas"], correct: 3, points: 1 },
      { id: "actu8", question: "Dans quels pays s'est déroulée la Coupe du monde de football 2026 ? (plusieurs réponses attendues)", type: "multiple", answers: ["États-Unis", "Canada", "Espagne", "Mexique"], correct: [0, 1, 3], points: 1 },
      { id: "actu9", question: "Quelle artiste a remporté quatre trophées aux Victoires de la musique 2026 ?", type: "single", answers: ["Helena", "Charlotte Cardin", "Theodora", "Santa"], correct: 2, points: 1 },
      { id: "actu10", question: "Quel artiste détient, après l'édition 2026, le record du nombre total de trophées remportés depuis la création des NRJ Music Awards ?", type: "single", answers: ["Gims", "M. Pokora", "David Guetta", "Kendji Girac"], correct: 1, points: 1 },
      { id: "actu11", question: "Quel magazine de télévision, partenaire officiel de Miss France, fête ses 40 ans en 2026 ?", type: "single", answers: ["Télé 7 Jours", "Télé-Loisirs", "Télé Star", "Paris Match"], correct: 1, points: 1 }
    ]
  },
  numerique: {
    name: "Numérique & web",
    totalPoints: 5,
    questions: [
      { id: "num1", question: "Le Z Event, dont l'ultime édition s'est tenue en septembre 2026, est avant tout…", type: "single", answers: ["Un tournoi d'e-sport", "Un marathon caritatif en streaming", "Un festival de musique électronique", "Une cérémonie récompensant les influenceurs"], correct: 1, points: 1 },
      { id: "num2", question: "Quelle créatrice de contenu, devenue célèbre en reproduisant des silhouettes de haute couture avec des vêtements de seconde main, a défilé pour Chanel en 2026 ?", type: "single", answers: ["Rachel Ojuromi (@giverachelashot)", "Léna Mahfouf (@lenamahfouf)", "Nava Rose (@the.navarose)", "Angelica Hicks (@angelicahicks)"], correct: 0, points: 1 },
      { id: "num3", question: "En 2026, quel âge était au cœur des débats français sur la limitation de l'accès aux réseaux sociaux pour les mineurs ?", type: "single", answers: ["13 ans", "15 ans", "16 ans", "18 ans"], correct: 1, points: 1 },
      { id: "num4", question: "Quel numéro national peut être contacté en France pour obtenir de l'aide face au cyberharcèlement ?", type: "single", answers: ["3018", "3637", "112", "3630"], correct: 0, points: 1 },
      { id: "num5", question: "Un « deepfake » est…", type: "single", answers: ["Un logiciel qui protège les données personnelles", "Un système de paiement crypté", "Un compte anonyme sur un réseau social", "Une image, une vidéo ou un son truqué grâce notamment à l'IA"], correct: 3, points: 1 }
    ]
  },
  arts: {
    name: "Arts",
    totalPoints: 8,
    questions: [
      { id: "art1", question: "Qui a créé la saga cinématographique Star Wars ?", type: "single", answers: ["James Cameron", "George Lucas", "Christopher Nolan", "Steven Spielberg"], correct: 1, points: 1 },
      { id: "art2", question: "Dans Le Dîner de cons, quelle passion occupe François Pignon pendant son temps libre ?", type: "single", answers: ["Construire des maquettes en allumettes", "Collectionner des nains de jardin", "Dresser des pigeons voyageurs", "Fabriquer des meubles pour maisons de poupées"], correct: 0, points: 1 },
      { id: "art3", question: "Quelle actrice interprète Mercredi Addams dans la série Mercredi ?", type: "single", answers: ["Zendaya", "Sydney Sweeney", "Jenna Ortega", "Millie Bobby Brown"], correct: 2, points: 1 },
      { id: "art4", question: "Quel acteur de la série Stranger Things connaît également un grand succès dans la musique sous le nom de Djo ?", type: "single", answers: ["Finn Wolfhard", "Charlie Heaton", "Noah Schnapp", "Joe Keery"], correct: 3, points: 1 },
      { id: "art5", question: "À quel compositeur doit-on Les Quatre Saisons ?", type: "single", answers: ["Mozart", "Beethoven", "Vivaldi", "Chopin"], correct: 2, points: 1 },
      { id: "art6", question: "Frida Kahlo était originaire de quel pays ?", type: "single", answers: ["Espagne", "Mexique", "Argentine", "Chili"], correct: 1, points: 1 },
      { id: "art7", question: "Claude Monet est l'une des grandes figures de quel mouvement artistique pictural ?", type: "single", answers: ["Le cubisme", "Le pop art", "Le surréalisme", "L'impressionnisme"], correct: 3, points: 1 },
      { id: "art8", question: "Dans Les Misérables, pour quelle raison Jean Valjean est-il initialement condamné au bagne ?", type: "single", answers: ["Il a participé à une révolte contre le roi.", "Il a volé un pain pour nourrir des enfants.", "Il a été accusé d'un meurtre qu'il n'a pas commis.", "Il a tenté de voler la couronne de France."], correct: 1, points: 1 }
    ]
  },
  mode: {
    name: "Mode",
    totalPoints: 4,
    questions: [
      { id: "mode1", question: "À la fin du XIXe siècle, quelle activité a particulièrement contribué à faire accepter le port de la culotte bouffante et du pantalon chez les femmes ?", type: "single", answers: ["La danse classique", "La bicyclette", "L'escrime", "Le théâtre"], correct: 1, points: 1 },
      { id: "mode2", question: "À quoi servait à l'origine la toute petite poche située à l'avant d'un jean Levi's, dont la première version a été créée en 1873 ?", type: "single", answers: ["À ranger une montre de poche", "À conserver une pièce pour le téléphone", "À ranger un ticket de train", "À transporter une miniature de parfum"], correct: 0, points: 1 },
      { id: "mode3", question: "Quel couturier a popularisé le smoking féminin dans les années 1960 ?", type: "single", answers: ["Jean Paul Gaultier", "Pierre Cardin", "Stella McCartney", "Yves Saint Laurent"], correct: 3, points: 1 },
      { id: "mode4", question: "Matthieu Blazy dirige aujourd'hui la création de quelle maison ?", type: "single", answers: ["Chanel", "Dior", "Balmain", "Zara"], correct: 0, points: 1 }
    ]
  },
  histoire: {
    name: "Histoire & citoyenneté",
    totalPoints: 10,
    questions: [
      { id: "hist1", question: "Quel roi est associé à la Révolution française ?", type: "single", answers: ["Louis XIV", "Louis XV", "Louis XVI", "Louis XVIII"], correct: 2, points: 1 },
      { id: "hist2", question: "En 1791, quelle femme rédige la Déclaration des droits de la femme et de la citoyenne ?", type: "single", answers: ["Simone Veil", "Louise Michel", "Olympe de Gouges", "Simone de Beauvoir"], correct: 2, points: 1 },
      { id: "hist3", question: "Quel monument était flambant neuf à l'Exposition universelle de Paris en 1889 ?", type: "single", answers: ["L'Arc de Triomphe", "Le Sacré-Cœur", "La pyramide du Louvre", "La tour Eiffel"], correct: 3, points: 1 },
      { id: "hist4", question: "Le 18 juin 1940, le général de Gaulle a lancé son célèbre appel depuis…", type: "single", answers: ["Alger", "Londres", "Paris", "Washington"], correct: 1, points: 1 },
      { id: "hist5", question: "Selon l'article 1er de la Constitution française, comment la République française est-elle définie ?", type: "single", answers: ["Une République fédérale, laïque et monarchique", "Une République fédérale, démocratique et sociale", "Une République indivisible, laïque, démocratique et sociale", "Une République indivisible, monarchique et sociale"], correct: 2, points: 1 },
      { id: "hist6", question: "Lequel de ces événements a eu lieu en premier ?", type: "single", answers: ["Mai 68", "Les premiers pas de l'Homme sur la Lune", "La chute du mur de Berlin", "La mise en circulation de l'euro"], correct: 0, points: 1 },
      { id: "hist7", question: "Quel grand conflit mondial a pris fin en 1918 ?", type: "single", answers: ["La guerre de Cent Ans", "La guerre froide", "La Première Guerre mondiale", "La Seconde Guerre mondiale"], correct: 2, points: 1 },
      { id: "hist8", question: "Lorsque les médias annoncent qu'une réunion a lieu « à Matignon », qui travaille normalement dans ce bâtiment ?", type: "single", answers: ["Le président de la République", "Le Premier ministre", "Le président de l'Assemblée nationale", "Le ministre de la Justice"], correct: 1, points: 1 },
      { id: "hist9", question: "En France, si le président de la République démissionne, qui assure provisoirement ses fonctions ?", type: "single", answers: ["Le Premier ministre", "Le président de l'Assemblée nationale", "Le président du Sénat", "Le ministre de l'Intérieur"], correct: 2, points: 1 },
      { id: "hist10", question: "Combien d'étoiles compte le drapeau de l'Union européenne ?", type: "single", answers: ["12", "21", "27", "32"], correct: 0, points: 1 }
    ]
  },
  regions: {
    name: "France & régions",
    totalPoints: 4,
    questions: [
      { id: "reg1", question: "Avec quel pays la France partage-t-elle sa plus longue frontière terrestre ?", type: "single", answers: ["L'Espagne", "L'Allemagne", "La Belgique", "Le Brésil"], correct: 3, points: 1 },
      { id: "reg2", question: "Grâce à ses territoires ultramarins, la France est présente dans combien des trois océans : Atlantique, Indien et Pacifique ?", type: "single", answers: ["Un seul", "Deux", "Trois", "Aucun"], correct: 2, points: 1 },
      { id: "reg3", question: "Laquelle de ces traditions françaises est inscrite au patrimoine culturel immatériel de l'UNESCO ?", type: "single", answers: ["Le repas gastronomique des Français", "La galette des rois", "La chasse aux œufs de Pâques", "Le réveillon du Nouvel An"], correct: 0, points: 1 },
      { id: "reg4", question: "Comment s'appelle la danse traditionnelle tahitienne, notamment mise à l'honneur lors du Heiva i Tahiti ?", type: "single", answers: ["Le haka", "Le 'ori Tahiti", "Le maloya", "Le séga"], correct: 1, points: 1 }
    ]
  },
  miss: {
    name: "Histoire des Miss",
    totalPoints: 3,
    questions: [
      { id: "miss1", question: "Quelle Miss France a été la première élue lors d'une élection retransmise en direct à la télévision ?", type: "single", answers: ["Sophie Thalmann", "Nathalie Marquay", "Linda Hardy", "Mareva Galanter"], correct: 1, points: 1 },
      { id: "miss2", question: "En quelle année le concours Miss World a-t-il été créé ?", type: "single", answers: ["1945", "1951", "1962", "1970"], correct: 1, points: 1 },
      { id: "miss3", question: "Qui a été sacrée Miss France au Futuroscope ? (plusieurs réponses attendues)", type: "multiple", answers: ["Rachel Legrain-Trapani", "Patricia Spehar", "Angélique Angarni-Filopon", "Malika Ménard"], correct: [0, 1, 2], points: 1 }
    ]
  },
  sciences: {
    name: "Sciences",
    totalPoints: 6,
    questions: [
      { id: "sci1", question: "Quel est le plus grand organe du corps humain ?", type: "single", answers: ["Le foie", "Les poumons", "La peau", "L'intestin"], correct: 2, points: 1 },
      { id: "sci2", question: "Les antibiotiques sont conçus principalement pour lutter contre…", type: "single", answers: ["Les virus", "Les bactéries", "Les allergies", "Les champignons uniquement"], correct: 1, points: 1 },
      { id: "sci3", question: "Une pieuvre possède huit bras. Mais combien de cœurs a-t-elle ?", type: "single", answers: ["Un", "Deux", "Trois", "Huit"], correct: 2, points: 1 },
      { id: "sci4", question: "Le son peut-il se propager dans le vide ?", type: "single", answers: ["Oui, plus vite", "Oui, plus lentement", "Non", "Uniquement à très haute fréquence"], correct: 2, points: 1 },
      { id: "sci5", question: "Lors d'un orage, pourquoi voit-on généralement l'éclair avant d'entendre le tonnerre ?", type: "single", answers: ["Parce que l'éclair se produit avant le tonnerre", "Parce que la lumière se déplace plus vite que le son", "Parce que le vent ralentit le son", "Parce que le tonnerre vient des nuages plus élevés"], correct: 1, points: 1 },
      { id: "sci6", question: "Un produit coûte 120 €. Après une réduction de 20 %, son prix augmente de 25 %. Quel est son prix final ?", type: "single", answers: ["115 €", "120 €", "125 €", "130 €"], correct: 1, points: 1 }
    ]
  },
  francais: {
    name: "Français",
    totalPoints: 8,
    questions: [
      { id: "fr1", question: "Comment écrit-on 2 800 en toutes lettres ?", type: "single", answers: ["Deux milles huit cent", "Deux mille huit cent", "Deux milles huit cents", "Deux mille huit cents"], correct: 3, points: 1 },
      { id: "fr2", question: "Quelle phrase est correctement écrite ?", type: "single", answers: ["Elle est sensée arriver à 18 heures.", "Elle est censée arriver à 18 heures.", "Elle est censé arriver à 18 heures.", "Elle est sensé arriver à 18 heures."], correct: 1, points: 1 },
      { id: "fr3", question: "Laquelle de ces phrases est correcte ?", type: "single", answers: ["Il faut pallier à ce problème.", "Il faut pallier de ce problème.", "Il faut pallier ce problème.", "Il faut pallier avec ce problème."], correct: 2, points: 1 },
      { id: "fr4", question: "Quelle expression signifie « découvrir un secret » ?", type: "single", answers: ["Découvrir le poteau rose", "Découvrir le pot aux roses", "Découvrir le pot au rose", "Découvrir le poteau aux roses"], correct: 1, points: 1 },
      { id: "fr5", question: "Que désigne le mot « coquecigrue » ?", type: "single", answers: ["Une ancienne coiffure féminine", "Une danse folklorique", "Une idée extravagante ou une absurdité", "Une variété de poule"], correct: 2, points: 1 },
      { id: "fr6", question: "Parmi ces quatre expressions, laquelle n'est pas un pléonasme ?", type: "single", answers: ["Monter en haut", "Prévoir à l'avance", "Sortir dehors", "Monter sur scène"], correct: 3, points: 1 },
      { id: "fr7", question: "Lequel de ces prénoms n'est pas l'anagramme du nom d'un pays ?", type: "single", answers: ["Marco", "Liam", "Daniel", "Nabil"], correct: 2, points: 1, info: "Marco → Maroc, Liam → Mali, Nabil → Liban" },
      { id: "fr8", question: "Quelle est la forme correcte du verbe « résoudre » à la troisième personne du pluriel du présent de l'indicatif ?", type: "single", answers: ["Ils résolvent", "Ils résoudent", "Ils résoluent", "Ils résoudront"], correct: 0, points: 1 }
    ]
  },
  anglais: {
    name: "Anglais",
    totalPoints: 10,
    questions: [
      { id: "en1", question: "A Summer Abroad (1/8) — \"When Emma turned eighteen, she _____ (to decide) to spend a month in Ireland.\"", type: "single", answers: ["decide", "decided", "decides", "was deciding"], correct: 1, points: 1 },
      { id: "en2", question: "(2/8) — \"She _____ (never / to fly) on her own before, so she felt excited but also a little worried.\"", type: "single", answers: ["has never flown", "never flew", "had never flown", "had never flied"], correct: 2, points: 1 },
      { id: "en3", question: "(3/8) — \"At first, everyday conversations _____ (to be) difficult.\"", type: "single", answers: ["was", "were", "are", "been"], correct: 1, points: 1 },
      { id: "en4", question: "(4/8) — \"Emma was not used to speaking English all day, even though she had studied the language _____ she was twelve.\"", type: "single", answers: ["for", "since", "during", "from"], correct: 1, points: 1 },
      { id: "en5", question: "(5/8) — \"One afternoon, while she _____ (to walk) through a small town, she got lost.\"", type: "single", answers: ["walks", "was walking", "has walked", "had walked"], correct: 1, points: 1 },
      { id: "en6", question: "(6/8) — \"A woman invited her to a local music festival. There, Emma _____ (to meet) people from several countries.\"", type: "single", answers: ["met", "meeted", "meets", "has met"], correct: 0, points: 1 },
      { id: "en7", question: "(7/8) — \"By the end of the evening, she had made new _____ and felt much more confident.\"", type: "single", answers: ["friends", "friendly", "friend", "friendships"], correct: 0, points: 1 },
      { id: "en8", question: "(8/8) — \"Back home, Emma realised that the best part of her _____ had not been the places she visited.\"", type: "single", answers: ["trip", "travel", "way", "road"], correct: 0, points: 1 },
      { id: "en9", question: "About the text you just completed: what helped Emma become more confident?", type: "single", answers: ["Avoiding conversations with strangers", "Meeting people and dealing with an unexpected situation", "Studying English only from books", "Travelling with her family"], correct: 1, points: 1 },
      { id: "en10", question: "What is the main message of the text?", type: "single", answers: ["Travelling is enjoyable only when everything goes as planned.", "Learning a language is impossible without living abroad.", "New experiences can help people become more independent.", "Visiting famous places is the most important part of a trip."], correct: 2, points: 1 }
    ]
  },
  logique: {
    name: "Logique",
    totalPoints: 5,
    questions: [
      { id: "log1", question: "Un berger possède 17 moutons. Tous sauf 9 s'enfuient. Combien lui en reste-t-il ?", type: "single", answers: ["8", "9", "17", "0"], correct: 1, points: 1 },
      { id: "log2", question: "Dans une course, vous dépassez la personne qui est deuxième. À quelle place êtes-vous désormais ?", type: "single", answers: ["Première", "Deuxième", "Troisième", "Quatrième"], correct: 1, points: 1 },
      { id: "log3", question: "Dans une voiture, il y a 2 pères, 2 fils, 1 grand-père et 1 petit-fils. Combien y a-t-il de personnes dans la voiture ?", type: "single", answers: ["3", "4", "5", "6"], correct: 0, points: 1, info: "Un grand-père, son fils et son petit-fils" },
      { id: "log4", question: "5 machines fabriquent 5 objets en 5 minutes. Combien faut-il de temps à 100 machines identiques pour fabriquer 100 objets ?", type: "single", answers: ["1 minute", "5 minutes", "20 minutes", "100 minutes"], correct: 1, points: 1 },
      { id: "log5", question: "Deux pièces totalisent 30 centimes. L'une des deux n'est pas une pièce de 10 centimes. Quelles sont ces deux pièces ?", type: "single", answers: ["10 centimes et 20 centimes", "15 centimes et 15 centimes", "25 centimes et 5 centimes", "C'est impossible"], correct: 0, points: 1, info: "L'une n'est pas une pièce de 10 centimes… mais l'autre, si !" }
    ]
  }
};

// ============================================================
// BLIND TEST (piloté en direct par l'admin)
// L'admin lance la chanson sur son enceinte, ouvre les réponses, puis révèle.
// `ask` : ce qu'on demande ('title' ou 'artist') ; `options` : propositions (4 à 6) ; `correct` : index de la bonne.
// `cue` : repère pour l'admin (où se trouve le passage) ; `link` : anecdote dévoilée à la toute fin, avec le thème.
// ⚠️ Rien ici ne doit trahir le thème avant la fin : il n'est envoyé aux téléphones qu'au dévoilement final.
// ============================================================
const blindTest = {
  name: 'Blind test n° 1',
  pointsPerSong: 1,
  fastest: [2, 1],                     // points en plus pour les deux bonnes réponses les plus rapides
  phraseBonus: 1,                      // point en plus pour qui retrouve la phrase de la chanson (chansons avec `phrase`)
  phraseLabel: 'Retrouve la phrase de la chanson où il est question de cheveux ou de poils (à peu près, pas au mot près).',
  awards: [15, 10, 5],                 // points au classement général pour les 3 premiers
  // Le thème est annoncé avant de commencer : pas de question finale (il y en aurait une avec theme.question / answer / keywords)
  theme: { announce: 'Les cheveux et les poils : dans chaque chanson, il en est question, dans le titre ou dans les paroles.' },
  // 30 chansons en français : 10 des années 60-80, 10 des années 90, 10 des années 2000-2010, mélangées.
  // `link` : ce que dit la phrase, avec d'autres mots (affiché à la révélation et sur la télécommande).
  // `phrase.keys` : mots marquants de la vraie phrase (sans accents) ; la réponse libre du joueur est acceptée si elle contient
  // « cheveu » ou « poil » (ou `phrase.stems`) et au moins l'un de ces mots. Sans `phrase` : le mot est dans le titre, pas de bonus.
  songs: [
    { id: "d01", title: "Comme d'habitude", artist: "Claude François", ask: "title", options: ["Alexandrie Alexandra","Le Lundi au soleil","Belles ! Belles ! Belles !","Comme d'habitude","Le téléphone pleure","Chanson populaire"], correct: 3, cue: "Premier couplet", link: "Au réveil, sa main passe presque malgré lui dans les cheveux de celle qui dort.", phrase: { keys: ["main","caress"] } },
    { id: "d02", title: "En apesanteur", artist: "Calogero", ask: "artist", options: ["Pascal Obispo","Marc Lavoine","Calogero","Florent Pagny","Raphaël","Gérald De Palmas"], correct: 2, cue: "Début du 2e couplet, juste après le premier refrain", link: "Dans l'ascenseur, elle se recoiffe pendant que lui a le cœur qui déborde.", phrase: { keys: ["arrange"] } },
    { id: "d03", title: "Belle", artist: "Garou, Daniel Lavoie et Patrick Fiori", ask: "title", options: ["Le Temps des cathédrales","Les Rois du monde","Bohémienne","Aimer","Vivre","Belle"], correct: 5, cue: "Fin du 1er couplet (Quasimodo)", link: "Il supplie qu'on le laisse, une seule fois, passer la main dans la chevelure d'Esmeralda.", phrase: { keys: ["gliss","doigt","esmeralda"] } },
    { id: "d04", title: "Andalouse", artist: "Kendji Girac", ask: "artist", options: ["Soprano","Amir","Vianney","Keen'V","Kendji Girac","Claudio Capéo"], correct: 4, cue: "Premier couplet, dès le 2e vers", link: "Elle se met à danser, chevelure sombre et bouche écarlate.", phrase: { keys: ["noir","levre","rouge"] } },
    { id: "d05", title: "Que je t'aime", artist: "Johnny Hallyday", ask: "title", options: ["Je te promets","Le Pénitencier","Que je t'aime","Gabrielle","Requiem pour un fou","Ma gueule"], correct: 2, cue: "Dès la première phrase", link: "Ses cheveux répandus lui font penser à un soleil d'été.", phrase: { keys: ["etal","soleil","ete"] } },
    { id: "d06", title: "Pas d'ami (comme toi)", artist: "Stephan Eicher", ask: "artist", options: ["Jean-Jacques Goldman","Alain Bashung","Jean-Louis Aubert","Stephan Eicher","Étienne Daho","Francis Cabrel"], correct: 3, cue: "Fin de la 1re strophe", link: "Il regarde ses jambes pendant que la clarté vient se poser sur sa tête.", phrase: { keys: ["lumiere","tombe","jambe"] } },
    { id: "d07", title: "Elle me dit", artist: "Mika", ask: "artist", options: ["Christophe Maé","Stromae","Mika","Calogero","Julien Doré","M. Pokora"], correct: 2, cue: "Couplet après le 2e refrain", link: "Sa mère lui fait remarquer qu'il n'a pas encore la tête grise, mais que la trentaine approche.", phrase: { keys: ["blanc","trente"] } },
    { id: "d08", title: "San Francisco", artist: "Maxime Le Forestier", ask: "artist", options: ["Georges Moustaki","Yves Duteil","Francis Cabrel","Hugues Aufray","Julien Clerc","Maxime Le Forestier"], correct: 5, cue: "Premier couplet", link: "La maison bleue est habitée par des chevelus et par des fous.", phrase: { keys: ["peupl","long"] } },
    { id: "d09", title: "Je voudrais déjà être roi", artist: "Le Roi Lion", ask: "title", options: ["Hakuna Matata","Je voudrais déjà être roi","Ce rêve bleu","L'Histoire de la vie","Soyez prêtes","L'amour brille sous les étoiles"], correct: 1, cue: "Tout début, première réplique de Zazu", link: "Zazu se moque : jamais vu un souverain aussi peu fourni en pelage.", phrase: { stems: ["poil"], keys: ["roi","premiere","peu"] } },
    { id: "d10", title: "Sur un air latino", artist: "Lorie", ask: "artist", options: ["Jenifer","Alizée","Lorie","Priscilla","Nâdiya","Leslie"], correct: 2, cue: "Premier couplet, dès le 2e vers", link: "Elle se maquille les paupières en sombre et se pique une fleur dans la coiffure.", phrase: { keys: ["fleur","noir","yeux"] } },
    { id: "d11", title: "Il venait d'avoir 18 ans", artist: "Dalida", ask: "title", options: ["Bambino","Gigi l'amoroso","Salma ya salama","Il venait d'avoir 18 ans","Paroles, paroles","Mourir sur scène"], correct: 3, cue: "Dernier couplet", link: "Elle se recoiffe et se remaquille un peu avant de le laisser partir.", phrase: { keys: ["ordre"] } },
    { id: "d12", title: "Un, deux, trois", artist: "Fredericks Goldman Jones", ask: "artist", options: ["Gold","Téléphone","Fredericks Goldman Jones","Les Innocents","Indochine","Niagara"], correct: 2, cue: "Troisième couplet", link: "Leur manière de dire non : la tignasse qui descend jusqu'à la veste.", phrase: { keys: ["long","blouson"] } },
    { id: "d13", title: "Tchikita", artist: "Jul", ask: "artist", options: ["Naps","Jul","Niska","Alonzo","PNL","Soolking"], correct: 1, cue: "Refrain", link: "Un regard assassin et une longue chevelure, comme l'héroïne d'un film.", phrase: { keys: ["long","nikita"] } },
    { id: "d14", title: "La Maladie d'amour", artist: "Michel Sardou", ask: "title", options: ["Je vais t'aimer","La Maladie d'amour","En chantant","La Java de Broadway","Les Lacs du Connemara","Être une femme"], correct: 1, cue: "Refrain", link: "Elle réunit dans le même lit toutes les couleurs de cheveux, des plus jeunes aux plus âgés.", phrase: { keys: ["blond","gris","lit","unit"] } },
    { id: "d15", title: "Pendant que les champs brûlent", artist: "Niagara", ask: "artist", options: ["Les Rita Mitsouko","Mylène Farmer","Niagara","Jeanne Mas","Desireless","Indochine"], correct: 2, points: 2, cue: "Pré-refrain", link: "Le regard fatigué, de la cendre plein la tête.", phrase: { keys: ["yeux","cerne","poussiere"] } },
    { id: "d16", title: "J'ai tout oublié", artist: "Marc Lavoine et Cristina Marocco", ask: "title", options: ["Elle a les yeux revolver","Dis-moi que l'amour","Je ne veux qu'elle","J'ai tout oublié","Toi mon amour","Paris"], correct: 3, cue: "2e couplet, la partie chantée par Cristina Marocco", link: "Pour se remettre les idées en place, elle a changé de coiffure et se fait discrète dans la rue.", phrase: { keys: ["coup","rase","mur"] } },
    { id: "d17", title: "Comme un garçon", artist: "Sylvie Vartan", ask: "title", options: ["Comme un garçon","Qu'est-ce qui fait pleurer les blondes ?","Tous mes copains","Si je chante","La Plus Belle pour aller danser","Irrésistiblement"], correct: 0, cue: "Dès la première phrase", link: "Elle porte la même coiffure que les garçons de sa bande.", phrase: { keys: ["long"] } },
    { id: "d18", title: "Rien que de l'eau", artist: "Véronique Sanson", ask: "artist", options: ["France Gall","Véronique Sanson","Catherine Lara","Maurane","Patricia Kaas","Michèle Torr"], correct: 1, cue: "Troisième couplet", link: "L'eau excusera ses années et ses mèches devenues grises.", phrase: { keys: ["argent","pardonn"] } },
    { id: "d19", title: "Cosmo", artist: "Soprano", ask: "artist", options: ["Black M","Soprano","Kendji Girac","Maître Gims","Jul","Bigflo et Oli"], correct: 1, cue: "2e couplet, milieu de la chanson", link: "Il énumère toutes les coiffures présentes à la fête : tout le monde est mélangé.", phrase: { keys: ["chauve","crete","frise","blond","brun","tisse"] } },
    { id: "d20", title: "Elle a les yeux revolver", artist: "Marc Lavoine", ask: "artist", options: ["Patrick Bruel","Étienne Daho","Marc Lavoine","Jean-Jacques Goldman","Jean-Luc Lahaye","Francis Lalanne"], correct: 2, cue: "Premier couplet", link: "Un teint clair et une coiffure tirée vers l'arrière.", phrase: { keys: ["arriere","pale","visage"] } },
    { id: "d21", title: "Marie-Jeanne", artist: "Michel Sardou", ask: "title", options: ["Marie-Jeanne","Le Privilège","Le Bac G","Musulmanes","Les Deux Écoles","Vladimir Ilitch"], correct: 0, points: 2, cue: "Premier couplet", link: "Elle a épousé un drôle de type aux jambes courtes, totalement dégarni sous son couvre-chef.", phrase: { keys: ["chapeau","patte","court"] } },
    { id: "d22", title: "Lola", artist: "Superbus", ask: "artist", options: ["Superbus","Pleymo","BB Brunes","Kyo","Olivia Ruiz","Dionysos"], correct: 0, cue: "Le passage au téléphone, chanté deux fois", link: "Elle dit qu'elle ressemble à un garçon, cœur battant et coiffure longue.", phrase: { keys: ["long","garcon","coeur"] } },
    { id: "d23", title: "Le Baiser", artist: "Indochine", ask: "artist", options: ["Niagara","Indochine","Étienne Daho","Les Innocents","Noir Désir","Téléphone"], correct: 1, points: 2, cue: "Dernier couplet", link: "Leurs bouches vont s'humecter et leurs mèches se mélanger.", phrase: { keys: ["levre","mouill","emmel"] } },
    { id: "d24", title: "Garçon", artist: "Koxie", ask: "title", options: ["La Boulette","Garçon","Jeune demoiselle","Ma philosophie","Confessions nocturnes","Femme like U"], correct: 1, points: 2, cue: "2e couplet, la dispute avec le dragueur", link: "Elle se moque de lui : il se prend pour un caïd de cinéma alors qu'il est à peine pubère.", phrase: { stems: ["poil"], keys: ["tony","montana","quequette"] } },
    { id: "d25", title: "Je t'aimais, je t'aime, je t'aimerai", artist: "Francis Cabrel", ask: "artist", options: ["Jean-Jacques Goldman","Alain Souchon","Yves Duteil","Laurent Voulzy","Michel Jonasz","Francis Cabrel"], correct: 5, cue: "Premier couplet, dès le 2e vers", link: "La brise joue dans sa coiffure dénouée.", phrase: { keys: ["vent","defait"] } },
    { id: "d26", title: "Wati by Night", artist: "Sexion d'Assaut", ask: "artist", options: ["Sexion d'Assaut","Tragédie","Magic System","113","Psy 4 de la rime","La Fouine"], correct: 0, cue: "Le couplet de Maître Gims", link: "Perdu dans la boîte, il voit défiler des coiffures de toutes les longueurs.", phrase: { keys: ["long","court"] } },
    { id: "d27", title: "Samuraï", artist: "Shurik'n", ask: "artist", options: ["Shurik'n","Passi","Doc Gynéco","IAM","MC Solaar","Akhenaton"], correct: 0, cue: "Premier couplet", link: "Dans la cour d'école, la tension monte : on serre les mâchoires et on se bat pour des broutilles.", phrase: { stems: ["poil"], keys: ["heriss","dent","grince"] } },
    { id: "d28", title: "Les Élucubrations d'Antoine", artist: "Antoine", ask: "artist", options: ["Jacques Dutronc","Antoine","Hugues Aufray","Nino Ferrer","Michel Polnareff","Richard Anthony"], correct: 1, cue: "Premier couplet", link: "Sa mère veut l'envoyer chez le coiffeur.", phrase: { keys: ["mere","coup","antoine"] } },
    { id: "d29", title: "Cheveux longs et idées courtes", artist: "Johnny Hallyday", ask: "artist", options: ["Eddy Mitchell","Dick Rivers","Antoine","Johnny Hallyday","Jacques Dutronc","Claude François"], correct: 3, cue: "Refrain", link: "Le mot est dans le titre." },
    { id: "d30", title: "Y'a qu'un ch'veu", artist: "Michel Polnareff", ask: "artist", options: ["Christophe","Jacques Dutronc","Antoine","Nino Ferrer","Johnny Hallyday","Michel Polnareff"], correct: 5, cue: "Refrain", link: "Un seul cheveu, mais tout un refrain : le mot est dans le titre." },
  ]
};

// ============================================================
// SECOND BLIND TEST : des artistes connus pour leur pilosité — chevelus, moustachus, barbus (mélangés).
// Même fonctionnement que le premier, sans bonus « phrase ». `themeId` reste distinct de celui du premier.
// ============================================================
const blindTest2 = {
  name: 'Blind test n° 2',
  pointsPerSong: 1,
  fastest: [2, 1],
  awards: [15, 10, 5],
  themeId: 'theme2',
  theme: { announce: 'Chevelus, moustachus, barbus : des artistes connus pour leur pilosité.' },
  songs: [
    { id: "e02", title: "I Want to Break Free", artist: "Queen", ask: "artist", options: ["Queen","The Police","Elton John","Genesis","Supertramp","Dire Straits"], correct: 0, cue: "Le refrain", link: "Moustachu : Freddie Mercury, moustache des années 80." },
    { id: "e01", title: "The Final Countdown", artist: "Europe", ask: "artist", options: ["Europe","Bon Jovi","Scorpions","Van Halen","Toto","Survivor"], correct: 0, cue: "L'intro au synthé suffit", link: "Chevelus : les crinières permanentées du hard rock suédois." },
    { id: "e07", title: "Livin' on a Prayer", artist: "Bon Jovi", ask: "title", options: ["It's My Life","You Give Love a Bad Name","Wanted Dead or Alive","Bed of Roses","Livin' on a Prayer","Always"], correct: 4, cue: "Le refrain", link: "Chevelus : Jon Bon Jovi et sa crinière des années 80." },
    { id: "e06", title: "Le Métèque", artist: "Georges Moustaki", ask: "title", options: ["Ma liberté","Ma solitude","Milord","Le Métèque","Il est trop tard","Avec le temps"], correct: 3, points: 2, cue: "Première strophe", link: "Barbu : Georges Moustaki et sa barbe blanche." },
    { id: "e11", title: "Y.M.C.A.", artist: "Village People", ask: "title", options: ["In the Navy","Macho Man","San Francisco","Go West","Can't Stop the Music","Y.M.C.A."], correct: 5, cue: "Le refrain", link: "Moustachus : le motard et le cow-boy." },
    { id: "e05", title: "Les Copains d'abord", artist: "Georges Brassens", ask: "artist", options: ["Georges Brassens","Jean Ferrat","Jacques Brel","Léo Ferré","Boby Lapointe","Georges Moustaki"], correct: 0, cue: "Dès le début", link: "Moustachu : la moustache la plus célèbre de la chanson française." },
    { id: "e10", title: "Smells Like Teen Spirit", artist: "Nirvana", ask: "title", options: ["Come as You Are","In Bloom","About a Girl","Lithium","Smells Like Teen Spirit","Heart-Shaped Box"], correct: 4, cue: "L'intro suffit", link: "Chevelus : Kurt Cobain et ses mèches blondes." },
    { id: "e03", title: "Gimme All Your Lovin'", artist: "ZZ Top", ask: "artist", options: ["Status Quo","Lynyrd Skynyrd","AC/DC","Dire Straits","ZZ Top","Creedence Clearwater Revival"], correct: 4, cue: "Le refrain", link: "Barbus : les deux plus longues barbes du rock." },
    { id: "e12", title: "Big Bisou", artist: "Carlos", ask: "artist", options: ["Annie Cordy","Patrick Sébastien","Bézu","Carlos","Pierre Perret","Licence IV"], correct: 3, cue: "Le refrain", link: "Barbu : Carlos, barbe et chemise à fleurs." },
    { id: "e16", title: "Stayin' Alive", artist: "Bee Gees", ask: "title", options: ["You Should Be Dancing","Night Fever","How Deep Is Your Love","Tragedy","More Than a Woman","Stayin' Alive"], correct: 5, cue: "L'intro suffit", link: "Chevelus : les brushings interminables des frères Gibb." },
    { id: "e17", title: "Je l'aime à mourir", artist: "Francis Cabrel", ask: "artist", options: ["Alain Souchon","Yves Duteil","Julien Clerc","Michel Delpech","Maxime Le Forestier","Francis Cabrel"], correct: 5, cue: "Le premier couplet", link: "Moustachu : la moustache de Cabrel, époque 1979." },
    { id: "e04", title: "Sweet Child o' Mine", artist: "Guns N' Roses", ask: "artist", options: ["Aerosmith","Bon Jovi","AC/DC","Metallica","Guns N' Roses","Nirvana"], correct: 4, cue: "L'intro à la guitare suffit", link: "Chevelus : Axl Rose sous son bandana, Slash sous son chapeau." },
    { id: "e15", title: "You're the First, the Last, My Everything", artist: "Barry White", ask: "artist", options: ["Marvin Gaye","Isaac Hayes","Lionel Richie","Stevie Wonder","Barry White","Al Green"], correct: 4, cue: "L'intro parlée puis le refrain", link: "Barbu : Barry White." },
    { id: "e08", title: "All Night Long", artist: "Lionel Richie", ask: "artist", options: ["Stevie Wonder","Michael Jackson","George Benson","Lionel Richie","Billy Ocean","Phil Collins"], correct: 3, cue: "Le refrain", link: "Moustachu : Lionel Richie, moustache des années 80." },
    { id: "e19", title: "Ce n'est rien", artist: "Julien Clerc", ask: "artist", options: ["Maxime Le Forestier","Michel Fugain","Julien Clerc","Gérard Lenorman","Alain Souchon","Michel Delpech"], correct: 2, cue: "Le refrain", link: "Chevelu : les boucles de celui qui chantait dans « Hair »." },
    { id: "e14", title: "La Montagne", artist: "Jean Ferrat", ask: "artist", options: ["Jacques Brel","Charles Aznavour","Georges Brassens","Serge Reggiani","Yves Montand","Jean Ferrat"], correct: 5, cue: "Le refrain", link: "Moustachu : Jean Ferrat." },
    { id: "e13", title: "Could You Be Loved", artist: "Bob Marley", ask: "title", options: ["Is This Love","Jamming","Buffalo Soldier","No Woman, No Cry","Could You Be Loved","Three Little Birds"], correct: 4, cue: "Le refrain", link: "Chevelu : les dreadlocks les plus célèbres du monde." },
    { id: "e20", title: "I Got You Babe", artist: "Sonny and Cher", ask: "artist", options: ["Simon and Garfunkel","Ike and Tina Turner","The Carpenters","The Mamas and the Papas","Sonny and Cher","Peter, Paul and Mary"], correct: 4, points: 2, cue: "Le refrain", link: "Moustachu : Sonny Bono, la moustache du duo." },
    { id: "e09", title: "Quand je t'aime", artist: "Demis Roussos", ask: "artist", options: ["Julio Iglesias","Mike Brant","Dave","Demis Roussos","Joe Dassin","Frédéric François"], correct: 3, cue: "Le refrain", link: "Barbu : Demis Roussos, barbe et caftan." },
    { id: "e21", title: "Are You Gonna Go My Way", artist: "Lenny Kravitz", ask: "artist", options: ["Prince","Red Hot Chili Peppers","Lenny Kravitz","Jimi Hendrix","Ben Harper","Terence Trent D'Arby"], correct: 2, cue: "L'intro à la guitare", link: "Chevelu : les dreadlocks de Lenny Kravitz, époque 1993." },
    { id: "e18", title: "Rise Like a Phoenix", artist: "Conchita Wurst", ask: "artist", options: ["Céline Dion","Loreen","Netta","Lady Gaga","Adele","Conchita Wurst"], correct: 5, points: 2, cue: "Le refrain", link: "Barbue : gagnante de l'Eurovision 2014, connue avant tout pour sa barbe." },
    { id: "e22", title: "Qui c'est celui-là ?", artist: "Pierre Vassiliu", ask: "title", options: ["Mirza","Tata Yoyo","Le Sud","Les Cornichons","Qui c'est celui-là ?","Le lion est mort ce soir"], correct: 4, points: 2, cue: "Le refrain", link: "Moustachu : Pierre Vassiliu." },
  ]
};

// ============================================
// ÇA PIQUE : les 8 sauces piquantes du coffret, de la plus douce à la plus forte (réservé aux personnes sur place).
// Une fois la soirée démarrée par l'admin, l'appli lance une alerte toute seule, à intervalles irréguliers
// (`interval`, en minutes après la manche précédente). Pas de tirage au sort : chaque alerte ouvre une manche
// de `window` minutes où tout le monde peut jouer. Chacun tente sa sauce suivante et déclare son résultat ;
// chaque sauce réussie rapporte ses `points` au classement général. Rythme réglable depuis la télécommande.
// L'ordre de la liste est l'ordre de dégustation (celui du coffret). `heat` : ce qu'il y a dedans et la force (Scoville).
// Le code garde le mot « peppers » pour la liste.
// ============================================

const pique = {
  name: 'Ça pique',
  interval: { min: 10, max: 20 },
  window: 10,
  peppers: [
    { name: 'Naga', heat: 'Curry vert · 30 000 SHU', points: 2 },
    { name: 'Poulpe Fiction', heat: 'Encre de seiche · 40 000 SHU', points: 3 },
    { name: 'Kurama', heat: 'Clémentine, habanero, vanille · 60 000 SHU', points: 4 },
    { name: 'Santa Muerte', heat: 'Raisin, jalapeño · 90 000 SHU', points: 5 },
    { name: 'Saimiri', heat: 'Mangue, gingembre, passion · 150 000 SHU', points: 6 },
    { name: 'Bagheera', heat: 'Myrtille, whisky · 300 000 SHU', points: 8 },
    { name: 'Shiva', heat: 'Le piment, sans artifice · 500 000 SHU', points: 10 },
    { name: 'Kong', heat: 'Ail confit, oignon caramélisé, trois piments · + 1 000 000 SHU', points: 12 }
  ]
};

// Tortilla challenge : duels tirés au sort entre deux personnes sur place (même mécanique que Ça pique).
// De l'eau plein la bouche, un chifoumi, une claque de tortilla : celui qui rit a perdu.
// `interval` : délai (en minutes) entre un duel validé et le tirage suivant ; réglable depuis la télécommande.
const tortilla = { name: 'Tortilla challenge', points: 7, interval: { min: 15, max: 30 } };

// Mini-jeux en duel (Puissance 4, Géo express) : points par victoire, plafonnés par jeu
const mini = { points: 2, cap: 10 };

module.exports = {
  year: 2027,                          // Titre décerné : Miss France 2027
  electionDate: '2026-12-12',          // Date de la soirée
  // Coups de cœur sur photo : premier pronostic, avant l'émission (21 h 15). Clôture 30 minutes avant, heure de Paris.
  // Points par coup de cœur qualifié au premier tour, puis au Top 5 ; bonus si Miss France est parmi eux (30 pts au plus).
  photoProno: { picks: 5, closesAt: '2026-12-12T20:45:00+01:00', points: { semi: 2, top5: 3, miss: 5 } },
  // Les pronostics (coups de cœur, Top 12, Top 5, podium) s'ouvrent à tous à cette heure, même si l'organisateur
  // n'a pas encore ouvert les jeux. Sans cette ligne, ils s'ouvrent avec le reste.
  pronosOpenAt: '2026-12-11T00:01:00+01:00',
  semiFinalists: 12,                   // Qualifiées au premier tour (12 en 2026, 15 certaines années) : à fixer AVANT l'ouverture des pronostics
  venue: 'Futuroscope Arena (Vienne)',
  // Lieu de la soirée : chaque joueur indique s'il regarde l'élection sur place (« home ») ou ailleurs (« away »).
  // Les jeux en direct (blind test) sont réservés aux présents ; pronostics, Culture G et tenues sont ouverts à tous.
  // Pas d'équipes : chacun joue pour soi. (Ajouter `teams: [{ key, name, short, motto }, …]` ici les réactiverait.)
  party: {
    place: 'Jarrie',
    // Communautés : chaque joueur indique à laquelle il appartient. Chacune a ses propres classements,
    // uniquement sur les épreuves qui lui sont ouvertes (`games`). Un 4e classement « Général » mélange tout le monde.
    // `location` : 'home' = sur place (jeux en direct), 'away' = à distance.
    communities: [
      { key: 'jarrie', name: 'Jarrie', location: 'home', blurb: 'Sur place, avec le comité : toutes les épreuves',
        games: ['pronostics', 'culture', 'costume', 'blind', 'karaoke', 'pique', 'tortilla', 'mini'] },
      { key: 'pivois', name: 'Pivois', location: 'away', blurb: 'À distance : pronostics, Culture G, costume et blind test de leur côté',
        games: ['pronostics', 'culture', 'costume', 'blind'] },
      { key: 'bouillac_leroyer', name: 'Bouillac / Leroyer', location: 'away', blurb: 'À distance : pronostics et Culture G',
        games: ['pronostics', 'culture'] }
    ]
  },
  // Thème de la soirée : affiché sur la page de couverture, la Une, le règlement et le concours de looks
  theme: {
    name: 'Chic & Poils',
    tagline: 'Tenue de soirée exigée, pilosité remarquée',
    intro: "Cette année, on s'habille comme pour monter les marches… avec un détail de barbe, de moustache ou de coiffure que personne n'oubliera.",
    rules: [
      { title: 'Le chic', text: 'Tenue de soirée pour tout le monde : robe longue, smoking, costume, nœud papillon. On sort le grand jeu.' },
      { title: 'Le poil', text: 'Un signe distinctif obligatoire côté barbe, moustache ou cheveux : moustache gominée, barbe pailletée, chignon vertigineux, banane, couleur improbable…' },
      { title: 'Vrai ou faux', text: 'Postiches, perruques et fausses moustaches sont les bienvenus : seul le résultat compte.' },
      { title: 'Le concours', text: "Chacun poste son look dans l'appli et vote pour son préféré. Les trois looks les plus votés gagnent 30, 20 et 10 points." }
    ],
    programme: [
      'Les pronostics, du premier tour au podium',
      'Le quiz Miss France et le vrai test de culture générale des candidates',
      'Le concours du meilleur look',
      "Le classement en direct pendant l'émission"
    ]
  },
  cultureGLabel: 'Le vrai test passé par les candidates Miss France 2027',
  candidates,
  quizQuestions,
  cultureGQuestions,
  // Une communauté à distance joue les mêmes blind tests de son côté (id = clé de la communauté) : son hôte (pseudo)
  // a la télécommande, ses membres jouent ensemble. Réponses, chrono et podium sont à part de la salle principale.
  blindRooms: [{ id: 'pivois', name: 'Pivois', host: 'Lucie' }],
  blindTests: [blindTest, blindTest2],  // joués l'un après l'autre, chacun avec son podium
  pique,
  tortilla,
  mini
};
