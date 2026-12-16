const Database = require('better-sqlite3');
const path = require('path');
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
if (!ADMIN_PASSWORD) {
  throw new Error("La variable d'environnement ADMIN_PASSWORD est obligatoire");
}
const db = new Database(process.env.DB_PATH || path.join(__dirname, 'annonces.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user'
  );

  CREATE TABLE IF NOT EXISTS annonces (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    titre TEXT NOT NULL,
    description TEXT,
    prix REAL,
    user_id INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
`);

const count = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
if (count === 0) {
  db.prepare("INSERT INTO users (username, password, role) VALUES ('admin', ?, 'admin')").run(ADMIN_PASSWORD);
  db.exec(`

    INSERT INTO users (username, password, role) VALUES ('alice', 'alice123', 'user');
    INSERT INTO users (username, password, role) VALUES ('bob', 'bob123', 'user');

    INSERT INTO annonces (titre, description, prix, user_id) VALUES ('Vélo de ville', 'Bon état, pneus neufs', 80, 2);
    INSERT INTO annonces (titre, description, prix, user_id) VALUES ('Lampe de bureau', 'Fonctionne très bien', 15, 2);
    INSERT INTO annonces (titre, description, prix, user_id) VALUES ('Manuel de JavaScript', 'Quelques annotations au crayon', 12.5, 3);
  `);
}
db.prepare("UPDATE users SET password = ? WHERE username = 'admin'").run(ADMIN_PASSWORD);
module.exports = db;