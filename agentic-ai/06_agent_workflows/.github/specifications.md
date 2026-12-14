# Spécifications fonctionnelles — Surveillance des tâches

## 1. Objectif du projet

Définir le comportement d’un programme qui surveille `tasks.json` en continu et affiche dans la console l’action associée à la première tâche dont le statut est `pending`. Le programme doit pouvoir fonctionner dans un conteneur Docker.

## 2. Périmètre du projet

### Inclus

- Lire le contenu de `tasks.json` de manière répétée, avec un intervalle de cinq secondes entre deux lectures.
- Parcourir les tâches dans leur ordre d’apparition dans le fichier.
- Afficher l’action de la première tâche ayant le statut `pending`.
- Exécuter le programme dans un environnement Docker.

### Exclus

- Modifier le statut ou le contenu des tâches.
- Exécuter l’action affichée.
- Afficher plusieurs actions au cours d’une même lecture.
- Définir un mécanisme de journalisation autre que l’affichage dans la console.

## 3. Exigences fonctionnelles

- **EF-01 — Lecture périodique :** le programme doit relire `tasks.json` en continu, une fois toutes les cinq secondes.
- **EF-02 — Ordre de sélection :** à chaque lecture, le programme doit examiner les tâches dans l’ordre où elles apparaissent dans le tableau JSON.
- **EF-03 — Sélection :** à chaque lecture, le programme doit sélectionner uniquement la première tâche dont `status` vaut exactement `pending`.
- **EF-04 — Affichage :** si une tâche est sélectionnée, le programme doit afficher dans la console la valeur de son champ `action`.
- **EF-05 — Absence de tâche en attente :** si aucune tâche n’a le statut `pending`, le programme ne doit afficher aucune action pour cette lecture.
- **EF-06 — Exécution conteneurisée :** le programme doit pouvoir être démarré et fonctionner dans un conteneur Docker.

## 4. Exigences non fonctionnelles

- **ENF-01 — Cadence :** l’intervalle entre deux lectures consécutives doit être de cinq secondes.
- **ENF-02 — Fonctionnement continu :** le programme doit poursuivre les lectures tant qu’il n’est pas arrêté.
- **ENF-03 — Observabilité :** l’action sélectionnée doit être visible dans la sortie console du conteneur.

## 5. Données d’entrée

- **Fichier :** `tasks.json`.
- **Format attendu :** un tableau JSON de tâches.
- **Champs utilisés :**
  - `action` : valeur à afficher pour la tâche sélectionnée.
  - `status` : statut utilisé pour déterminer si la tâche est sélectionnable.
- **Champ non utilisé pour la sélection :** `id`.
- **Ordre :** l’ordre des éléments dans le tableau détermine la priorité en cas de plusieurs tâches en attente.

Exemple représentatif :

```json
[
  { "id": 1, "action": "sync_database", "status": "pending" },
  { "id": 2, "action": "clear_cache", "status": "pending" },
  { "id": 3, "action": "send_daily_reports", "status": "done" }
]
```

Pour cet exemple, l’action affichée à chaque lecture est `sync_database`.

## 6. Comportements et résultats attendus

1. Le programme lit `tasks.json`.
2. Il recherche la première tâche dont le statut est `pending`.
3. Si une telle tâche existe, il affiche son action dans la console.
4. Il recommence le cycle après cinq secondes.
5. Si aucune tâche n’est en attente, il n’affiche aucune action et recommence le cycle après cinq secondes.
6. Le programme reste actif dans le conteneur jusqu’à son arrêt.

La tâche sélectionnée n’est pas consommée ni modifiée. Si elle reste en attente, son action est affichée de nouveau à chaque lecture.

## 7. Cas limites

- **Tableau vide :** aucune action n’est affichée pour la lecture.
- **Plusieurs tâches `pending` :** seule l’action de la première tâche est affichée.
- **Aucune tâche `pending` :** aucune action n’est affichée pour la lecture.
- **Tâche sélectionnée sans champ `action` ou avec une action vide :** le comportement n’est pas défini.
- **Fichier absent, JSON invalide ou structure différente du tableau attendu :** le comportement de signalement et de reprise n’est pas défini.
- **Arrêt du conteneur pendant une attente ou une lecture :** le programme doit pouvoir être arrêté avec le conteneur ; la gestion d’un arrêt gracieux n’est pas spécifiée.

## 8. Critères d’acceptation

- **CA-01 :** avec un fichier contenant une tâche `pending`, l’action de cette tâche est visible dans la sortie console.
- **CA-02 :** avec deux tâches `pending`, l’action de la première dans le tableau est affichée, et celle de la seconde ne l’est pas pendant cette lecture.
- **CA-03 :** lorsque la première tâche `pending` ne change pas entre deux cycles, son action apparaît de nouveau au cycle suivant.
- **CA-04 :** avec un tableau vide ou sans tâche `pending`, aucune action n’est affichée pour le cycle concerné.
- **CA-05 :** les lectures successives sont espacées de cinq secondes.
- **CA-06 :** le programme peut fonctionner dans un conteneur Docker et ses actions affichées sont consultables dans la sortie console de ce conteneur.

## 9. Hypothèses et questions ouvertes

### Hypothèses

- La structure de `tasks.json` est un tableau JSON contenant des objets avec les champs `action` et `status`, conformément au fichier d’exemple présent dans le projet.
- « Afficher l’action » signifie afficher la valeur du champ `action`, sans exécuter cette action.
- Le statut recherché est la chaîne exacte `pending`.
- « Toutes les cinq secondes » désigne l’intervalle entre deux lectures consécutives.

### Questions ouvertes

- Quel comportement adopter si le fichier est absent, illisible, mal formé ou modifié pendant sa lecture ?
- Faut-il signaler les erreurs dans la console, réessayer automatiquement, ou arrêter le programme ?
- Quel comportement adopter si le champ `action` est absent, nul ou vide ?
- Le chemin du fichier doit-il rester fixe à `tasks.json` ou être configurable ?
- Une sortie vide en l’absence de tâche `pending` est-elle suffisante, ou faut-il afficher un message d’état ?