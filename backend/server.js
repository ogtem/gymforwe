require("dotenv").config();

const express = require("express");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const Database = require("better-sqlite3");
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const app = express();
// Prod'da nginx tek proxy katmanı olarak önde duruyor (bkz. compose.yaml/nginx.conf);
// "1" ile sadece o hop'un X-Forwarded-For'una güvenilir, rate-limiter gerçek istemci IP'sini görür.
app.set("trust proxy", 1);
const db = new Database(process.env.DB_PATH || "database.db");
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
    throw new Error("JWT_SECRET .env dosyasında tanımlı değil.");
}

const allowedOrigin = process.env.CORS_ORIGIN || "*";

app.use(cors({ origin: allowedOrigin }));
app.use(express.json());

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Çok fazla giriş denemesi yapıldı. Lütfen biraz sonra tekrar dene." }
});



db.prepare(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    passwordHash TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user'
  )
`).run();


const userColumns = db.prepare(`
  PRAGMA table_info(users)
`).all();

const hasRoleColumn = userColumns.some(function (column) {
    return column.name === "role";
});

if (!hasRoleColumn) {
    db.prepare(`
    ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'
  `).run();
}


db.prepare(`
  CREATE TABLE IF NOT EXISTS workouts (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    exercise TEXT NOT NULL,
    weightType TEXT NOT NULL,
    weight TEXT NOT NULL,
    sets TEXT NOT NULL,
    reps TEXT NOT NULL,
    date TEXT NOT NULL,
    note TEXT
  )
`).run();

// Ağırlık metninden ("60 kg", "3. bölme" gibi) sayısal değeri çıkarır.
// Grafik/istatistik bu sayıyı kullanır; sayı bulunamazsa null kalır.
function parseWeightValue(weightString) {
    const match = String(weightString).match(/-?\d+(\.\d+)?/);
    return match ? parseFloat(match[0]) : null;
}

const workoutColumns = db.prepare(`
  PRAGMA table_info(workouts)
`).all();

const hasWeightValueColumn = workoutColumns.some(function (column) {
    return column.name === "weightValue";
});

if (!hasWeightValueColumn) {
    db.prepare(`
    ALTER TABLE workouts ADD COLUMN weightValue REAL
  `).run();

    const existingWorkouts = db.prepare(`
    SELECT id, weight FROM workouts
  `).all();

    const updateWeightValue = db.prepare(`
    UPDATE workouts SET weightValue = ? WHERE id = ?
  `);

    existingWorkouts.forEach(function (workout) {
        updateWeightValue.run(parseWeightValue(workout.weight), workout.id);
    });
}

db.prepare(`
  CREATE TABLE IF NOT EXISTS exercises (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL
  )
`).run();

// İlk kurulumda (tablo boşken) index.html'de yıllardır duran sabit liste
// veritabanına aktarılır; sonrasında tek doğru kaynak bu tablodur.
const exerciseCount = db.prepare(`SELECT COUNT(*) AS c FROM exercises`).get().c;

if (exerciseCount === 0) {
    const seedExercises = {
        "Göğüs": [
            "Göğüs Press Makine", "Göğüs Press Bench", "Göğüs Press Dumble",
            "Göğüs Fly Makine", "Göğüs Fly Cable", "Göğüs Fly Dumble"
        ],
        "Omuz": [
            "Omuz Press Makine", "Omuz Press Dumble", "Omuz Press Smith Machine",
            "Omuz Lateral Raise", "Omuz Makine (Arka Omuz)", "Omuz Dumble (Arka Omuz)"
        ],
        "Sırt": [
            "Sırt Dikey Çekiş Makine", "Sırt Yatay Çekiş Makine", "Sırt Barbell Row"
        ],
        "Biceps": [
            "Biceps Dumble", "Biceps Barbell", "Biceps Cable", "Biceps Makine"
        ],
        "Triceps": [
            "Triceps Dumble", "Triceps Barbell", "Triceps Cable", "Triceps Makine"
        ],
        "Bacak": [
            "Bacak Squat", "Bacak Leg Extension", "Bacak Leg Press",
            "Bacak Romanian DeadLift", "Bacak Leg Curl"
        ],
        "Kalf": [
            "Kalf Raise Makine", "Kalf Raise Smith Machine",
            "Kalf Raise Leg Press", "Kalf Raise Dumble"
        ]
    };

    const insertExercise = db.prepare(`
    INSERT INTO exercises (id, name, category) VALUES (?, ?, ?)
  `);

    Object.keys(seedExercises).forEach(function (category) {
        seedExercises[category].forEach(function (name) {
            insertExercise.run(crypto.randomUUID(), name, category);
        });
    });
}

const exerciseColumns = db.prepare(`
  PRAGMA table_info(exercises)
`).all();

const hasMovementTypeColumn = exerciseColumns.some(function (column) {
    return column.name === "movementType";
});

if (!hasMovementTypeColumn) {
    db.prepare(`
    ALTER TABLE exercises ADD COLUMN movementType TEXT
  `).run();

    // Geriye dönük doldurma: önceki sabit kategori eşlemesiyle aynı mantık
    // (mevcut İtme/Çekme dengesi davranışı korunur) — sonrasında her hareket
    // admin tarafından kendi başına düzenlenebilir, kategoriye bağlı kalmaz.
    const backfillPush = ["Göğüs", "Omuz", "Triceps"];
    const backfillPull = ["Sırt", "Biceps"];

    const updateMovementType = db.prepare(`
    UPDATE exercises SET movementType = ? WHERE id = ?
  `);

    db.prepare(`SELECT id, category FROM exercises`).all().forEach(function (exercise) {
        let movementType = null;

        if (backfillPush.includes(exercise.category)) {
            movementType = "itme";
        } else if (backfillPull.includes(exercise.category)) {
            movementType = "cekme";
        }

        updateMovementType.run(movementType, exercise.id);
    });
}

const hasVideoFileColumn = exerciseColumns.some(function (column) {
    return column.name === "videoFile";
});

if (!hasVideoFileColumn) {
    db.prepare(`
    ALTER TABLE exercises ADD COLUMN videoFile TEXT
  `).run();
}

db.prepare(`
  CREATE TABLE IF NOT EXISTS measurements (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    date TEXT NOT NULL,
    weight REAL,
    arm REAL,
    chest REAL,
    waist REAL,
    hip REAL,
    leg REAL
  )
`).run();

db.prepare(`
  CREATE TABLE IF NOT EXISTS shareRequests (
    id TEXT PRIMARY KEY,
    requester TEXT NOT NULL,
    owner TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    UNIQUE(requester, owner)
  )
`).run();

function authenticateToken(req, res, next) {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
        return res.status(401).json({
            message: "Token bulunamadı."
        });
    }

    try {
        const decodedUser = jwt.verify(token, JWT_SECRET);
        req.user = decodedUser;
        next();
    } catch (error) {
        return res.status(403).json({
            message: "Token geçersiz veya süresi dolmuş."
        });
    }
}

function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({
            message: "Bu işlem için admin yetkisi gerekli."
        });
    }

    next();
}

app.post("/api/login", loginLimiter, function (req, res) {



    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({
            message: "Kullanıcı adı ve şifre zorunludur."
        });
    }

    const user = db.prepare(`
    SELECT * FROM users
    WHERE username = ?
  `).get(username);

    if (!user) {
        return res.status(401).json({
            message: "Kullanıcı adı veya şifre hatalı."
        });
    }

    const passwordIsCorrect = bcrypt.compareSync(password, user.passwordHash);

    if (!passwordIsCorrect) {
        return res.status(401).json({
            message: "Kullanıcı adı veya şifre hatalı."
        });
    }

    const token = jwt.sign(
        {
            id: user.id,
            username: user.username,
            name: user.name,
            role: user.role
        },
        JWT_SECRET,
        {
            expiresIn: "7d"
        }
    );

    res.json({
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        token
    });
});

app.get("/api/admin/users", authenticateToken, requireAdmin, function (req, res) {
    const users = db.prepare(`
    SELECT id, username, name, role
    FROM users
    ORDER BY username ASC
  `).all();

    res.json(users);
});

app.post("/api/admin/users", authenticateToken, requireAdmin, function (req, res) {
    const { username, password, name, role } = req.body;

    if (!username || !password || !name) {
        return res.status(400).json({
            message: "Kullanıcı adı, şifre ve ad zorunludur."
        });
    }

    const cleanRole = role === "admin" ? "admin" : "user";

    const existingUser = db.prepare(`
    SELECT * FROM users
    WHERE username = ?
  `).get(username);

    if (existingUser) {
        return res.status(409).json({
            message: "Bu kullanıcı adı zaten var."
        });
    }

    const passwordHash = bcrypt.hashSync(password, 10);

    const newUser = {
        id: crypto.randomUUID(),
        username,
        name,
        role: cleanRole
    };

    db.prepare(`
    INSERT INTO users (
      id,
      username,
      passwordHash,
      name,
      role
    ) VALUES (?, ?, ?, ?, ?)
  `).run(
        newUser.id,
        newUser.username,
        passwordHash,
        newUser.name,
        newUser.role
    );

    res.status(201).json(newUser);
});

app.delete("/api/admin/users/:username", authenticateToken, requireAdmin, function (req, res) {
    const { username } = req.params;

    if (req.user.username === username) {
        return res.status(400).json({
            message: "Kendi hesabını silemezsin."
        });
    }

    const existingUser = db.prepare(`
    SELECT * FROM users
    WHERE username = ?
  `).get(username);

    if (!existingUser) {
        return res.status(404).json({
            message: "Kullanıcı bulunamadı."
        });
    }

    const deletedWorkouts = db.prepare(`
    DELETE FROM workouts
    WHERE username = ?
  `).run(username);

    db.prepare(`
    DELETE FROM users
    WHERE username = ?
  `).run(username);

    res.json({
        message: "Kullanıcı silindi.",
        deletedWorkouts: deletedWorkouts.changes
    });
});

app.put("/api/admin/users/:username/password", authenticateToken, requireAdmin, function (req, res) {
    const { username } = req.params;
    const { password } = req.body;

    if (!password) {
        return res.status(400).json({
            message: "Yeni şifre zorunludur."
        });
    }

    const existingUser = db.prepare(`
    SELECT * FROM users
    WHERE username = ?
  `).get(username);

    if (!existingUser) {
        return res.status(404).json({
            message: "Kullanıcı bulunamadı."
        });
    }

    const passwordHash = bcrypt.hashSync(password, 10);

    db.prepare(`
    UPDATE users
    SET passwordHash = ?
    WHERE username = ?
  `).run(passwordHash, username);

    res.json({
        message: "Şifre güncellendi."
    });
});

app.get("/api/workouts/:username", authenticateToken, function (req, res) {
    const { username } = req.params;

    if (req.user.username !== username) {
        const approvedShare = db.prepare(`
      SELECT id FROM shareRequests
      WHERE requester = ? AND owner = ? AND status = 'approved'
    `).get(req.user.username, username);

        if (!approvedShare) {
            return res.status(403).json({
                message: "Bu kullanıcının kayıtlarına erişemezsin."
            });
        }
    }

    const workouts = db.prepare(`
    SELECT * FROM workouts
    WHERE username = ?
    ORDER BY date DESC
  `).all(username);

    res.json(workouts);
});

app.post("/api/workouts", authenticateToken, function (req, res) {
    const {
        username,
        exercise,
        weightType,
        weight,
        sets,
        reps,
        date,
        note
    } = req.body;

    if (!username || !exercise || !weightType || !weight || !sets || !reps || !date) {
        return res.status(400).json({
            message: "Zorunlu alanlar eksik."
        });
    }

    if (req.user.username !== username) {
        return res.status(403).json({
            message: "Başka kullanıcı adına kayıt ekleyemezsin."
        });
    }

    const id = crypto.randomUUID();

  const workout = {
    id,
    username,
    exercise,
    weightType,
    weight,
    weightValue: parseWeightValue(weight),
    sets,
    reps,
    date,
    note: note || ""
  };

  db.prepare(`
    INSERT INTO workouts (
      id,
      username,
      exercise,
      weightType,
      weight,
      weightValue,
      sets,
      reps,
      date,
      note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    workout.id,
    workout.username,
    workout.exercise,
    workout.weightType,
    workout.weight,
    workout.weightValue,
    workout.sets,
    workout.reps,
    workout.date,
    workout.note
  );

  res.status(201).json(workout);
});

app.put("/api/workouts/:id", authenticateToken, function (req, res) {
    const { id } = req.params;

    const {
        exercise,
        weightType,
        weight,
        sets,
        reps,
        date,
        note
    } = req.body;

    if (!exercise || !weightType || !weight || !sets || !reps || !date) {
        return res.status(400).json({
            message: "Zorunlu alanlar eksik."
        });
    }

    const existingWorkout = db.prepare(`
    SELECT * FROM workouts
    WHERE id = ?
  `).get(id);

    if (!existingWorkout) {
        return res.status(404).json({
            message: "Kayıt bulunamadı."
        });
    } if (existingWorkout.username !== req.user.username) {
        return res.status(403).json({
            message: "Bu kaydı güncelleyemezsin."
        });
    }




  db.prepare(`
    UPDATE workouts
    SET
      exercise = ?,
      weightType = ?,
      weight = ?,
      weightValue = ?,
      sets = ?,
      reps = ?,
      date = ?,
      note = ?
    WHERE id = ?
  `).run(
    exercise,
    weightType,
    weight,
    parseWeightValue(weight),
    sets,
    reps,
    date,
    note || "",
    id
  );

  const updatedWorkout = db.prepare(`
    SELECT * FROM workouts
    WHERE id = ?
  `).get(id);

  res.json(updatedWorkout);
});

app.delete("/api/workouts/:id", authenticateToken, function (req, res) {
    const { id } = req.params;

    const existingWorkout = db.prepare(`
    SELECT * FROM workouts
    WHERE id = ?
  `).get(id);

    if (!existingWorkout) {
        return res.status(404).json({
            message: "Silinecek kayıt bulunamadı."
        });
    }

    if (existingWorkout.username !== req.user.username) {
        return res.status(403).json({
            message: "Bu kaydı silemezsin."
        });
    }

    db.prepare(`
    DELETE FROM workouts
    WHERE id = ?
  `).run(id);

    res.json({
        message: "Kayıt silindi."
    });
});

app.put("/api/me/password", authenticateToken, function (req, res) {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
        return res.status(400).json({ message: "Mevcut ve yeni şifre zorunludur." });
    }

    if (newPassword.length < 6) {
        return res.status(400).json({ message: "Yeni şifre en az 6 karakter olmalı." });
    }

    const user = db.prepare(`
    SELECT * FROM users WHERE username = ?
  `).get(req.user.username);

    if (!user || !bcrypt.compareSync(currentPassword, user.passwordHash)) {
        return res.status(403).json({ message: "Mevcut şifre hatalı." });
    }

    const passwordHash = bcrypt.hashSync(newPassword, 10);

    db.prepare(`
    UPDATE users SET passwordHash = ? WHERE username = ?
  `).run(passwordHash, req.user.username);

    res.json({ message: "Şifren güncellendi." });
});

app.get("/api/exercises", authenticateToken, function (req, res) {
    // rowid sırası = ekleme sırası; kategoriler seed'deki dizilişini korur,
    // yeni eklenenler kendi kategorisinin sonuna düşer.
    const exercises = db.prepare(`
    SELECT id, name, category, movementType, videoFile FROM exercises
    ORDER BY rowid ASC
  `).all();

    res.json(exercises);
});

const VALID_MOVEMENT_TYPES = ["itme", "cekme"];

function cleanMovementType(value) {
    return VALID_MOVEMENT_TYPES.includes(value) ? value : null;
}

// Hareket eklemek bilerek admin'e kısıtlı değil — 4 kişilik grup, herkes
// salonda yeni alet görünce ekleyebilsin. Silme/düzenleme admin'de kalıyor.
app.post("/api/exercises", authenticateToken, function (req, res) {
    const name = (req.body.name || "").trim();
    const category = (req.body.category || "").trim();
    const movementType = cleanMovementType(req.body.movementType);

    if (!name || !category) {
        return res.status(400).json({
            message: "Hareket adı ve kategori zorunludur."
        });
    }

    const existing = db.prepare(`
    SELECT id FROM exercises WHERE name = ?
  `).get(name);

    if (existing) {
        return res.status(409).json({
            message: "Bu isimde bir hareket zaten var."
        });
    }

    const exercise = {
        id: crypto.randomUUID(),
        name,
        category,
        movementType
    };

    db.prepare(`
    INSERT INTO exercises (id, name, category, movementType) VALUES (?, ?, ?, ?)
  `).run(exercise.id, exercise.name, exercise.category, exercise.movementType);

    res.status(201).json(exercise);
});

// Var olan bir hareketin İtme/Çekme etiketini düzenler — admin-only, mevcut
// silme yetkisiyle aynı model (kataloğu "yönetmek" admin'in işi, "eklemek"
// herkesin işi kalıyor).
app.put("/api/admin/exercises/:id", authenticateToken, requireAdmin, function (req, res) {
    const { id } = req.params;
    const movementType = cleanMovementType(req.body.movementType);

    const existing = db.prepare(`
    SELECT id FROM exercises WHERE id = ?
  `).get(id);

    if (!existing) {
        return res.status(404).json({
            message: "Hareket bulunamadı."
        });
    }

    db.prepare(`
    UPDATE exercises SET movementType = ? WHERE id = ?
  `).run(movementType, id);

    res.json({
        message: "Hareket güncellendi.",
        movementType
    });
});

app.delete("/api/admin/exercises/:id", authenticateToken, requireAdmin, function (req, res) {
    const { id } = req.params;

    const existing = db.prepare(`
    SELECT id FROM exercises WHERE id = ?
  `).get(id);

    if (!existing) {
        return res.status(404).json({
            message: "Hareket bulunamadı."
        });
    }

    db.prepare(`
    DELETE FROM exercises WHERE id = ?
  `).run(id);

    // Eski antrenman kayıtları hareket adını metin olarak taşıdığı için
    // silinen hareketin geçmiş kayıtları etkilenmez, sadece listeden düşer.
    res.json({
        message: "Hareket silindi."
    });
});

const MEASUREMENT_FIELDS = ["weight", "arm", "chest", "waist", "hip", "leg"];

app.get("/api/measurements", authenticateToken, function (req, res) {
    // Vücut ölçümleri bilerek sadece sahibine açık — antrenman paylaşımı
    // onaylı arkadaşa açıkken, ölçümler kişiye özel kalıyor.
    const measurements = db.prepare(`
    SELECT * FROM measurements
    WHERE username = ?
    ORDER BY date ASC
  `).all(req.user.username);

    res.json(measurements);
});

app.post("/api/measurements", authenticateToken, function (req, res) {
    const date = (req.body.date || "").trim();

    if (!date) {
        return res.status(400).json({ message: "Tarih zorunludur." });
    }

    const values = {};
    let hasValue = false;

    MEASUREMENT_FIELDS.forEach(function (field) {
        const raw = req.body[field];

        if (raw === undefined || raw === null || String(raw).trim() === "") {
            values[field] = null;
            return;
        }

        const parsed = parseFloat(String(raw).replace(",", "."));

        if (Number.isNaN(parsed) || parsed <= 0) {
            values[field] = null;
            return;
        }

        values[field] = parsed;
        hasValue = true;
    });

    if (!hasValue) {
        return res.status(400).json({ message: "En az bir ölçüm girilmeli." });
    }

    const measurement = {
        id: crypto.randomUUID(),
        username: req.user.username,
        date,
        weight: values.weight,
        arm: values.arm,
        chest: values.chest,
        waist: values.waist,
        hip: values.hip,
        leg: values.leg
    };

    db.prepare(`
    INSERT INTO measurements (id, username, date, weight, arm, chest, waist, hip, leg)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
        measurement.id,
        measurement.username,
        measurement.date,
        measurement.weight,
        measurement.arm,
        measurement.chest,
        measurement.waist,
        measurement.hip,
        measurement.leg
    );

    res.status(201).json(measurement);
});

app.delete("/api/measurements/:id", authenticateToken, function (req, res) {
    const { id } = req.params;

    const existing = db.prepare(`
    SELECT * FROM measurements WHERE id = ?
  `).get(id);

    if (!existing) {
        return res.status(404).json({ message: "Ölçüm bulunamadı." });
    }

    if (existing.username !== req.user.username) {
        return res.status(403).json({ message: "Bu ölçümü silemezsin." });
    }

    db.prepare(`
    DELETE FROM measurements WHERE id = ?
  `).run(id);

    res.json({ message: "Ölçüm silindi." });
});

app.get("/api/share/overview", authenticateToken, function (req, res) {
    const me = req.user.username;

    const users = db.prepare(`
    SELECT username, name FROM users
    WHERE username != ?
    ORDER BY name ASC
  `).all(me);

    const outgoing = db.prepare(`
    SELECT id, owner, status FROM shareRequests
    WHERE requester = ?
  `).all(me);

    const outgoingByOwner = {};
    outgoing.forEach(function (row) {
        outgoingByOwner[row.owner] = row;
    });

    const incoming = db.prepare(`
    SELECT sr.id, sr.requester, u.name AS requesterName
    FROM shareRequests sr
    JOIN users u ON u.username = sr.requester
    WHERE sr.owner = ? AND sr.status = 'pending'
    ORDER BY u.name ASC
  `).all(me);

    const viewers = db.prepare(`
    SELECT sr.id, sr.requester, u.name AS requesterName
    FROM shareRequests sr
    JOIN users u ON u.username = sr.requester
    WHERE sr.owner = ? AND sr.status = 'approved'
    ORDER BY u.name ASC
  `).all(me);

    res.json({
        // Burada SADECE zaten bir ilişkin olan kullanıcılar dönüyor (istek
        // atmış/onaylanmış/reddedilmiş) — tüm kayıtlı kullanıcıların açık bir
        // listesi değil. Yeni/tanışmadığın birini bulmak için ayrı arama ucu var.
        users: users
            .map(function (user) {
                const request = outgoingByOwner[user.username];
                return {
                    username: user.username,
                    name: user.name,
                    status: request ? request.status : "none",
                    requestId: request ? request.id : null
                };
            })
            .filter(function (user) {
                return user.status !== "none";
            }),
        incoming,
        viewers
    });
});

// Tüm kullanıcı listesini açık göstermek yerine, tek tek kullanıcı adıyla
// (birebir eşleşme) arama. Kayıtlı kullanıcı sayısı küçük bir grup için bile
// "takip etmek istediğin kişiyi ara, listeyi gezme" ilkesini korur.
app.get("/api/share/search", authenticateToken, function (req, res) {
    const me = req.user.username;
    const query = (req.query.username || "").trim();

    if (!query) {
        return res.status(400).json({ message: "Kullanıcı adı girilmeli." });
    }

    if (query === me) {
        return res.status(400).json({ message: "Kendi adını arayamazsın." });
    }

    const user = db.prepare(`
    SELECT username, name FROM users WHERE username = ?
  `).get(query);

    if (!user) {
        return res.status(404).json({ message: "Kullanıcı bulunamadı." });
    }

    const existing = db.prepare(`
    SELECT id, status FROM shareRequests WHERE requester = ? AND owner = ?
  `).get(me, user.username);

    res.json({
        username: user.username,
        name: user.name,
        status: existing ? existing.status : "none",
        requestId: existing ? existing.id : null
    });
});

app.post("/api/share/requests", authenticateToken, function (req, res) {
    const me = req.user.username;
    const owner = (req.body.owner || "").trim();

    if (!owner) {
        return res.status(400).json({ message: "Kimin verisini görmek istediğin belirtilmeli." });
    }

    if (owner === me) {
        return res.status(400).json({ message: "Kendi verini zaten görüyorsun." });
    }

    const ownerUser = db.prepare(`
    SELECT username FROM users WHERE username = ?
  `).get(owner);

    if (!ownerUser) {
        return res.status(404).json({ message: "Kullanıcı bulunamadı." });
    }

    const existing = db.prepare(`
    SELECT * FROM shareRequests WHERE requester = ? AND owner = ?
  `).get(me, owner);

    if (existing) {
        if (existing.status === "approved") {
            return res.status(409).json({ message: "Zaten erişimin var." });
        }
        if (existing.status === "pending") {
            return res.status(409).json({ message: "İsteğin zaten beklemede." });
        }

        // Reddedilmiş istek yeniden gönderilebilir.
        db.prepare(`
      UPDATE shareRequests SET status = 'pending' WHERE id = ?
    `).run(existing.id);

        return res.json({ id: existing.id, status: "pending" });
    }

    const id = crypto.randomUUID();

    db.prepare(`
    INSERT INTO shareRequests (id, requester, owner, status)
    VALUES (?, ?, ?, 'pending')
  `).run(id, me, owner);

    res.status(201).json({ id, status: "pending" });
});

app.put("/api/share/requests/:id", authenticateToken, function (req, res) {
    const { id } = req.params;
    const action = req.body.action;

    if (!["approve", "reject"].includes(action)) {
        return res.status(400).json({ message: "Geçersiz işlem." });
    }

    const request = db.prepare(`
    SELECT * FROM shareRequests WHERE id = ?
  `).get(id);

    if (!request) {
        return res.status(404).json({ message: "İstek bulunamadı." });
    }

    if (request.owner !== req.user.username) {
        return res.status(403).json({ message: "Bu isteği sadece veri sahibi yanıtlayabilir." });
    }

    const newStatus = action === "approve" ? "approved" : "rejected";

    db.prepare(`
    UPDATE shareRequests SET status = ? WHERE id = ?
  `).run(newStatus, id);

    res.json({ id, status: newStatus });
});

app.delete("/api/share/requests/:id", authenticateToken, function (req, res) {
    const { id } = req.params;

    const request = db.prepare(`
    SELECT * FROM shareRequests WHERE id = ?
  `).get(id);

    if (!request) {
        return res.status(404).json({ message: "İstek bulunamadı." });
    }

    // Veri sahibi erişimi geri alabilir, isteği atan da isteğini iptal edebilir.
    if (request.owner !== req.user.username && request.requester !== req.user.username) {
        return res.status(403).json({ message: "Bu kaydı silme yetkin yok." });
    }

    db.prepare(`
    DELETE FROM shareRequests WHERE id = ?
  `).run(id);

    res.json({ message: "Kaldırıldı." });
});

app.get("/api/stats/weekly", authenticateToken, function (req, res) {
    function formatLocalDate(d) {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    }

    const now = new Date();
    const daysSinceMonday = (now.getDay() + 6) % 7;

    const monday = new Date(now);
    monday.setDate(now.getDate() - daysSinceMonday);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    const weekStart = formatLocalDate(monday);
    const weekEnd = formatLocalDate(sunday);

    // Sadece antrenman yapılan GÜN sayısı paylaşılıyor (aynı güne birden çok
    // hareket girilse de 1 sayılır); kimsenin ağırlık/detay verisi görünmüyor.
    const stats = db.prepare(`
    SELECT
      u.username,
      u.name,
      COUNT(DISTINCT w.date) AS workoutDays
    FROM users u
    LEFT JOIN workouts w
      ON w.username = u.username
     AND w.date BETWEEN ? AND ?
    GROUP BY u.username
    ORDER BY workoutDays DESC, u.name ASC
  `).all(weekStart, weekEnd);

    res.json({
        weekStart,
        weekEnd,
        stats
    });
});

app.listen(3000, function () {
  console.log("Backend çalışıyor: http://localhost:3000");
});