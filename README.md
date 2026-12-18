# Catalogue de produits avec Express, MongoDB et Redis

Node.js 22.13 ou supérieur, Docker Compose et un accès à DummyJSON sont nécessaires.

## Démarrage

```sh
git clone https://github.com/zak-ou/redis-tp.git
cd redis-tp
npm ci
docker compose up -d
npm start
```

## Essai dans un second terminal

```sh
curl -X POST http://localhost:3000/seed/products
curl "http://localhost:3000/products?limit=2&skip=0"
curl "http://localhost:3000/products?limit=2&skip=0"
```

**POST /seed/products** récupère tout le [catalogue DummyJSON](https://dummyjson.com/products?limit=0). Un index unique sur `id` et `$setOnInsert` préservent les produits existants. La réponse indique le nombre de produits reçus (`total`) et ajoutés (`inserted`). Un second import du même catalogue renvoie zéro insertion.

**GET /products** renvoie les produits par ordre croissant d’identifiant. Par défaut, `limit=10` et `skip=0`. La limite doit être un entier positif et le décalage un entier positif ou nul. Les paramètres invalides entraînent une réponse HTTP 400.

Exemple de réponse en fin de catalogue sur une première lecture

```json
{"products":[],"limit":2,"skip":10000,"cache":"MISS","duration":3.427}
```

Une lecture MongoDB donne `MISS`. La même URL, paramètres compris, donne `HIT` pendant 60 secondes. Toute nouvelle insertion lors de l’import change la version des clés Redis et invalide les pages précédentes. Le serveur recalcule `duration` en millisecondes à chaque requête, avant l’envoi de la réponse.

## Configuration et tests

| Variable | Valeur par défaut |
| --- | --- |
| PORT | 3000 |
| MONGODB_URI | mongodb://127.0.0.1:27017/redis_tp |
| REDIS_URL | redis://127.0.0.1:6379 |
| CACHE_PREFIX | redis-tp |

Avec les services Docker actifs, lancer `npm test`. Le test démarre sa propre API sur le port 31987, utilise une base temporaire et un préfixe Redis distinct, puis vérifie le double import, l’invalidation, la pagination et le cache.

Pour arrêter les services en conservant les données MongoDB, utiliser `docker compose down`.
