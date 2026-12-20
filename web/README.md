# Babana Land • Mvog-Mbi

Ouvrir Babana-Land.html dans Edge ou Chrome pour jouer hors ligne, sans installation. Le fichier autonome est généré par npm run build. La vue du dessus prend le relais si le navigateur ne crée pas de contexte WebGL.

## Jouer

Tu es benskineur à Mvog-Mbi : trouve des clients, emmène-les, gagne des FCFA.

1. Repère un client « ! » (la carte montre où il attend).
2. Arrête-toi près de lui et accepte son prix.
3. Suis la carte jusqu’au panneau ARRÊT. Si tu te perds, demande à un passant (💬 ou E). Ralentis sous 6 km/h et immobilise-toi sur la zone peinte en bord de rue. Le client descend côté trottoir et te paie.

Commandes : sur téléphone, maintenir GAZ et tourner au joystick (FREIN, 📣 pour klaxonner). Au clavier, flèches ou ZQSD / WASD, Espace pour klaxonner, I ou 😤 pour insulter un passant qui traverse sans regarder ou qui court à côté de la moto, Échap pour la pause.

Au premier départ, maintiens GAZ, ↑ ou Z. Aïcha attend environ 24 m devant la moto. Le freinage est assisté. Accepte la course, puis garde l’accélérateur enfoncé pour suivre les chevrons turquoise. La direction accompagne les courbes et te laisse la main dès que tu tournes. Le bouton « Passer » désactive les aides de cette première course. Une fois terminée ou passée, elle ne revient plus sur ce profil (`career.tutorial`).

Ensuite, chaque système est présenté par une bulle d’une ligne la première fois qu’il se présente : essence basse, panne sèche, grande carte, négociation, deuxième passager, passants à qui parler (career.seen). Les tests automatisés (navigator.webdriver) démarrent sans tutoriel ; localStorage « bl-tuto » = « 1 » le force, « 0 » le coupe. node tuto.cjs, node tuto.cjs phone et node tuto.cjs phone flat jouent la première course et enregistrent des captures (dossier $SHOTS).

### La moto

La 125 classique a un réservoir bleu à filets vert, rouge et jaune, un phare rond, des roues à rayons et une longue selle plate. La selle s’allonge pour accueillir jusqu’à trois passagers. Le guidon et la fourche suivent la direction. Les réglages de conduite restent les mêmes. La géométrie est construite dans `classic-bike.js`, y compris la version simplifiée des motos en circulation.

### Détails de guidage

La mini-carte suit la moto. La carte agrandie garde le nord en haut. Les boutons − et + règlent le zoom et « Satellite » affiche l’image Sentinel-2 de décembre 2024 sous le tracé des rues.

Sur la carte, le trait turquoise mène à l’arrêt (la flèche et les chevrons au sol ne servent qu’à la première course guidée), environ un mètre à l’intérieur du bord. Le nom reste au-dessus du lieu. La dépose est validée à moins de 7 m et sous 1,6 m/s. Le remplissage à la pompe conserve son rayon de 18 m autour de la station.

Agrandis la carte avec M ou touche la mini-carte. Les pointillés violets montrent un autre trajet. Si un détour évite des sacs et consomme moins, le guidage propose le « Trajet économe ». Tu peux aussi choisir « Grands axes ». Le trajet est recalculé après quatre mètres ou un changement de destination. « Cap direct » signifie que seule la direction est connue. Les sens uniques suivent les données OpenStreetMap.
En pause, le bouton Son (ou V à tout moment) suspend tout le son. Le bouton 🎥 permet de survoler la scène 3D ; « 🏍 Vue moto » ramène derrière la moto. La sauvegarde dépend du navigateur et de l’adresse du jeu. La version hébergée propose aussi l’ancien parcours via classic.html.
Sans Edge, les tests navigateur tournent avec le Chromium de Playwright : npx playwright-core install chromium-headless-shell, puis BL_CHROMIUM=1 NODE_OPTIONS="--require ./tests/pw-local.cjs" node verify.cjs file.

## Carrière

Cinq grades : Débutant, Benskineur, Habitué du carrefour, Chef de secteur, Légende de Mvog-Mbi. L’objectif en cours s’affiche au-dessus de la consigne de route. Le grade et les statistiques survivent à la fin de partie et à Recommencer. Les règles sont dans progress.js, le format de sauvegarde dans save.js. Les parties de l’ancien format sont converties au chargement, avec une copie de secours dans le navigateur.

Les barrages de police sont visibles sur la route et la carte, et annoncés à 90 m. En règle : 2 passagers et 40 km/h au maximum. Sinon, payer 500 FCFA, négocier, ou refuser et perdre 20 minutes. Les équipes tournent toutes les deux heures de jeu.

Mama Rose apparaît au troisième grade et se souvient de la dernière course.

npm run unit teste les règles sans navigateur. node career.cjs, node career.cjs phone et node police.cjs testent le jeu.

## Aide des passants

Arrêter la moto à moins de 10 m d’un passant, sans mur entre lui et la moto. Utiliser 💬 ou E. Le passant peut indiquer le chemin vers le client ou la destination en cours, le marché et la station accessible la plus proche par la route. Voir le chemin affiche le trajet. Fin du détour restaure le guidage de la course. Échap clôt la conversation.

## Données et modèles

Le tracé des rues et les empreintes des bâtiments proviennent de l’extrait OpenStreetMap du projet (© contributeurs OpenStreetMap, ODbL, https://www.openstreetmap.org/copyright). L’altitude est interpolée sur une grille SRTM de 65 × 65 points via OpenTopoData. Les façades, la végétation et les collines au-delà du périmètre sont stylisées. Voir credits.txt et mvog-data.js.

Les hauteurs de bâtiments sans étage renseigné utilisent les estimations Open Buildings disponibles. Les boutiques de `shopfronts.js` sont fictives et ne décrivent pas les commerces aux adresses réelles.

Les accessoires du marché sont regroupés dans `models/marche.glb`. Le jeu les charge en ligne et les intègre à l’édition autonome. Pour les régénérer depuis ce dossier avec Blender 5.3, lancer `blender -b --factory-startup -P tools/market.py`, puis `npm run build`. Les gestes et le regard sont dans `pose.js`. Les six portraits de `sprites/portraits.png` servent de texture aux visages sculptés dans `faces.js`. La position des yeux, l’inclinaison du visage et les dimensions de l’image déterminent les coordonnées de texture. Si la planche change, adapter `anchors` dans ce même fichier. La préparation des squelettes reste dans `chibi.js`.

La planche a été générée avec l’outil intégré imagegen à partir de la référence fournie. Sa consigne est conservée dans `tools/portraits-prompt.txt`.

Pour contrôler les modèles avec les portraits existants, lancer `node tools/render-sheet.cjs` dans `web/`. Edge rend les six personnages de `tools/sheet.mjs` dans `personnages-3d.jpg`. Pour une vue de profil, utiliser `node tools/render-sheet.cjs 1.3 profil.jpg`. Le deuxième paramètre évite d’écraser la vue de face.

## Développement

Depuis web, avec Node.js et Python 3, exécuter npm ci puis npm start. Ouvrir http://127.0.0.1:8137/. Sous Windows utiliser npm.cmd si PowerShell bloque npm.ps1.
Avec le serveur actif, npm test lance les contrôles Edge pour le serveur, le fichier autonome et le mode sans WebGL. node help.cjs 3d teste la conversation et le retour au guidage. node streets.cjs vérifie les déplacements et le guidage. node test.cjs teste l’ancien parcours.
Pour héberger le jeu, déployer le contenu de dist sur un serveur statique HTTPS en conservant les sous-dossiers. Le mode hors ligne devient disponible après mise en cache complète.

### Fréquentation et mise en ligne

Les chiffres se lisent dans l’onglet Analytics du projet Vercel `banana-land` (à activer une fois). Rien ne s’affiche dans le jeu. `visites.js` envoie les étapes `/jouer`, `/premiere-course`, `/10-minutes` et `/retour` (revenu un autre jour), sans cookie. Les tests, le fichier autonome et le serveur local n’envoient rien.

Pour mettre en ligne : `npm run build`, puis déployer `dist` dans le projet Vercel `banana-land`.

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

La pente est mesurée sur huit mètres dans l’axe de la moto. À l’arrêt, moteur allumé, la moto tient seule en pente jusqu’au prochain coup de gaz. Pour reculer à l’arrêt, appuie sur ↓, S ou FREIN, ou tire le joystick vers le bas : le recul est immédiat. En roulant, la même commande freine d’abord, puis recule si tu la gardes appuyée. R ou le bouton Reculer, affiché après un choc, font la même chose.

À sec, ferme le menu ou choisis Pousser. Sur une descente d’au moins 3 %, touche **Monter en selle** ou appuie sur **B**. La moto roule moteur coupé. Tu peux tourner et freiner. Pour recommencer à pousser, ralentis sous 2 km/h et touche **Descendre** ou appuie de nouveau sur **B**. Sur le plat, le pilote descend tout seul à l’arrêt. À pied, tu peux tourner sur place pour orienter la moto vers la descente.

Les passagers restent à bord en roue libre. À pied dans une montée d’au moins 3 %, chaque passager descend après négociation. Le montant proposé tient compte du trajet effectué, du confort et des avances. Le tarif peut être accepté, renégocié ou abandonné.

Quand le solde et le carburant sont simultanément épuisés, la partie se termine. Une livraison ou un aller-retour déjà payé est honoré avant cette vérification. Recommencer réinitialise la partie courante en conservant le grade et le réglage audio. Sur téléphone, le bouton apparaît en pause.

Sur la latérite, la moto accélère et freine plus lentement, la direction réagit moins vite et la consommation augmente. Les vibrations, le grondement et la poussière dépendent de la vitesse. Les lieux sont sélectionnables dans la carte agrandie. Les neuf stations de l’extrait ont des modèles 3D. Leur implantation est ajustée à une surface libre proche du point cartographique. Le détail des enseignes et des bâtiments est une interprétation artistique.

Les visuels des stations et des lignes électriques ont été développés avec Claude Code. Les tests node places.cjs et node immersive.cjs vérifient les emplacements, les pistes, la poussée, la négociation et le redémarrage.

### Choisir une course

Appuie sur C ou touche 👥. Le jeu propose jusqu’à trois clients et indique le prix probable, l’essence et le gain après carburant. Le devis inclut le trajet jusqu’au client choisi. Lors de la négociation, le chiffre affiché concerne ce qu’il reste à rouler. Le tarif du carburant est arrondi aux 5 F supérieurs. Le jeu couvre jusqu’à 3 % du réservoir au-delà du devis kilométrique. Une même consommation est déduite une seule fois du réservoir et compte pour chaque client présent.

### Barrages d’ordures

Après le tutoriel, repère les poubelles sur fond orange sur la carte. Douze barrages de sacs et cartons traversent la rue, dont trois entre 120 et 350 m du départ. Une alerte apparaît à l’approche. Franchir les sacs moteur allumé ralentit la moto, secoue les clients et coûte **4 % du réservoir** par passage, même si tu as encore de la marge sur le devis. Une fois sorti, repasser dans les sacs coûte à nouveau 4 %. À pied ou en roue libre, le passage est gratuit. Comparer et la négociation indiquent le nombre de barrages et leur coût quand le trajet en traverse.

Évite les sacs qui secouent les passagers et les bacs solides. Les alertes signalent les nids-de-poule, les écoles de 7 h à 17 h et les coins sombres de 20 h à 5 h. Dans ces derniers, repars avant la fin du compte à rebours.

### Contrôles de conduite

`tests/town.test.mjs` charge le graphe et les personnages dans Node, sans navigateur. Il contrôle notamment les 95 destinations desservies sur 121, le tutoriel, les appuis du pilote et la perte d’essence. Pour les vérifications visuelles, `window.__bl` expose `DEST` et ses arrêts `stop`, `beacon`, `BLOCKS`, `bodyG` et `rider`.

Les formules de conduite et de suspension se trouvent dans `physics.js`, la consommation commune dans `budget.js`. Lancer `npm run unit` puis `npm run build`. Avec le serveur sur 8137, exécuter séparément `node coast.cjs`, `node coast.cjs phone 3d`, `node street-life.cjs` et `node street-life.cjs phone`. Le dernier scénario compare aussi les destinations accessibles en reconstruisant le graphe sans les bacs.
