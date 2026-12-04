# 1. L'Agent Support Client — Exécution d'un Tool de lecture

## 1. Prompt utilisé

> Un client se plaint que sa commande est bloquée. Son email est `ceo@entreprise.com`. Exécute explicitement l'outil MCP nommé `get_customer_status` pour trouver le statut de sa commande et rédige un brouillon d'email d'excuses techniques.

## 2. Outil MCP exécuté

**Serveur MCP :** `crm-server`

**Tool :** `get_customer_status`

Copilot a exécuté l'outil avec le paramètre suivant :

```json
{
  "email": "ceo@entreprise.com"
}
```

L'appel a été effectué avec succès.

## 3. Statut de la commande retourné par le CRM

**Statut : Retardée en raison d'une rupture de stock.**

L'outil CRM a permis d'identifier la cause du retard de la commande, sans avoir à supposer l'origine du problème.

## 4. Brouillon d'e-mail généré par Copilot

**Objet : Nos excuses pour le retard de votre commande**

Bonjour,

Nous sommes désolés pour le retard de votre commande. Après vérification, celle-ci est retardée en raison d'une rupture de stock. Nous comprenons les désagréments que cela occasionne et vous présentons nos excuses.

Nous suivons la situation et vous communiquerons une mise à jour dès que nous aurons une date de réapprovisionnement confirmée. Merci de votre patience et de votre compréhension.

Cordialement,  
L'équipe Support

## 5. Conclusion

Cet exercice m'a permis de vérifier que Copilot peut interroger un outil externe via le protocole MCP et exploiter les informations retournées pour répondre à une demande client.

Contrairement à une réponse générée uniquement à partir du contexte de la conversation, l'agent a obtenu le statut de la commande depuis le CRM.

Il a ensuite rédigé un e-mail cohérent avec les informations récupérées, sans inventer de date de livraison ou de réapprovisionnement.

L'exécution du Tool MCP et la génération du brouillon ont été réalisées avec succès.