# 2. Mode Ingénieur — Développement d'un nouvel outil MCP

## 1. Outil MCP ajouté

**Nom :** `update_customer_status`

**Serveur MCP :** `crm-server`

Le nouvel outil permet de modifier le statut d'un client dans la base de données simulée `DATABASE`, directement depuis Copilot Chat.

Il a été ajouté dans `mcp_server.js`, en conservant l'architecture MCP existante.

## 2. Paramètres transmis lors du test

Prompt envoyé à Copilot :

> Exécute explicitement l'outil MCP `update_customer_status` pour passer le client dev@entreprise.com en statut Inactif.

Paramètres transmis :

```json
{
  "email": "dev@entreprise.com",
  "new_status": "Inactif"
}
```

## 3. Résultat retourné par le Tool

Copilot a exécuté `update_customer_status` et confirmé le résultat suivant :

> Le statut de `dev@entreprise.com` a été mis à jour en **Inactif**.

L'appel MCP s'est terminé avec succès.

## 4. Vérification Human-in-the-Loop

L'appel exécuté correspond à l'action demandée : modifier le statut du client `dev@entreprise.com` en `Inactif`.

Le nom de l'outil et les paramètres transmis correspondent aux valeurs attendues.

Cette étape illustre le principe Human-in-the-Loop : permettre à un utilisateur de contrôler une action de modification de données avant son exécution.

## 5. Conclusion

Cet exercice m'a permis d'ajouter un outil d'écriture à un serveur MCP initialement limité à la consultation des données.

Copilot a correctement identifié et exécuté `update_customer_status` avec les paramètres demandés.

Le statut du client a été modifié dans la base simulée, sans modifier les autres informations du client.