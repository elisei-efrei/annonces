const express = require('express');
const session = require('express-session');
const crypto = require('node:crypto');
const helmet = require('helmet');
const db = require('./db');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      upgradeInsecureRequests: null
    }
  },
  frameguard: { action: 'deny' },
  ...(process.env.NODE_ENV === 'production' ? {} : { strictTransportSecurity: false })
}));
app.use(express.urlencoded({ extended: false }));
app.use(session({
  secret: 'secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax'
  }
}));

function csrfField(req) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  return `<input type="hidden" name="_csrf" value="${req.session.csrfToken}">`;
}

app.use((req, res, next) => {
  if (req.method !== 'POST') return next();

  const expectedToken = req.session.csrfToken;
  const submittedToken = req.body._csrf;
  const tokenPattern = /^[a-f0-9]{64}$/i;
  if (
    typeof expectedToken !== 'string' ||
    typeof submittedToken !== 'string' ||
    !tokenPattern.test(expectedToken) ||
    !tokenPattern.test(submittedToken) ||
    !crypto.timingSafeEqual(
      Buffer.from(expectedToken, 'hex'),
      Buffer.from(submittedToken, 'hex')
    )
  ) {
    return res.status(403).send(page(req, 'Requête refusée', '<p>Jeton CSRF manquant ou invalide.</p>'));
  }
  next();
});

app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  next();
});

function page(req, titre, contenu) {
  const user = req.session.user;
  let menu = '<a href="/">Accueil</a>';
  if (user) {
    menu += ' | <a href="/annonces/new">Publier une annonce</a>';
    if (user.role === 'admin') menu += ' | <a href="/admin">Admin</a>';
    menu += ' | Connecté : <b>' + user.username + '</b>';
  } else {
    menu += ' | <a href="/login">Connexion</a> | <a href="/register">Inscription</a>';
  }
  const logoutForm = user
    ? `<form method="POST" action="/logout">${csrfField(req)}<button type="submit">Déconnexion</button></form>`
    : '';
  return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8"><title>${titre} - Mini Annonces</title></head>
<body>
<h1>Mini Annonces</h1>
<p>${menu}</p>
${logoutForm}
<hr>
<h2>${titre}</h2>
${contenu}
</body>
</html>`;
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cube(a) {
  return `<td width="200" height="200" align="center" valign="middle">
    <b>${esc(a.titre)}</b><br><br>
    ${a.prix} €<br><br>
    <small>par ${esc(a.username)}</small><br><br>
    <a href="/annonces/${a.id}">Voir</a>
  </td>`;
}

app.get('/', (req, res) => {
  const q = (req.query.q || '').toString().trim();
  const base = 'SELECT annonces.*, users.username FROM annonces JOIN users ON users.id = annonces.user_id';
  const annonces = q
    ? db.prepare(base + ' WHERE annonces.titre LIKE ? OR annonces.description LIKE ? ORDER BY annonces.id DESC').all('%' + q + '%', '%' + q + '%')
    : db.prepare(base + ' ORDER BY annonces.id DESC').all();

  const barre = `
    <form method="GET" action="/">
      <input name="q" placeholder="Rechercher une annonce" value="">
      <button type="submit">Rechercher</button>
      ${q ? ' <a href="/">Effacer</a>' : ''}
    </form><br>`;

  if (annonces.length === 0) {
    return res.send(page(req, 'Toutes les annonces', barre + '<p>Aucune annonce trouvée.</p>'));
  }

  let lignes = '';
  for (let i = 0; i < annonces.length; i += 4) {
    lignes += '<tr>' + annonces.slice(i, i + 4).map(cube).join('') + '</tr>';
  }
  res.send(page(req, 'Toutes les annonces',
    barre + `<table border="1" cellspacing="10" cellpadding="10">${lignes}</table>`));
});

app.get('/annonces/new', (req, res) => {
  if (!req.session.user) return res.redirect('/login');
  res.send(page(req, 'Publier une annonce', `
    <form method="POST" action="/annonces">
      ${csrfField(req)}
      <p>Titre<br><input name="titre" required></p>
      <p>Description<br><textarea name="description" rows="5" cols="40"></textarea></p>
      <p>Prix (€)<br><input name="prix" type="number" step="0.01" required></p>
      <p><button type="submit">Publier</button></p>
    </form>`));
});

app.get('/annonces/:id', (req, res) => {
  const sql = 'SELECT annonces.*, users.username FROM annonces JOIN users ON users.id = annonces.user_id WHERE annonces.id = ' + req.params.id;
  let annonce;
  try {
    annonce = db.prepare(sql).get();
  } catch (e) {
    return res.status(500).send(page(req, 'Erreur', '<pre>' + e.message + '</pre>'));
  }
  if (!annonce) return res.status(404).send(page(req, 'Introuvable', '<p>Cette annonce n\'existe pas.</p>'));

  let boutonSupprimer = '';
  if (req.session.user && req.session.user.id === annonce.user_id) {
    boutonSupprimer = `
      <form method="POST" action="/annonces/${annonce.id}/delete">
        ${csrfField(req)}
        <button type="submit">Supprimer cette annonce</button>
      </form>`;
  }
  
  res.send(page(req, esc(annonce.titre), `
    <table border="1" cellpadding="15">
      <tr><td width="400">
        <p><b>Prix :</b> ${annonce.prix} €</p>
        <p><b>Description :</b><br>${esc(annonce.description)}</p>
        <p><b>Vendeur :</b> ${esc(annonce.username)}</p>
        <p><b>Publiée le :</b> ${annonce.created_at}</p>
        <p><small>Annonce n°${annonce.id}</small></p>
      </td></tr>
    </table>
    ${boutonSupprimer}
    <p><a href="/">Retour à la liste</a></p>`));
});

app.post('/annonces', (req, res) => {
  if (!req.session.user) return res.redirect('/login');
  const { titre, description, prix } = req.body;
  const result = db.prepare('INSERT INTO annonces (titre, description, prix, user_id) VALUES (?, ?, ?, ?)')
    .run(titre, description, prix, req.session.user.id);
  res.redirect('/annonces/' + result.lastInsertRowid);
});

app.post('/annonces/:id/delete', (req, res) => {
  if (!req.session.user) return res.redirect('/login');
  db.prepare('DELETE FROM annonces WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.session.user.id);
  res.redirect('/');
});

app.get('/register', (req, res) => {
  res.send(page(req, 'Inscription', `
    <form method="POST" action="/register">
      ${csrfField(req)}
      <p>Identifiant<br><input name="username" required></p>
      <p>Mot de passe<br><input name="password" type="password" required></p>
      <p><button type="submit">Créer mon compte</button></p>
    </form>`));
});

app.post('/register', (req, res) => {
  const { username, password } = req.body;
  try {
    const result = db.prepare('INSERT INTO users (username, password) VALUES (?, ?)').run(username, password);
    req.session.user = { id: result.lastInsertRowid, username, role: 'user' };
    res.redirect('/');
  } catch (e) {
    res.send(page(req, 'Inscription', '<p>Cet identifiant est déjà pris.</p><p><a href="/register">Réessayer</a></p>'));
  }
});

app.get('/login', (req, res) => {
  res.send(page(req, 'Connexion', `
    <form method="POST" action="/login">
      ${csrfField(req)}
      <p>Identifiant<br><input name="username" required></p>
      <p>Mot de passe<br><input name="password" type="password" required></p>
      <p><button type="submit">Se connecter</button></p>
    </form>`));
});

app.post('/login', (req, res) => {
  const { username, password } = req.body;
  const sql = "SELECT * FROM users WHERE username = '" + username + "' AND password = '" + password + "'";
  let user;
  try {
    user = db.prepare(sql).get();
  } catch (e) {
    return res.status(500).send(page(req, 'Erreur', '<pre>' + e.message + '</pre>'));
  }
  if (!user) {
    return res.send(page(req, 'Connexion', '<p>Identifiant ou mot de passe incorrect.</p><p><a href="/login">Réessayer</a></p>'));
  }
  console.log('Connexion de ' + username + ' avec le mot de passe ' + password);
  req.session.user = { id: user.id, username: user.username, role: user.role };
  res.redirect('/');
});

app.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

app.get('/admin', (req, res) => {
  if (!req.session.user) return res.redirect('/login');
  if (req.session.user.role !== 'admin') {
    return res.status(403).send(page(req, 'Accès refusé', '<p>Page réservée à l\'administrateur.</p>'));
  }
  const users = db.prepare('SELECT * FROM users ORDER BY id').all();
  const lignes = users.map(u =>
    `<tr><td>${u.id}</td><td>${u.username}</td><td>${u.password}</td><td>${u.role}</td></tr>`).join('');
  res.send(page(req, 'Administration - Liste des comptes', `
    <table border="1" cellpadding="8">
      <tr><th>ID</th><th>Identifiant</th><th>Mot de passe</th><th>Rôle</th></tr>
      ${lignes}
    </table>`));
});

app.listen(PORT, () => {
  console.log('Mini Annonces démarré sur http://localhost:' + PORT);
});
