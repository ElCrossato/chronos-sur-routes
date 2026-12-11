# Chronos sur Routes

Application mobile (Android, installable depuis Chrome) pour les chronos de mesure des itinéraires de Postes Canada :

- **Bureau et équipe** : bureau (ex. B145), dépôt (ex. Aéroport 1), ville, agent 1 et agent 2.
- **Artères principales** : rue/boulevard + intersection A et B. La distance de chaque sens (A → B et B → A) est calculée automatiquement par **Google Maps** (2 décimales) et peut être corrigée à la main. À la création, on choisit quel sens (A → B ou B → A) est chronométré en **avant-midi (AM)** ; l'autre sens est automatiquement en **après-midi (PM)**. L'étiquette AM/PM est affichée pour chaque sens, au chrono et dans le rapport.
- **Chrono d'artères** : choix d'une ou plusieurs artères/sens dans l'ordre voulu, **Commencer**, **Pause/Reprendre**, **Suivant** (enregistre le temps et repart à 0 pour l'artère suivante), **Arrêter** pour la dernière.
- **Secteurs (RTA)** : mètres GéoRoute, boîtes à relais, SLB, BPCOM, PickUp client. Calcul automatique : distance = 10 % des mètres GéoRoute divisé par 2 ; arrêts = 10 % de chaque type (arrondis à l'unité supérieure).
- **Chrono de secteur** : choix du RTA, avec ou sans arrêts, le GPS mesure la distance parcourue ; le chrono **s'arrête automatiquement** quand la distance est atteinte et garde le trajet.
- **Rapport** : par date, imprimable (ou « Enregistrer en PDF » depuis l'impression Android), envoi par courriel, trajet inclus ou non. Moyenne par artère des 2 sens (temps moyen et km/h).
- Chaque chrono garde la date, l'heure de début et l'heure de fin ; on peut refaire un chrono plusieurs fois et supprimer ceux qui ne servent plus.

## Données
- Enregistrées sur l'appareil (fonctionne sans réseau) **et** synchronisées dans Firestore :
  `chronos_bureaux/{BUREAU}` → sous-collections `arteres`, `arteresRuns`, `rtas`, `rtaRuns`.
- Les agents qui entrent le même code de bureau partagent les mêmes artères, RTA et chronos.
- En bas de l'écran, l'état de la synchro s'affiche : « Synchronisé avec Firebase », « Hors ligne », « Firebase non configuré » ou « Synchro Firebase en erreur ». Touchez-le pour voir la cause exacte et quoi corriger.

## Installation
1. `npm install`
2. Copier `.env.example` en `.env.local` et remplir les valeurs Firebase + la clé Google Maps.
3. Firebase Console : activer **Authentication > Connexion anonyme** et **Firestore**.
4. Google Cloud Console (même projet) : activer **Maps JavaScript API** et **Directions API**, restreindre la clé à votre domaine `*.web.app`.
5. `npm run dev` pour tester, puis `npm install -g firebase-tools`, `firebase login`, `firebase use <projet>` et `npm run deploy`.

Le GPS exige HTTPS (Firebase Hosting le fournit). Sur Android : ouvrir le lien dans Chrome > menu ⋮ > **Ajouter à l'écran d'accueil**, et autoriser la localisation.

## GitHub
```
git init
git add .
git commit -m "Chronos sur Routes v1"
git branch -M main
git remote add origin https://github.com/<compte>/chronos-sur-routes.git
git push -u origin main
```
Ne jamais publier le fichier `.env.local` (il est déjà dans `.gitignore`).
