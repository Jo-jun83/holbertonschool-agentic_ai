# ADR-001 — Stockage des donnees MegaShop-B2B

- Statut: proposé
- Date: 2026-12-15
- Portée: panier, données transactionnelles, événements et audit

## 1. Contexte

MegaShop-B2B doit supporter 50 000 utilisateurs simultanes aux heures de pointe. Les contraintes confirmees sont:

- operations de panier extremement rapides, avec une latence inferieure à 50 ms;
- disponibilité du panier meme lors d'une indisponibilite temporaire de la base principale;
- historique complet des actions avec obligation d'inalterabilité;
- paiements envoyés à une API bancaire externe dont la reponse moyenne est de 4 secondes.

Le contexte ne fournit pas de volume de données annuel, de debit, de retention legale, de RPO/RTO, de besoins inter-régionaux ou de taux d'erreur bancaire. Ces informations manquent pour dimensionner les clusters et fixer les niveaux de replication avec exactitude.

## 2. Contraintes

### Contraintes durables

- separer le panier du stockage principal;
- offrir des lectures et écritures rapides sous charge importante;
- garantir qu'une panne de la base principale n'interrompe pas nécessairement le panier;
- conserver tous les evenements dans un stockage inalterable;
- ne pas bloquer les requetes de l'interface sur l'appel bancaire;
- conserver l'idempotence des paiements;
- protéger les données personnelles et les données sensibles;
- maîtriser les couts d'exploitation et la complexite operationnelle.

### Cibles a valider

- p95 des operations de panier inferieur à 50 ms;
- haute disponibilité par réplication et basculement;
- reprise mesurée des sauvegrades et de la région;
- retention legale configurable pour l'audit;
- aucune perte financière due à un double paiement ou à une mise a jour multiple.

Ces cibles sont des objectifs d'ingénierie. Elles ne constituent pas des performances mesurées jusqu'a un test de charge representative.

## 3. Solutions envisagees

### 3.1 Panier

#### Redis Cluster, solution retenue

Redis fournit des structures en mémoire adaptées aux mutations fréquentes du panier, une latence tres basse à mesurer dans l'infrastructure cible, des replique(s) et une capacité de shard. Il peut rester disponible indépendamment de PostgreSQL.

Rendus obligatoires:

- absence d'ejection de clé pour les paniers actifs;
- repliques au minimum par zone disponible;
- sauvegarde persistante selon le RPO du panier;
- validation du panier contre les sources autoritatives avant achat;
- suppression avec TTL pour les paniers abandonnés.

#### DynamoDB ou stockage cle-valeur managé

Avantages: haute disponibilité geographique potentielle, grande échelle horizontale, pas de gestion de serveur.

Inconvénients:

- modeliser des modifications atomiques complexes du panier demande plus de conception;
- coût des écritures à forte fréquence;
- latence inter-regionnel et cold tail plus difficiles à garantir que Redis local;
- il ne respecte pas automatiquement l'objectif d'accès très rapide.

Cette option peut devenir pertinente si Redis dépasse son domaine d'efficacité ou si une redondance inter-region est exigee.

#### PostgreSQL seul

Inconvenients:

- partage du pool avec les opérations relationnelles;
- disponibilité couplée à celle de la base principale;
- risque de contention, de latence et de coût de montée en charge;
- contradiction avec la disponibilité indépendante exigée du panier.

Cette option est rejetée.

### 3.2 Donnees transactionnelles

#### PostgreSQL, solution retenue

PostgreSQL convient aux comptes, commandes, factures, catalogues, stock et autres données nécessitant des contraintes referentielles et des transactions ACID.

Forces:

- intégrité transactionnelle;
- contraintes, index et requêtes relationnelles;
- réplication et sauvegardes etablies;
- outbox transactionnel pour publier sans cohérence duale;
- coût operationnel prévisible.

Limites:

- capacité verticale restante necessairement completee par partitionnement ou répliques;
- replication geographique complexe si le besoin actif-actif apparait;
- mauvaise adaptation aux événements d'audit volumineux.

#### Alternative SQL managée multi-regions

Avantages: basculement geographique et sauvegardes gérées.

Inconvénients: cout plus eleve, capacité de transaction ACID inter-region limitée, complexité de routage et de modèle d'écriture. Cette alternative doit être reexaminee si un RTO inter-region inférieur à quelques minutes est exigé.

#### Base NoSQL pour toutes les données

Avantages: echelle horizontale simple pour certains documents.

Inconvénients: absence ou complexité des contraintes relationnelles, transactions limitées selon le moteur, transformations supplémentaires pour les factures et le stock. Elle n'est pas justifiée par le cahier des charges actuel.

### 3.3 Audit inaltérable

#### Kafka plus stockage objet WORM, solution retenue

Kafka fournit une ingestion haut débit, un ordre par partition, une relecture temporaire et une distribution des evenements. Le stockage objet WORM fournit la copie légale persistante et inaltérable.

Choix du stockage objet:

- Object Lock/versioning avec retention legale;
- chiffrement au repos;
- hash chaîné ou signature des lots;
- clés gérées dans un coffre;
- politique empêchant la suppression avant expiration;
- index de recherche séparé ou catalogue de métadonnées.

Les trois garanties complémentaires sont:

- Kafka garantit l'ingestion et la reprise operationnelle;
- PostgreSQL outbox garantit l'emission sans perdre un événement lors d'une panne;
- Object Lock garantit l'absence de modification pendant la retention.

#### SQL append-only

Une table append-only peut empêcher les mises à jour applicatives mais ne peut pas garantir seule qu'un administrateur disposant de privileges suffisants ne modifie pas les lignes. Le temps de retention, les sauvegardes et la capacité peuvent devenir coûteux.

Cette option peut servir d'index secondaire mais pas de preuve d'audit principal.

#### Ledger distribué

Avantages: preuve distribuée de l'ordre des transactions.

Inconvénients: complexité, capacité operationnelle, cout et absence d'un besoin confirme de consensus multipartite. L'Object Lock plus signature des lots atteint le besoin d'inalterabilité sans cette complexite injustifiée.

#### Suppression avec sauvegarde

Les sauvegardes seules ne rendent pas les données inaltérables: elles peuvent être écrasées ou supprimées par le même système d'administration. Cette solution est rejetée comme stockage d'audit principal.

### 3.4 Communication de paiement

#### Outbox PostgreSQL plus Kafka, solution retenue

L'outbox place l'inscription initiale de la commande et la demande événementielle dans la même transaction PostgreSQL. Un publieur fiable transmet ensuite l'événement. Cette approche évite de perdre ou de publier deux fois l'intention initiale sous des pannes transitoires.

Kafka répartit les paiements vers des workers sans bloquer l'API HTTP. Les workers utilisent une clé d'idempotence bancaire, des retries bornés, un circuit breaker et une DLQ.

#### HTTP synchrone

Rejecté, car une moyenne de 4 secondes multiplierait le temps complet des requêtes par les workers disponibles et créerait une mauvaise résilience face aux lenteurs ou aux saturations.

#### Files simples sans outbox

Elles peuvent decoupler les appels mais risquent la perte de demande entre l'écriture PostgreSQL et la publication, et leur ordre de reprise peut ne pas être auditable. Elles ne constituent pas le choix retenu.

## 4. Decisions retenues

| Besoin | Stockage retenu | Justification |
|---|---|---|
| Panier actif | Redis Cluster Haute Disponibilité | Latence mémoire, indépendance PostgreSQL, replication et scalabilité horizontale |
| Compte, commande, facture, stock | PostgreSQL | Transactions ACID, intégrité relationnelle, outbox |
| Demande de paiement | PostgreSQL outbox + Kafka | Decouplage transactionnel, reprise et absence de perte |
| Audit durable | Stockage objet WORM | Retention legal, protection contre modification/suppression |
| Index/relecture courte des événements | Kafka | Consommation asynchrone, retry, replay |

## 5. Justifications

1. **Contrainte du panier:** Redis évite que PostgreSQL devienne un point de disponibilité pour les operations les plus fréquentes.
2. **Contrainte de charge:** les trois sous-systemes se redimensionnent selon leur propre goulot: Redis pour le panier, PostgreSQL pour les transactions et Kafka pour les événements.
3. **Contrainte d'audit:** l'Object Lock empêche la modification pendant la retention alors qu'un pipeline append-only SQL reste administrativement modifiable.
4. **Contrainte bancaire:** l'outbox et les workers eliminent l'attente synchrone de 4 secondes sans perdre les demandes ni double appliquer les résultats.
5. **Contrainte d'exploitation:** les produits sélectionnés sont matures, mais ils demandent un service managé ou une équipe capable de gérer la replication et les sauvegardes.

## 6. Avantages et inconvenients

### Avantages

- isolation du panier vis-a-vis de la base principale;
- montée en charge indépendante des composants;
- transactions financières conservées dans PostgreSQL;
- paiements decouples de l'expérience utilisateur;
- audit durable et vérifiable;
- reprise possible sans perte de l'intention de paiement.

### Inconvenients

- plusieurs technologies de stockage à exploiter et observer;
- nécessité de gérer les schemas et les versions d'evenements;
- risque de divergence temporaire entre Redis, PostgreSQL et Kafka;
- cout d'un stockage WORM en longue durée;
- complexite de basculement Redis/PostgreSQL/Kafka;
- besoins de tests de charge et de reprise avant un dimensionnement fiable.

Ces inconvénients sont acceptables par rapport aux besoins de disponibilité, d'inalterabilité et de resiliance.

## 7. Risques et mitigations

| Risque | Impact | Mesure de mitigation |
|---|---|---|
| Redis perd des paniers avant sauvegarde | Panier incomplet ou abandon | AOF/RDB adapté au RPO, replique synchrone si possible, TTL mesuré |
| Redis est saturé ou ecarte des clés | Erreurs ou perte de nouvelles modifications | Quota, alerte, ajout de shards, politique sans ejection pour les clés actives |
| Redis et PostgreSQL divergent | Prix, stock ou commande obsolètes | Revalidation avant checkout, champs de version, idempotence |
| PostgreSQL tombe pendant le checkout | Commande indisponible mais panier reste | Mise en mode degrade, outbox conservée, reprise automatique |
| Kafka perd un événement | Audit incomplet | Replication, acknowledgements stricts, outbox, surveillance du backlog |
| L'audit est supprimé/modifié hors produit | Rupture legale | Object Lock, RBAC, MFA, clés séparées, vérification d'intégrité |
| Deux workers payent un même panier | Double paiement | Cle d'idempotence, statut unique en base, verrouillage/contrainte |
| API bancaire très lente | Temps d'attente et accumulation de workers | Workers horizotaux, queue, timeout, retry borné, circuit breaker |
| Le volume ou la retention sous-estimes | Cout ou capacite insuffisante | Tests de charge, coût mensuel par Go/transaction, revue trimestrielle |
| Dimensionnement basé sur une moyenne | SLO non satisfaits aux pics | Mesure p95/p99, surcharge, simulation des pannes |

## 8. Alternatives futures

- Redis peut être remplacé par DynamoDB ou autre magasin managé si l'exigence évolue vers une persistance inter-region et un TTL simplifie.
- PostgreSQL peut être fragmenté ou remplacé par des composants spécialisés pour l'inventaire si les transactions deviennent le goulot dominant.
- Kafka peut être remplacé par un bus managé compatible si le service propose les garanties de retention, de DLQ et d'ordre requises.
- Le stockage WORM peut être remplacé par une architecture ledger seulement si une preuve multi-parties devient une obligation legale.

Toute evolution doit être déclenchée par des mesures documentees ou une contrainte métier nouvelle, pas par une anticipation speculative.

## 9. Hypotheses et informations manquantes

Les décisions ci-dessus supposent:

- que les paniers peuvent être perdus temporairement uniquement selon une politique de persistance explicitement approuvée;
- qu'une seule copie régionale peut être suffisante tant qu'un besoin actif-actif n'est pas confirme;
- que Kafka peut conserver les événements assez longtemps pour reprendre l'audit;
- que la banque fournit une cle d'idempotence ou un mecanisme équivalent.

À confirmer avant dimensionnement:

- RPO/RTO du panier et des transactions;
- retention legale et juridictions concernées;
- taille maximale des paniers;
- debit par seconde et pics au-dessus de 50 000 utilisateurs;
- SLA bancaire, comportements d'erreur et fenetre d'idempotence;
- exigences de chiffrement, PCI DSS et résidence des données;
- budget d'exploitation.
