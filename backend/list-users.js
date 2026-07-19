const Database = require("better-sqlite3");

const db = new Database(process.env.DB_PATH || "database.db");

const users = db.prepare(`
  SELECT id, username, name, role FROM users
`).all();

console.table(users);