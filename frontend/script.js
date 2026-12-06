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

const trainingSummarySection = document.getElementById("trainingSummarySection");
const summaryRangeContainer = document.getElementById("summaryRange");
const summaryVolumeEl = document.getElementById("summaryVolume");
const muscleBalanceListContainer = document.getElementById("muscleBalanceList");
const pushPullBalanceContainer = document.getElementById("pushPullBalance");

const exerciseHistoryContainer = document.getElementById("exerciseHistoryList");
const exerciseHistoryRangeContainer = document.getElementById("exerciseHistoryRange");

const exerciseSelect = document.getElementById("exercise");
const lastWorkoutHint = document.getElementById("lastWorkoutHint");

const exerciseVideoModal = document.getElementById("exerciseVideoModal");
const exerciseVideoBackdrop = document.getElementById("exerciseVideoBackdrop");
const exerciseVideoClose = document.getElementById("exerciseVideoClose");
const exerciseVideoTitle = document.getElementById("exerciseVideoTitle");
const exerciseVideoPlayer = document.getElementById("exerciseVideoPlayer");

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
const friendSearchForm = document.getElementById("friendSearchForm");
const friendSearchInput = document.getElementById("friendSearchInput");
const friendSearchResultContainer = document.getElementById("friendSearchResult");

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
const newExerciseMovementTypeSelect = document.getElementById("newExerciseMovementType");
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

// Hareketler sekmesi: her hareket adı için akordeon açık/kapalı durumu.
let exerciseHistoryState = {};
// Tarih aralığı filtresi: 0 | 7 | 30 | null (tüm zamanlar). Varsayılan son 30 gün.
let exerciseHistoryRangeDays = 30;

// Hareketler sekmesi ve Antrenman Özeti ortak kullanıyor (renderDateRangeChips
// üzerinden). "Bugün" (0) dahil — 0 falsy olduğu için cutoff hesaplaması
// getCutoffDateKey()'de `=== null` ile kontrol ediliyor, `0 ? ... : ...` tuzağına düşmüyor.
const EXERCISE_HISTORY_RANGES = [
    { days: 0, label: "Bugün" },
    { days: 7, label: "Son 7 gün" },
    { days: 30, label: "Son 30 gün" },
    { days: null, label: "Tüm Zamanlar" }
];

// Antrenman Özeti kartı (hacim/kas dengesi/itme-çekme) için ayrı, bağımsız
// tarih filtresi — Hareketler sekmesininkiyle aynı seçenekleri kullanır ama
// kendi state'i var, iki sekme birbirini etkilemez.
let summaryRangeDays = 30;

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

    // Seri: her gün spor önerilmediği için günlük değil HAFTALIK seri tutulur —
    // bu haftadan (hiç kayıt yoksa geçen haftadan) geriye, en az bir kayıt
    // girilen kesintisiz hafta sayısı.
    function weekHasWorkout(mondayDate) {
        for (let i = 0; i < 7; i++) {
            const d = new Date(mondayDate);
            d.setDate(mondayDate.getDate() + i);
            if (workoutDays.has(formatLocalDateKey(d))) {
                return true;
            }
        }
        return false;
    }

    let weekStreak = 0;
    const cursorMonday = new Date(monday);
    if (!weekHasWorkout(cursorMonday)) {
        cursorMonday.setDate(cursorMonday.getDate() - 7);
    }
    while (weekHasWorkout(cursorMonday)) {
        weekStreak++;
        cursorMonday.setDate(cursorMonday.getDate() - 7);
    }

    statWeekEl.textContent = weekCount;
    statStreakEl.textContent = weekStreak;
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
    exerciseHistoryState = {};
    exerciseHistoryRangeDays = 30;
    exerciseHistoryContainer.innerHTML = "";
    exerciseHistoryRangeContainer.innerHTML = "";
    summaryRangeDays = 30;
    summaryRangeContainer.innerHTML = "";
    summaryVolumeEl.textContent = "0 kg";
    muscleBalanceListContainer.innerHTML = "";
    pushPullBalanceContainer.innerHTML = "";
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
    friendSearchForm.reset();
    friendSearchResultContainer.innerHTML = "";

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

        // Hareketler sekmesi, Antrenman Özeti ve İlerleme grafiğinin İtme/Çekme
        // Hacmi serileri exercises kataloğundan okuyor; showAppScreen()
        // loadExercises()'ı await etmediği için ilk render'da katalog boş
        // olabilir — burada tazelenir.
        renderExerciseHistory();
        renderTrainingSummary();
        renderProgressChart();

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

            const movementType = exercise.movementType || "";

            item.innerHTML = `
                <span>${escapeHTML(exercise.name)}</span>
                <select class="exercise-movement-select" data-id="${escapeHTML(exercise.id)}">
                    <option value="" ${movementType === "" ? "selected" : ""}>Hariç</option>
                    <option value="itme" ${movementType === "itme" ? "selected" : ""}>İtme</option>
                    <option value="cekme" ${movementType === "cekme" ? "selected" : ""}>Çekme</option>
                </select>
                <button type="button" class="delete-btn exercise-delete-btn" onclick="deleteExercise('${exercise.id}')">Sil</button>
            `;

            exerciseListContainer.appendChild(item);
        });
    });

    exerciseListContainer.querySelectorAll(".exercise-movement-select").forEach(function (select) {
        select.addEventListener("change", function () {
            updateExerciseMovementType(select.dataset.id, select.value || null);
        });
    });
}

// Var olan bir hareketin İtme/Çekme etiketini değiştirir — ayrı bir "Kaydet"
// butonu yok, mevcut metric-chip tarzı anlık-kaydetme deseniyle tutarlı.
async function updateExerciseMovementType(id, movementType) {
    try {
        const response = await fetch(`${API_URL}/admin/exercises/${id}`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${activeUser.token}`
            },
            body: JSON.stringify({ movementType })
        });

        const data = await response.json();

        if (!response.ok) {
            alert(data.message || "Hareket güncellenemedi.");
            return;
        }

        await loadExercises();
    } catch (error) {
        alert("Hareket güncellenirken hata oluştu.");
        console.error(error);
    }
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

// Epley formülüyle tahmini tek-tekrar-maksimumu (1RM) — "Son: ..." oku ve
// REKOR tespiti artık ham ağırlık yerine bunu karşılaştırıyor, böylece
// 75kg×10 gibi bir kayıt 80kg×1'den daha yüksek 1RM verebiliyor.
// Tekrar sayısı okunamıyorsa (ya da 1 ise) ham ağırlığa düşer.
function estimateOneRepMax(weightValue, reps) {
    const repsNum = parseFloat(reps);

    if (weightValue == null || !Number.isFinite(repsNum) || repsNum <= 1) {
        return weightValue;
    }

    return weightValue * (1 + repsNum / 30);
}

function getExerciseNames() {
    const names = new Set(workouts.map(function (workout) {
        return workout.exercise;
    }));

    return Array.from(names).sort(function (a, b) {
        return a.localeCompare(b, "tr");
    });
}

// Grafik seçicide tekil hareketlerin yanında, tüm hareketlerden gün gün
// toplanan özet serileri de seçilebiliyor (bkz. computeDailyVolumeSeries).
const PROGRESS_SPECIAL_SERIES = [
    { id: "__toplam_hacim__", label: "Toplam Hacim", movementType: null },
    { id: "__itme_hacmi__", label: "İtme Hacmi", movementType: "itme" },
    { id: "__cekme_hacmi__", label: "Çekme Hacmi", movementType: "cekme" }
];

function populateProgressExerciseSelect() {
    const exerciseNames = getExerciseNames();

    if (exerciseNames.length === 0) {
        progressSection.classList.add("hidden");
        progressExerciseSelect.innerHTML = "";
        return;
    }

    progressSection.classList.remove("hidden");

    const previousValue = progressExerciseSelect.value;

    progressExerciseSelect.innerHTML = "";

    const summaryGroup = document.createElement("optgroup");
    summaryGroup.label = "Özet";
    PROGRESS_SPECIAL_SERIES.forEach(function (series) {
        const option = document.createElement("option");
        option.value = series.id;
        option.textContent = series.label;
        summaryGroup.appendChild(option);
    });
    progressExerciseSelect.appendChild(summaryGroup);

    const exerciseGroup = document.createElement("optgroup");
    exerciseGroup.label = "Hareketler";
    exerciseNames.forEach(function (exercise) {
        const option = document.createElement("option");
        option.value = exercise;
        option.textContent = exercise;
        exerciseGroup.appendChild(option);
    });
    progressExerciseSelect.appendChild(exerciseGroup);

    const validValues = PROGRESS_SPECIAL_SERIES.map(function (s) { return s.id; }).concat(exerciseNames);
    if (validValues.includes(previousValue)) {
        progressExerciseSelect.value = previousValue;
    }
}

// Seçilen hareketin değil, TÜM hareketlerin (ya da movementType filtreliyse
// sadece itme/çekme etiketli olanların) gün bazında toplam hacmini
// (ağırlık × set × tekrar) döner — ilerleme grafiğindeki "Özet" serileri için.
function computeDailyVolumeSeries(movementType) {
    const movementTypeByName = new Map();
    exercises.forEach(function (exercise) {
        movementTypeByName.set(exercise.name, exercise.movementType);
    });

    const volumeByDate = new Map();

    workouts.forEach(function (workout) {
        if (movementType && movementTypeByName.get(workout.exercise) !== movementType) {
            return;
        }

        if (workout.weightValue == null) {
            return;
        }

        const setsNum = parseFloat(workout.sets);
        const repsNum = parseFloat(workout.reps);

        if (!Number.isFinite(setsNum) || !Number.isFinite(repsNum)) {
            return;
        }

        const volume = workout.weightValue * setsNum * repsNum;
        volumeByDate.set(workout.date, (volumeByDate.get(workout.date) || 0) + volume);
    });

    return Array.from(volumeByDate.entries())
        .map(function ([date, value]) {
            return { date: date, value: Math.round(value) };
        })
        .sort(function (a, b) {
            return new Date(a.date) - new Date(b.date);
        });
}

function renderProgressChart() {
    const selectedValue = progressExerciseSelect.value;

    if (!selectedValue) {
        progressChartContainer.innerHTML = "";
        return;
    }

    const specialSeries = PROGRESS_SPECIAL_SERIES.find(function (series) {
        return series.id === selectedValue;
    });

    const chartTitle = specialSeries ? specialSeries.label : selectedValue;
    const isVolumeSeries = Boolean(specialSeries);

    const points = specialSeries
        ? computeDailyVolumeSeries(specialSeries.movementType)
        : workouts
            .filter(function (workout) {
                return workout.exercise === selectedValue;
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
        progressChartContainer.innerHTML = `<p>${escapeHTML(chartTitle)} için grafik çizilebilmesi adına en az 2 sayısal kayıt gerekiyor.</p>`;
        return;
    }

    // Hacim serileri tam sayı ve binlik ayraçla ("2.850"), hareket ağırlığı
    // tek ondalıkla ("62.5") gösterilir.
    function formatPointValue(value) {
        return isVolumeSeries ? Math.round(value).toLocaleString("tr-TR") : value.toFixed(1);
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
                    <title>${escapeHTML(formatDate(point.date))} — ${escapeHTML(formatPointValue(point.value))}</title>
                </circle>
            `;
        })
        .join("");

    // Son noktanın değeri doğrudan etiketlenir (seçici etiketleme).
    const last = points[points.length - 1];
    const lastX = xForIndex(points.length - 1);
    const lastY = yForValue(last.value);
    const labelAnchor = points.length === 1 ? "middle" : "end";
    const lastLabel = `<text class="chart-value-label" x="${lastX}" y="${Math.max(lastY - 14, 14)}" text-anchor="${labelAnchor}">${escapeHTML(formatPointValue(last.value))}</text>`;

    const firstDateLabel = formatDate(points[0].date);
    const lastDateLabel = formatDate(points[points.length - 1].date);

    // Eksen/tarih etiketleri SVG dışında normal HTML — küçük ekranda
    // grafik daralsa bile yazı boyutu sabit kalır.
    progressChartContainer.innerHTML = `
        <div class="progress-chart-body">
            <div class="progress-chart-axis">
                <span>${escapeHTML(formatPointValue(maxValue))}</span>
                <span>${escapeHTML(formatPointValue(minValue))}</span>
            </div>

            <svg viewBox="0 0 ${width} ${height}" class="progress-svg" role="img" aria-label="${escapeHTML(chartTitle)} ilerleme grafiği">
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

// Hem ana liste (zaten ilişkin olanlar) hem arama sonucu için tek satır
// kurulumu — durum (status) aynı mantıkla butona dönüşüyor.
function buildFriendRow(user) {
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

    return row;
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
        friendsListContainer.innerHTML = "<p>Henüz kimseyle bağlantın yok — yukarıdan kullanıcı adıyla ara.</p>";
    }

    data.users.forEach(function (user) {
        friendsListContainer.appendChild(buildFriendRow(user));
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

        // Arama sonucundan gönderildiyse temizlenir — kişi artık ana listede görünüyor.
        friendSearchInput.value = "";
        friendSearchResultContainer.innerHTML = "";
    } catch (error) {
        alert("İstek gönderilirken hata oluştu.");
        console.error(error);
    }
}

async function searchFriend(username) {
    friendSearchResultContainer.innerHTML = "";

    try {
        const response = await fetch(`${API_URL}/share/search?username=${encodeURIComponent(username)}`, {
            headers: {
                "Authorization": `Bearer ${activeUser.token}`
            }
        });

        const data = await response.json();

        if (!response.ok) {
            friendSearchResultContainer.innerHTML = `<p>${escapeHTML(data.message || "Kullanıcı bulunamadı.")}</p>`;
            return;
        }

        friendSearchResultContainer.appendChild(buildFriendRow(data));
    } catch (error) {
        friendSearchResultContainer.innerHTML = "<p>Arama sırasında hata oluştu.</p>";
        console.error(error);
    }
}

friendSearchForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const username = friendSearchInput.value.trim();

    if (!username) {
        return;
    }

    await searchFriend(username);
});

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

function openExerciseVideo(videoFile, exerciseName) {
    exerciseVideoTitle.textContent = exerciseName;
    exerciseVideoPlayer.src = `videos/${videoFile}`;
    exerciseVideoModal.classList.remove("hidden");
    exerciseVideoPlayer.play().catch(function () {
        // Otomatik oynatma tarayıcıca engellenebilir, kullanıcı play tuşuna basar.
    });
}

function closeExerciseVideo() {
    exerciseVideoModal.classList.add("hidden");
    exerciseVideoPlayer.pause();
    exerciseVideoPlayer.removeAttribute("src");
    exerciseVideoPlayer.load();
}

exerciseVideoClose.addEventListener("click", closeExerciseVideo);
exerciseVideoBackdrop.addEventListener("click", closeExerciseVideo);
document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !exerciseVideoModal.classList.contains("hidden")) {
        closeExerciseVideo();
    }
});

function getExerciseVideoButtonHtml(exerciseName) {
    const catalogEntry = exercises.find(function (exercise) {
        return exercise.name === exerciseName;
    });

    if (!catalogEntry || !catalogEntry.videoFile) {
        return "";
    }

    return `<button type="button" class="video-watch-btn" onclick="openExerciseVideo('${escapeHTML(catalogEntry.videoFile)}', '${escapeHTML(exerciseName)}')">▶ Nasıl yapılır</button>`;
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

    const videoButtonHtml = getExerciseVideoButtonHtml(exercise);

    if (pastWorkouts.length === 0) {
        lastWorkoutForFill = null;
        lastWorkoutHint.innerHTML = `
            <span>Bu hareket için önceki kaydın yok — ilk kayıt!</span>
            ${videoButtonHtml}
        `;
    } else {
        const last = pastWorkouts[0];
        lastWorkoutForFill = last;

        lastWorkoutHint.innerHTML = `
            <span>Son: ${escapeHTML(formatDate(last.date))} — ${escapeHTML(last.weight)} · ${escapeHTML(last.sets)} set x ${escapeHTML(last.reps)} tekrar</span>
            <button type="button" class="fill-last-btn" onclick="fillLastWorkout()">Aynısını Doldur</button>
            ${videoButtonHtml}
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

// Hareketler sekmesi: tüm hareketleri tek seferde, satır satır (dropdown yok)
// listeler. Başlığa tıklayınca 3 durum arasında döner: kapalı → ağırlık+tekrar
// → +not → kapalı. .date-button/.date-content/.date-arrow mevcut akordeon
// stilini (Antrenman Geçmişi'ndeki tarih akordeonuyla aynı) tekrar kullanır.
// Ortak tarih-aralığı çip oluşturucu — Hareketler sekmesi ve Antrenman Özeti
// kartı aynı 7/30/Tüm Zamanlar seçeneklerini, kendi bağımsız state'leriyle kullanır.
function renderDateRangeChips(container, currentDays, onChange) {
    container.innerHTML = "";

    EXERCISE_HISTORY_RANGES.forEach(function (range) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "metric-chip" + (currentDays === range.days ? " active" : "");
        chip.textContent = range.label;

        chip.addEventListener("click", function () {
            onChange(range.days);
        });

        container.appendChild(chip);
    });
}

function renderExerciseHistoryRangeChips() {
    renderDateRangeChips(exerciseHistoryRangeContainer, exerciseHistoryRangeDays, function (days) {
        exerciseHistoryRangeDays = days;
        renderExerciseHistory();
    });
}

// Hareket adlarını kategoriye göre gruplar (sıra: kataloğun kendi sırası,
// groupExercisesByCategory() ile aynı mantık). Kataloğunda artık olmayan
// (silinmiş) hareket adları "Diğer" kovasına düşer, her zaman en sonda.
function groupExerciseNamesByCategory(names) {
    const categoryByName = new Map();
    exercises.forEach(function (exercise) {
        categoryByName.set(exercise.name, exercise.category);
    });

    const nameSet = new Set(names);
    const grouped = new Map();

    exercises.forEach(function (exercise) {
        if (nameSet.has(exercise.name) && !grouped.has(exercise.category)) {
            grouped.set(exercise.category, []);
        }
    });

    names.forEach(function (name) {
        const category = categoryByName.get(name) || "Diğer";
        if (!grouped.has(category)) {
            grouped.set(category, []);
        }
        grouped.get(category).push(name);
    });

    return grouped;
}

// rangeDays === null → sınır yok (tüm zamanlar). `rangeDays ? ... : ...` YAZMA —
// "Bugün" (0) JS'te falsy olduğu için öyle yazılırsa yanlışlıkla tüm zamanlar gibi davranır.
function getCutoffDateKey(rangeDays) {
    if (rangeDays === null) {
        return null;
    }

    return formatLocalDateKey(new Date(Date.now() - rangeDays * 24 * 60 * 60 * 1000));
}

function renderExerciseHistory() {
    renderExerciseHistoryRangeChips();

    const cutoffKey = getCutoffDateKey(exerciseHistoryRangeDays);

    const workoutsInRange = cutoffKey
        ? workouts.filter(function (workout) { return workout.date >= cutoffKey; })
        : workouts;

    const exerciseNames = Array.from(new Set(workoutsInRange.map(function (w) { return w.exercise; })))
        .sort(function (a, b) { return a.localeCompare(b, "tr"); });

    exerciseHistoryContainer.innerHTML = "";

    if (exerciseNames.length === 0) {
        exerciseHistoryContainer.innerHTML = "<p>Bu aralıkta kayıt yok.</p>";
        return;
    }

    const grouped = groupExerciseNamesByCategory(exerciseNames);

    grouped.forEach(function (namesInCategory, category) {
        const heading = document.createElement("p");
        heading.className = "exercise-category";
        heading.textContent = category;
        exerciseHistoryContainer.appendChild(heading);

        namesInCategory.forEach(function (name) {
            const isOpen = !!exerciseHistoryState[name];

            const entries = workoutsInRange
                .filter(function (workout) {
                    return workout.exercise === name;
                })
                .sort(function (a, b) {
                    return new Date(b.date) - new Date(a.date);
                });

            const last = entries[0];

            // Ok, aktif tarih filtresinden BAĞIMSIZ gerçek bir önceki kayda göre
            // hesaplanır — yoksa "Son 7 gün" gibi dar bir aralıkta tek kayıt
            // kaldığında ok kaybolur/tutarsızlaşır (filtre değişince anlamı değişir).
            const allEntriesForExercise = workouts
                .filter(function (workout) { return workout.exercise === name; })
                .sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
            const lastIndex = allEntriesForExercise.findIndex(function (workout) { return workout.id === last.id; });
            const prior = lastIndex >= 0 ? allEntriesForExercise[lastIndex + 1] : undefined;

            // Karşılaştırma ham ağırlık değil tahmini 1RM üzerinden — 75kg×10,
            // 80kg×1'den daha yüksek 1RM verip ↑ gösterebilir. "Son: ..." satırı
            // yine gerçek ağırlığı/tekrarı yazmaya devam ediyor, sadece ok daha akıllı.
            let trendHtml = "";
            if (prior && last.weightValue != null && prior.weightValue != null) {
                const lastOneRepMax = estimateOneRepMax(last.weightValue, last.reps);
                const priorOneRepMax = estimateOneRepMax(prior.weightValue, prior.reps);

                if (lastOneRepMax > priorOneRepMax) {
                    trendHtml = `<span class="exercise-history-trend trend-up">↑</span>`;
                } else if (lastOneRepMax < priorOneRepMax) {
                    trendHtml = `<span class="exercise-history-trend trend-down">↓</span>`;
                } else {
                    trendHtml = `<span class="exercise-history-trend trend-equal">→</span>`;
                }
            }

            const group = document.createElement("div");
            group.className = "date-group";

            const header = document.createElement("button");
            header.type = "button";
            header.className = "date-button" + (isOpen ? " active" : "");
            header.innerHTML = `
                <span class="exercise-history-header-text">
                    <strong>${escapeHTML(name)}</strong>
                    <span class="exercise-history-summary">Son: ${escapeHTML(last.weight)} · ${escapeHTML(last.sets)}x${escapeHTML(last.reps)} ${trendHtml}</span>
                </span>
                <span class="date-arrow">▼</span>
            `;
            header.addEventListener("click", function () {
                exerciseHistoryState[name] = !isOpen;
                renderExerciseHistory();
            });

            const content = document.createElement("div");
            content.className = "date-content" + (isOpen ? "" : " hidden");

            content.innerHTML = entries.map(function (entry) {
                const noteHtml = entry.note
                    ? `<p class="exercise-history-note">${escapeHTML(entry.note)}</p>`
                    : "";

                return `
                    <div class="exercise-history-entry">
                        <span class="exercise-history-date">${escapeHTML(formatDate(entry.date))}</span>
                        <span class="exercise-history-weight">${escapeHTML(entry.weight)}</span>
                        <span class="exercise-history-reps">${escapeHTML(entry.sets)}x${escapeHTML(entry.reps)}</span>
                        ${noteHtml}
                    </div>
                `;
            }).join("");

            group.appendChild(header);
            group.appendChild(content);
            exerciseHistoryContainer.appendChild(group);
        });
    });
}

function renderTrainingSummaryRangeChips() {
    renderDateRangeChips(summaryRangeContainer, summaryRangeDays, function (days) {
        summaryRangeDays = days;
        renderTrainingSummary();
    });
}

// Antrenman Özeti: toplam hacim + kas grubu dağılımı + itme/çekme dengesi.
// Hepsi zaten yüklü workouts/exercises dizilerinden türetiliyor, backend'e
// dokunmuyor. Mevcut haftalık liderlik tablosunun (.weekly-stat-row ailesi)
// çubuk bileşenini tekrar kullanıyor.
function renderTrainingSummary() {
    if (!trainingSummarySection) {
        return;
    }

    renderTrainingSummaryRangeChips();

    const cutoffKey = getCutoffDateKey(summaryRangeDays);

    const workoutsInRange = cutoffKey
        ? workouts.filter(function (workout) { return workout.date >= cutoffKey; })
        : workouts;

    if (workoutsInRange.length === 0) {
        trainingSummarySection.classList.add("hidden");
        return;
    }

    trainingSummarySection.classList.remove("hidden");

    const categoryByName = new Map();
    const movementTypeByName = new Map();
    exercises.forEach(function (exercise) {
        categoryByName.set(exercise.name, exercise.category);
        movementTypeByName.set(exercise.name, exercise.movementType);
    });

    let totalVolume = 0;
    const volumeByCategory = {};
    let pushVolume = 0;
    let pullVolume = 0;

    workoutsInRange.forEach(function (workout) {
        if (workout.weightValue == null) {
            return;
        }

        const setsNum = parseFloat(workout.sets);
        const repsNum = parseFloat(workout.reps);

        if (!Number.isFinite(setsNum) || !Number.isFinite(repsNum)) {
            return;
        }

        const volume = workout.weightValue * setsNum * repsNum;
        const category = categoryByName.get(workout.exercise) || "Diğer";

        totalVolume += volume;
        volumeByCategory[category] = (volumeByCategory[category] || 0) + volume;

        // Kategoriye değil, HAREKETİN KENDİ etiketine göre — Yönetim
        // sekmesinde hareket bazında düzenlenebiliyor (bkz. updateExerciseMovementType).
        const movementType = movementTypeByName.get(workout.exercise);
        if (movementType === "itme") {
            pushVolume += volume;
        } else if (movementType === "cekme") {
            pullVolume += volume;
        }
    });

    summaryVolumeEl.textContent = `${Math.round(totalVolume).toLocaleString("tr-TR")} kg`;

    const categoryEntries = Object.keys(volumeByCategory)
        .map(function (category) { return { category: category, volume: volumeByCategory[category] }; })
        .sort(function (a, b) { return b.volume - a.volume; });

    const maxCategoryVolume = categoryEntries.length > 0 ? categoryEntries[0].volume : 0;

    muscleBalanceListContainer.innerHTML = categoryEntries.map(function (entry) {
        const barPercent = maxCategoryVolume > 0 ? (entry.volume / maxCategoryVolume) * 100 : 0;

        return `
            <div class="weekly-stat-row">
                <span class="weekly-stat-name">${escapeHTML(entry.category)}</span>
                <div class="weekly-stat-bar">
                    <div class="weekly-stat-fill" style="width: ${barPercent}%"></div>
                </div>
                <span class="weekly-stat-days">${Math.round(entry.volume).toLocaleString("tr-TR")}</span>
            </div>
        `;
    }).join("");

    const pushPullTotal = pushVolume + pullVolume;

    if (pushPullTotal === 0) {
        pushPullBalanceContainer.innerHTML = "<p>Bu aralıkta itme/çekme hareketi yok.</p>";
    } else {
        const rows = [
            { label: "İtme", volume: pushVolume },
            { label: "Çekme", volume: pullVolume }
        ];

        pushPullBalanceContainer.innerHTML = rows.map(function (row) {
            const barPercent = (row.volume / pushPullTotal) * 100;

            return `
                <div class="weekly-stat-row">
                    <span class="weekly-stat-name">${escapeHTML(row.label)}</span>
                    <div class="weekly-stat-bar">
                        <div class="weekly-stat-fill" style="width: ${barPercent}%"></div>
                    </div>
                    <span class="weekly-stat-days">%${Math.round(barPercent)}</span>
                </div>
            `;
        }).join("");
    }
}

function renderWorkouts() {
    populateProgressExerciseSelect();
    renderProgressChart();
    renderExerciseHistory();
    renderTrainingSummary();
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

    // Düzenleme formu "Kaydet" sekmesinde duruyor, ama bu buton İlerleme
    // sekmesindeki geçmiş listesinde — önce doğru sekmeye geçmezsek form
    // görünmez bir sekmede dolar, kullanıcı sadece mevcut sekmenin en
    // üstüne atlandığını görür.
    switchTab("today");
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
        name: newExerciseNameInput.value.trim(),
        movementType: newExerciseMovementTypeSelect.value || null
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

// Kahraman animasyon anı — bir hareket şimdiye kadarki en yüksek tahmini
// 1RM'ini (ham ağırlık değil) geçtiğinde tek seferlik bir kutlama gösterir.
// Sadece client-side hesaplanır (workouts dizisi zaten yüklü), yeni bir API
// çağrısı gerekmez. Rozette yine GERÇEK kaldırılan ağırlık gösterilir —
// 1RM sadece karşılaştırma motorunda, görünmeden çalışır.
function checkForPR(savedWorkout) {
    if (savedWorkout.weightValue == null) {
        return;
    }

    const savedOneRepMax = estimateOneRepMax(savedWorkout.weightValue, savedWorkout.reps);

    const priorMax = workouts
        .filter(function (w) {
            return w.exercise === savedWorkout.exercise && w.id !== savedWorkout.id && w.weightValue != null;
        })
        .reduce(function (max, w) {
            return Math.max(max, estimateOneRepMax(w.weightValue, w.reps));
        }, -Infinity);

    if (priorMax === -Infinity || savedOneRepMax <= priorMax) {
        return;
    }

    showPRCelebration(savedWorkout.weightValue);
}

// "Plaka Çarpması": bir plaka sekerek merkeze oturur, çarpma anında flaş +
// şok dalgası + istatistik kutularında mikro sarsıntı aynı anda tetiklenir,
// ardından etiket belirir. GSAP yoksa (örn. self-hosted dosya yüklenemediyse)
// sessizce atlanır — kutlama olmaması uygulamayı bozmaz.
function showPRCelebration(weightValue) {
    const overlay = document.getElementById("prCelebration");

    if (!overlay || typeof gsap === "undefined") {
        return;
    }

    const plate = overlay.querySelector(".pr-plate");
    const shockwave = overlay.querySelector(".pr-shockwave");
    const flash = overlay.querySelector(".pr-flash");
    const label = overlay.querySelector(".pr-label");
    const valueEl = document.getElementById("prPlateValue");
    const statTiles = document.querySelector(".stat-tiles");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    valueEl.textContent = Math.round(weightValue);
    overlay.classList.remove("hidden");

    const tl = gsap.timeline({
        onComplete: function () {
            overlay.classList.add("hidden");
        }
    });

    if (reduceMotion) {
        gsap.set([plate, label], { opacity: 1, scale: 1, x: 0, rotation: 0 });
        gsap.set([shockwave, flash], { opacity: 0 });

        tl.to({}, { duration: 1.1 })
            .to([plate, label], { opacity: 0, duration: 0.3 });
    } else {
        gsap.set(plate, { x: "55vw", rotation: 20, opacity: 1 });
        gsap.set(label, { opacity: 0, scale: 0.7 });
        gsap.set(shockwave, { opacity: 0, scale: 0.6 });
        gsap.set(flash, { opacity: 0 });

        tl.to(plate, { x: 0, rotation: 0, duration: 0.45, ease: "back.out(1.8)" })
            .addLabel("impact")
            .to(flash, { opacity: 0.18, duration: 0.07, yoyo: true, repeat: 1 }, "impact")
            .to(shockwave, { opacity: 0.6, scale: 1.1, duration: 0.01 }, "impact")
            .to(shockwave, { opacity: 0, scale: 2.3, duration: 0.5, ease: "power2.out" }, "impact")
            .to(statTiles, { x: 6, duration: 0.05, repeat: 5, yoyo: true, ease: "none" }, "impact")
            .to(label, { opacity: 1, scale: 1, duration: 0.3, ease: "back.out(2)" }, "impact+=0.15")
            .to({}, { duration: 1.0 })
            .to([plate, label], { opacity: 0, scale: 0.9, y: -10, duration: 0.25, ease: "power2.in" });
    }

    if (navigator.vibrate) {
        navigator.vibrate(reduceMotion ? [60] : [40, 50, 80]);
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

    let savedWorkout = null;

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

            savedWorkout = await response.json();
        }

        await loadWorkouts();

        // Sadece yeni kayıtta (düzenlemede değil) ve o hareketin şimdiye kadarki
        // en ağır kaydını geçtiyse tetiklenir — tamamen client-side, backend'e dokunmaz.
        if (savedWorkout) {
            checkForPR(savedWorkout);
        }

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