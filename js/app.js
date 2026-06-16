(() => {
  "use strict";

  const DB_KEY = "ksp_database_v2";
  const SESSION_KEY = "ksp_session_v2";
  const app = document.querySelector("#app");
  const modalRoot = document.querySelector("#modal-root");
  const toastRoot = document.querySelector("#toast-root");

  const clone = (value) => JSON.parse(JSON.stringify(value));
  const now = () => new Date().toISOString();
  const uid = (prefix = "id") => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  function loadDB() {
    try {
      const saved = JSON.parse(localStorage.getItem(DB_KEY));
      if (saved && saved.version === window.KSP_SEED.version) return saved;
    } catch (error) {
      console.warn("Неуспешно зареждане на данните", error);
    }
    const seeded = clone(window.KSP_SEED);
    localStorage.setItem(DB_KEY, JSON.stringify(seeded));
    return seeded;
  }

  let db = loadDB();
  let currentUserId = localStorage.getItem(SESSION_KEY) || "";
  let sidebarOpen = false;

  function saveDB() {
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(db));
      return true;
    } catch (error) {
      toast("Няма достатъчно място в браузъра. Изтрий по-големия прикачен файл.", "error");
      return false;
    }
  }

  function currentUser() {
    return db.users.find((user) => user.id === currentUserId) || null;
  }

  function escapeHtml(value = "") {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function stripHtml(value = "") {
    const div = document.createElement("div");
    div.innerHTML = value;
    return div.textContent || div.innerText || "";
  }

  function plainToHtml(value = "") {
    return escapeHtml(value).replace(/\n\n+/g, "</p><p>").replace(/\n/g, "<br>").replace(/^/, "<p>").replace(/$/, "</p>");
  }

  function formatDate(value) {
    if (!value) return "Без срок";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Без срок";
    return new Intl.DateTimeFormat("bg-BG", { day: "2-digit", month: "short", year: "numeric" }).format(date);
  }

  function formatDateTime(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat("bg-BG", {
      day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
    }).format(date);
  }

  function toDateTimeLocal(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const offset = date.getTimezoneOffset();
    return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
  }

  function isOverdue(value) {
    return value && new Date(value).getTime() < Date.now();
  }

  function safeExternalUrl(url) {
    const trimmed = String(url || "").trim();
    if (!trimmed) return "";
    try {
      const parsed = new URL(trimmed);
      return ["http:", "https:"].includes(parsed.protocol) ? parsed.href : "";
    } catch {
      return "";
    }
  }

  function getCourse(id) { return db.courses.find((item) => item.id === id); }
  function getLesson(id) { return db.lessons.find((item) => item.id === id); }
  function getAssignment(id) { return db.assignments.find((item) => item.id === id); }
  function getQuiz(id) { return db.quizzes.find((item) => item.id === id); }
  function getUser(id) { return db.users.find((item) => item.id === id); }

  function courseItems(courseId) {
    return {
      lessons: db.lessons.filter((item) => item.courseId === courseId && item.published).sort((a, b) => a.order - b.order),
      assignments: db.assignments.filter((item) => item.courseId === courseId && item.published).sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate)),
      quizzes: db.quizzes.filter((item) => item.courseId === courseId && item.published).sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
    };
  }

  function canAccessCourse(course, user = currentUser()) {
    if (!course || !user) return false;
    if (user.role === "teacher") return course.teacherId === user.id;
    return course.published && course.studentIds.includes(user.id);
  }

  function courseProgress(courseId, studentId) {
    const items = courseItems(courseId);
    const total = items.lessons.length + items.assignments.length + items.quizzes.length;
    if (!total) return 0;
    const completedLessons = items.lessons.filter((lesson) => db.lessonProgress.some((p) => p.lessonId === lesson.id && p.studentId === studentId)).length;
    const submittedAssignments = items.assignments.filter((assignment) => db.submissions.some((s) => s.assignmentId === assignment.id && s.studentId === studentId)).length;
    const attemptedQuizzes = items.quizzes.filter((quiz) => db.quizAttempts.some((a) => a.quizId === quiz.id && a.studentId === studentId)).length;
    return Math.round(((completedLessons + submittedAssignments + attemptedQuizzes) / total) * 100);
  }

  function studentPoints(studentId) {
    const lessonPoints = db.lessonProgress.filter((p) => p.studentId === studentId).length * 20;
    const assignmentPoints = db.submissions
      .filter((s) => s.studentId === studentId && Number.isFinite(s.grade))
      .reduce((sum, s) => sum + Number(s.grade), 0);
    const quizPoints = db.quizAttempts
      .filter((a) => a.studentId === studentId)
      .reduce((sum, a) => sum + Math.round((a.score / a.maxScore) * 100), 0);
    return lessonPoints + assignmentPoints + quizPoints;
  }

  function toast(message, type = "success") {
    toastRoot.innerHTML = `<div class="toast ${type}">${escapeHtml(message)}</div>`;
    window.clearTimeout(toast._timer);
    toast._timer = window.setTimeout(() => { toastRoot.innerHTML = ""; }, 3300);
  }

  function go(route) {
    closeModal();
    sidebarOpen = false;
    location.hash = route.startsWith("#") ? route : `#${route}`;
  }

  function routeParts() {
    const raw = location.hash.replace(/^#\/?/, "") || "dashboard";
    return raw.split("/").filter(Boolean).map(decodeURIComponent);
  }

  function activeNav(match) {
    const route = routeParts().join("/");
    return route === match || route.startsWith(`${match}/`) ? "active" : "";
  }

  function navItems(user) {
    if (user.role === "teacher") {
      return [
        ["dashboard", "🏠", "Табло"],
        ["courses", "📚", "Курсове"],
        ["teacher/content", "🧩", "Учебно съдържание"],
        ["teacher/submissions", "📝", "Предадени работи"],
        ["teacher/students", "👥", "Ученици"],
        ["settings", "⚙️", "Настройки"]
      ];
    }
    return [
      ["dashboard", "🏠", "Табло"],
      ["courses", "📚", "Моите курсове"],
      ["grades", "🏆", "Оценки и резултати"],
      ["settings", "⚙️", "Профил"]
    ];
  }

  function renderLogin() {
    document.title = "Вход | Класна стая+";
    app.innerHTML = `
      <main class="login-shell">
        <section class="login-visual">
          <div class="brand"><span class="brand-mark">+</span><span>Класна стая+</span></div>
          <div class="login-copy">
            <span class="login-bullets"><span>Уроци</span><span>Задачи</span><span>Тестове</span><span>Прогрес</span></span>
            <h1>Учи. Практикувай. Напредвай.</h1>
            <p>Работеща дигитална класна стая за учители и ученици — с курсове, предаване на задачи, автоматични тестове и оценяване.</p>
          </div>
          <div class="login-bullets"><span>💡 Практическо обучение</span><span>🎯 Ясен напредък</span><span>✨ По-малко хаос</span></div>
        </section>
        <section class="login-panel">
          <form class="login-card form-grid" id="login-form">
            <div><h2>Добре дошъл</h2><p>Влез в своя профил, за да продължиш.</p></div>
            <div class="field"><label for="login-email">Имейл</label><input id="login-email" name="email" type="email" autocomplete="username" required placeholder="name@school.bg"></div>
            <div class="field"><label for="login-password">Парола</label><input id="login-password" name="password" type="password" autocomplete="current-password" required placeholder="••••••••"></div>
            <button class="btn btn-primary btn-block" type="submit">Вход в платформата</button>
            <div class="demo-accounts">
              <strong>Демо профили</strong><br>
              Учител: <code>teacher@klasna.bg</code> / <code>teacher123</code><br>
              Ученик: <code>student@klasna.bg</code> / <code>student123</code>
            </div>
          </form>
        </section>
      </main>`;
  }

  function renderShell(pageHtml, title = "Класна стая+") {
    const user = currentUser();
    document.title = `${title} | Класна стая+`;
    const items = navItems(user);
    app.innerHTML = `
      <div class="app-shell">
        <aside class="sidebar ${sidebarOpen ? "open" : ""}">
          <a href="#dashboard" class="brand"><span class="brand-mark">+</span><span>Класна стая+</span></a>
          <div class="nav-label">Навигация</div>
          <nav class="nav">
            ${items.map(([path, icon, label]) => `<a class="${activeNav(path)}" href="#${path}"><span class="nav-icon">${icon}</span><span>${label}</span></a>`).join("")}
          </nav>
          <div class="sidebar-footer">
            <div class="user-mini">
              <span class="avatar">${escapeHtml(user.avatar || initials(user.name))}</span>
              <div><strong>${escapeHtml(user.name)}</strong><span>${user.role === "teacher" ? "Учител" : escapeHtml(user.grade || "Ученик")}</span></div>
            </div>
            <button class="btn btn-ghost btn-block" data-action="logout">↪ Изход</button>
          </div>
        </aside>
        <div class="mobile-overlay ${sidebarOpen ? "open" : ""}" data-action="close-sidebar"></div>
        <section class="main-wrap">
          <header class="topbar">
            <div class="gap-row"><button class="icon-btn menu-button" data-action="toggle-sidebar" aria-label="Меню">☰</button><span class="topbar-title">${escapeHtml(title)}</span></div>
            <div class="topbar-actions"><span class="badge">${user.role === "teacher" ? "👩‍🏫 Учител" : `⭐ ${studentPoints(user.id)} т.`}</span></div>
          </header>
          <main class="content">${pageHtml}</main>
        </section>
      </div>`;
  }

  function initials(name = "") {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  }

  function emptyState(icon, title, text, button = "") {
    return `<div class="empty"><div class="empty-icon">${icon}</div><h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p>${button}</div>`;
  }

  function renderDashboard() {
    const user = currentUser();
    if (user.role === "teacher") return renderTeacherDashboard(user);
    return renderStudentDashboard(user);
  }

  function renderStudentDashboard(user) {
    const courses = db.courses.filter((course) => canAccessCourse(course, user));
    const courseIds = courses.map((course) => course.id);
    const assignments = db.assignments
      .filter((assignment) => courseIds.includes(assignment.courseId) && assignment.published)
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
    const pending = assignments.filter((a) => !db.submissions.some((s) => s.assignmentId === a.id && s.studentId === user.id));
    const graded = db.submissions.filter((s) => s.studentId === user.id && Number.isFinite(s.grade));
    const avg = graded.length ? Math.round(graded.reduce((sum, s) => sum + (s.grade / getAssignment(s.assignmentId).maxPoints) * 100, 0) / graded.length) : 0;
    const announcements = db.announcements.filter((n) => courseIds.includes(n.courseId)).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 3);

    renderShell(`
      <section class="page-head">
        <div><span class="eyebrow">👋 Здравей, ${escapeHtml(user.name.split(" ")[0])}</span><h1>Продължи да напредваш</h1><p>Тук виждаш най-важното от твоите курсове, задачи и резултати.</p></div>
        <a class="btn btn-primary" href="#courses">Отвори курсовете</a>
      </section>
      <section class="grid grid-4">
        ${statCard("📚", courses.length, "активни курса")}
        ${statCard("📝", pending.length, "задачи за предаване")}
        ${statCard("🏆", `${avg}%`, "среден резултат")}
        ${statCard("⭐", studentPoints(user.id), "събрани точки")}
      </section>

      <div class="section-title"><h2>Моите курсове</h2><a class="btn btn-secondary btn-sm" href="#courses">Виж всички</a></div>
      ${courses.length ? `<section class="grid grid-3">${courses.slice(0,3).map((course) => renderCourseCard(course, user)).join("")}</section>` : emptyState("📚", "Все още нямаш курс", "Учителят трябва да те добави към курс.")}

      <section class="two-col">
        <div>
          <div class="section-title"><h2>Предстоящи задачи</h2><span>${pending.length} непредадени</span></div>
          <div class="list">
            ${pending.length ? pending.slice(0,5).map((assignment, index) => {
              const course = getCourse(assignment.courseId);
              return `<a class="list-item" href="#assignment/${assignment.id}"><span class="list-index">${index + 1}</span><span class="list-item-main"><strong>${escapeHtml(assignment.title)}</strong><span>${escapeHtml(course.shortTitle)} · срок ${formatDate(assignment.dueDate)}</span></span><span class="badge ${isOverdue(assignment.dueDate) ? "danger" : "warning"}">${isOverdue(assignment.dueDate) ? "Просрочена" : `${assignment.maxPoints} т.`}</span></a>`;
            }).join("") : emptyState("✅", "Всичко е предадено", "Нямаш непредадени задачи в момента.")}
          </div>
        </div>
        <aside>
          <div class="section-title"><h2>Съобщения</h2></div>
          <div class="list">${announcements.length ? announcements.map(renderAnnouncement).join("") : emptyState("📣", "Няма съобщения", "Новите съобщения от учителя ще се появят тук.")}</div>
        </aside>
      </section>
    `, "Табло");
  }

  function renderTeacherDashboard(user) {
    const courses = db.courses.filter((course) => course.teacherId === user.id);
    const courseIds = courses.map((course) => course.id);
    const students = db.users.filter((student) => student.role === "student" && courses.some((course) => course.studentIds.includes(student.id)));
    const submissions = db.submissions.filter((s) => courseIds.includes(getAssignment(s.assignmentId)?.courseId));
    const pending = submissions.filter((s) => !Number.isFinite(s.grade));
    const publishedItems = db.lessons.filter((x) => courseIds.includes(x.courseId)).length + db.assignments.filter((x) => courseIds.includes(x.courseId)).length + db.quizzes.filter((x) => courseIds.includes(x.courseId)).length;

    renderShell(`
      <section class="page-head">
        <div><span class="eyebrow">👩‍🏫 Учителски панел</span><h1>Добре дошла, ${escapeHtml(user.name.split(" ")[0])}</h1><p>Управлявай курсовете, съдържанието, предадените работи и ученическите профили.</p></div>
        <button class="btn btn-primary" data-action="open-course-modal">＋ Нов курс</button>
      </section>
      <section class="grid grid-4">
        ${statCard("📚", courses.length, "създадени курса")}
        ${statCard("👥", [...new Set(students.map((s) => s.id))].length, "записани ученици")}
        ${statCard("🧩", publishedItems, "учебни материали")}
        ${statCard("📝", pending.length, "чакащи за проверка")}
      </section>

      <section class="two-col">
        <div>
          <div class="section-title"><h2>Последни предавания</h2><a href="#teacher/submissions" class="btn btn-secondary btn-sm">Всички работи</a></div>
          <div class="list">
            ${submissions.length ? submissions.sort((a,b) => new Date(b.submittedAt)-new Date(a.submittedAt)).slice(0,6).map((submission) => {
              const assignment = getAssignment(submission.assignmentId);
              const student = getUser(submission.studentId);
              return `<div class="list-item"><span class="avatar">${escapeHtml(student?.avatar || initials(student?.name))}</span><span class="list-item-main"><strong>${escapeHtml(student?.name || "Ученик")}</strong><span>${escapeHtml(assignment?.title || "Задача")} · ${formatDateTime(submission.submittedAt)}</span></span><span class="badge ${Number.isFinite(submission.grade) ? "success" : "warning"}">${Number.isFinite(submission.grade) ? `${submission.grade}/${assignment.maxPoints}` : "За проверка"}</span></div>`;
            }).join("") : emptyState("📥", "Няма предадени работи", "Когато ученик предаде задача, тя ще се появи тук.")}
          </div>
        </div>
        <aside>
          <div class="section-title"><h2>Бързи действия</h2></div>
          <div class="panel form-grid">
            <a class="btn btn-primary btn-block" href="#teacher/content">＋ Добави урок или задача</a>
            <button class="btn btn-secondary btn-block" data-action="open-student-modal">＋ Създай ученически профил</button>
            <a class="btn btn-secondary btn-block" href="#teacher/submissions">Провери работи</a>
            <a class="btn btn-secondary btn-block" href="#settings">Експорт на данни</a>
          </div>
        </aside>
      </section>
    `, "Учителско табло");
  }

  function statCard(icon, value, label) {
    return `<article class="stat-card"><span class="stat-icon">${icon}</span><strong>${escapeHtml(value)}</strong><span>${escapeHtml(label)}</span></article>`;
  }

  function renderAnnouncement(item) {
    const course = getCourse(item.courseId);
    return `<article class="announcement"><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.body)}</p><small>${escapeHtml(course?.shortTitle || "Курс")} · ${formatDateTime(item.createdAt)}</small></article>`;
  }

  function renderCourses() {
    const user = currentUser();
    const courses = db.courses.filter((course) => user.role === "teacher" ? course.teacherId === user.id : canAccessCourse(course, user));
    renderShell(`
      <section class="page-head">
        <div><span class="eyebrow">📚 ${user.role === "teacher" ? "Управление" : "Обучение"}</span><h1>${user.role === "teacher" ? "Моите курсове" : "Твоите курсове"}</h1><p>${user.role === "teacher" ? "Отвори курс, за да добавиш уроци, задачи, тестове и съобщения." : "Отвори курс и продължи от мястото, до което си стигнал."}</p></div>
        ${user.role === "teacher" ? `<button class="btn btn-primary" data-action="open-course-modal">＋ Нов курс</button>` : ""}
      </section>
      ${courses.length ? `<section class="grid grid-3">${courses.map((course) => renderCourseCard(course, user)).join("")}</section>` : emptyState("📚", "Няма налични курсове", user.role === "teacher" ? "Създай първия си курс." : "Учителят все още не те е записал в курс.", user.role === "teacher" ? `<button class="btn btn-primary" data-action="open-course-modal">Създай курс</button>` : "")}
    `, "Курсове");
  }

  function renderCourseCard(course, user) {
    const items = courseItems(course.id);
    const progress = user.role === "student" ? courseProgress(course.id, user.id) : null;
    return `<a class="course-card ${escapeHtml(course.color || "violet")}" href="#course/${course.id}">
      <span class="course-icon">${escapeHtml(course.icon || "📚")}</span>
      <small>${escapeHtml(course.shortTitle || course.grade)}</small>
      <h3>${escapeHtml(course.title)}</h3>
      <p>${escapeHtml(course.description)}</p>
      <div class="card-bottom">
        ${user.role === "student" ? `<div class="progress-row"><span>Прогрес</span><span>${progress}%</span></div><div class="progress"><span style="width:${progress}%"></span></div>` : `<span class="badge gray">${items.lessons.length} урока · ${items.assignments.length} задачи · ${course.studentIds.length} ученици</span>`}
      </div>
    </a>`;
  }

  function renderCourse(courseId) {
    const user = currentUser();
    const course = getCourse(courseId);
    if (!canAccessCourse(course, user)) return renderNotFound("Нямаш достъп до този курс.");
    const items = courseItems(course.id);
    const announcements = db.announcements.filter((item) => item.courseId === course.id).sort((a,b) => new Date(b.createdAt)-new Date(a.createdAt));
    const progress = user.role === "student" ? courseProgress(course.id, user.id) : 0;

    renderShell(`
      <section class="hero-panel">
        <span class="badge">${escapeHtml(course.icon || "📚")} ${escapeHtml(course.shortTitle)}</span>
        <h1>${escapeHtml(course.title)}</h1>
        <p>${escapeHtml(course.description)}</p>
        <div class="hero-meta"><span>📖 ${items.lessons.length} урока</span><span>📝 ${items.assignments.length} задачи</span><span>✅ ${items.quizzes.length} теста</span>${user.role === "student" ? `<span>🎯 ${progress}% завършен</span>` : `<span>👥 ${course.studentIds.length} ученици</span>`}</div>
      </section>

      ${announcements.length ? `<div class="section-title"><h2>Съобщения</h2>${user.role === "teacher" ? `<button class="btn btn-secondary btn-sm" data-action="open-announcement-modal" data-course-id="${course.id}">＋ Съобщение</button>` : ""}</div><div class="list">${announcements.slice(0,3).map(renderAnnouncement).join("")}</div>` : user.role === "teacher" ? `<div class="section-title"><h2>Съобщения</h2><button class="btn btn-secondary btn-sm" data-action="open-announcement-modal" data-course-id="${course.id}">＋ Първо съобщение</button></div>` : ""}

      <section class="two-col">
        <div>
          <div class="section-title"><h2>Уроци</h2>${user.role === "teacher" ? `<button class="btn btn-secondary btn-sm" data-action="open-lesson-modal" data-course-id="${course.id}">＋ Урок</button>` : `<span>${items.lessons.length} материала</span>`}</div>
          <div class="list">${items.lessons.length ? items.lessons.map((lesson, index) => {
            const done = user.role === "student" && db.lessonProgress.some((p) => p.lessonId === lesson.id && p.studentId === user.id);
            return `<div class="list-item"><span class="list-index">${done ? "✓" : index + 1}</span><a class="list-item-main" href="#lesson/${lesson.id}"><strong>${escapeHtml(lesson.title)}</strong><span>${escapeHtml(lesson.summary)}</span></a><div class="list-actions">${done ? `<span class="badge success">Завършен</span>` : ""}${user.role === "teacher" ? `<button class="btn btn-secondary btn-sm" data-action="open-lesson-modal" data-course-id="${course.id}" data-id="${lesson.id}">Редакция</button><button class="btn btn-danger btn-sm" data-action="delete-lesson" data-id="${lesson.id}">Изтрий</button>` : `<a class="btn btn-secondary btn-sm" href="#lesson/${lesson.id}">Отвори</a>`}</div></div>`;
          }).join("") : emptyState("📖", "Няма добавени уроци", user.role === "teacher" ? "Добави първия урок към курса." : "Учителят все още не е публикувал урок.")}</div>

          <div class="section-title"><h2>Задачи</h2>${user.role === "teacher" ? `<button class="btn btn-secondary btn-sm" data-action="open-assignment-modal" data-course-id="${course.id}">＋ Задача</button>` : `<span>${items.assignments.length} задачи</span>`}</div>
          <div class="list">${items.assignments.length ? items.assignments.map((assignment) => renderAssignmentRow(assignment, user)).join("") : emptyState("📝", "Няма задачи", user.role === "teacher" ? "Добави първата практическа задача." : "В момента няма активни задачи.")}</div>

          <div class="section-title"><h2>Тестове</h2>${user.role === "teacher" ? `<button class="btn btn-secondary btn-sm" data-action="open-quiz-modal" data-course-id="${course.id}">＋ Тест</button>` : `<span>${items.quizzes.length} теста</span>`}</div>
          <div class="list">${items.quizzes.length ? items.quizzes.map((quiz) => renderQuizRow(quiz, user)).join("") : emptyState("✅", "Няма тестове", user.role === "teacher" ? "Създай първия тест с автоматична проверка." : "В момента няма активни тестове.")}</div>
        </div>
        <aside class="sticky">
          <div class="panel">
            <h3>Информация за курса</h3>
            <p><strong>Клас:</strong> ${escapeHtml(course.grade)}</p>
            <p><strong>Статус:</strong> ${course.published ? "Публикуван" : "Скрит"}</p>
            <p><strong>Ученици:</strong> ${course.studentIds.length}</p>
            ${user.role === "teacher" ? `<div class="form-grid"><button class="btn btn-primary btn-block" data-action="open-course-modal" data-id="${course.id}">Редактирай курса</button><button class="btn btn-danger btn-block" data-action="delete-course" data-id="${course.id}">Изтрий курса</button></div>` : `<div class="progress-row"><span>Твоят прогрес</span><span>${progress}%</span></div><div class="progress"><span style="width:${progress}%"></span></div>`}
          </div>
        </aside>
      </section>
    `, course.shortTitle);
  }

  function renderAssignmentRow(assignment, user) {
    const submission = user.role === "student" ? db.submissions.find((s) => s.assignmentId === assignment.id && s.studentId === user.id) : null;
    const count = db.submissions.filter((s) => s.assignmentId === assignment.id).length;
    return `<div class="list-item"><span class="list-index">📝</span><a class="list-item-main" href="#assignment/${assignment.id}"><strong>${escapeHtml(assignment.title)}</strong><span>Срок ${formatDate(assignment.dueDate)} · ${assignment.maxPoints} точки</span></a><div class="list-actions">${user.role === "student" ? `<span class="badge ${submission ? (Number.isFinite(submission.grade) ? "success" : "warning") : isOverdue(assignment.dueDate) ? "danger" : "gray"}">${submission ? (Number.isFinite(submission.grade) ? `${submission.grade}/${assignment.maxPoints}` : "Предадена") : isOverdue(assignment.dueDate) ? "Просрочена" : "Непредадена"}</span>` : `<span class="badge gray">${count} предавания</span><button class="btn btn-secondary btn-sm" data-action="open-assignment-modal" data-course-id="${assignment.courseId}" data-id="${assignment.id}">Редакция</button><button class="btn btn-danger btn-sm" data-action="delete-assignment" data-id="${assignment.id}">Изтрий</button>`}</div></div>`;
  }

  function renderQuizRow(quiz, user) {
    const attempt = user.role === "student" ? db.quizAttempts.find((a) => a.quizId === quiz.id && a.studentId === user.id) : null;
    return `<div class="list-item"><span class="list-index">✅</span><a class="list-item-main" href="#quiz/${quiz.id}"><strong>${escapeHtml(quiz.title)}</strong><span>${quiz.questions.length} въпроса · срок ${formatDate(quiz.dueDate)}</span></a><div class="list-actions">${user.role === "student" ? `<span class="badge ${attempt ? "success" : "gray"}">${attempt ? `${attempt.score}/${attempt.maxScore}` : "Нерешен"}</span>` : `<span class="badge gray">${db.quizAttempts.filter((a) => a.quizId === quiz.id).length} опита</span><button class="btn btn-secondary btn-sm" data-action="open-quiz-modal" data-course-id="${quiz.courseId}" data-id="${quiz.id}">Редакция</button><button class="btn btn-danger btn-sm" data-action="delete-quiz" data-id="${quiz.id}">Изтрий</button>`}</div></div>`;
  }

  function renderLesson(lessonId) {
    const user = currentUser();
    const lesson = getLesson(lessonId);
    const course = getCourse(lesson?.courseId);
    if (!lesson || !canAccessCourse(course, user)) return renderNotFound("Урокът не е намерен или нямаш достъп.");
    const done = db.lessonProgress.some((p) => p.lessonId === lesson.id && p.studentId === user.id);
    const lessons = courseItems(course.id).lessons;
    const index = lessons.findIndex((item) => item.id === lesson.id);
    const previous = lessons[index - 1];
    const next = lessons[index + 1];

    renderShell(`
      <section class="page-head"><div><span class="eyebrow">📖 ${escapeHtml(course.shortTitle)}</span><h1>${escapeHtml(lesson.title)}</h1><p>${escapeHtml(lesson.summary)}</p></div><a class="btn btn-secondary" href="#course/${course.id}">← Към курса</a></section>
      <section class="two-col">
        <article class="panel lesson-content">${lesson.content}${lesson.videoUrl ? `<p><a class="btn btn-secondary" target="_blank" rel="noopener" href="${escapeHtml(safeExternalUrl(lesson.videoUrl))}">▶ Отвори видеото</a></p>` : ""}</article>
        <aside class="panel sticky">
          <h3>Напредък</h3>
          ${user.role === "student" ? `<p>${done ? "Урокът е отбелязан като завършен." : "След като прегледаш материала, отбележи урока."}</p><button class="btn ${done ? "btn-success" : "btn-primary"} btn-block" data-action="toggle-lesson-progress" data-id="${lesson.id}">${done ? "✓ Завършен — отмени" : "Отбележи като завършен"}</button>` : `<button class="btn btn-primary btn-block" data-action="open-lesson-modal" data-course-id="${course.id}" data-id="${lesson.id}">Редактирай урока</button>`}
          <div class="section-title"><h3>Навигация</h3></div>
          <div class="form-grid">${previous ? `<a class="btn btn-secondary btn-block" href="#lesson/${previous.id}">← ${escapeHtml(previous.title)}</a>` : ""}${next ? `<a class="btn btn-secondary btn-block" href="#lesson/${next.id}">${escapeHtml(next.title)} →</a>` : ""}</div>
        </aside>
      </section>
    `, "Урок");
  }

  function renderAssignment(assignmentId) {
    const user = currentUser();
    const assignment = getAssignment(assignmentId);
    const course = getCourse(assignment?.courseId);
    if (!assignment || !canAccessCourse(course, user)) return renderNotFound("Задачата не е намерена или нямаш достъп.");
    const submission = db.submissions.find((s) => s.assignmentId === assignment.id && s.studentId === user.id);
    const submissions = db.submissions.filter((s) => s.assignmentId === assignment.id).sort((a,b) => new Date(b.submittedAt)-new Date(a.submittedAt));

    renderShell(`
      <section class="page-head"><div><span class="eyebrow">📝 ${escapeHtml(course.shortTitle)}</span><h1>${escapeHtml(assignment.title)}</h1><p>${escapeHtml(assignment.description)}</p></div><a class="btn btn-secondary" href="#course/${course.id}">← Към курса</a></section>
      <section class="two-col">
        <article class="panel">
          <div class="gap-row"><span class="badge ${isOverdue(assignment.dueDate) ? "danger" : "warning"}">Срок: ${formatDateTime(assignment.dueDate)}</span><span class="badge gray">Максимум ${assignment.maxPoints} т.</span></div>
          <div class="section-title"><h2>Критерии за оценяване</h2></div>
          <div class="criteria">${escapeHtml(assignment.criteria)}</div>
          ${user.role === "student" ? renderSubmissionForm(assignment, submission) : renderSubmissionList(assignment, submissions)}
        </article>
        <aside class="panel sticky">
          <h3>Статус</h3>
          ${user.role === "student" ? (submission ? `<p><span class="badge ${Number.isFinite(submission.grade) ? "success" : "warning"}">${Number.isFinite(submission.grade) ? "Оценена" : "Предадена"}</span></p><p><strong>Предадена:</strong><br>${formatDateTime(submission.submittedAt)}</p>${Number.isFinite(submission.grade) ? `<p><strong>Резултат:</strong><br><span style="font-size:2rem;font-weight:900;color:var(--success)">${submission.grade}/${assignment.maxPoints}</span></p><p><strong>Обратна връзка:</strong><br>${escapeHtml(submission.feedback || "Няма добавен коментар.")}</p>` : ""}` : `<p>Все още не си предал работа.</p>`) : `<p><strong>${submissions.length}</strong> предадени работи</p><p><strong>${submissions.filter((s) => !Number.isFinite(s.grade)).length}</strong> чакат за проверка</p><button class="btn btn-primary btn-block" data-action="open-assignment-modal" data-course-id="${course.id}" data-id="${assignment.id}">Редактирай задачата</button>`}
        </aside>
      </section>
    `, "Задача");
  }

  function renderSubmissionForm(assignment, submission) {
    const link = submission?.link || "";
    return `<div class="section-title"><h2>${submission ? "Редактирай предаването" : "Предай своята работа"}</h2></div>
      <form class="form-grid" id="submission-form" data-assignment-id="${assignment.id}">
        <div class="field"><label>Кратък коментар</label><textarea name="text" placeholder="Опиши какво си направил и какво си използвал...">${escapeHtml(submission?.text || "")}</textarea></div>
        <div class="field"><label>Линк към проекта</label><input type="url" name="link" value="${escapeHtml(link)}" placeholder="https://..."></div>
        <div class="field"><label>Прикачи малък файл</label><input type="file" name="file"><small class="file-note">До 500 KB. За по-големи проекти използвай линк към GitHub, Drive или OneDrive.</small>${submission?.fileName ? `<span class="badge success">Текущ файл: ${escapeHtml(submission.fileName)}</span>` : ""}</div>
        <button class="btn btn-primary" type="submit">${submission ? "Запази промените" : "Предай работа"}</button>
      </form>`;
  }

  function renderSubmissionList(assignment, submissions) {
    return `<div class="section-title"><h2>Предадени работи</h2><span>${submissions.length} общо</span></div><div class="list">${submissions.length ? submissions.map((submission) => {
      const student = getUser(submission.studentId);
      return `<div class="list-item"><span class="avatar">${escapeHtml(student?.avatar || initials(student?.name))}</span><span class="list-item-main"><strong>${escapeHtml(student?.name || "Ученик")}</strong><span>${formatDateTime(submission.submittedAt)}${submission.link ? " · има линк" : ""}${submission.fileName ? " · има файл" : ""}</span></span><div class="list-actions">${submission.link ? `<a class="btn btn-secondary btn-sm" target="_blank" rel="noopener" href="${escapeHtml(safeExternalUrl(submission.link))}">Отвори линк</a>` : ""}${submission.fileData ? `<button class="btn btn-secondary btn-sm" data-action="download-submission" data-id="${submission.id}">Файл</button>` : ""}<button class="btn ${Number.isFinite(submission.grade) ? "btn-success" : "btn-primary"} btn-sm" data-action="open-grade-modal" data-id="${submission.id}">${Number.isFinite(submission.grade) ? `${submission.grade}/${assignment.maxPoints}` : "Оцени"}</button></div></div>`;
    }).join("") : emptyState("📥", "Няма предавания", "Учениците все още не са предали работа.")}</div>`;
  }

  function renderQuiz(quizId) {
    const user = currentUser();
    const quiz = getQuiz(quizId);
    const course = getCourse(quiz?.courseId);
    if (!quiz || !canAccessCourse(course, user)) return renderNotFound("Тестът не е намерен или нямаш достъп.");
    const attempt = db.quizAttempts.find((a) => a.quizId === quiz.id && a.studentId === user.id);

    let content = "";
    if (user.role === "teacher") {
      content = `<div class="panel"><div class="gap-row"><span class="badge gray">${quiz.questions.length} въпроса</span><span class="badge warning">Срок ${formatDate(quiz.dueDate)}</span></div><div class="section-title"><h2>Преглед на въпросите</h2></div>${quiz.questions.map((q, index) => `<div class="quiz-question"><h3>${index + 1}. ${escapeHtml(q.text)}</h3>${q.options.map((option, optionIndex) => `<div class="option ${optionIndex === q.correct ? "text-success" : ""}">${optionIndex === q.correct ? "✓" : "○"} ${escapeHtml(option)}</div>`).join("")}</div>`).join("")}<button class="btn btn-primary" data-action="open-quiz-modal" data-course-id="${course.id}" data-id="${quiz.id}">Редактирай теста</button></div>`;
    } else if (attempt) {
      content = `<div class="panel"><div class="gap-row"><span class="badge success">Завършен</span><span class="badge gray">${formatDateTime(attempt.submittedAt)}</span></div><h2>Резултат: ${attempt.score}/${attempt.maxScore}</h2><p>Успеваемост: <strong>${Math.round((attempt.score / attempt.maxScore) * 100)}%</strong></p>${quiz.questions.map((q, index) => { const answer = attempt.answers[index]; const correct = answer === q.correct; return `<div class="quiz-question"><h3>${index + 1}. ${escapeHtml(q.text)}</h3><p class="${correct ? "text-success" : "text-danger"}">${correct ? "✓ Правилен отговор" : `✗ Твоят отговор: ${escapeHtml(q.options[answer] || "Без отговор")}`}</p>${!correct ? `<p>Правилен отговор: <strong>${escapeHtml(q.options[q.correct])}</strong></p>` : ""}</div>`; }).join("")}</div>`;
    } else {
      content = `<form class="panel" id="quiz-attempt-form" data-quiz-id="${quiz.id}"><div class="gap-row"><span class="badge gray">${quiz.questions.length} въпроса</span><span class="badge ${isOverdue(quiz.dueDate) ? "danger" : "warning"}">Срок ${formatDateTime(quiz.dueDate)}</span></div><p>${escapeHtml(quiz.description)}</p><div class="section-title"><h2>Въпроси</h2></div>${quiz.questions.map((q, index) => `<fieldset class="quiz-question"><h3>${index + 1}. ${escapeHtml(q.text)}</h3>${q.options.map((option, optionIndex) => `<label class="option"><input type="radio" name="question-${index}" value="${optionIndex}" required><span>${escapeHtml(option)}</span></label>`).join("")}</fieldset>`).join("")}<button class="btn btn-primary" type="submit">Приключи теста</button></form>`;
    }

    renderShell(`<section class="page-head"><div><span class="eyebrow">✅ ${escapeHtml(course.shortTitle)}</span><h1>${escapeHtml(quiz.title)}</h1><p>${escapeHtml(quiz.description)}</p></div><a class="btn btn-secondary" href="#course/${course.id}">← Към курса</a></section>${content}`, "Тест");
  }

  function renderGrades() {
    const user = currentUser();
    if (user.role !== "student") return go("dashboard");
    const courses = db.courses.filter((course) => canAccessCourse(course, user));
    const assignmentRows = db.submissions.filter((s) => s.studentId === user.id).map((s) => ({ submission: s, assignment: getAssignment(s.assignmentId) })).filter((x) => x.assignment);
    const quizRows = db.quizAttempts.filter((a) => a.studentId === user.id).map((a) => ({ attempt: a, quiz: getQuiz(a.quizId) })).filter((x) => x.quiz);

    renderShell(`
      <section class="page-head"><div><span class="eyebrow">🏆 Резултати</span><h1>Оценки и напредък</h1><p>Преглед на резултатите от задачите, тестовете и завършените курсове.</p></div><span class="badge">⭐ ${studentPoints(user.id)} точки</span></section>
      <section class="grid grid-3">${courses.map((course) => statCard(course.icon, `${courseProgress(course.id,user.id)}%`, course.shortTitle)).join("")}</section>
      <div class="section-title"><h2>Практически задачи</h2></div>
      ${assignmentRows.length ? `<div class="table-wrap"><table><thead><tr><th>Курс</th><th>Задача</th><th>Предадена</th><th>Резултат</th><th>Статус</th></tr></thead><tbody>${assignmentRows.map(({submission,assignment}) => `<tr><td>${escapeHtml(getCourse(assignment.courseId)?.shortTitle || "")}</td><td><a href="#assignment/${assignment.id}"><strong>${escapeHtml(assignment.title)}</strong></a></td><td>${formatDate(submission.submittedAt)}</td><td>${Number.isFinite(submission.grade) ? `${submission.grade}/${assignment.maxPoints}` : "—"}</td><td><span class="badge ${Number.isFinite(submission.grade) ? "success" : "warning"}">${Number.isFinite(submission.grade) ? "Оценена" : "Чака проверка"}</span></td></tr>`).join("")}</tbody></table></div>` : emptyState("📝", "Няма предадени задачи", "Предадените задачи и оценки ще се покажат тук.")}
      <div class="section-title"><h2>Тестове</h2></div>
      ${quizRows.length ? `<div class="table-wrap"><table><thead><tr><th>Курс</th><th>Тест</th><th>Дата</th><th>Резултат</th><th>Процент</th></tr></thead><tbody>${quizRows.map(({attempt,quiz}) => `<tr><td>${escapeHtml(getCourse(quiz.courseId)?.shortTitle || "")}</td><td><a href="#quiz/${quiz.id}"><strong>${escapeHtml(quiz.title)}</strong></a></td><td>${formatDate(attempt.submittedAt)}</td><td>${attempt.score}/${attempt.maxScore}</td><td>${Math.round((attempt.score/attempt.maxScore)*100)}%</td></tr>`).join("")}</tbody></table></div>` : emptyState("✅", "Няма решени тестове", "Резултатите от тестовете ще се покажат тук.")}
    `, "Оценки");
  }

  function renderTeacherContent() {
    const user = currentUser();
    if (user.role !== "teacher") return go("dashboard");
    const courses = db.courses.filter((course) => course.teacherId === user.id);
    renderShell(`
      <section class="page-head"><div><span class="eyebrow">🧩 Съдържание</span><h1>Уроци, задачи и тестове</h1><p>Избери курс или използвай бързите бутони за добавяне на нов материал.</p></div><button class="btn btn-primary" data-action="open-course-modal">＋ Нов курс</button></section>
      ${courses.length ? courses.map((course) => {
        const items = courseItems(course.id);
        return `<section class="panel" style="margin-bottom:18px"><div class="page-head" style="margin-bottom:12px"><div><span class="badge">${escapeHtml(course.icon)} ${escapeHtml(course.shortTitle)}</span><h2 style="margin:10px 0 4px">${escapeHtml(course.title)}</h2><p>${items.lessons.length} урока · ${items.assignments.length} задачи · ${items.quizzes.length} теста</p></div><a class="btn btn-secondary" href="#course/${course.id}">Отвори курса</a></div><div class="gap-row"><button class="btn btn-primary btn-sm" data-action="open-lesson-modal" data-course-id="${course.id}">＋ Урок</button><button class="btn btn-secondary btn-sm" data-action="open-assignment-modal" data-course-id="${course.id}">＋ Задача</button><button class="btn btn-secondary btn-sm" data-action="open-quiz-modal" data-course-id="${course.id}">＋ Тест</button><button class="btn btn-secondary btn-sm" data-action="open-announcement-modal" data-course-id="${course.id}">＋ Съобщение</button></div></section>`;
      }).join("") : emptyState("🧩", "Няма създадени курсове", "Първо създай курс, а след това добави съдържание.", `<button class="btn btn-primary" data-action="open-course-modal">Създай курс</button>`)}
    `, "Учебно съдържание");
  }

  function renderTeacherSubmissions() {
    const user = currentUser();
    if (user.role !== "teacher") return go("dashboard");
    const courseIds = db.courses.filter((course) => course.teacherId === user.id).map((course) => course.id);
    const submissions = db.submissions.filter((s) => courseIds.includes(getAssignment(s.assignmentId)?.courseId)).sort((a,b) => new Date(b.submittedAt)-new Date(a.submittedAt));
    renderShell(`
      <section class="page-head"><div><span class="eyebrow">📝 Проверка</span><h1>Предадени работи</h1><p>Отваряй линкове и файлове, поставяй точки и давай обратна връзка.</p></div><span class="badge warning">${submissions.filter((s) => !Number.isFinite(s.grade)).length} чакат</span></section>
      ${submissions.length ? `<div class="table-wrap"><table><thead><tr><th>Ученик</th><th>Курс и задача</th><th>Предадена</th><th>Материали</th><th>Резултат</th></tr></thead><tbody>${submissions.map((submission) => {
        const assignment = getAssignment(submission.assignmentId); const course = getCourse(assignment.courseId); const student = getUser(submission.studentId);
        return `<tr><td><strong>${escapeHtml(student?.name || "Ученик")}</strong><br><span class="muted">${escapeHtml(student?.grade || "")}</span></td><td>${escapeHtml(course.shortTitle)}<br><a href="#assignment/${assignment.id}"><strong>${escapeHtml(assignment.title)}</strong></a></td><td>${formatDateTime(submission.submittedAt)}</td><td><div class="gap-row">${submission.link ? `<a class="btn btn-secondary btn-sm" target="_blank" rel="noopener" href="${escapeHtml(safeExternalUrl(submission.link))}">Линк</a>` : ""}${submission.fileData ? `<button class="btn btn-secondary btn-sm" data-action="download-submission" data-id="${submission.id}">Файл</button>` : ""}${!submission.link && !submission.fileData ? `<span class="muted">Само коментар</span>` : ""}</div></td><td><button class="btn ${Number.isFinite(submission.grade) ? "btn-success" : "btn-primary"} btn-sm" data-action="open-grade-modal" data-id="${submission.id}">${Number.isFinite(submission.grade) ? `${submission.grade}/${assignment.maxPoints}` : "Оцени"}</button></td></tr>`;
      }).join("")}</tbody></table></div>` : emptyState("📥", "Няма предадени работи", "Предадените задачи ще се появят тук.")}
    `, "Предадени работи");
  }

  function renderTeacherStudents() {
    const user = currentUser();
    if (user.role !== "teacher") return go("dashboard");
    const students = db.users.filter((item) => item.role === "student");
    renderShell(`
      <section class="page-head"><div><span class="eyebrow">👥 Потребители</span><h1>Ученици</h1><p>Създавай профили и виж в кои курсове е записан всеки ученик.</p></div><button class="btn btn-primary" data-action="open-student-modal">＋ Нов ученик</button></section>
      ${students.length ? `<div class="table-wrap"><table><thead><tr><th>Ученик</th><th>Имейл</th><th>Клас</th><th>Курсове</th><th>Действия</th></tr></thead><tbody>${students.map((student) => {
        const courses = db.courses.filter((course) => course.studentIds.includes(student.id));
        return `<tr><td><strong>${escapeHtml(student.name)}</strong></td><td>${escapeHtml(student.email)}</td><td>${escapeHtml(student.grade || "—")}</td><td>${courses.map((course) => `<span class="badge gray">${escapeHtml(course.shortTitle)}</span>`).join(" ") || "—"}</td><td><div class="gap-row"><button class="btn btn-secondary btn-sm" data-action="open-student-modal" data-id="${student.id}">Редакция</button><button class="btn btn-danger btn-sm" data-action="delete-student" data-id="${student.id}">Изтрий</button></div></td></tr>`;
      }).join("")}</tbody></table></div>` : emptyState("👥", "Няма ученици", "Създай първия ученически профил.")}
    `, "Ученици");
  }

  function renderSettings() {
    const user = currentUser();
    renderShell(`
      <section class="page-head"><div><span class="eyebrow">⚙️ Настройки</span><h1>${user.role === "teacher" ? "Платформа и данни" : "Моят профил"}</h1><p>Редактирай профила си и управлявай локалните данни на платформата.</p></div></section>
      <section class="two-col">
        <form class="panel form-grid" id="profile-form">
          <h2>Профил</h2>
          <div class="field"><label>Име</label><input name="name" required value="${escapeHtml(user.name)}"></div>
          <div class="field"><label>Имейл</label><input name="email" type="email" required value="${escapeHtml(user.email)}"></div>
          ${user.role === "student" ? `<div class="field"><label>Клас</label><input value="${escapeHtml(user.grade || "")}" disabled></div>` : ""}
          <div class="field"><label>Нова парола</label><input name="password" type="password" minlength="6" placeholder="Остави празно, за да не я променяш"></div>
          <button class="btn btn-primary" type="submit">Запази профила</button>
        </form>
        <aside class="panel form-grid">
          <h2>Данни</h2>
          <p>Информацията се пази само в този браузър. Можеш да я архивираш като JSON файл.</p>
          <button class="btn btn-secondary btn-block" data-action="export-data">⬇ Експортирай данните</button>
          <label class="btn btn-secondary btn-block" for="import-file">⬆ Импортирай данни</label><input id="import-file" type="file" accept="application/json" hidden>
          <button class="btn btn-danger btn-block" data-action="reset-data">↻ Върни демо данните</button>
          <div class="info-box"><strong>Важно:</strong> за истинска онлайн работа от различни устройства следващата стъпка е свързване с Firebase.</div>
        </aside>
      </section>
    `, "Настройки");
  }

  function renderNotFound(message = "Страницата не е намерена.") {
    renderShell(emptyState("🔎", "Няма такава страница", message, `<a class="btn btn-primary" href="#dashboard">Към таблото</a>`), "Не е намерено");
  }

  function renderRoute() {
    const user = currentUser();
    if (!user) {
      if (currentUserId) localStorage.removeItem(SESSION_KEY);
      currentUserId = "";
      renderLogin();
      return;
    }
    const [section, id] = routeParts();
    switch (section) {
      case "dashboard": return renderDashboard();
      case "courses": return renderCourses();
      case "course": return renderCourse(id);
      case "lesson": return renderLesson(id);
      case "assignment": return renderAssignment(id);
      case "quiz": return renderQuiz(id);
      case "grades": return renderGrades();
      case "settings": return renderSettings();
      case "teacher":
        if (id === "content") return renderTeacherContent();
        if (id === "submissions") return renderTeacherSubmissions();
        if (id === "students") return renderTeacherStudents();
        return renderNotFound();
      default: return renderNotFound();
    }
  }

  function openModal(title, body, large = false) {
    modalRoot.innerHTML = `<div class="modal-backdrop" data-action="close-modal"><section class="modal ${large ? "large" : ""}" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}" onclick="event.stopPropagation()"><header class="modal-head"><h2>${escapeHtml(title)}</h2><button class="icon-btn" data-action="close-modal" aria-label="Затвори">✕</button></header><div class="modal-body">${body}</div></section></div>`;
  }

  function closeModal() { modalRoot.innerHTML = ""; }

  function openCourseModal(courseId = "") {
    const user = currentUser();
    const course = courseId ? getCourse(courseId) : null;
    const students = db.users.filter((student) => student.role === "student");
    openModal(course ? "Редактиране на курс" : "Нов курс", `
      <form class="form-grid" id="course-form" data-id="${course?.id || ""}">
        <div class="form-row"><div class="field"><label>Кратко име</label><input name="shortTitle" required value="${escapeHtml(course?.shortTitle || "")}" placeholder="КМИТ · 7. клас"></div><div class="field"><label>Клас</label><input name="grade" required value="${escapeHtml(course?.grade || "")}" placeholder="7. клас"></div></div>
        <div class="field"><label>Заглавие</label><input name="title" required value="${escapeHtml(course?.title || "")}" placeholder="Мултимедийни и интерактивни приложения"></div>
        <div class="field"><label>Описание</label><textarea name="description" required>${escapeHtml(course?.description || "")}</textarea></div>
        <div class="form-row"><div class="field"><label>Икона</label><input name="icon" maxlength="4" value="${escapeHtml(course?.icon || "📚")}"></div><div class="field"><label>Цветова тема</label><select name="color"><option value="violet" ${course?.color === "violet" ? "selected" : ""}>Лилава</option><option value="blue" ${course?.color === "blue" ? "selected" : ""}>Синя</option><option value="green" ${course?.color === "green" ? "selected" : ""}>Зелена</option><option value="orange" ${course?.color === "orange" ? "selected" : ""}>Оранжева</option></select></div></div>
        <div class="field"><label>Записани ученици</label><div class="grid grid-2">${students.map((student) => `<label class="checkbox-row"><input type="checkbox" name="studentIds" value="${student.id}" ${course?.studentIds.includes(student.id) ? "checked" : ""}><span>${escapeHtml(student.name)} · ${escapeHtml(student.grade || "")}</span></label>`).join("") || `<span class="muted">Първо създай ученически профили.</span>`}</div></div>
        <label class="checkbox-row"><input type="checkbox" name="published" ${course?.published !== false ? "checked" : ""}><span>Курсът е публикуван</span></label>
        <div class="actions-end"><button type="button" class="btn btn-secondary" data-action="close-modal">Отказ</button><button class="btn btn-primary" type="submit">Запази курса</button></div>
      </form>`);
  }

  function openLessonModal(courseId, lessonId = "") {
    const lesson = lessonId ? getLesson(lessonId) : null;
    const nextOrder = db.lessons.filter((item) => item.courseId === courseId).length + 1;
    openModal(lesson ? "Редактиране на урок" : "Нов урок", `
      <form class="form-grid" id="lesson-form" data-id="${lesson?.id || ""}" data-course-id="${courseId}">
        <div class="field"><label>Заглавие</label><input name="title" required value="${escapeHtml(lesson?.title || "")}"></div>
        <div class="field"><label>Кратко описание</label><input name="summary" required value="${escapeHtml(lesson?.summary || "")}"></div>
        <div class="field"><label>Съдържание</label><textarea name="content" style="min-height:260px" required placeholder="Напиши съдържанието на урока...">${escapeHtml(lesson ? stripHtml(lesson.content) : "")}</textarea><small>Новите редове се запазват като параграфи. Примерният код може да бъде добавен като обикновен текст.</small></div>
        <div class="form-row"><div class="field"><label>Линк към видео</label><input name="videoUrl" type="url" value="${escapeHtml(lesson?.videoUrl || "")}" placeholder="https://..."></div><div class="field"><label>Пореден номер</label><input name="order" type="number" min="1" required value="${lesson?.order || nextOrder}"></div></div>
        <label class="checkbox-row"><input type="checkbox" name="published" ${lesson?.published !== false ? "checked" : ""}><span>Урокът е публикуван</span></label>
        <div class="actions-end"><button type="button" class="btn btn-secondary" data-action="close-modal">Отказ</button><button class="btn btn-primary" type="submit">Запази урока</button></div>
      </form>`, true);
  }

  function openAssignmentModal(courseId, assignmentId = "") {
    const assignment = assignmentId ? getAssignment(assignmentId) : null;
    openModal(assignment ? "Редактиране на задача" : "Нова задача", `
      <form class="form-grid" id="assignment-form" data-id="${assignment?.id || ""}" data-course-id="${courseId}">
        <div class="field"><label>Заглавие</label><input name="title" required value="${escapeHtml(assignment?.title || "")}"></div>
        <div class="field"><label>Условие</label><textarea name="description" required>${escapeHtml(assignment?.description || "")}</textarea></div>
        <div class="form-row"><div class="field"><label>Краен срок</label><input name="dueDate" type="datetime-local" required value="${toDateTimeLocal(assignment?.dueDate || "")}"></div><div class="field"><label>Максимален брой точки</label><input name="maxPoints" type="number" min="1" max="1000" required value="${assignment?.maxPoints || 100}"></div></div>
        <div class="field"><label>Критерии за оценяване</label><textarea name="criteria" required placeholder="Критерий – точки">${escapeHtml(assignment?.criteria || "")}</textarea></div>
        <label class="checkbox-row"><input type="checkbox" name="published" ${assignment?.published !== false ? "checked" : ""}><span>Задачата е публикувана</span></label>
        <div class="actions-end"><button type="button" class="btn btn-secondary" data-action="close-modal">Отказ</button><button class="btn btn-primary" type="submit">Запази задачата</button></div>
      </form>`);
  }

  function questionEditor(question = null, index = 0) {
    const q = question || { text: "", options: ["", "", "", ""], correct: 0 };
    return `<div class="question-editor" data-question-index="${index}"><div class="question-editor-head"><strong>Въпрос ${index + 1}</strong><button type="button" class="btn btn-danger btn-sm" data-action="remove-question">Премахни</button></div><div class="field"><label>Текст на въпроса</label><input class="q-text" required value="${escapeHtml(q.text)}"></div><div class="form-row" style="margin-top:12px">${q.options.map((option, optionIndex) => `<div class="field"><label>Отговор ${optionIndex + 1}</label><input class="q-option" required value="${escapeHtml(option)}"></div>`).join("")}</div><div class="field" style="margin-top:12px"><label>Правилен отговор</label><select class="q-correct">${[0,1,2,3].map((optionIndex) => `<option value="${optionIndex}" ${optionIndex === q.correct ? "selected" : ""}>Отговор ${optionIndex + 1}</option>`).join("")}</select></div></div>`;
  }

  function openQuizModal(courseId, quizId = "") {
    const quiz = quizId ? getQuiz(quizId) : null;
    const questions = quiz?.questions?.length ? quiz.questions : [null];
    openModal(quiz ? "Редактиране на тест" : "Нов тест", `
      <form class="form-grid" id="quiz-form" data-id="${quiz?.id || ""}" data-course-id="${courseId}">
        <div class="field"><label>Заглавие</label><input name="title" required value="${escapeHtml(quiz?.title || "")}"></div>
        <div class="field"><label>Описание</label><textarea name="description" required>${escapeHtml(quiz?.description || "")}</textarea></div>
        <div class="field"><label>Краен срок</label><input name="dueDate" type="datetime-local" required value="${toDateTimeLocal(quiz?.dueDate || "")}"></div>
        <div><div class="section-title"><h3>Въпроси</h3><button type="button" class="btn btn-secondary btn-sm" data-action="add-question">＋ Добави въпрос</button></div><div id="questions-container">${questions.map((q,index) => questionEditor(q,index)).join("")}</div></div>
        <label class="checkbox-row"><input type="checkbox" name="published" ${quiz?.published !== false ? "checked" : ""}><span>Тестът е публикуван</span></label>
        <div class="actions-end"><button type="button" class="btn btn-secondary" data-action="close-modal">Отказ</button><button class="btn btn-primary" type="submit">Запази теста</button></div>
      </form>`, true);
  }

  function openStudentModal(studentId = "") {
    const student = studentId ? getUser(studentId) : null;
    openModal(student ? "Редактиране на ученик" : "Нов ученически профил", `
      <form class="form-grid" id="student-form" data-id="${student?.id || ""}">
        <div class="field"><label>Име и фамилия</label><input name="name" required value="${escapeHtml(student?.name || "")}"></div>
        <div class="field"><label>Имейл</label><input name="email" type="email" required value="${escapeHtml(student?.email || "")}"></div>
        <div class="form-row"><div class="field"><label>Клас</label><input name="grade" required value="${escapeHtml(student?.grade || "")}" placeholder="7. клас"></div><div class="field"><label>${student ? "Нова парола" : "Парола"}</label><input name="password" type="password" minlength="6" ${student ? "" : "required"} placeholder="Минимум 6 знака"></div></div>
        <div class="field"><label>Запиши в курсове</label>${db.courses.filter((course) => course.teacherId === currentUser().id).map((course) => `<label class="checkbox-row"><input type="checkbox" name="courseIds" value="${course.id}" ${student && course.studentIds.includes(student.id) ? "checked" : ""}><span>${escapeHtml(course.shortTitle)} — ${escapeHtml(course.title)}</span></label>`).join("") || `<span class="muted">Все още няма създадени курсове.</span>`}</div>
        <div class="actions-end"><button type="button" class="btn btn-secondary" data-action="close-modal">Отказ</button><button class="btn btn-primary" type="submit">Запази ученика</button></div>
      </form>`);
  }

  function openAnnouncementModal(courseId) {
    openModal("Ново съобщение", `<form class="form-grid" id="announcement-form" data-course-id="${courseId}"><div class="field"><label>Заглавие</label><input name="title" required></div><div class="field"><label>Съобщение</label><textarea name="body" required></textarea></div><div class="actions-end"><button type="button" class="btn btn-secondary" data-action="close-modal">Отказ</button><button class="btn btn-primary" type="submit">Публикувай</button></div></form>`);
  }

  function openGradeModal(submissionId) {
    const submission = db.submissions.find((item) => item.id === submissionId);
    const assignment = getAssignment(submission?.assignmentId);
    const student = getUser(submission?.studentId);
    if (!submission || !assignment) return;
    openModal(`Оценяване: ${student?.name || "Ученик"}`, `
      <form class="form-grid" id="grade-form" data-id="${submission.id}">
        <div class="info-box"><strong>${escapeHtml(assignment.title)}</strong><br>${escapeHtml(submission.text || "Няма коментар от ученика.")}</div>
        ${submission.link ? `<a class="btn btn-secondary" target="_blank" rel="noopener" href="${escapeHtml(safeExternalUrl(submission.link))}">Отвори линка към проекта</a>` : ""}
        ${submission.fileData ? `<button type="button" class="btn btn-secondary" data-action="download-submission" data-id="${submission.id}">Изтегли ${escapeHtml(submission.fileName)}</button>` : ""}
        <div class="field"><label>Точки (максимум ${assignment.maxPoints})</label><input name="grade" type="number" min="0" max="${assignment.maxPoints}" required value="${Number.isFinite(submission.grade) ? submission.grade : ""}"></div>
        <div class="field"><label>Обратна връзка</label><textarea name="feedback" placeholder="Какво е направено добре и какво може да се подобри?">${escapeHtml(submission.feedback || "")}</textarea></div>
        <div class="actions-end"><button type="button" class="btn btn-secondary" data-action="close-modal">Отказ</button><button class="btn btn-primary" type="submit">Запази оценката</button></div>
      </form>`);
  }

  function refreshQuestionLabels() {
    document.querySelectorAll(".question-editor").forEach((editor, index) => {
      editor.dataset.questionIndex = index;
      const title = editor.querySelector(".question-editor-head strong");
      if (title) title.textContent = `Въпрос ${index + 1}`;
    });
  }

  async function readSmallFile(file) {
    if (!file || !file.size) return null;
    if (file.size > 500 * 1024) throw new Error("Файлът е по-голям от 500 KB.");
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ name: file.name, data: reader.result });
      reader.onerror = () => reject(new Error("Файлът не може да бъде прочетен."));
      reader.readAsDataURL(file);
    });
  }

  function downloadDataUrl(dataUrl, filename) {
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = filename || "file";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `klasna-staya-backup-${new Date().toISOString().slice(0,10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function confirmDelete(message) { return window.confirm(message); }

  document.addEventListener("click", (event) => {
    const navLink = event.target.closest(".nav a");
    if (navLink) sidebarOpen = false;
    const actionElement = event.target.closest("[data-action]");
    if (!actionElement) return;
    const action = actionElement.dataset.action;
    const id = actionElement.dataset.id || "";
    const courseId = actionElement.dataset.courseId || "";

    if (action === "logout") {
      localStorage.removeItem(SESSION_KEY); currentUserId = ""; location.hash = ""; renderRoute(); toast("Излезе от профила.");
    } else if (action === "toggle-sidebar") {
      sidebarOpen = !sidebarOpen; renderRoute();
    } else if (action === "close-sidebar") {
      sidebarOpen = false; renderRoute();
    } else if (action === "close-modal") {
      closeModal();
    } else if (action === "open-course-modal") {
      openCourseModal(id);
    } else if (action === "open-lesson-modal") {
      openLessonModal(courseId, id);
    } else if (action === "open-assignment-modal") {
      openAssignmentModal(courseId, id);
    } else if (action === "open-quiz-modal") {
      openQuizModal(courseId, id);
    } else if (action === "open-student-modal") {
      openStudentModal(id);
    } else if (action === "open-announcement-modal") {
      openAnnouncementModal(courseId);
    } else if (action === "open-grade-modal") {
      openGradeModal(id);
    } else if (action === "toggle-lesson-progress") {
      const user = currentUser();
      const existingIndex = db.lessonProgress.findIndex((p) => p.lessonId === id && p.studentId === user.id);
      if (existingIndex >= 0) { db.lessonProgress.splice(existingIndex, 1); toast("Урокът вече не е отбелязан като завършен."); }
      else { db.lessonProgress.push({ id: uid("progress"), lessonId: id, studentId: user.id, completedAt: now() }); toast("Браво! Урокът е завършен."); }
      saveDB(); renderRoute();
    } else if (action === "add-question") {
      const container = document.querySelector("#questions-container");
      if (container) { container.insertAdjacentHTML("beforeend", questionEditor(null, container.children.length)); refreshQuestionLabels(); }
    } else if (action === "remove-question") {
      const editors = document.querySelectorAll(".question-editor");
      if (editors.length <= 1) return toast("Тестът трябва да има поне един въпрос.", "error");
      actionElement.closest(".question-editor")?.remove(); refreshQuestionLabels();
    } else if (action === "download-submission") {
      const submission = db.submissions.find((item) => item.id === id);
      if (submission?.fileData) downloadDataUrl(submission.fileData, submission.fileName);
    } else if (action === "delete-course") {
      if (!confirmDelete("Да изтрия ли курса и цялото му съдържание?")) return;
      const lessonIds = db.lessons.filter((x) => x.courseId === id).map((x) => x.id);
      const assignmentIds = db.assignments.filter((x) => x.courseId === id).map((x) => x.id);
      const quizIds = db.quizzes.filter((x) => x.courseId === id).map((x) => x.id);
      db.courses = db.courses.filter((x) => x.id !== id);
      db.lessons = db.lessons.filter((x) => x.courseId !== id);
      db.assignments = db.assignments.filter((x) => x.courseId !== id);
      db.quizzes = db.quizzes.filter((x) => x.courseId !== id);
      db.submissions = db.submissions.filter((x) => !assignmentIds.includes(x.assignmentId));
      db.quizAttempts = db.quizAttempts.filter((x) => !quizIds.includes(x.quizId));
      db.lessonProgress = db.lessonProgress.filter((x) => !lessonIds.includes(x.lessonId));
      db.announcements = db.announcements.filter((x) => x.courseId !== id);
      saveDB(); toast("Курсът е изтрит."); go("courses");
    } else if (action === "delete-lesson") {
      if (!confirmDelete("Да изтрия ли този урок?")) return;
      db.lessons = db.lessons.filter((x) => x.id !== id); db.lessonProgress = db.lessonProgress.filter((x) => x.lessonId !== id); saveDB(); toast("Урокът е изтрит."); renderRoute();
    } else if (action === "delete-assignment") {
      if (!confirmDelete("Да изтрия ли задачата и всички предавания към нея?")) return;
      db.assignments = db.assignments.filter((x) => x.id !== id); db.submissions = db.submissions.filter((x) => x.assignmentId !== id); saveDB(); toast("Задачата е изтрита."); renderRoute();
    } else if (action === "delete-quiz") {
      if (!confirmDelete("Да изтрия ли теста и резултатите от него?")) return;
      db.quizzes = db.quizzes.filter((x) => x.id !== id); db.quizAttempts = db.quizAttempts.filter((x) => x.quizId !== id); saveDB(); toast("Тестът е изтрит."); renderRoute();
    } else if (action === "delete-student") {
      if (!confirmDelete("Да изтрия ли ученика и всички негови резултати?")) return;
      db.users = db.users.filter((x) => x.id !== id); db.courses.forEach((course) => { course.studentIds = course.studentIds.filter((studentId) => studentId !== id); }); db.submissions = db.submissions.filter((x) => x.studentId !== id); db.quizAttempts = db.quizAttempts.filter((x) => x.studentId !== id); db.lessonProgress = db.lessonProgress.filter((x) => x.studentId !== id); saveDB(); toast("Ученикът е изтрит."); renderRoute();
    } else if (action === "export-data") {
      exportData(); toast("Архивът е изтеглен.");
    } else if (action === "reset-data") {
      if (!confirmDelete("Това ще изтрие всички промени и ще върне демо данните. Продължаваме ли?")) return;
      db = clone(window.KSP_SEED); saveDB(); localStorage.removeItem(SESSION_KEY); currentUserId = ""; location.hash = ""; renderRoute(); toast("Демо данните са възстановени.");
    }
  });

  document.addEventListener("submit", async (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    event.preventDefault();
    const data = new FormData(form);

    try {
      if (form.id === "login-form") {
        const email = String(data.get("email") || "").trim().toLowerCase();
        const password = String(data.get("password") || "");
        const user = db.users.find((item) => item.email.toLowerCase() === email && item.password === password);
        if (!user) return toast("Невалиден имейл или парола.", "error");
        currentUserId = user.id; localStorage.setItem(SESSION_KEY, user.id); location.hash = "#dashboard"; renderRoute(); toast(`Добре дошъл, ${user.name.split(" ")[0]}!`);
      } else if (form.id === "course-form") {
        const id = form.dataset.id;
        const payload = {
          title: String(data.get("title") || "").trim(), shortTitle: String(data.get("shortTitle") || "").trim(), grade: String(data.get("grade") || "").trim(),
          description: String(data.get("description") || "").trim(), icon: String(data.get("icon") || "📚").trim() || "📚", color: String(data.get("color") || "violet"),
          studentIds: data.getAll("studentIds").map(String), published: data.get("published") === "on"
        };
        if (id) Object.assign(getCourse(id), payload);
        else db.courses.push({ id: uid("course"), ...payload, teacherId: currentUser().id, createdAt: now() });
        saveDB(); closeModal(); toast(id ? "Курсът е обновен." : "Курсът е създаден."); renderRoute();
      } else if (form.id === "lesson-form") {
        const id = form.dataset.id; const courseId = form.dataset.courseId;
        const payload = { courseId, title: String(data.get("title") || "").trim(), summary: String(data.get("summary") || "").trim(), content: plainToHtml(String(data.get("content") || "").trim()), videoUrl: safeExternalUrl(data.get("videoUrl")), order: Number(data.get("order")) || 1, published: data.get("published") === "on" };
        if (id) Object.assign(getLesson(id), payload);
        else db.lessons.push({ id: uid("lesson"), ...payload, createdAt: now() });
        saveDB(); closeModal(); toast(id ? "Урокът е обновен." : "Урокът е добавен."); renderRoute();
      } else if (form.id === "assignment-form") {
        const id = form.dataset.id; const courseId = form.dataset.courseId;
        const payload = { courseId, title: String(data.get("title") || "").trim(), description: String(data.get("description") || "").trim(), dueDate: new Date(String(data.get("dueDate"))).toISOString(), maxPoints: Number(data.get("maxPoints")) || 100, criteria: String(data.get("criteria") || "").trim(), published: data.get("published") === "on" };
        if (id) Object.assign(getAssignment(id), payload);
        else db.assignments.push({ id: uid("assignment"), ...payload, createdAt: now() });
        saveDB(); closeModal(); toast(id ? "Задачата е обновена." : "Задачата е добавена."); renderRoute();
      } else if (form.id === "quiz-form") {
        const id = form.dataset.id; const courseId = form.dataset.courseId;
        const editors = [...form.querySelectorAll(".question-editor")];
        const questions = editors.map((editor) => ({ id: uid("question"), text: editor.querySelector(".q-text").value.trim(), options: [...editor.querySelectorAll(".q-option")].map((input) => input.value.trim()), correct: Number(editor.querySelector(".q-correct").value) }));
        if (!questions.length || questions.some((q) => !q.text || q.options.some((option) => !option))) return toast("Попълни всички въпроси и отговори.", "error");
        const payload = { courseId, title: String(data.get("title") || "").trim(), description: String(data.get("description") || "").trim(), dueDate: new Date(String(data.get("dueDate"))).toISOString(), questions, published: data.get("published") === "on" };
        if (id) Object.assign(getQuiz(id), payload);
        else db.quizzes.push({ id: uid("quiz"), ...payload, createdAt: now() });
        saveDB(); closeModal(); toast(id ? "Тестът е обновен." : "Тестът е създаден."); renderRoute();
      } else if (form.id === "student-form") {
        const id = form.dataset.id;
        const email = String(data.get("email") || "").trim().toLowerCase();
        const duplicate = db.users.find((item) => item.email.toLowerCase() === email && item.id !== id);
        if (duplicate) return toast("Вече има профил с този имейл.", "error");
        const courseIds = data.getAll("courseIds").map(String);
        let student;
        if (id) {
          student = getUser(id); Object.assign(student, { name: String(data.get("name") || "").trim(), email, grade: String(data.get("grade") || "").trim(), avatar: initials(String(data.get("name") || "")) }); if (data.get("password")) student.password = String(data.get("password"));
        } else {
          student = { id: uid("user"), name: String(data.get("name") || "").trim(), email, password: String(data.get("password") || ""), role: "student", grade: String(data.get("grade") || "").trim(), avatar: initials(String(data.get("name") || "")) }; db.users.push(student);
        }
        db.courses.filter((course) => course.teacherId === currentUser().id).forEach((course) => { course.studentIds = course.studentIds.filter((studentId) => studentId !== student.id); if (courseIds.includes(course.id)) course.studentIds.push(student.id); });
        saveDB(); closeModal(); toast(id ? "Профилът е обновен." : "Ученикът е създаден."); renderRoute();
      } else if (form.id === "announcement-form") {
        db.announcements.push({ id: uid("announcement"), courseId: form.dataset.courseId, authorId: currentUser().id, title: String(data.get("title") || "").trim(), body: String(data.get("body") || "").trim(), createdAt: now() });
        saveDB(); closeModal(); toast("Съобщението е публикувано."); renderRoute();
      } else if (form.id === "submission-form") {
        const assignmentId = form.dataset.assignmentId; const studentId = currentUser().id;
        const fileInput = form.querySelector('input[name="file"]');
        const filePayload = fileInput?.files?.[0] ? await readSmallFile(fileInput.files[0]) : null;
        let submission = db.submissions.find((s) => s.assignmentId === assignmentId && s.studentId === studentId);
        const link = String(data.get("link") || "").trim();
        if (link && !safeExternalUrl(link)) return toast("Линкът трябва да започва с http:// или https://", "error");
        if (!submission) { submission = { id: uid("submission"), assignmentId, studentId, grade: null, feedback: "", status: "submitted" }; db.submissions.push(submission); }
        Object.assign(submission, { text: String(data.get("text") || "").trim(), link: safeExternalUrl(link), submittedAt: now(), status: "submitted" });
        if (filePayload) { submission.fileName = filePayload.name; submission.fileData = filePayload.data; }
        submission.grade = null; submission.feedback = "";
        if (!saveDB()) return;
        toast("Работата е предадена успешно."); renderRoute();
      } else if (form.id === "quiz-attempt-form") {
        const quiz = getQuiz(form.dataset.quizId); const answers = quiz.questions.map((_, index) => Number(data.get(`question-${index}`)));
        if (answers.some((answer) => Number.isNaN(answer))) return toast("Отговори на всички въпроси.", "error");
        const score = answers.reduce((sum, answer, index) => sum + (answer === quiz.questions[index].correct ? 1 : 0), 0);
        db.quizAttempts.push({ id: uid("attempt"), quizId: quiz.id, studentId: currentUser().id, answers, score, maxScore: quiz.questions.length, submittedAt: now() });
        saveDB(); toast(`Тестът е завършен: ${score}/${quiz.questions.length}`); renderRoute();
      } else if (form.id === "grade-form") {
        const submission = db.submissions.find((item) => item.id === form.dataset.id); const assignment = getAssignment(submission.assignmentId); const grade = Number(data.get("grade"));
        if (grade < 0 || grade > assignment.maxPoints) return toast(`Точките трябва да са между 0 и ${assignment.maxPoints}.`, "error");
        submission.grade = grade; submission.feedback = String(data.get("feedback") || "").trim(); submission.status = "graded"; submission.gradedAt = now();
        saveDB(); closeModal(); toast("Оценката е запазена."); renderRoute();
      } else if (form.id === "profile-form") {
        const user = currentUser(); const email = String(data.get("email") || "").trim().toLowerCase();
        if (db.users.some((item) => item.email.toLowerCase() === email && item.id !== user.id)) return toast("Имейлът вече се използва.", "error");
        user.name = String(data.get("name") || "").trim(); user.email = email; user.avatar = initials(user.name); if (data.get("password")) user.password = String(data.get("password"));
        saveDB(); toast("Профилът е обновен."); renderRoute();
      }
    } catch (error) {
      console.error(error);
      toast(error.message || "Възникна грешка.", "error");
    }
  });

  document.addEventListener("change", async (event) => {
    if (event.target.id !== "import-file") return;
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = JSON.parse(text);
      const required = ["users", "courses", "lessons", "assignments", "quizzes", "submissions", "quizAttempts", "lessonProgress", "announcements"];
      if (!required.every((key) => Array.isArray(imported[key]))) throw new Error("Файлът не е валиден архив на Класна стая+.");
      imported.version = window.KSP_SEED.version;
      db = imported; saveDB(); localStorage.removeItem(SESSION_KEY); currentUserId = ""; location.hash = ""; renderRoute(); toast("Данните са импортирани. Влез отново.");
    } catch (error) {
      toast(error.message || "Файлът не може да бъде импортиран.", "error");
    }
  });

  window.addEventListener("hashchange", renderRoute);
  if (!location.hash && currentUser()) location.hash = "#dashboard";
  renderRoute();
})();
