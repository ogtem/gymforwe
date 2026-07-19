const Database = require("better-sqlite3");

const db = new Database(process.env.DB_PATH || "database.db");

const username = process.argv[2];

if (!username) {
    console.log("Kullan�m:");
    console.log("node delete-user.js kullaniciAdi");
    process.exit(1);
}

const existingUser = db.prepare(`
  SELECT * FROM users
  WHERE username = ?
`).get(username);

if (!existingUser) {
    console.log("Kullan�c� bulunamad�:", username);
    process.exit(1);
}

const deletedWorkouts = db.prepare(`
  DELETE FROM workouts
  WHERE username = ?
`).run(username);

db.prepare(`
  DELETE FROM users
  WHERE username = ?
`).run(username);

console.log("Kullan�c� silindi:", username);
console.log("Silinen antrenman kayd�:", deletedWorkouts.changes);