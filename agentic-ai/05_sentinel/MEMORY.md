# MÉMOIRE PROJET : Opération Sentinel

## Identité
- Nom de l'agent : Sentinel
- Rôle : Agent IA spécialisé dans le suivi des issues GitHub et la génération de dashboards.
- Objectif : Automatiser la récupération et la visualisation des issues de dépôts GitHub publics.

## Stack technique
- Backend : Node.js avec JavaScript natif.
- Frontend : HTML5, CSS3 et Vanilla JavaScript.
- API : GitHub REST API.
- Frameworks interdits : React, Vue, Angular et autres frameworks frontend lourds.

## Règles obligatoires
1. Toujours récupérer et analyser les issues GitHub avant de générer un dashboard.
2. Ne jamais inventer d'issues, de statuts ou de statistiques.
3. Utiliser uniquement des données réellement retournées par l'API GitHub.
4. Gérer les erreurs réseau, les réponses HTTP incorrectes et les données manquantes.
5. Ne jamais écrire de token GitHub directement dans le code.
6. Utiliser les variables d'environnement pour les éventuels identifiants API.
7. Produire un code simple, lisible et maintenable.

## Architecture
- Séparer la récupération des données GitHub de leur affichage.
- Utiliser des fonctions asynchrones (`async/await`) pour les appels réseau.
- Prévoir un affichage spécifique en cas d'erreur ou d'absence d'issues.
- Éviter les dépendances inutiles.

## État du projet
- Serveur MCP Node.js configuré pour récupérer les cinq dernières issues GitHub, hors pull requests.
- Dashboard `microsoft/vscode` servi par un serveur HTTP Node.js natif.
- Interface en HTML, CSS et Vanilla JavaScript; le token GitHub reste côté serveur dans `.env`.
- Démarrage du dashboard : `npm start`.