window.KSP_SEED = {
  version: 2,
  users: [
    { id: "u-teacher", name: "Алиса Попова", email: "teacher@klasna.bg", password: "teacher123", role: "teacher", grade: "", avatar: "АП" },
    { id: "u-student", name: "Даниел Иванов", email: "student@klasna.bg", password: "student123", role: "student", grade: "7. клас", avatar: "ДИ" },
    { id: "u-maria", name: "Мария Петрова", email: "maria@klasna.bg", password: "student123", role: "student", grade: "7. клас", avatar: "МП" },
    { id: "u-georgi", name: "Георги Димитров", email: "georgi@klasna.bg", password: "student123", role: "student", grade: "11. клас", avatar: "ГД" }
  ],
  courses: [
    {
      id: "c-web7",
      title: "Мултимедийни и интерактивни приложения",
      shortTitle: "КМИТ · 7. клас",
      grade: "7. клас",
      description: "HTML, CSS, JavaScript, видеообработка и проектна работа.",
      icon: "🌐",
      color: "violet",
      teacherId: "u-teacher",
      studentIds: ["u-student", "u-maria"],
      published: true,
      createdAt: "2026-06-01T08:00:00.000Z"
    },
    {
      id: "c-csharp11",
      title: "Обектно-ориентирано програмиране с C#",
      shortTitle: "Информатика · 11. клас",
      grade: "11. клас",
      description: "Класове, наследяване, полиморфизъм, колекции и GUI приложения.",
      icon: "💻",
      color: "blue",
      teacherId: "u-teacher",
      studentIds: ["u-georgi"],
      published: true,
      createdAt: "2026-06-02T08:00:00.000Z"
    }
  ],
  lessons: [
    {
      id: "l-html-intro",
      courseId: "c-web7",
      title: "Как работи един уебсайт?",
      summary: "Ролята на HTML, CSS и JavaScript.",
      content: `<h2>Трите основни технологии</h2><p><strong>HTML</strong> създава структурата на страницата. <strong>CSS</strong> определя външния вид, а <strong>JavaScript</strong> добавя интерактивност.</p><div class="info-box"><strong>Запомни:</strong> HTML не е език за програмиране, а маркиращ език.</div><h2>Пример</h2><pre><code>&lt;h1&gt;Моята първа страница&lt;/h1&gt;\n&lt;p&gt;Здравей, свят!&lt;/p&gt;</code></pre>`,
      videoUrl: "",
      order: 1,
      published: true,
      createdAt: "2026-06-03T08:00:00.000Z"
    },
    {
      id: "l-html-structure",
      courseId: "c-web7",
      title: "HTML структура",
      summary: "Заглавия, параграфи, изображения и връзки.",
      content: `<h2>Основна структура</h2><p>Всеки HTML документ започва с декларация за типа на документа и съдържа елементите <code>html</code>, <code>head</code> и <code>body</code>.</p><pre><code>&lt;!DOCTYPE html&gt;\n&lt;html lang=&quot;bg&quot;&gt;\n  &lt;head&gt;...&lt;/head&gt;\n  &lt;body&gt;...&lt;/body&gt;\n&lt;/html&gt;</code></pre>`,
      videoUrl: "",
      order: 2,
      published: true,
      createdAt: "2026-06-04T08:00:00.000Z"
    },
    {
      id: "l-css-start",
      courseId: "c-web7",
      title: "Първи стилове с CSS",
      summary: "Цветове, шрифтове, разстояния и карти.",
      content: `<h2>CSS правило</h2><p>Едно CSS правило съдържа селектор и блок от свойства.</p><pre><code>h1 {\n  color: rebeccapurple;\n  font-size: 42px;\n}</code></pre>`,
      videoUrl: "",
      order: 3,
      published: true,
      createdAt: "2026-06-05T08:00:00.000Z"
    },
    {
      id: "l-oop",
      courseId: "c-csharp11",
      title: "Класове и обекти",
      summary: "Полета, свойства, конструктори и методи.",
      content: `<h2>Какво е клас?</h2><p>Класът е шаблон, който описва данните и поведението на обектите.</p><pre><code>class Student\n{\n    public string Name { get; set; }\n    public int Grade { get; set; }\n}</code></pre>`,
      videoUrl: "",
      order: 1,
      published: true,
      createdAt: "2026-06-06T08:00:00.000Z"
    }
  ],
  assignments: [
    {
      id: "a-personal-page",
      courseId: "c-web7",
      title: "Създай лична уеб страница",
      description: "Създай responsive страница за себе си, любимо занимание или учебна тема. Използвай семантичен HTML и собствен CSS.",
      dueDate: "2026-06-24T20:00",
      maxPoints: 100,
      criteria: "HTML структура – 20 т.\nCSS оформление – 25 т.\nИзображения и връзки – 15 т.\nResponsive дизайн – 20 т.\nКреативност и завършеност – 20 т.",
      published: true,
      createdAt: "2026-06-07T08:00:00.000Z"
    },
    {
      id: "a-video",
      courseId: "c-web7",
      title: "Видео проект до 1 минута",
      description: "Създай кратко видео с продължителност между 20 и 60 секунди. Добави заглавие, преходи, музика и финални надписи.",
      dueDate: "2026-06-28T20:00",
      maxPoints: 50,
      criteria: "Съдържание – 15 т.\nМонтаж – 15 т.\nЗвук – 10 т.\nАвторски решения – 10 т.",
      published: true,
      createdAt: "2026-06-08T08:00:00.000Z"
    },
    {
      id: "a-csharp-class",
      courseId: "c-csharp11",
      title: "Модел на библиотечна книга",
      description: "Създай клас Book с капсулирани полета, свойства с валидация, конструктор и метод за извеждане.",
      dueDate: "2026-06-30T20:00",
      maxPoints: 60,
      criteria: "Капсулация – 20 т.\nВалидация – 15 т.\nКонструктор – 10 т.\nМетоди – 15 т.",
      published: true,
      createdAt: "2026-06-09T08:00:00.000Z"
    }
  ],
  quizzes: [
    {
      id: "q-html-basics",
      courseId: "c-web7",
      title: "Кратък тест: HTML основи",
      description: "Провери знанията си за основните HTML елементи.",
      dueDate: "2026-06-26T20:00",
      published: true,
      questions: [
        { id: "q1", text: "Кой елемент се използва за най-важно заглавие?", options: ["<p>", "<h1>", "<title>", "<header>"], correct: 1 },
        { id: "q2", text: "Кой атрибут задава адреса на връзка?", options: ["src", "href", "alt", "class"], correct: 1 },
        { id: "q3", text: "Кой елемент добавя изображение?", options: ["<picture-text>", "<image>", "<img>", "<media>"], correct: 2 }
      ],
      createdAt: "2026-06-10T08:00:00.000Z"
    }
  ],
  submissions: [
    {
      id: "s-maria-page",
      assignmentId: "a-personal-page",
      studentId: "u-maria",
      text: "Направих сайт за любими книги. Добавих responsive меню и галерия.",
      link: "https://example.com/maria-project",
      fileName: "",
      fileData: "",
      submittedAt: "2026-06-15T17:30:00.000Z",
      status: "submitted",
      grade: null,
      feedback: ""
    }
  ],
  quizAttempts: [],
  lessonProgress: [
    { id: "p1", lessonId: "l-html-intro", studentId: "u-student", completedAt: "2026-06-12T16:00:00.000Z" }
  ],
  announcements: [
    {
      id: "n1",
      courseId: "c-web7",
      authorId: "u-teacher",
      title: "Подготовка за проектната седмица",
      body: "Прегледайте първите три урока и започнете работа по личната уеб страница.",
      createdAt: "2026-06-14T08:30:00.000Z"
    }
  ]
};
