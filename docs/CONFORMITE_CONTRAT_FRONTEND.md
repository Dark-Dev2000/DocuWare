# Conformité du FRONTEND au contrat API v1.2.0

> Audit automatisé de la couche cliente (services Axios) et des mocks de
> démonstration (MSW) contre les deux sources de vérité du dépôt :
> `docs/api/CONTRAT_API.md` et `docs/api/openapi.yaml`.
>
> Complément de `docs/CONFORMITE_CONTRAT.md` (qui audite le backend).
> Ré-exécutable à tout moment : `python3 scripts/audit_contrat_frontend.py`
> (sortie non nulle si une violation est détectée).

## Méthodologie

1. **Extraction du contrat** : les 58 paires (méthode, chemin) du
   `openapi.yaml`, paramètres normalisés (`{id}` → `{p}`).
2. **Extraction du front** :
   - appels réels `client.get/post/patch/delete('...')` de `frontend/src/api/*.js`
     (chemins dynamiques `${id}` normalisés, querystrings ignorées) ;
   - routes montées `http.methode('${BASE}/...')` de `frontend/src/mocks/handlers/*.js`
     (seules les routes sous `/api/v1` sont audités ; `/mock-fichiers/*` est un
     **actif statique de démonstration** qui matérialise l'URL signée du contrat,
     pas un endpoint).
3. **Comparaison ensembliste** : chaque appel front et chaque handler MSW doit
   exister mot pour mot dans le contrat (méthode incluse). Aucun endpoint ni
   champ inventé.
4. **Contrôles annexes** : codes d'erreur cités par le front ⊆ codes du
   contrat ; enveloppe MSW conforme au §2 (`succes` / `donnees` / `meta` ;
   `succes:false, code, message, erreurs`).

## Résultats (audit du 10/12/2026)

| Contrôle | Résultat |
|---|---|
| Endpoints du contrat (`openapi.yaml`) | 58 |
| Endpoints appelés par `src/api/*.js` | 54 — **tous présents au contrat** |
| Endpoints montés par les handlers MSW | 54 — **tous présents au contrat** |
| Couverture MSW des appels front (mode démo) | 54/54 |
| Appels front hors contrat | **AUCUN** |
| Handlers MSW hors contrat | **AUCUN** |
| Codes d'erreur front absents du contrat | **AUCUN** |
| Enveloppe §2 (succes/donnees/meta, code/message/erreurs) | **CONFORME** |

Les 4 endpoints du contrat non consommés par le front sont des routes
d'exploitation réservées au serveur / aux crons, jamais appelées depuis le
navigateur — leur absence côté front est voulue et conforme :

| Endpoint | Rôle |
|---|---|
| `GET /cron/purge-rejets` | cron de purge des rejets (§ops) |
| `GET /cron/relance-moderateurs` | relance des bannettes > 48 h (§ops) |
| `GET /ia/assistant` | réservé (v2, hors MVP) |
| `POST /telegram/webhook` | réservé (v2, hors MVP) |

## Garanties associées

- Le passage du mode démonstration à l'API réelle ne modifie **aucun
  composant** : `VITE_USE_MOCKS=false` + `VITE_API_URL` suffisent ; les
  services (`src/api/*.js`) ciblent les mêmes chemins contractuels.
- Les interceptions 401 → `POST /auth/rafraichissement` → rejeu unique et
  403 → écran dédié sont implémentés dans `src/api/client.js` conformément au §2.
- Les uploads respectent les contrôles client (taille 18 Mo au MVP, extensions
  par type) avant tout envoi ; les codes 413 / 415 / 409 restent traités
  même si le serveur est la référence finale.
