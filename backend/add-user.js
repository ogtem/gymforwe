const Database = require("better-sqlite3");
const crypto = require("crypto");
const bcrypt = require("bcrypt");

const db = new Database(process.env.DB_PATH || "database.db");

const username = process.argv[2];
const password = process.argv[3];
const name = process.argv[4];

if (!username || !password || !name) {
    console.log("Kullan�m:");
    console.log("node add-user.js kullaniciAdi sifre Ad");
    process.exit(1);
}

const existingUser = db.prepare(`
  SELECT * FROM users
  WHERE username = ?
`).get(username);

if (existingUser) {
    console.log("Bu kullan�c� ad� zaten var.");
    process.exit(1);
}

const passwordHash = bcrypt.hashSync(password, 10);

db.prepare(`
  INSERT INTO users (
    id,
    username,
    passwordHash,
    name
  ) VALUES (?, ?, ?, ?)
`).run(
    crypto.randomUUID(),
    username,
    passwordHash,
    name
);

console.log("Kullan�c� eklendi:", username);