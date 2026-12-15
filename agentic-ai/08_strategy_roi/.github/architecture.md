# Architecture technique — MegaShop-B2B

## 1. Synthese des besoins

Le projet MegaShop-B2B est une plateforme de vente en gros pour professionnels. Le cahier des charges confirme trois besoins:

1. supporter 50 000 utilisateurs simultanes aux heures de pointe;
2. fournir un panier extremement rapide, avec une latence cible inferieure a 50 ms, meme si la base principale est temporairement indisponible;
3. conserver l'historique complet de toutes les actions dans un stockage d'audit inalterable;
4. traiter les paiements de maniere asynchrone car l'API bancaire externe a une reponse moyenne de 4 secondes.

Les besoins de latence du panier sont exprimes sans percentile; cette architecture vise un objectif de mesure p95 inferieur a 50 ms, a valider par des tests de charge mesurant les vrais temps bout en bout. Aucun chiffre de debit, de volume annuel, de retention legale, de RPO/RTO, de disponibilite regionale ou de charge au pic n'est fourni. Ces elements sont identifies comme hypotheses ou informations manquantes.

## 2. Diagramme d'infrastructure

```mermaid
flowchart LR
  U[50 000 professionnels]
  DNS[DNS geographique]
  CDN[CDN statique]
  WAF[WAF / anti-DDoS]
  LB[Load Balancer regional]
  GW[API Gateway]

  subgraph AppZone["Zone applicative hautement disponible"]
    API1[API Catalogue / Commandes]
    API2[API Paiement / Checkout]
    API3[API Utilisateurs]
    WK[Workers de paiement]
  end

  subgraph CartZone["Sous-systeme panier"]
    RC[(Redis Cluster<br/>paniers actifs)]
    RCR[(Redis Replicas<br/>bascule HA)]
  end

  subgraph DataZone["Donnees principales"]
    DBP[(PostgreSQL primaire)]
    DBR[(Postgres replique en lecture)]
  end

  OUT[(Outbox PostgreSQL)]

  subgraph EventZone["Flux et audit"]
    BUS[Bus evenementiel Kafka]
    DLQ[Dead-letter queue]
    AU[Captureur d'audit]
    OBJ[(Stockage objet WORM<br/>Object Lock / immutabilite)]
  end

  BANK[API bancaire externe]
  MON[Monitoring / traces / alertes]
  SEC[Coffre de secrets / PKI]
  AN[Analyses & recherches legales]

  U --> DNS
  DNS --> CDN
  DNS --> WAF
  CDN --> LB
  WAF --> LB
  LB --> GW
  GW --> API1
  GW --> API2
  GW --> API3

  API1 --> RC
  API2 --> RC
  API3 --> RC
  RC --- RCR

  API1 --> DBP
  API2 --> DBP
  API3 --> DBP
  API1 --> DBR
  API3 --> DBR
  DBP --> DBR
  DBP --> OUT

  OUT --> BUS
  API1 --> BUS
  API2 --> BUS
  API3 --> BUS
  BUS --> WK
  WK --> BANK
  BANK --> WK
  WK --> OUT
  WK --> DLQ

  BUS --> AU
  AU --> OBJ
  OBJ --> AN

  AppZone --> MON
  CartZone --> MON
  DataZone --> MON
  EventZone --> MON
  AppZone --> SEC
  DataZone --> SEC
```

## 3. Composants et responsabilites

### Entree et disponibilite

- Le DNS geographique oriente les utilisateurs vers la region la plus proche ou vers une region de secours.
- Le CDN sert les ressources statiques et absorbe une partie du trafic.
- Le WAF et l'anti-DDoS filtrent les requetes malveillantes avant le load balancer.
- Le load balancer distribue le trafic HTTP vers des instances stateless.
- L'API Gateway centralise l'authentification, les limites de debit, la validation des tokens, la correlation des traces et la protection des API.

### Services applicatifs

Les services restent stateless. La mise a l'echelle horizontale permet d'ajuster leur nombre aux pics de charge sans imposer d'etat local. Les API sont separees par domaines fonctionnels: catalogue/commande, paiement/checkout et utilisateurs. Cette separation reste logique; elle ne doit pas etre imposee tant que les mesures ne justifient pas des deploiements fortement dissocies.

### Panier

Le panier est stocke dans un cluster Redis fortement disponible, independamment de PostgreSQL. Redis conserve l'evolution rapide des paniers: ajout, modification, quantite, prix et disponibilite. Chaque nœud principal dispose de replique(s), avec des sauvegardes RDB/AOF selon le niveau de duree exige.

Les operations de panier doivent utiliser des structures Redis atomiques pour eviter les pertes dues aux requetes concurrentes. Une ejection sous pression memoire est interdite pour les cles actives. Une duree de vie adapte au cycle metier permet la purge automatique des paniers abandonnes.

Redis est choisi comme source de donnees operationnelle du panier, pas comme source historique permanente. Avant la confirmation de commande, le checkout valide le panier, les prix et le stock contre les services autoritatifs. La commande definitive est ensuite persistee dans PostgreSQL.

**Independance vis-a-vis de PostgreSQL:** une indisponibilite temporaire de PostgreSQL n'empêche pas les operations usuelles sur le panier. Le passage en commande peut etre marque en degrade avec creation d'une demande reprise plutot que de lire ou écrire directement dans la base principale. Cette interruption doit rester visible pour l'utilisateur.

### Base principale

PostgreSQL reste le stockage transactionnel pour les comptes, catalogues, commandes, factures et soldes qui necessitent des contraintes relationnelles et des transactions ACID. Les lectures secondaires sont reparties vers une replique tant que la fraicheur des donnees le permet.

La haute disponibilite PostgreSQL est assurée par réplication synchrone ou semi-synchrone selon le RPO, un basculement automatique controle et des sauvegardes chiffrees hors zone. Les performances sont mesurees avant de choisir un niveau de partitionnement ou une echelle geographique.

### Flux asynchrone des paiements

L'appel bancaire n'est jamais execute dans une requete utilisateur synchrone. Au checkout:

1. l'API enregistre une commande en attente et publie une demande de paiement atomiquement via l'outbox PostgreSQL;
2. un worker consomme la demande depuis le bus evenementiel;
3. le worker appelle l'API bancaire avec une cle d'idempotence unique;
4. un resultat accepte, refuse ou echelonne est publie sur le bus;
5. l'utilisateur peut interroger un statut ou recevoir une notification, sans attendre l'appel bancaire.

Kafka ou un service de streaming compatible fournit le repartitionnement, les repliques, les nouveaux essais et les reprises. Les entetes incluent une cle d'idempotence et une horloge/sequence afin d'eviter les doublons. Le resultat bancaire est applique une seule fois dans PostgreSQL. Les erreurs temporaires sont retries avec backoff exponentiel; les erreurs persistantes passent dans une dead-letter queue revue par les equipes operationnelles.

La valeur de 4 secondes est la moyenne observee, pas une garantie de latence. Un timeout, une politique de retry, un circuit breaker et un budget de retry sont donc obligatoires. Les workers sont dimensionnes a partir du debit bancaire constate et des temps p95/p99 reelles, non sur cette moyenne seule.

### Audit inalterable

Les evenements applicatifs representant une action—connexion, modification de compte, ajout au panier, validation, changement de prix, paiement, export—sont copies sur le bus evenementiel puis consolides dans un stockage objet WORM.

Chaque lot d'evenements peut etre protege par:

- un versioning avec refus de la suppression;
- une retention legale configurable;
- un verrouillage objet Object Lock ou equivalent;
- un chiffrement avec cle geree dans un coffre;
- une signature ou un hash chaîné pour permettre une verification d'integrite.

Cette duplication rend possible la recherche operationnelle via Kafka pendant une courte periode de retention, tandis que le stockage objet constitue la copie juridique de longue duree. Une action de suppression administrative ne doit jamais supprimer les objets WORM; seul l'expiration reglée par la durée legale autorisee peut intervenir.

PostgreSQL ne doit pas etre utilise comme seule base d'audit. Le bus n'est pas non plus un archivage legal suffisant car sa retention est typiquement operationnelle. L'ensemble combine bus + stockage WORM répond à l'immediateté, à la scalabilite et à l'inalterabilité.

### Observation et securite

- Journaux techniques et metriques centralises, alertes sur saturation Redis, erreurs PostgreSQL, retard Kafka, echecs bancaires et taux de DLQ.
- Traces distribuees avec identifiants de correlation sans exposer les donnees sensibles.
- Secrets dans un coffre geré, TLS entre tous les composants, chiffrement au repos, rotation automatique des cles.
- RBAC, moindre privilege, separation des environnements et MFA pour les operations d'administration.
- Le PCI DSS doit etre traite avec les exigences exactes du prestataire de paiement: le stockage des données de carte doit être évité si possible, et les composants qui les traitent doivent etre segmentés.
- Logs d'audit proteges contre l'acces de modification, meme par les operateurs applicatifs.

## 4. Strategie de panne

| Panne | Comportement attendu | Recuperation |
|---|---|---|
| Instance applicative | Le load balancer retire l'instance | Nouvelle instance stateless; reprise automatique |
| Redis principal | Promotion d'une replique | Restauration transparente via un quorum Redis; conservation des paniers persistés selon la politique AOF/RDB |
| Redis entierement indisponible | Desactivation temporaire des nouveaux paniers si aucune capacité locale autorisee n'est disponible | Reprise via les sauvegardes; reconciliation avant confirmation |
| PostgreSQL primaire | Bascule automatique vers une replique coherent | Verification de la donnees, reprise des transactions outbox |
| Region applicative | DNS/WAF/LB bascule vers une region chaude ou froide | Tests reguliers de failover; repliquetes des données |
| Kafka indisponible | Publication outbox conservee dans PostgreSQL | Nouvelle lecture des evenements en attente apres retour |
| API bancaire lente | Timeout, circuit breaker, retry controle | Resultat eventuel via statut ou notification |
| API bancaire indisponible | Demande reste en attente avec retry planifie | DLQ seulement apres exhaustion; aucune double confirmation |
| Stockage d'audit indisponible | Buffer resilient cote ingesteur et reprise | Replay depuis Kafka tant que la retention le permet |

## 5. Capacite et hypotheses

### Hypotheses provisoires

- Redis utilise plusieurs fragments; le fractionnement est valide apres mesure du volume de paniers.
- Une mise a l'echelle horizontale des API suffit initialement; les microservices ne sont pas justifiés sans contraintes supplémentaires.
- Une seule region peut etre suffisante tant que le RTO/RPO geographique n'est pas spécifié. Une replication inter-region est recommandee si les exigences legales ou l'RTO l'exigent.
- Les paniers utilisent des objets compacts et des TTL.
- Le stockage WORM accepte des lots, avec compression et mise en index hors stockage principal.

### Informations manquantes necessaires

- Debit maximal de requetes panier, commandes et paiements;
- volume, taille moyenne et TTL des paniers;
- retention legale et exigences de juridiction;
- RPO, RTO, disponibilite cible et besoin actif-actif;
- taux d'echecs bancaires, limite bancaire et mecanisme d'idempotence exact;
- pays, donnees personnelles et obligations PCI DSS;
- budget mensuel et cout maximal acceptable;
- exigences de recherche dans l'audit et delai d'extraction.

Ces informations doivent etre resolues par des ateliers techniques avant dimensionnement definitif. Les valeurs de 50 000 utilisateurs simultanes ne suffisent pas seules à calculer le nombre de nœuds ni la memoire Redis.

## 6. Critères de validation

Avant mise en production:

- test de charge simulant 50 000 utilisateurs, avec surcharge au-dela du pic attendu;
- mesure p50/p95/p99 du panier depuis le client jusqu'au stockage Redis;
- panne Redis avec promotion, reprise des operations et perte mesuree;
- panne PostgreSQL sans perte des opérations panier autorisees;
- charge bancaire lente, erreurs, retry et circulation des dead-letter messages;
- injection de panne Kafka et validation de la reprise via l'outbox;
- test d'impossibilite de suppression/modification sur les objets WORM;
- validation des sauvegardes, du RTO et du RPO;
- verification des couts mensuels à charge projetee.

L'architecture vise les contraintes confirmees. Les objectifs numeriques sont des objectifs de validation, pas des mesures attestées.
