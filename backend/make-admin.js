const Database = require("better-sqlite3");

const db = new Database(process.env.DB_PATH || "database.db");

const username = process.argv[2];

if (!username) {
    console.log("Kullan�m:");
    console.log("node make-admin.js kullaniciAdi");
    process.exit(1);
}

const user = db.prepare(`
  SELECT id, username, name, role FROM users
  WHERE username = ?
`).get(username);

if (!user) {
    console.log("Kullan�c� bulunamad�:", username);
    process.exit(1);
}

db.prepare(`
  UPDATE users
  SET role = 'admin'
  WHERE username = ?
`).run(username);

console.log("Kullan�c� admin yap�ld�:", username);