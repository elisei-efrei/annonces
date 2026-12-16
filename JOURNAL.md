
## V6 — Secret de session en dur, cookie sans Secure ni SameSite

- **Faille :** secret 'secret' codé en dur, cookie sans SameSite (server.js, ligne 9).
- **Changement :** secret lu depuis `process.env.SESSION_SECRET`, cookie avec `httpOnly`, `sameSite: 'lax'`, `secure` activé en production.
- **Vérification avant :** `Set-Cookie: connect.sid=...; Path=/; HttpOnly` (pas de SameSite).
- **Vérification après :** `Set-Cookie: connect.sid=...; Path=/; HttpOnly; SameSite=Lax` (testé le 16/12/2026).

## V5 — Mot de passe écrit dans les logs

- **Faille :** `console.log` affichait le mot de passe en clair à chaque connexion (server.js, ligne 168).
- **Changement :** le log n'affiche plus que l'identifiant.
- **Vérification avant :** log du type « Connexion de admin avec le mot de passe admin123 ».
- **Vérification après :** log du type « Connexion réussie pour : admin », sans mot de passe.
