const Database = require("better-sqlite3");

const db = new Database(process.env.DB_PATH || "database.db");

const username = process.argv[2];
const role = process.argv[3];

if (!username || !["admin", "user"].includes(role)) {
    console.log("Kullanım:");
    console.log("node set-role.js kullaniciAdi admin|user");
    process.exit(1);
}

const user = db.prepare(`
  SELECT id, username, name, role FROM users
  WHERE username = ?
`).get(username);

if (!user) {
    console.log("Kullanıcı bulunamadı:", username);
    process.exit(1);
}

db.prepare(`
  UPDATE users
  SET role = ?
  WHERE username = ?
`).run(role, username);

console.log("Rol güncellendi:", username, "->", role);
