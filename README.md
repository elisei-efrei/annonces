docker compose up --build
npm install
npm start

http://localhost:3000

identifiant  mdp
admin        admin123
alice        alice123
bob          bob123

## Protections CSRF et en-têtes HTTP

Les formulaires qui envoient une requête POST incluent un jeton CSRF lié à la session. Une requête POST sans jeton valide est refusée avec le statut 403. Les cookies de session utilisent `HttpOnly` et `SameSite=Lax`.

Helmet ajoute les en-têtes HTTP de sécurité, dont une CSP restrictive, `X-Frame-Options: DENY` et `X-Content-Type-Options: nosniff`, et masque `X-Powered-By`.
