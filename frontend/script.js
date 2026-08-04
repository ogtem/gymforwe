const API_URL = (location.hostname === "localhost" || location.hostname === "127.0.0.1")
    ? "http://localhost:3000/api"
    : "/api";

const loginScreen = document.getElementById("loginScreen");
const appScreen = document.getElementById("appScreen");

const loginForm = document.getElementById("loginForm");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const loginError = document.getElementById("loginError");

const activeUserName = document.getElementById("activeUserName");
const logoutBtn = document.getElementById("logoutBtn");

const form = document.getElementById("workoutForm");
const workoutList = document.getElementById("workoutList");
const submitButton = form.querySelector("button[type='submit']");

const weightTypeInput = document.getElementById("weightType");
const weightInput = document.getElementById("weight");

const progressSection = document.getElementById("progressSection");
const progressExerciseSelect = document.getElementById("progressExercise");
const progressChartContainer = document.getElementById("progressChart");

const exerciseSelect = document.getElementById("exercise");
const lastWorkoutHint = document.getElementById("lastWorkoutHint");

const weeklyStatsSection = document.getElementById("weeklyStatsSection");
const weeklyStatsList = document.getElementById("weeklyStatsList");

const entryCard = document.getElementById("entryCard");
const friendViewBanner = document.getElementById("friendViewBanner");
const friendViewText = document.getElementById("friendViewText");
const exitFriendViewBtn = document.getElementById("exitFriendViewBtn");
const workoutListTitle = document.getElementById("workoutListTitle");

const friendsSection = document.getElementById("friendsSection");
const incomingRequestsContainer = document.getElementById("incomingRequests");
const friendsListContainer = document.getElementById("friendsList");
const viewersListContainer = document.getElementById("viewersList");

const measurementSection = document.getElementById("measurementSection");
const measurementForm = document.getElementById("measurementForm");
const measurementChartArea = document.getElementById("measurementChartArea");
const metricChipsContainer = document.getElementById("metricChips");
const measurementChartContainer = document.getElementById("measurementChart");
const measurementListContainer = document.getElementById("measurementList");

const tabBar = document.getElementById("tabBar");
const statWeekEl = document.getElementById("statWeek");
const statStreakEl = document.getElementById("statStreak");
const statMonthEl = document.getElementById("statMonth");

const calendarSection = document.getElementById("calendarSection");
const calendarTitle = document.getElementById("calendarTitle");
const calendarGrid = document.getElementById("calendarGrid");
const calendarPrevBtn = document.getElementById("calendarPrev");
const calendarNextBtn = document.getElementById("calendarNext");

const exercisePanel = document.getElementById("exercisePanel");
const addExerciseForm = document.getElementById("addExerciseForm");
const newExerciseCategoryInput = document.getElementById("newExerciseCategory");
const newExerciseNameInput = document.getElementById("newExerciseName");
const categoryOptionsDatalist = document.getElementById("categoryOptions");
const exerciseListContainer = document.getElementById("exerciseList");
const exerciseDeleteWrapper = document.getElementById("exerciseDeleteWrapper");

const adminPanel = document.getElementById("adminPanel");
const addUserForm = document.getElementById("addUserForm");
const newUsernameInput = document.getElementById("newUsername");
const newNameInput = document.getElementById("newName");
const newPasswordInput = document.getElementById("newPassword");
const newRoleInput = document.getElementById("newRole");
const adminUserList = document.getElementById("adminUserList");



let activeUser = JSON.parse(localStorage.getItem("activeUser")) || null;

// Token süresi dolduğunda (7 gün) backend her authenticated isteğe
// 401/403 dönüyor ama ~20 farklı fetch çağrı yeri bunu ayrı ayrı ele almıyordu
// (genel "işlem başarısız" mesajı basıp kullanıcıyı login ekranına atmıyordu).
// fetch'i burada tek yerden sarmalayıp, sadece Authorization header'lı
// isteklerde backend'in token-geçersiz mesajlarını yakalayıp otomatik
// çıkış yapıyoruz — diğer 403'ler (yanlış şifre, yetki yok, sahiplik) bu
// iki mesaja denk gelmediği için etkilenmiyor.
const nativeFetch = window.fetch.bind(window);
const SESSION_EXPIRED_MESSAGES = ["Token bulunamadı.", "Token geçersiz veya süresi dolmuş."];

window.fetch = async function (input, init) {
    const response = await nativeFetch(input, init);
    const hasAuthHeader = !!(init && init.headers && init.headers["Authorization"]);

    if (hasAuthHeader && (response.status === 401 || response.status === 403)) {
        try {
            const data = await response.clone().json();
            if (data && SESSION_EXPIRED_MESSAGES.includes(data.message)) {
                handleSessionExpired();
            }
        } catch (error) {
            // Gövde JSON değilse sessizce geç — çağıran yer kendi hata mesajını gösterir.
        }
    }

    return response;
};

function handleSessionExpired() {
    if (!activeUser) {
        return;
    }

    logout();
    loginError.textContent = "Oturumun süresi doldu, lütfen tekrar giriş yap.";
}

let workouts = [];
let exercises = [];
let editingId = null;
let viewingUsername = null; // null = kendi kayıtların; dolu = arkadaş görünümü
let calendarDate = new Date();
let lastWorkoutForFill = null;
let measurements = [];

// Renkler CSS değişkeni olarak style.css'te iki tema için ayrı tanımlı;
// sıralama sabit (renk körlüğü güvenliği için doğrulanmış sıra, değiştirme).
const MEASUREMENT_METRICS = [
    { key: "weight", label: "Kilo", unit: "kg", color: "var(--m-weight)" },
    { key: "arm", label: "Pazı", unit: "cm", color: "var(--m-arm)" },
    { key: "chest", label: "Göğüs", unit: "cm", color: "var(--m-chest)" },
    { key: "waist", label: "Bel", unit: "cm", color: "var(--m-waist)" },
    { key: "hip", label: "Basen", unit: "cm", color: "var(--m-hip)" },
    { key: "leg", label: "Bacak", unit: "cm", color: "var(--m-leg)" }
];

let activeMetrics = new Set(["weight"]);

document.getElementById("date").valueAsDate = new Date();

function switchTab(name) {
    document.querySelectorAll(".tab-view").forEach(function (view) {
        view.classList.toggle("hidden", view.id !== `view-${name}`);
    });

    document.querySelectorAll(".tab-btn").forEach(function (btn) {
        btn.classList.toggle("active", btn.dataset.tab === name);
    });

    window.scrollTo({ top: 0 });
}

document.querySelectorAll(".tab-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
        switchTab(btn.dataset.tab);
    });
});

function renderTodayStats() {
    if (viewingUsername) {
        return; // arkadaş görünümünde kendi istatistiklerin güncellenmez
    }

    const workoutDays = new Set(workouts.map(function (w) { return w.date; }));

    const now = new Date();
    const daysSinceMonday = (now.getDay() + 6) % 7;
    const monday = new Date(now);
    monday.setDate(now.getDate() - daysSinceMonday);

    let weekCount = 0;
    for (let i = 0; i < 7; i++) {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        if (d <= now && workoutDays.has(formatLocalDateKey(d))) {
            weekCount++;
        }
    }

    let monthCount = 0;
    workoutDays.forEach(function (key) {
        if (key.startsWith(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`)) {
            monthCount++;
        }
    });

    // Seri: bugünden (bugün yoksa dünden) geriye kesintisiz antrenman günü.
    let streak = 0;
    const cursor = new Date(now);
    if (!workoutDays.has(formatLocalDateKey(cursor))) {
        cursor.setDate(cursor.getDate() - 1);
    }
    while (workoutDays.has(formatLocalDateKey(cursor))) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
    }

    statWeekEl.textContent = weekCount;
    statStreakEl.textContent = streak;
    statMonthEl.textContent = monthCount;
}

function saveActiveUser() {
    if (activeUser) {
        localStorage.setItem("activeUser", JSON.stringify(activeUser));
    } else {
        localStorage.removeItem("activeUser");
    }
}

function showLoginScreen() {
    loginScreen.classList.remove("hidden");
    appScreen.classList.add("hidden");
}

function showAppScreen() {
    loginScreen.classList.add("hidden");
    appScreen.classList.remove("hidden");

    activeUserName.textContent = activeUser.name;
    renderWorkouts();
    loadExercises();
    loadShareOverview();
    loadMeasurements();

    calendarSection.classList.remove("hidden");
    friendsSection.classList.remove("hidden");
    measurementSection.classList.remove("hidden");
    document.getElementById("measureDate").valueAsDate = new Date();

    // Hareket ekleme paneli herkese açık; sadece silme listesi admin'e özel.
    exercisePanel.classList.remove("hidden");

    if (activeUser.role === "admin") {
        adminPanel.classList.remove("hidden");
        loadAdminUsers();
    } else {
        adminPanel.classList.add("hidden");
    }
}

function enterFriendView(username, name) {
    viewingUsername = username;

    friendViewText.textContent = `Şu an ${name} adlı arkadaşının kayıtlarına bakıyorsun.`;
    friendViewBanner.classList.remove("hidden");
    workoutListTitle.textContent = `${name} — Antrenman Geçmişi`;

    // Arkadaş verisi İlerleme sekmesinde gösterilir; gezinme kilitlenir.
    switchTab("progress");
    tabBar.classList.add("hidden");

    // Arkadaş verisine kayıt eklenemez/yönetilemez; ilgili kartlar gizlenir.
    // Vücut ölçümleri kişiye özel olduğundan arkadaş görünümünde tamamen kapalı.
    entryCard.classList.add("hidden");
    friendsSection.classList.add("hidden");
    exercisePanel.classList.add("hidden");
    adminPanel.classList.add("hidden");
    measurementSection.classList.add("hidden");

    calendarDate = new Date();
    loadWorkouts();

    window.scrollTo({ top: 0, behavior: "smooth" });
}

function exitFriendView() {
    viewingUsername = null;

    friendViewBanner.classList.add("hidden");
    workoutListTitle.textContent = "Antrenman Geçmişi";

    tabBar.classList.remove("hidden");
    switchTab("friends");

    entryCard.classList.remove("hidden");
    friendsSection.classList.remove("hidden");
    exercisePanel.classList.remove("hidden");
    measurementSection.classList.remove("hidden");

    if (activeUser && activeUser.role === "admin") {
        adminPanel.classList.remove("hidden");
    }

    calendarDate = new Date();
    loadWorkouts();
}

async function login(username, password) {
    try {
        const response = await fetch(`${API_URL}/login`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                username,
                password
            })
        });

        const data = await response.json();

        if (!response.ok) {
            loginError.textContent = data.message || "Kullanıcı adı veya şifre hatalı.";
            return;
        }

        activeUser = data;

        loginError.textContent = "";
        saveActiveUser();

        await loadWorkouts();
        showAppScreen();
    } catch (error) {
        loginError.textContent = "Backend bağlantısı kurulamadı.";
        console.error(error);
    }
}

function logout() {
    activeUser = null;
    workouts = [];
    editingId = null;

    saveActiveUser();

    loginForm.reset();
    loginError.textContent = "";

    submitButton.textContent = "Kaydet";
    form.reset();

    weightTypeInput.value = "kg";
    updateWeightInputByType();

    lastWorkoutHint.classList.add("hidden");
    weeklyStatsSection.classList.add("hidden");
    weeklyStatsList.innerHTML = "";
    exercisePanel.classList.add("hidden");
    exercises = [];

    viewingUsername = null;
    calendarDate = new Date();
    lastWorkoutForFill = null;
    measurements = [];
    activeMetrics = new Set(["weight"]);
    measurementSection.classList.add("hidden");
    measurementChartArea.classList.add("hidden");
    measurementListContainer.innerHTML = "";
    measurementForm.reset();
    friendViewBanner.classList.add("hidden");
    workoutListTitle.textContent = "Antrenman Geçmişi";
    tabBar.classList.remove("hidden");
    switchTab("today");
    entryCard.classList.remove("hidden");
    calendarSection.classList.add("hidden");
    friendsSection.classList.add("hidden");
    incomingRequestsContainer.innerHTML = "";
    friendsListContainer.innerHTML = "";
    viewersListContainer.innerHTML = "";

    document.getElementById("date").valueAsDate = new Date();

    showLoginScreen();
}

async function loadWorkouts() {
    if (!activeUser) {
        workouts = [];
        renderWorkouts();
        return;
    }

    const targetUsername = viewingUsername || activeUser.username;

    try {
        const response = await fetch(`${API_URL}/workouts/${targetUsername}`, {
            headers: {
                "Authorization": `Bearer ${activeUser.token}`
            }
        });

        if (!response.ok) {
            throw new Error("Kayıtlar alınamadı.");
        }

        workouts = await response.json();
        renderWorkouts();
        loadWeeklyStats();
    } catch (error) {
        workoutList.innerHTML = "<p>Kayıtlar yüklenirken hata oluştu.</p>";
        console.error(error);
    }
}


async function loadExercises() {
    if (!activeUser) {
        return;
    }

    try {
        const response = await fetch(`${API_URL}/exercises`, {
            headers: {
                "Authorization": `Bearer ${activeUser.token}`
            }
        });

        if (!response.ok) {
            throw new Error("Hareket listesi alınamadı.");
        }

        exercises = await response.json();
        rebuildExerciseSelect();
        populateCategoryDatalist();

        if (activeUser.role === "admin") {
            exerciseDeleteWrapper.classList.remove("hidden");
            renderExerciseAdmin();
        } else {
            exerciseDeleteWrapper.classList.add("hidden");
        }
    } catch (error) {
        // Fetch başarısız olursa index.html'deki statik liste yedek olarak kalır.
        console.error(error);
    }
}

function groupExercisesByCategory() {
    const grouped = new Map();

    exercises.forEach(function (exercise) {
        if (!grouped.has(exercise.category)) {
            grouped.set(exercise.category, []);
        }
        grouped.get(exercise.category).push(exercise);
    });

    return grouped;
}

function rebuildExerciseSelect() {
    if (exercises.length === 0) {
        return;
    }

    const previousValue = exerciseSelect.value;

    exerciseSelect.innerHTML = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Hareket seçiniz";
    exerciseSelect.appendChild(placeholder);

    groupExercisesByCategory().forEach(function (items, category) {
        const group = document.createElement("optgroup");
        group.label = category;

        items.forEach(function (exercise) {
            const option = document.createElement("option");
            option.value = exercise.name;
            option.textContent = exercise.name;
            group.appendChild(option);
        });

        exerciseSelect.appendChild(group);
    });

    if (previousValue && exercises.some(function (e) { return e.name === previousValue; })) {
        exerciseSelect.value = previousValue;
    }
}

function populateCategoryDatalist() {
    const categories = Array.from(groupExercisesByCategory().keys());

    categoryOptionsDatalist.innerHTML = "";
    categories.forEach(function (category) {
        const option = document.createElement("option");
        option.value = category;
        categoryOptionsDatalist.appendChild(option);
    });
}

function renderExerciseAdmin() {
    exerciseListContainer.innerHTML = "";

    groupExercisesByCategory().forEach(function (items, category) {
        const heading = document.createElement("p");
        heading.className = "exercise-category";
        heading.textContent = category;
        exerciseListContainer.appendChild(heading);

        items.forEach(function (exercise) {
            const item = document.createElement("div");
            item.className = "exercise-item";

            item.innerHTML = `
                <span>${escapeHTML(exercise.name)}</span>
                <button type="button" class="delete-btn exercise-delete-btn" onclick="deleteExercise('${exercise.id}')">Sil</button>
            `;

            exerciseListContainer.appendChild(item);
        });
    });
}

async function deleteExercise(id) {
    if (!activeUser || activeUser.role !== "admin") {
        alert("Bu işlem için admin yetkisi gerekli.");
        return;
    }

    const exercise = exercises.find(function (item) {
        return item.id === id;
    });

    const confirmed = confirm(`"${exercise ? exercise.name : "Bu hareket"}" listeden silinsin mi? Geçmiş antrenman kayıtları etkilenmez.`);

    if (!confirmed) {
        return;
    }

    try {
        const response = await fetch(`${API_URL}/admin/exercises/${id}`, {
            method: "DELETE",
            headers: {
                "Authorization": `Bearer ${activeUser.token}`
            }
        });

        const data = await response.json();

        if (!response.ok) {
            alert(data.message || "Hareket silinemedi.");
            return;
        }

        await loadExercises();
    } catch (error) {
        alert("Hareket silinirken hata oluştu.");
        console.error(error);
    }
}

async function loadAdminUsers() {
    if (!activeUser || activeUser.role !== "admin") {
        return;
    }

    try {
        const response = await fetch(`${API_URL}/admin/users`, {
            headers: {
                "Authorization": `Bearer ${activeUser.token}`
            }
        });

        if (!response.ok) {
            throw new Error("Kullanıcılar alınamadı.");
        }

        const users = await response.json();
        renderAdminUsers(users);
    } catch (error) {
        adminUserList.innerHTML = "<p>Kullanıcılar yüklenirken hata oluştu.</p>";
        console.error(error);
    }
}

function renderAdminUsers(users) {
    adminUserList.innerHTML = "";

    if (users.length === 0) {
        adminUserList.innerHTML = "<p>Kayıtlı kullanıcı yok.</p>";
        return;
    }

    users.forEach(function (user) {
        const item = document.createElement("div");
        item.className = "admin-user-item";

        const safeUsername = escapeHTML(user.username);
        const safeName = escapeHTML(user.name);
        const safeRole = escapeHTML(user.role);

        item.innerHTML = `
            <div class="admin-user-info">
                <strong>${safeName}</strong>
                <span>Kullanıcı adı: ${safeUsername}</span>
                <span>Rol: ${safeRole}</span>
            </div>

            <div class="admin-user-actions">
                <button type="button" class="edit-btn" onclick="changeUserPassword('${safeUsername}')">
                    Şifre Değiştir
                </button>

                ${activeUser.username !== user.username
                ? `<button type="button" class="delete-btn" onclick="deleteUser('${safeUsername}')">
                            Kullanıcı Sil
                           </button>`
                : ""
            }
            </div>
        `;

        adminUserList.appendChild(item);
    });
}

function escapeHTML(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function formatDate(dateString) {
    const date = new Date(dateString);

    return date.toLocaleDateString("tr-TR", {
        day: "2-digit",
        month: "long",
        year: "numeric"
    });
}

function parseWeightValue(weightString) {
    const match = String(weightString).match(/-?\d+(\.\d+)?/);
    return match ? parseFloat(match[0]) : NaN;
}

function getExerciseNames() {
    const names = new Set(workouts.map(function (workout) {
        return workout.exercise;
    }));

    return Array.from(names).sort(function (a, b) {
        return a.localeCompare(b, "tr");
    });
}

function populateProgressExerciseSelect() {
    const exercises = getExerciseNames();

    if (exercises.length === 0) {
        progressSection.classList.add("hidden");
        progressExerciseSelect.innerHTML = "";
        return;
    }

    progressSection.classList.remove("hidden");

    const previousValue = progressExerciseSelect.value;

    progressExerciseSelect.innerHTML = "";

    exercises.forEach(function (exercise) {
        const option = document.createElement("option");
        option.value = exercise;
        option.textContent = exercise;
        progressExerciseSelect.appendChild(option);
    });

    if (exercises.includes(previousValue)) {
        progressExerciseSelect.value = previousValue;
    }
}

function renderProgressChart() {
    const selectedExercise = progressExerciseSelect.value;

    if (!selectedExercise) {
        progressChartContainer.innerHTML = "";
        return;
    }

    const points = workouts
        .filter(function (workout) {
            return workout.exercise === selectedExercise;
        })
        .map(function (workout) {
            return {
                date: workout.date,
                value: workout.weightValue != null
                    ? workout.weightValue
                    : parseWeightValue(workout.weight)
            };
        })
        .filter(function (point) {
            return !Number.isNaN(point.value);
        })
        .sort(function (a, b) {
            return new Date(a.date) - new Date(b.date);
        });

    if (points.length < 2) {
        progressChartContainer.innerHTML = "<p>Bu hareket için grafik çizilebilmesi adına en az 2 sayısal kayıt gerekiyor.</p>";
        return;
    }

    const width = 520;
    const height = 240;
    const margin = 16;

    const chartWidth = width - margin * 2;
    const chartHeight = height - margin * 2;

    const values = points.map(function (point) {
        return point.value;
    });

    let minValue = Math.min.apply(null, values);
    let maxValue = Math.max.apply(null, values);

    if (minValue === maxValue) {
        minValue -= 1;
        maxValue += 1;
    } else {
        const padding = (maxValue - minValue) * 0.15;
        minValue -= padding;
        maxValue += padding;
    }

    function xForIndex(index) {
        return margin + (points.length === 1 ? 0 : (index / (points.length - 1)) * chartWidth);
    }

    function yForValue(value) {
        return margin + chartHeight - ((value - minValue) / (maxValue - minValue)) * chartHeight;
    }

    const linePoints = points
        .map(function (point, index) {
            return `${xForIndex(index)},${yForValue(point.value)}`;
        })
        .join(" ");

    // Çizginin altını yumuşak degrade ile doldurmak için kapalı poligon.
    const areaPoints = `${xForIndex(0)},${height - margin} ${linePoints} ${xForIndex(points.length - 1)},${height - margin}`;

    const gridlines = [0.25, 0.5, 0.75]
        .map(function (t) {
            const y = margin + (height - margin * 2) * t;
            return `<line class="chart-gridline" x1="${margin}" y1="${y}" x2="${width - margin}" y2="${y}" />`;
        })
        .join("");

    const circles = points
        .map(function (point, index) {
            const x = xForIndex(index);
            const y = yForValue(point.value);
            const isLast = index === points.length - 1;

            return `
                <circle cx="${x}" cy="${y}" r="${isLast ? 7 : 5}" class="chart-dot">
                    <title>${escapeHTML(formatDate(point.date))} — ${escapeHTML(point.value)}</title>
                </circle>
            `;
        })
        .join("");

    // Son noktanın değeri doğrudan etiketlenir (seçici etiketleme).
    const last = points[points.length - 1];
    const lastX = xForIndex(points.length - 1);
    const lastY = yForValue(last.value);
    const labelAnchor = points.length === 1 ? "middle" : "end";
    const lastLabel = `<text class="chart-value-label" x="${lastX}" y="${Math.max(lastY - 14, 14)}" text-anchor="${labelAnchor}">${escapeHTML(last.value)}</text>`;

    const firstDateLabel = formatDate(points[0].date);
    const lastDateLabel = formatDate(points[points.length - 1].date);

    // Eksen/tarih etiketleri SVG dışında normal HTML — küçük ekranda
    // grafik daralsa bile yazı boyutu sabit kalır.
    progressChartContainer.innerHTML = `
        <div class="progress-chart-body">
            <div class="progress-chart-axis">
                <span>${escapeHTML(maxValue.toFixed(1))}</span>
                <span>${escapeHTML(minValue.toFixed(1))}</span>
            </div>

            <svg viewBox="0 0 ${width} ${height}" class="progress-svg" role="img" aria-label="${escapeHTML(selectedExercise)} ilerleme grafiği">
                <defs>
                    <linearGradient id="progressArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" class="chart-area-top" />
                        <stop offset="1" class="chart-area-bottom" />
                    </linearGradient>
                </defs>
                ${gridlines}
                <line class="chart-baseline" x1="${margin}" y1="${height - margin}" x2="${width - margin}" y2="${height - margin}" />
                <polygon points="${areaPoints}" fill="url(#progressArea)" />
                <polyline points="${linePoints}" class="chart-line" />
                ${circles}
                ${lastLabel}
            </svg>
        </div>

        <div class="progress-chart-dates">
            <span>${escapeHTML(firstDateLabel)}</span>
            <span>${escapeHTML(lastDateLabel)}</span>
        </div>
    `;
}

async function loadMeasurements() {
    if (!activeUser) {
        return;
    }

    try {
        const response = await fetch(`${API_URL}/measurements`, {
            headers: {
                "Authorization": `Bearer ${activeUser.token}`
            }
        });

        if (!response.ok) {
            throw new Error("Ölçümler alınamadı.");
        }

        measurements = await response.json();
        renderMeasurements();
    } catch (error) {
        console.error(error);
    }
}

function metricsWithData() {
    return MEASUREMENT_METRICS.filter(function (metric) {
        return measurements.some(function (m) {
            return m[metric.key] != null;
        });
    });
}

function renderMeasurements() {
    const available = metricsWithData();

    if (available.length === 0) {
        measurementChartArea.classList.add("hidden");
        measurementListContainer.innerHTML = "";
        return;
    }

    measurementChartArea.classList.remove("hidden");

    // Verisi olmayan metrikler seçimden düşer; hiç seçim kalmazsa ilki seçilir.
    activeMetrics = new Set(Array.from(activeMetrics).filter(function (key) {
        return available.some(function (metric) { return metric.key === key; });
    }));

    if (activeMetrics.size === 0) {
        activeMetrics.add(available[0].key);
    }

    metricChipsContainer.innerHTML = "";

    available.forEach(function (metric) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "metric-chip" + (activeMetrics.has(metric.key) ? " active" : "");
        chip.textContent = metric.label;
        chip.style.setProperty("--chip-color", metric.color);

        chip.addEventListener("click", function () {
            if (activeMetrics.has(metric.key)) {
                if (activeMetrics.size === 1) {
                    return; // son seri kapatılamaz, grafik boş kalmasın
                }
                activeMetrics.delete(metric.key);
            } else {
                activeMetrics.add(metric.key);
            }
            renderMeasurements();
        });

        metricChipsContainer.appendChild(chip);
    });

    renderMeasurementChart();
    renderMeasurementList();
}

function renderMeasurementChart() {
    const activeList = MEASUREMENT_METRICS.filter(function (metric) {
        return activeMetrics.has(metric.key);
    });

    // Görünür serilerdeki tüm noktalar; ölçek sadece seçili serilere göre
    // hesaplanır ki tek metrik seçilince eğilim belirgin görünsün.
    const dates = Array.from(new Set(
        measurements
            .filter(function (m) {
                return activeList.some(function (metric) { return m[metric.key] != null; });
            })
            .map(function (m) { return m.date; })
    )).sort();

    if (dates.length === 0) {
        measurementChartContainer.innerHTML = "";
        return;
    }

    let minValue = Infinity;
    let maxValue = -Infinity;

    activeList.forEach(function (metric) {
        measurements.forEach(function (m) {
            if (m[metric.key] != null) {
                minValue = Math.min(minValue, m[metric.key]);
                maxValue = Math.max(maxValue, m[metric.key]);
            }
        });
    });

    if (minValue === maxValue) {
        minValue -= 1;
        maxValue += 1;
    } else {
        const padding = (maxValue - minValue) * 0.12;
        minValue -= padding;
        maxValue += padding;
    }

    const width = 520;
    const height = 240;
    const margin = 16;
    const chartWidth = width - margin * 2;
    const chartHeight = height - margin * 2;

    function xForDate(date) {
        const index = dates.indexOf(date);
        return margin + (dates.length === 1 ? chartWidth / 2 : (index / (dates.length - 1)) * chartWidth);
    }

    function yForValue(value) {
        return margin + chartHeight - ((value - minValue) / (maxValue - minValue)) * chartHeight;
    }

    let seriesSvg = "";

    activeList.forEach(function (metric) {
        const points = measurements
            .filter(function (m) { return m[metric.key] != null; })
            .sort(function (a, b) { return new Date(a.date) - new Date(b.date); });

        if (points.length === 0) {
            return;
        }

        const linePoints = points
            .map(function (m) { return `${xForDate(m.date)},${yForValue(m[metric.key])}`; })
            .join(" ");

        if (points.length > 1) {
            seriesSvg += `<polyline points="${linePoints}" class="chart-line thin" style="stroke: ${metric.color}" />`;
        }

        points.forEach(function (m) {
            seriesSvg += `
                <circle cx="${xForDate(m.date)}" cy="${yForValue(m[metric.key])}" r="5" class="chart-dot" style="fill: ${metric.color}">
                    <title>${escapeHTML(formatDate(m.date))} — ${escapeHTML(metric.label)}: ${escapeHTML(m[metric.key])} ${metric.unit}</title>
                </circle>
            `;
        });
    });

    const gridlines = [0.25, 0.5, 0.75]
        .map(function (t) {
            const y = margin + (height - margin * 2) * t;
            return `<line class="chart-gridline" x1="${margin}" y1="${y}" x2="${width - margin}" y2="${y}" />`;
        })
        .join("");

    measurementChartContainer.innerHTML = `
        <div class="progress-chart-body">
            <div class="progress-chart-axis">
                <span>${escapeHTML(maxValue.toFixed(1))}</span>
                <span>${escapeHTML(minValue.toFixed(1))}</span>
            </div>

            <svg viewBox="0 0 ${width} ${height}" class="progress-svg" role="img" aria-label="Vücut ölçümleri grafiği">
                ${gridlines}
                <line class="chart-baseline" x1="${margin}" y1="${height - margin}" x2="${width - margin}" y2="${height - margin}" />
                ${seriesSvg}
            </svg>
        </div>

        <div class="progress-chart-dates">
            <span>${escapeHTML(formatDate(dates[0]))}</span>
            <span>${escapeHTML(formatDate(dates[dates.length - 1]))}</span>
        </div>
    `;
}

function renderMeasurementList() {
    measurementListContainer.innerHTML = "";

    const recent = measurements.slice().sort(function (a, b) {
        return new Date(b.date) - new Date(a.date);
    }).slice(0, 5);

    recent.forEach(function (m) {
        const parts = MEASUREMENT_METRICS
            .filter(function (metric) { return m[metric.key] != null; })
            .map(function (metric) { return `${metric.label}: ${m[metric.key]} ${metric.unit}`; });

        const item = document.createElement("div");
        item.className = "measurement-item";

        item.innerHTML = `
            <div class="measurement-info">
                <strong>${escapeHTML(formatDate(m.date))}</strong>
                <span>${escapeHTML(parts.join(" · "))}</span>
            </div>
            <button type="button" class="delete-btn exercise-delete-btn" onclick="deleteMeasurement('${m.id}')">Sil</button>
        `;

        measurementListContainer.appendChild(item);
    });
}

async function deleteMeasurement(id) {
    const confirmed = confirm("Bu ölçüm silinsin mi?");

    if (!confirmed) {
        return;
    }

    try {
        const response = await fetch(`${API_URL}/measurements/${id}`, {
            method: "DELETE",
            headers: {
                "Authorization": `Bearer ${activeUser.token}`
            }
        });

        const data = await response.json();

        if (!response.ok) {
            alert(data.message || "Ölçüm silinemedi.");
            return;
        }

        await loadMeasurements();
    } catch (error) {
        alert("Ölçüm silinirken hata oluştu.");
        console.error(error);
    }
}

async function loadShareOverview() {
    if (!activeUser) {
        return;
    }

    try {
        const response = await fetch(`${API_URL}/share/overview`, {
            headers: {
                "Authorization": `Bearer ${activeUser.token}`
            }
        });

        if (!response.ok) {
            throw new Error("Arkadaş listesi alınamadı.");
        }

        renderShareOverview(await response.json());
    } catch (error) {
        console.error(error);
    }
}

function renderShareOverview(data) {
    incomingRequestsContainer.innerHTML = "";
    friendsListContainer.innerHTML = "";
    viewersListContainer.innerHTML = "";

    data.incoming.forEach(function (request) {
        const row = document.createElement("div");
        row.className = "incoming-request";

        row.innerHTML = `
            <span><strong>${escapeHTML(request.requesterName)}</strong> antrenmanlarını görmek istiyor.</span>
            <div class="incoming-request-actions">
                <button type="button" class="edit-btn" onclick="answerShareRequest('${request.id}', 'approve')">Onayla</button>
                <button type="button" class="delete-btn" onclick="answerShareRequest('${request.id}', 'reject')">Reddet</button>
            </div>
        `;

        incomingRequestsContainer.appendChild(row);
    });

    if (data.users.length === 0) {
        friendsListContainer.innerHTML = "<p>Başka kullanıcı yok.</p>";
    }

    data.users.forEach(function (user) {
        const row = document.createElement("div");
        row.className = "friend-item";

        let actionHtml = "";

        if (user.status === "approved") {
            actionHtml = `<button type="button" onclick="viewFriend('${escapeHTML(user.username)}', '${escapeHTML(user.name)}')">Görüntüle</button>`;
        } else if (user.status === "pending") {
            actionHtml = `<button type="button" class="secondary-btn" disabled>Beklemede</button>`;
        } else if (user.status === "rejected") {
            actionHtml = `<button type="button" class="secondary-btn" onclick="sendShareRequest('${escapeHTML(user.username)}')">Tekrar İste</button>`;
        } else {
            actionHtml = `<button type="button" onclick="sendShareRequest('${escapeHTML(user.username)}')">İstek Gönder</button>`;
        }

        row.innerHTML = `
            <span class="friend-name">${escapeHTML(user.name)}</span>
            ${actionHtml}
        `;

        friendsListContainer.appendChild(row);
    });

    if (data.viewers.length > 0) {
        const heading = document.createElement("p");
        heading.className = "viewers-heading";
        heading.textContent = "Senin kayıtlarını görebilenler:";
        viewersListContainer.appendChild(heading);

        data.viewers.forEach(function (viewer) {
            const row = document.createElement("div");
            row.className = "friend-item";

            row.innerHTML = `
                <span class="friend-name">${escapeHTML(viewer.requesterName)}</span>
                <button type="button" class="delete-btn" onclick="revokeShare('${viewer.id}', '${escapeHTML(viewer.requesterName)}')">Kaldır</button>
            `;

            viewersListContainer.appendChild(row);
        });
    }
}

async function sendShareRequest(owner) {
    try {
        const response = await fetch(`${API_URL}/share/requests`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${activeUser.token}`
            },
            body: JSON.stringify({ owner })
        });

        const data = await response.json();

        if (!response.ok) {
            alert(data.message || "İstek gönderilemedi.");
            return;
        }

        await loadShareOverview();
    } catch (error) {
        alert("İstek gönderilirken hata oluştu.");
        console.error(error);
    }
}

async function answerShareRequest(id, action) {
    try {
        const response = await fetch(`${API_URL}/share/requests/${id}`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${activeUser.token}`
            },
            body: JSON.stringify({ action })
        });

        const data = await response.json();

        if (!response.ok) {
            alert(data.message || "İşlem yapılamadı.");
            return;
        }

        await loadShareOverview();
    } catch (error) {
        alert("İşlem sırasında hata oluştu.");
        console.error(error);
    }
}

async function revokeShare(id, name) {
    const confirmed = confirm(`${name} artık kayıtlarını göremesin mi?`);

    if (!confirmed) {
        return;
    }

    try {
        const response = await fetch(`${API_URL}/share/requests/${id}`, {
            method: "DELETE",
            headers: {
                "Authorization": `Bearer ${activeUser.token}`
            }
        });

        const data = await response.json();

        if (!response.ok) {
            alert(data.message || "Kaldırılamadı.");
            return;
        }

        await loadShareOverview();
    } catch (error) {
        alert("Kaldırma sırasında hata oluştu.");
        console.error(error);
    }
}

function viewFriend(username, name) {
    enterFriendView(username, name);
}

function formatLocalDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function renderCalendar() {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();

    calendarTitle.textContent = new Date(year, month, 1).toLocaleDateString("tr-TR", {
        month: "long",
        year: "numeric"
    });

    const workoutDays = new Set(workouts.map(function (workout) {
        return workout.date;
    }));

    const todayKey = formatLocalDateKey(new Date());
    const firstDayIndex = (new Date(year, month, 1).getDay() + 6) % 7; // Pazartesi = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    calendarGrid.innerHTML = "";

    for (let i = 0; i < firstDayIndex; i++) {
        const empty = document.createElement("span");
        empty.className = "calendar-day empty";
        calendarGrid.appendChild(empty);
    }

    for (let day = 1; day <= daysInMonth; day++) {
        const key = formatLocalDateKey(new Date(year, month, day));
        const cell = document.createElement("span");

        cell.className = "calendar-day";
        cell.textContent = day;

        if (workoutDays.has(key)) {
            cell.classList.add("workout-day");
        }

        if (key === todayKey) {
            cell.classList.add("today");
        }

        calendarGrid.appendChild(cell);
    }
}

function updateLastWorkoutHint() {
    const exercise = exerciseSelect.value;

    if (!exercise) {
        lastWorkoutHint.classList.add("hidden");
        return;
    }

    const pastWorkouts = workouts
        .filter(function (workout) {
            return workout.exercise === exercise;
        })
        .sort(function (a, b) {
            return new Date(b.date) - new Date(a.date);
        });

    if (pastWorkouts.length === 0) {
        lastWorkoutForFill = null;
        lastWorkoutHint.textContent = "Bu hareket için önceki kaydın yok — ilk kayıt!";
    } else {
        const last = pastWorkouts[0];
        lastWorkoutForFill = last;

        lastWorkoutHint.innerHTML = `
            <span>Son: ${escapeHTML(formatDate(last.date))} — ${escapeHTML(last.weight)} · ${escapeHTML(last.sets)} set x ${escapeHTML(last.reps)} tekrar</span>
            <button type="button" class="fill-last-btn" onclick="fillLastWorkout()">Aynısını Doldur</button>
        `;
    }

    lastWorkoutHint.classList.remove("hidden");
}

function fillLastWorkout() {
    if (!lastWorkoutForFill) {
        return;
    }

    weightTypeInput.value = lastWorkoutForFill.weightType || "kg";
    updateWeightInputByType(false);

    if (weightTypeInput.value === "kg") {
        weightInput.value = String(lastWorkoutForFill.weight).replace(" kg", "");
    } else {
        weightInput.value = lastWorkoutForFill.weight;
    }

    document.getElementById("sets").value = lastWorkoutForFill.sets;
    document.getElementById("reps").value = lastWorkoutForFill.reps;
    // Tarih bugünde kalır, not doldurulmaz — istenirse elle değiştirilir.
}

async function loadWeeklyStats() {
    if (!activeUser) {
        return;
    }

    try {
        const response = await fetch(`${API_URL}/stats/weekly`, {
            headers: {
                "Authorization": `Bearer ${activeUser.token}`
            }
        });

        if (!response.ok) {
            throw new Error("Haftalık istatistik alınamadı.");
        }

        const data = await response.json();
        renderWeeklyStats(data.stats);
    } catch (error) {
        weeklyStatsSection.classList.add("hidden");
        console.error(error);
    }
}

function renderWeeklyStats(stats) {
    if (!stats || stats.length === 0) {
        weeklyStatsSection.classList.add("hidden");
        return;
    }

    weeklyStatsSection.classList.remove("hidden");
    weeklyStatsList.innerHTML = "";

    stats.forEach(function (stat) {
        const row = document.createElement("div");
        row.className = "weekly-stat-row" + (stat.username === activeUser.username ? " me" : "");

        const barPercent = Math.min(100, (stat.workoutDays / 7) * 100);

        row.innerHTML = `
            <span class="weekly-stat-name">${escapeHTML(stat.name)}</span>
            <div class="weekly-stat-bar">
                <div class="weekly-stat-fill" style="width: ${barPercent}%"></div>
            </div>
            <span class="weekly-stat-days">${escapeHTML(stat.workoutDays)} gün</span>
        `;

        weeklyStatsList.appendChild(row);
    });
}

function renderWorkouts() {
    populateProgressExerciseSelect();
    renderProgressChart();
    updateLastWorkoutHint();
    renderCalendar();
    renderTodayStats();

    workoutList.innerHTML = "";

    if (workouts.length === 0) {
        workoutList.innerHTML = "<p>Bu kullanıcı için henüz kayıt yok.</p>";
        return;
    }

    const groupedWorkouts = {};

    workouts.forEach(function (workout) {
        if (!groupedWorkouts[workout.date]) {
            groupedWorkouts[workout.date] = [];
        }

        groupedWorkouts[workout.date].push(workout);
    });

    const sortedDates = Object.keys(groupedWorkouts).sort(function (a, b) {
        return new Date(b) - new Date(a);
    });

    sortedDates.forEach(function (date) {
        const dateGroup = document.createElement("div");
        dateGroup.className = "date-group";

        const dateButton = document.createElement("button");
        dateButton.className = "date-button";
        dateButton.type = "button";
        dateButton.innerHTML = `
      <span>${formatDate(date)} (${groupedWorkouts[date].length} hareket)</span>
      <span class="date-arrow">▼</span>
    `;

        const dateContent = document.createElement("div");
        dateContent.className = "date-content hidden";

        groupedWorkouts[date].forEach(function (workout) {
            const item = document.createElement("div");
            item.className = "workout-item";

            item.innerHTML = `
        <div class="workout-info">
          <strong>${escapeHTML(workout.exercise)}</strong>
          <span>
            ${escapeHTML(workout.weight)} · ${escapeHTML(workout.sets)} set x ${escapeHTML(workout.reps)} tekrar
          </span>

          ${workout.note
                    ? `<p class="workout-note">${escapeHTML(workout.note)}</p>`
                    : ""
      }
        </div>

        ${viewingUsername
                    ? ""
                    : `<div class="action-buttons">
          <button class="edit-btn" onclick="editWorkout('${workout.id}')">Düzenle</button>
          <button class="delete-btn" onclick="deleteWorkout('${workout.id}')">Sil</button>
        </div>`
      }
      `;

            dateContent.appendChild(item);
        });

        dateButton.addEventListener("click", function () {
            dateContent.classList.toggle("hidden");
            dateButton.classList.toggle("active");
        });

        dateGroup.appendChild(dateButton);
        dateGroup.appendChild(dateContent);
        workoutList.appendChild(dateGroup);
    });
}

function editWorkout(id) {
    const workout = workouts.find(function (item) {
        return item.id === id;
    });

    if (!workout) {
        alert("Düzenlenecek kayıt bulunamadı.");
        return;
    }

    // Listeden silinmiş bir hareketin kaydı düzenlenirken seçim boş kalmasın
    // diye geçici bir option eklenir.
    const optionExists = Array.from(exerciseSelect.options).some(function (option) {
        return option.value === workout.exercise;
    });

    if (!optionExists) {
        const temporaryOption = document.createElement("option");
        temporaryOption.value = workout.exercise;
        temporaryOption.textContent = `${workout.exercise} (listeden kaldırılmış)`;
        exerciseSelect.appendChild(temporaryOption);
    }

    document.getElementById("exercise").value = workout.exercise;

    weightTypeInput.value = workout.weightType || "kg";
    updateWeightInputByType(false);

    if (weightTypeInput.value === "kg") {
        weightInput.value = workout.weight.replace(" kg", "");
    } else {
        weightInput.value = workout.weight;
    }

    document.getElementById("sets").value = workout.sets;
    document.getElementById("reps").value = workout.reps;
    document.getElementById("date").value = workout.date;
    document.getElementById("note").value = workout.note || "";

    editingId = id;
    submitButton.textContent = "Güncelle";

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

async function deleteWorkout(id) {
    try {
        const response = await fetch(`${API_URL}/workouts/${id}`, {
            method: "DELETE",
            headers: {
                "Authorization": `Bearer ${activeUser.token}`
            }
        });

        if (!response.ok) {
            throw new Error("Silme başarısız.");
        }

        if (editingId === id) {
            editingId = null;
            submitButton.textContent = "Kaydet";

            form.reset();
            weightTypeInput.value = "kg";
            updateWeightInputByType();

            document.getElementById("date").valueAsDate = new Date();
        }

        await loadWorkouts();
    } catch (error) {
        alert("Silme sırasında hata oluştu.");
        console.error(error);
    }
}

function updateWeightInputByType(clearValue = true) {
    if (weightTypeInput.value === "kg") {
        weightInput.type = "number";
        weightInput.placeholder = "Örn: 60";
    } else {
        weightInput.type = "text";
        weightInput.placeholder = "Örn: 3. bölme / 4. bölme / 7 kademe";
    }

    if (clearValue) {
        weightInput.value = "";
    }
}

weightTypeInput.addEventListener("change", function () {
    updateWeightInputByType();
});

progressExerciseSelect.addEventListener("change", function () {
    renderProgressChart();
});

exerciseSelect.addEventListener("change", function () {
    updateLastWorkoutHint();
});

calendarPrevBtn.addEventListener("click", function () {
    calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() - 1, 1);
    renderCalendar();
});

calendarNextBtn.addEventListener("click", function () {
    calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 1);
    renderCalendar();
});

exitFriendViewBtn.addEventListener("click", function () {
    exitFriendView();
});


usernameInput.addEventListener("input", function () {
    loginError.textContent = "";
});

passwordInput.addEventListener("input", function () {
    loginError.textContent = "";
});


loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const username = usernameInput.value.trim();
    const password = passwordInput.value.trim();

    await login(username, password);
});

logoutBtn.addEventListener("click", function () {
    logout();
});

addUserForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (!activeUser || activeUser.role !== "admin") {
        alert("Bu işlem için admin yetkisi gerekli.");
        return;
    }

    const newUser = {
        username: newUsernameInput.value.trim(),
        name: newNameInput.value.trim(),
        password: newPasswordInput.value.trim(),
        role: newRoleInput.value
    };

    try {
        const response = await fetch(`${API_URL}/admin/users`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${activeUser.token}`
            },
            body: JSON.stringify(newUser)
        });

        const data = await response.json();

        if (!response.ok) {
            alert(data.message || "Kullanıcı eklenemedi.");
            return;
        }

        addUserForm.reset();
        newRoleInput.value = "user";

        await loadAdminUsers();

        alert("Kullanıcı eklendi.");
    } catch (error) {
        alert("Kullanıcı eklenirken hata oluştu.");
        console.error(error);
    }
});

addExerciseForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (!activeUser) {
        alert("Önce giriş yapmalısın.");
        return;
    }

    const newExercise = {
        category: newExerciseCategoryInput.value.trim(),
        name: newExerciseNameInput.value.trim()
    };

    try {
        const response = await fetch(`${API_URL}/exercises`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${activeUser.token}`
            },
            body: JSON.stringify(newExercise)
        });

        const data = await response.json();

        if (!response.ok) {
            alert(data.message || "Hareket eklenemedi.");
            return;
        }

        addExerciseForm.reset();
        await loadExercises();
    } catch (error) {
        alert("Hareket eklenirken hata oluştu.");
        console.error(error);
    }
});

document.getElementById("passwordForm").addEventListener("submit", async function (event) {
    event.preventDefault();

    const passwordForm = event.target;
    const payload = {
        currentPassword: document.getElementById("currentPassword").value,
        newPassword: document.getElementById("newOwnPassword").value
    };

    try {
        const response = await fetch(`${API_URL}/me/password`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${activeUser.token}`
            },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (!response.ok) {
            alert(data.message || "Şifre değiştirilemedi.");
            return;
        }

        passwordForm.reset();
        alert("Şifren güncellendi. Yeni şifreni bir yere not etmeyi unutma!");
    } catch (error) {
        alert("Şifre değiştirilirken hata oluştu.");
        console.error(error);
    }
});

measurementForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (!activeUser) {
        alert("Önce giriş yapmalısın.");
        return;
    }

    const payload = {
        date: document.getElementById("measureDate").value,
        weight: document.getElementById("measureWeight").value,
        arm: document.getElementById("measureArm").value,
        chest: document.getElementById("measureChest").value,
        waist: document.getElementById("measureWaist").value,
        hip: document.getElementById("measureHip").value,
        leg: document.getElementById("measureLeg").value
    };

    try {
        const response = await fetch(`${API_URL}/measurements`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${activeUser.token}`
            },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (!response.ok) {
            alert(data.message || "Ölçüm kaydedilemedi.");
            return;
        }

        measurementForm.reset();
        document.getElementById("measureDate").valueAsDate = new Date();

        await loadMeasurements();
    } catch (error) {
        alert("Ölçüm kaydedilirken hata oluştu.");
        console.error(error);
    }
});

async function deleteUser(username) {
    if (!activeUser || activeUser.role !== "admin") {
        alert("Bu işlem için admin yetkisi gerekli.");
        return;
    }

    const confirmed = confirm(`${username} kullanıcısını silmek istediğine emin misin? Bu kullanıcının antrenman kayıtları da silinecek.`);

    if (!confirmed) {
        return;
    }

    try {
        const response = await fetch(`${API_URL}/admin/users/${username}`, {
            method: "DELETE",
            headers: {
                "Authorization": `Bearer ${activeUser.token}`
            }
        });

        const data = await response.json();

        if (!response.ok) {
            alert(data.message || "Kullanıcı silinemedi.");
            return;
        }

        await loadAdminUsers();

        alert("Kullanıcı silindi.");
    } catch (error) {
        alert("Kullanıcı silinirken hata oluştu.");
        console.error(error);
    }
}

async function changeUserPassword(username) {
    if (!activeUser || activeUser.role !== "admin") {
        alert("Bu işlem için admin yetkisi gerekli.");
        return;
    }

    const newPassword = prompt(`${username} kullanıcısı için yeni şifreyi gir:`);

    if (!newPassword) {
        return;
    }

    try {
        const response = await fetch(`${API_URL}/admin/users/${username}/password`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${activeUser.token}`
            },
            body: JSON.stringify({
                password: newPassword
            })
        });

        const data = await response.json();

        if (!response.ok) {
            alert(data.message || "Şifre değiştirilemedi.");
            return;
        }

        alert("Şifre güncellendi.");
    } catch (error) {
        alert("Şifre değiştirilirken hata oluştu.");
        console.error(error);
    }
}

form.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (!activeUser) {
        alert("Önce giriş yapmalısın.");
        return;
    }

    let weightValue = weightInput.value.trim();

    if (weightTypeInput.value === "kg") {
        weightValue = `${weightValue} kg`;
    }

    const workout = {
        username: activeUser.username,
        exercise: document.getElementById("exercise").value,
        weightType: weightTypeInput.value,
        weight: weightValue,
        sets: document.getElementById("sets").value,
        reps: document.getElementById("reps").value,
        date: document.getElementById("date").value,
        note: document.getElementById("note").value.trim()
    };

    try {
        if (editingId !== null) {
            const response = await fetch(`${API_URL}/workouts/${editingId}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${activeUser.token}`
                },
                body: JSON.stringify(workout)
            });

            if (!response.ok) {
                throw new Error("Güncelleme başarısız.");
            }

            editingId = null;
            submitButton.textContent = "Kaydet";
        } else {
            const response = await fetch(`${API_URL}/workouts`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${activeUser.token}`
                },
                body: JSON.stringify(workout)
            });

            if (!response.ok) {
                throw new Error("Kayıt başarısız.");
            }
        }

        await loadWorkouts();

        form.reset();
        weightTypeInput.value = "kg";
        updateWeightInputByType();
        updateLastWorkoutHint();

        document.getElementById("date").valueAsDate = new Date();
    } catch (error) {
        alert("Kayıt sırasında hata oluştu.");
        console.error(error);
    }
});

async function init() {
    updateWeightInputByType();

    if (activeUser) {
        await loadWorkouts();

        // loadWorkouts sırasında token süresi dolmuş çıkabilir (handleSessionExpired
        // activeUser'ı null'lar) — bu durumda login ekranının üzerine tekrar
        // app ekranını açmamak için burada yeniden kontrol ediyoruz.
        if (activeUser) {
            showAppScreen();
        }
    } else {
        showLoginScreen();
    }
}

// PWA: service worker sadece http(s) üzerinde çalışır (file:// ile
// index.html'e çift tıklanarak açılan local kullanımda sessizce atlanır).
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(function (error) {
        console.error("Service worker kaydedilemedi:", error);
    });
}

init();