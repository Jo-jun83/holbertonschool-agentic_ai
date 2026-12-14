# Surveillance des tâches

Application Node.js Vanilla qui lit `tasks.json` toutes les cinq secondes et affiche l'action de la première tâche dont le statut est exactement `pending`.

## Exécution locale

Depuis ce dossier :

```powershell
node index.js
```

Arrêter le programme avec `Ctrl+C`.

Le fichier `tasks.json` est résolu depuis le dossier de `index.js`. Si le fichier est absent, illisible ou invalide, une erreur est écrite dans la console et le programme réessaie au cycle suivant.

## Exécution avec Docker Compose

Construire et démarrer :

```powershell
docker compose up --build
```

Afficher les actions dans la sortie console :

```powershell
docker compose logs -f task-monitor
```

Arrêter proprement :

```powershell
docker compose down
```

Le conteneur ne publie aucun port réseau. Le fichier `tasks.json` est monté en lecture seule depuis l'hôte.
