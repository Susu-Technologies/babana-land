# Banana Land • Mvog-Mbi

Ouvrir Banana-Land.html dans Edge ou Chrome pour jouer hors ligne, sans installation. Le fichier autonome est généré par npm run build. La vue du dessus prend le relais si le navigateur ne crée pas de contexte WebGL.

## Jouer

Tu es benskineur à Mvog-Mbi : trouve des clients, emmène-les, gagne des FCFA.

1. Repère un client « ! » (la flèche en haut de l’écran t’y mène).
2. Arrête-toi près de lui et accepte son prix.
3. Suis la flèche jusqu’à sa destination et arrête-toi : il paie à l’arrivée.

Commandes : sur téléphone, maintenir GAZ et tourner au joystick (FREIN, KLAXON). Au clavier, flèches ou ZQSD / WASD, Espace pour klaxonner, Échap pour la pause.

La page d’accueil charge le quartier pendant qu’on lit : la barre remplit le bouton Jouer, qui devient Continuer quand une partie est sauvegardée (Nouvelle partie garde le grade). La première course est guidée, une consigne à la fois : avancer, tourner, rejoindre le client, s’arrêter, accepter le prix, suivre la flèche, s’arrêter à destination, être payé. « Passer le tutoriel » est toujours possible et le tutoriel ne revient pas (career.tutorial dans la sauvegarde). Pendant cette course, la police, l’essence détaillée, les itinéraires alternatifs, Parler, la vue aérienne et les statistiques sont masqués.

Ensuite, chaque système est présenté par une bulle d’une ligne la première fois qu’il se présente : essence basse, panne sèche, grande carte, négociation, deuxième passager, passants à qui parler (career.seen). Les tests automatisés (navigator.webdriver) démarrent sans tutoriel ; localStorage « bl-tuto » = « 1 » le force, « 0 » le coupe. node tuto.cjs, node tuto.cjs phone et node tuto.cjs phone flat jouent la première course et enregistrent des captures (dossier $SHOTS).

### Détails de guidage

Le trait turquoise de la mini-carte montre le trajet sélectionné. Les pointillés violets indiquent une alternative quand sa longueur diffère. Agrandir la carte (M ou toucher la mini-carte) pour comparer « Raccourci » et « Grands axes ». Le trajet est recalculé après quatre mètres de déplacement ou un changement de destination ; « cap direct » signifie que seule la direction est connue. Un point de dépose peut se situer dans la rue voisine. Les sens uniques suivent les attributs de l’extrait ; temps et itinéraires sont propres au jeu.
Le bouton Son ou V suspend tout le son. Vue aérienne permet de survoler la scène 3D. La sauvegarde dépend du navigateur et de l’adresse du jeu. La version hébergée propose aussi l’ancien parcours via classic.html.
Sans Edge, les tests navigateur tournent avec le Chromium de Playwright : npx playwright-core install chromium-headless-shell, puis BL_CHROMIUM=1 NODE_OPTIONS="--require ./tests/pw-local.cjs" node verify.cjs file.

## Carrière

Cinq grades : Débutant, Benskineur, Habitué du carrefour, Chef de secteur, Légende de Mvog-Mbi. L’objectif en cours s’affiche au-dessus de la consigne de route. Le grade et les statistiques survivent à la fin de partie et à Recommencer. Les règles sont dans progress.js, le format de sauvegarde dans save.js. Les parties de l’ancien format sont converties au chargement, avec une copie de secours dans le navigateur.

Les barrages de police sont visibles sur la route et la carte, et annoncés à 90 m. En règle : 2 passagers et 40 km/h au maximum. Sinon, payer 500 FCFA, négocier, ou refuser et perdre 20 minutes. Les équipes tournent toutes les deux heures de jeu.

Mama Rose apparaît au troisième grade et se souvient de la dernière course.

npm run unit teste les règles sans navigateur. node career.cjs, node career.cjs phone et node police.cjs testent le jeu.

## Aide des passants

Arrêter la moto à moins de 10 m d’un passant, sans mur entre lui et la moto. Utiliser Parler ou E. Le passant peut indiquer le chemin vers le client ou la destination en cours, le marché et la station accessible la plus proche par la route. Voir le chemin affiche le trajet. Fin du détour restaure le guidage de la course. Échap clôt la conversation.

## Données et modèles

Le tracé des rues et les empreintes des bâtiments proviennent de l’extrait OpenStreetMap du projet (© contributeurs OpenStreetMap, ODbL, https://www.openstreetmap.org/copyright). L’altitude est interpolée sur une grille SRTM de 65 × 65 points via OpenTopoData. Les façades, la végétation et les collines au-delà du périmètre sont stylisées. Voir credits.txt et mvog-data.js.

## Développement

Depuis web, avec Node.js et Python 3, exécuter npm ci puis npm start. Ouvrir http://127.0.0.1:8137/. Sous Windows utiliser npm.cmd si PowerShell bloque npm.ps1.
Avec le serveur actif, npm test lance les contrôles Edge pour le serveur, le fichier autonome et le mode sans WebGL. node help.cjs 3d teste la conversation et le retour au guidage. node streets.cjs vérifie les déplacements et le guidage. node test.cjs teste l’ancien parcours.
Pour héberger le jeu, déployer le contenu de dist sur un serveur statique HTTPS en conservant les sous-dossiers. Le mode hors ligne devient disponible après mise en cache complète.

### Retrouver sa destination

Pendant une course, choisir « Je suis perdu. Ma destination ? » ou « Un raccourci ? ». Avec plusieurs passagers, choisir qui déposer en premier. Le passant indique la direction de départ et jusqu’à deux virages avec les distances et les repères disponibles. Suivre sans carte affiche la prochaine consigne en roulant. Si le réseau est coupé, le passant indique la rue accessible la plus proche lorsqu’il en trouve une.

Les commandes node destination.cjs et node destination.cjs 3d testent ces interactions hors ligne avec un puis deux passagers.

### Essence et horloge

Départ à 6 h. Une seconde de jeu active représente une minute. La pause, la grande carte et les dialogues suspendent l’horloge. La sauvegarde conserve le jour et l’heure. La lumière change avec l’heure et le phare s’allume la nuit quand le moteur tourne.

### Essence et dépannage

À l’arrêt, toucher Essence ou appuyer sur F. Les boutons sont numérotés. Appuyer sur le chiffre correspondant à chaque étape ou toucher l’option. À sec, le menu s’ouvre automatiquement. Les coûts sont des paramètres de simulation.

- À moins de 18 m d’une station, choisir Acheter à la pompe puis une quantité. Le jeu propose 10 %, 20 %, 40 % ou le maximum disponible selon le solde et le réservoir. Le prix est de 15 FCFA par point de pourcentage.
- Ailleurs, choisir Faire livrer ou Prendre un benskin. Une livraison ajoute des frais et dépend du stock. Pour un aller-retour, on peut négocier avant de choisir le carburant. Le total affiché comprend le transport. La carte animée représente le déplacement aller-retour pendant que la moto du joueur reste sur place. Le débit est unique, même en cas de rechargement.
- Pour pousser gratuitement, choisir Pousser ou fermer le dialogue puis maintenir Z, W, la flèche haut ou POUSSER. À sec, la moto avance à allure de marche. Le guidage cherche une station reliée au réseau. En cas de coupure du réseau, rejoindre une rue.
- En panne sèche avec un solde positif mais insuffisant, choisir Entraide. Un passager peut avancer 150 FCFA sur le prix de sa course. Le collègue propose aussi 10 % de carburant à crédit, remboursables sur les prochaines recettes. Le passager peut refuser selon son impatience et la réputation du joueur.
- Les frais dépendent de la distance et de l’heure. Les files d’attente, la circulation aux heures de pointe et les pénuries de livraison allongent le délai ou réduisent la quantité disponible. Une intervention prend du temps en jeu et diminue le confort des passagers.

Les tests node day.cjs flat et node day.cjs vérifient la panne, la marche, l’achat à la pompe, le crédit, la pause et le changement de jour. Les tests node fuel.cjs et node fuel.cjs 3d vérifient la négociation, l’aller-retour, la reprise sans double paiement, la livraison et le remboursement des avances.


### Relief, fin de partie et repères

La pente affichée est mesurée sur huit mètres dans la direction du véhicule à partir des altitudes interpolées. Le seuil de 3 % est un choix de gameplay. À sec, sur le plat, le conducteur tient le guidon et la poignée de selle pour pousser. En montée, chaque passager descend après négociation. Le montant proposé tient compte du trajet effectué, du confort et des avances. Le tarif peut être accepté, renégocié ou abandonné.

Quand le solde et le carburant sont simultanément épuisés, la partie se termine. Une livraison ou un aller-retour déjà payé est honoré avant cette vérification. Recommencer réinitialise la partie courante en conservant le grade et le réglage audio. Sur téléphone, le bouton apparaît en pause.

Sur la latérite, la moto accélère et freine plus lentement, la direction réagit moins vite et la consommation augmente. Les vibrations, le grondement et la poussière dépendent de la vitesse. Les lieux sont sélectionnables dans la carte agrandie. Les neuf stations de l’extrait ont des modèles 3D. Leur implantation est ajustée à une surface libre proche du point cartographique. Le détail des enseignes et des bâtiments est une interprétation artistique.

Les visuels des stations et des lignes électriques ont été développés avec Claude Code. Les tests node places.cjs et node immersive.cjs vérifient les emplacements, les pistes, la poussée, la négociation et le redémarrage.
