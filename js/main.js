(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const pad = (number) => String(number).padStart(2, "0");

  function escapeHTML(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  /* ------------------------------------------------------------------------
     Scene state
     ------------------------------------------------------------------------ */
  const scene = $("#scene");
  const desk = $("#desk");
  const dossier = $("#dossier");
  const folder = $("#folder");
  const dossierStage = $("#dossier-stage");
  const sheet = $("#sheet");
  const pages = $$(".page");
  const pageLive = $("#page-live");
  const pageCurrent = $("#page-current");
  const edgePrev = $("#edge-prev");
  const edgeNext = $("#edge-next");
  const edgeNextLabel = $(".edge-nav__label", edgeNext);
  const radars = $("#radars");

  let isOpen = false;
  let currentPage = 0;
  let pageTimer = 0;
  let closeTimer = 0;
  let focusTimer = 0;
  let swipeStart = null;
  let suppressClick = false;

  function isDialogOpen() {
    return Boolean(document.querySelector("dialog[open]"));
  }

  function setPage(index, options = {}) {
    const { animate = true, focus = false } = options;
    const target = Math.max(0, Math.min(pages.length - 1, index));
    const previous = pages[currentPage];
    const next = pages[target];
    const direction = target >= currentPage ? 1 : -1;
    const canAnimate = animate && !reduceMotion.matches && previous !== next;

    window.clearTimeout(pageTimer);
    pages.forEach((page) => {
      page.classList.remove("is-leaving", "anim-in-next", "anim-in-prev", "anim-out-next", "anim-out-prev");
    });

    if (previous !== next) {
      previous.inert = true;
      previous.setAttribute("aria-hidden", "true");
      previous.classList.remove("is-active");
      next.inert = false;
      next.removeAttribute("aria-hidden");
      next.classList.add("is-active");

      if (canAnimate) {
        previous.classList.add("is-leaving", direction > 0 ? "anim-out-next" : "anim-out-prev");
        next.classList.add(direction > 0 ? "anim-in-next" : "anim-in-prev");
        pageTimer = window.setTimeout(() => {
          previous.classList.remove("is-leaving", "anim-out-next", "anim-out-prev");
          next.classList.remove("anim-in-next", "anim-in-prev");
        }, 620);
      }
    }

    pages.forEach((page, i) => {
      if (i !== target) {
        page.inert = true;
        page.setAttribute("aria-hidden", "true");
        if (i !== currentPage) page.classList.remove("is-active");
      }
    });

    currentPage = target;
    const body = next.querySelector(".page__body");
    if (body) body.scrollTop = 0;

    if (radars) {
      radars.classList.remove("is-live");
      if (target === 1) {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => radars.classList.add("is-live"));
        });
      }
    }

    pageCurrent.textContent = pad(target + 1);
    edgePrev.disabled = target === 0;
    const lastPage = target === pages.length - 1;
    edgeNextLabel.textContent = lastPage ? "к столу" : "дальше";
    edgeNext.setAttribute(
      "aria-label",
      lastPage ? "Закрыть досье и вернуться к столу" : "Следующий лист"
    );
    pageLive.textContent = `Лист ${target + 1} из ${pages.length}. ${next.dataset.title || ""}`;

    if (focus) {
      window.clearTimeout(focusTimer);
      focusTimer = window.setTimeout(() => {
        const heading = next.querySelector(".page__title");
        if (heading) heading.focus({ preventScroll: true });
      }, canAnimate ? 140 : 0);
    }
  }

  function openDossier() {
    if (isOpen) return;
    isOpen = true;
    window.clearTimeout(closeTimer);
    window.clearTimeout(focusTimer);

    folder.setAttribute("aria-expanded", "true");
    dossier.inert = false;
    dossier.removeAttribute("aria-hidden");
    desk.inert = true;
    desk.setAttribute("aria-hidden", "true");

    // Always start at the first sheet.
    setPage(0, { animate: false, focus: false });

    desk.classList.add("is-opening");
    desk.classList.add("is-cover-active");
    scene.classList.add("is-open");

    focusTimer = window.setTimeout(() => {
      if (!isOpen) return;
      const heading = pages[0].querySelector(".page__title");
      if (heading) heading.focus({ preventScroll: true });
    }, reduceMotion.matches ? 0 : 1800);
  }

  function closeDossier() {
    if (!isOpen) return;
    isOpen = false;
    window.clearTimeout(focusTimer);

    scene.classList.remove("is-open");
    // Start closing the cover right away so the folder stays visible
    // underneath the fading dossier for the whole animation.
    desk.classList.remove("is-opening");
    dossier.inert = true;
    dossier.setAttribute("aria-hidden", "true");
    folder.setAttribute("aria-expanded", "false");

    if (dossier.contains(document.activeElement)) {
      document.activeElement.blur();
    }

    window.clearTimeout(closeTimer);
    closeTimer = window.setTimeout(() => {
      if (isOpen) return;
      desk.classList.remove("is-cover-active");
      desk.inert = false;
      desk.removeAttribute("aria-hidden");
      folder.focus({ preventScroll: true });
    }, reduceMotion.matches ? 0 : 1180);
  }

  function goPrev() {
    if (currentPage === 0) return;
    setPage(currentPage - 1, { focus: true });
  }

  function goNext() {
    if (currentPage === pages.length - 1) {
      closeDossier();
      return;
    }
    setPage(currentPage + 1, { focus: true });
  }

  folder.addEventListener("click", openDossier);
  $("#close-dossier").addEventListener("click", closeDossier);
  $$("[data-close-dossier]").forEach((button) => button.addEventListener("click", closeDossier));

  edgePrev.addEventListener("click", goPrev);
  edgeNext.addEventListener("click", goNext);

  document.addEventListener("keydown", (event) => {
    if (isDialogOpen()) return;
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;

    if (!isOpen) {
      const active = document.activeElement;
      if ((event.key === "Enter" || event.key === " ") && (active === document.body || active === folder)) {
        event.preventDefault();
        openDossier();
      }
      return;
    }

    if (event.key === "ArrowRight" || event.key === "PageDown") {
      event.preventDefault();
      goNext();
    } else if (event.key === "ArrowLeft" || event.key === "PageUp") {
      event.preventDefault();
      goPrev();
    } else if (event.key === "Home") {
      event.preventDefault();
      setPage(0, { focus: true });
    } else if (event.key === "End") {
      event.preventDefault();
      setPage(pages.length - 1, { focus: true });
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeDossier();
    }
  });

  /* Big side margins of the sheet also work as navigation areas. */
  dossierStage.addEventListener("click", (event) => {
    if (!isOpen) return;
    if (event.target.closest("button, a, input, select, textarea, dialog")) return;
    if (sheet.contains(event.target)) return;
    const rect = sheet.getBoundingClientRect();
    if (event.clientX < rect.left - 12) goPrev();
    else if (event.clientX > rect.right + 12) goNext();
  });

  /* Swipe ------------------------------------------------------------------ */
  dossierStage.addEventListener("touchstart", (event) => {
    if (event.touches.length !== 1) {
      swipeStart = null;
      return;
    }
    const touch = event.touches[0];
    swipeStart = { x: touch.clientX, y: touch.clientY, time: Date.now() };
  }, { passive: true });

  dossierStage.addEventListener("touchend", (event) => {
    if (!swipeStart || !event.changedTouches.length) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - swipeStart.x;
    const dy = touch.clientY - swipeStart.y;
    const elapsed = Date.now() - swipeStart.time;
    swipeStart = null;

    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.4 || elapsed > 900) return;
    suppressClick = true;
    window.setTimeout(() => { suppressClick = false; }, 420);
    if (dx < 0) goNext();
    else goPrev();
  }, { passive: true });

  dossierStage.addEventListener("click", (event) => {
    if (!suppressClick) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);

  /* ------------------------------------------------------------------------
     Radar charts
     ------------------------------------------------------------------------ */
  const radarData = {
    programming: {
      title: "Programming",
      axes: [
        ["C#", 5], ["Python", 4], ["SQL", 3], ["C++", 2], ["Web", 2], ["1C", 1]
      ]
    },
    gamedev: {
      title: "Game Dev",
      axes: [
        ["Unity", 5], ["Unreal", 4], ["Game design", 2], ["DoTween", 3],
        ["QA", 3], ["Blender", 4], ["Substance", 2]
      ]
    }
  };

  const SVG_NS = "http://www.w3.org/2000/svg";

  function svgEl(name, attrs = {}) {
    const node = document.createElementNS(SVG_NS, name);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  }

  function polarPoint(cx, cy, radius, angle) {
    return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
  }

  function buildRadar(figure) {
    const data = radarData[figure.dataset.radar];
    if (!data) return;
    const chart = $(".radar__chart", figure);
    const axes = data.axes;
    const count = axes.length;
    const cx = 170;
    const cy = 130;
    const radius = 86;
    const labelRadius = 112;
    const angleStep = (Math.PI * 2) / count;
    const startAngle = -Math.PI / 2;

    const svg = svgEl("svg", {
      viewBox: "0 0 340 260",
      role: "img",
      "aria-label": `Радар «${data.title}»: ${axes.map(([name, value]) => `${name} ${value} из 5`).join(", ")}`
    });

    const gridGroup = svgEl("g", { "aria-hidden": "true" });
    for (let ring = 1; ring <= 5; ring += 1) {
      const points = [];
      for (let i = 0; i < count; i += 1) {
        const [x, y] = polarPoint(cx, cy, (radius * ring) / 5, startAngle + angleStep * i);
        points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      }
      gridGroup.append(svgEl("polygon", {
        points: points.join(" "),
        class: ring === 5 ? "radar__grid radar__grid--outer" : "radar__grid"
      }));
    }
    for (let i = 0; i < count; i += 1) {
      const [x, y] = polarPoint(cx, cy, radius, startAngle + angleStep * i);
      gridGroup.append(svgEl("line", {
        x1: cx, y1: cy, x2: x.toFixed(1), y2: y.toFixed(1), class: "radar__axis"
      }));
    }
    svg.append(gridGroup);

    const plot = svgEl("g", { class: "radar__plot", "aria-hidden": "true" });
    const plotPoints = axes.map(([, value], i) => {
      const [x, y] = polarPoint(cx, cy, (radius * value) / 5, startAngle + angleStep * i);
      return [x, y];
    });
    plot.append(svgEl("polygon", { points: plotPoints.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ") }));
    plotPoints.forEach(([x, y]) => {
      plot.append(svgEl("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: "3" }));
    });
    svg.append(plot);

    const labels = svgEl("g", { "aria-hidden": "true" });
    axes.forEach(([name], i) => {
      const angle = startAngle + angleStep * i;
      const [x, y] = polarPoint(cx, cy, labelRadius, angle);
      const anchor = x > cx + 6 ? "start" : x < cx - 6 ? "end" : "middle";
      const dx = x > cx + 6 ? 2 : x < cx - 6 ? -2 : 0;
      const label = svgEl("text", {
        x: (x + dx).toFixed(1),
        y: y.toFixed(1),
        class: "radar__label",
        "text-anchor": anchor,
        "dominant-baseline": "middle"
      });
      label.textContent = name;
      labels.append(label);
    });
    svg.append(labels);
    chart.append(svg);
  }

  $$(".radar").forEach(buildRadar);

  /* ------------------------------------------------------------------------
     Project case data
     ------------------------------------------------------------------------ */
  const projects = {
    ato: {
      title: "A Tempting Offer",
      kicker: "Диплом · Unreal Engine 5 · 2026",
      platform: "PC · GAMESTART 4.3 / 5",
      summary: "3D-сюжетный хоррор в современной лаборатории. Ночные смены, задания работодателя и монстры, которых лучше не встречать без причины.",
      task: "Собрать дипломный проект: игровой цикл ночной смены в лаборатории, атмосферу постоянного напряжения и систему правил, за нарушение которых игрок расплачивается.",
      contrib: [
        "Геймдизайн: случайное расположение предметов, минимальное использование недиегетического и пространственного UI, соблюдение правил.",
        "Игровая логика и механики на Blueprints.",
        "Кат-сцены на Level Sequence с минимальными изменениями анимаций.",
        "Ориентация на аудиторию 16–28 лет и типы игроков по Бартлу: исследователи и карьеристы."
      ],
      result: "4.3 / 5 на GAMESTART. Участие в «VK Лаборатория» (на 18.08.2026).",
      meta: [
        ["Движок", "Unreal Engine 5"],
        ["Платформа", "PC / Windows"],
        ["Жанр", "Сюжетный хоррор"],
        ["Роль", "Game design · Blueprints · Level Sequence"]
      ],
      tags: ["Game design", "Blueprints", "Level Sequence", "PC"],
      hero: "media/img/ato-1.webp",
      heroAlt: "Электрощитовая в A Tempting Offer: игрок в перчатке тянется к автоматам",
      gallery: [
        { src: "media/img/ato-2.webp", alt: "Экран с уровнем энергии и подсказками управления", caption: "Интерфейс · энергия лаборатории" },
        { src: "media/img/ato-3.webp", alt: "Экран главного меню A Tempting Offer", caption: "Главное меню" },
        { src: "media/img/ato-4.webp", alt: "Тёмная сцена с монстром", caption: "Атмосфера лаборатории" },
        { src: "media/img/ato-loop.webp", alt: "Схема игрового цикла A Tempting Offer", caption: "Core loop" }
      ],
      links: [
        { label: "Страница на GAMESTART", href: "https://gamestart.donstu.ru/page-game/0a3251c7-3fa8-456f-a197-dba74d4c9e3d/", external: true, primary: true }
      ],
      note: "Оценка 4.3 / 5 — по данным страницы проекта на GAMESTART."
    },
    afloat: {
      title: "AFLOAT",
      kicker: "Геймджем · Unreal Engine 5",
      platform: "PC · TRAILER 0:30",
      summary: "Симулятор, где вы одновременно кассир и мерчандайзер: закупайтесь, продавайте с наценкой и постарайтесь откупиться от бандитов, пока товар не потерял в цене.",
      task: "Сделать экономический цикл с напряжением: время поджимает, а небрежное обращение с товарами снижает их стоимость. Референс — Supermarket Simulator.",
      contrib: ["Разработка искусственного интеллекта на Blueprints."],
      result: "Проект сделан в рамках геймджема.",
      meta: [
        ["Движок", "Unreal Engine 5"],
        ["Платформа", "PC / Windows"],
        ["Жанр", "Симулятор"],
        ["Роль", "AI · Blueprints"]
      ],
      tags: ["AI", "Blueprints", "Simulator", "Jam"],
      video: "media/video/afloat-trailer.mp4",
      poster: "media/img/afloat-poster.webp",
      gallery: [
        { src: "media/img/afloat-1.webp", alt: "Бандиты в помещении с полками товаров", caption: "Бандиты и магазин" },
        { src: "media/img/afloat-2.webp", alt: "Игровой процесс AFLOAT за прилавком", caption: "Игровой процесс" }
      ],
      links: [],
      note: "Трейлер — 30 секунд, локальный файл."
    },
    bunny: {
      title: "Bunny Nightmare",
      kicker: "Геймджем · Unity",
      platform: "PC · GAMEPLAY 0:20",
      summary: "Хоррор о семилетнем ребёнке, который просыпается в кошмаре. Чтобы вернуться, нужно собрать пять любимых игрушек в тёмных коридорах.",
      task: "Собрать игровой цикл хоррора на геймджеме: исследование, сбор предметов и давление атмосферы.",
      contrib: [
        "Программирование игровой логики и механик на Unity.",
        "Реализация игровых механик и логики уровня."
      ],
      result: "Проект участвовал в геймджеме на MyIndie.",
      meta: [
        ["Движок", "Unity"],
        ["Платформа", "PC / Windows"],
        ["Жанр", "Хоррор"],
        ["Роль", "Gameplay-логика"]
      ],
      tags: ["Unity", "Horror", "Gameplay", "Jam"],
      video: "media/video/bunny-gameplay.mp4",
      poster: "media/img/bunny-poster.webp",
      gallery: [
        { src: "media/img/bunny-1.webp", alt: "Титульный экран Bunny Nightmare с фигурой игрушки в темноте", caption: "Титульный экран" },
        { src: "media/img/bunny-2.webp", alt: "Тёмный коридор с игрушками и счётчиком 4/5", caption: "Коридор кошмара" }
      ],
      links: [
        { label: "Геймджем на MyIndie", href: "https://myindie.ru/jams/jam/gejmdzhem-vshe-ii", external: true, primary: true }
      ],
      note: "Геймплейное видео — 20 секунд."
    },
    sugar: {
      title: "SUGAR Adventure",
      kicker: "Прототип · Unreal Engine 5",
      platform: "PC · GAMEPLAY 0:20",
      summary: "Платформер с переключением 3D → 2D. Портал открывается ключом: в 2D земляные островки выстраиваются по одной оси, а каменные остаются на месте.",
      task: "Придумать и реализовать нестандартную механику перехода между пространствами, которая меняет прохождение уровня.",
      contrib: [
        "Геймдизайн и разработка механик на Blueprints.",
        "Прототип уровня с порталом, ключом и перестройкой геометрии."
      ],
      result: "Игра опубликована на itch.io; разработка освещена в посте на Reddit.",
      meta: [
        ["Движок", "Unreal Engine 5"],
        ["Платформа", "PC / Windows"],
        ["Жанр", "Платформер"],
        ["Роль", "Геймдизайн · Blueprints"]
      ],
      tags: ["Game design", "Blueprints", "Platformer", "Prototype"],
      video: "media/video/sugar-gameplay.mp4",
      poster: "media/img/sugar-poster.webp",
      gallery: [
        { src: "media/img/sugar-1.webp", alt: "Портал на парящем острове в SUGAR Adventure", caption: "Портал между 3D и 2D" },
        { src: "media/img/sugar-2.webp", alt: "Персонаж-морковка на каменной платформе", caption: "Протагонист на уровне" }
      ],
      links: [
        { label: "Играть на itch.io", href: "https://ilyamstr.itch.io/sahur-adventure", external: true, primary: true },
        { label: "Пост на Reddit", href: "https://www.reddit.com/r/itchio/s/HQI5UAAo6S", external: true }
      ],
      note: "Геймплейное видео — 20 секунд."
    },
    slime: {
      title: "Slime Defence",
      kicker: "Прототип · Unity · Android",
      platform: "ANDROID · APK 30,1 МБ",
      summary: "Tower Defense-прототип для Android: элементальные слаймы защищают родину героя, а комбинации и слияния решают исход боя.",
      task: "Собрать играбельный прототип на Unity: волны врагов, элементальные слаймы и их слияния.",
      contrib: ["Unity-прототип для Android.", "Механика комбинирования и слияния слаймов."],
      result: "Играбельный прототип доступен в APK.",
      meta: [
        ["Движок", "Unity"],
        ["Платформа", "Android"],
        ["Жанр", "Tower Defense"],
        ["Роль", "Прототип · геймплей"]
      ],
      tags: ["Unity", "Tower Defense", "Android", "Prototype"],
      hero: "media/img/slime-1.webp",
      heroAlt: "Скриншот Slime Defence в Unity: слаймы и скелеты на уровне",
      gallery: [],
      links: [
        { label: "Скачать APK · 30,1 МБ", href: "media/downloads/slime-defence.apk", download: true, primary: true }
      ],
      note: "Референсы: Samurai vs Zombies Defense, Cartoon Wars."
    },
    footagelib: {
      title: "FootageLib",
      kicker: "Инструмент · Python / PyQt",
      platform: "WINDOWS · EXE 33,6 МБ",
      summary: "Приложение для хранения и быстрого доступа к медиафутажам. Помогает экономить память, когда один и тот же футаж нужен в нескольких коллекциях.",
      task: "Убрать лишнее дублирование файлов и ускорить навигацию по библиотеке футажей.",
      contrib: [
        "Разработка desktop-приложения на Python с PyQt.",
        "Логика коллекций, учитывающая принадлежность одного футажа нескольким подборкам."
      ],
      result: "Windows-приложение для быстрой навигации и экономии памяти.",
      meta: [
        ["Стек", "Python + PyQt"],
        ["Формат", "Windows / EXE"],
        ["Тип", "Инструмент для медиа"],
        ["Роль", "Разработка приложения"]
      ],
      tags: ["Python", "PyQt", "Desktop", "Media tool"],
      hero: "media/img/footagelib-icon.webp",
      heroAlt: "Иконка приложения FootageLib",
      heroContain: true,
      gallery: [],
      links: [
        { label: "Скачать EXE · 33,6 МБ", href: "media/downloads/footagelib.exe", download: true, primary: true }
      ],
      note: "Windows-приложение. Ключевая цель — быстрая навигация и экономия памяти."
    },
    lume: {
      title: "Lume Face",
      kicker: "AI · React / PWA · 2026",
      platform: "PWA · ANDROID APK 1.4.0 · OFFLINE",
      summary: "Приватный офлайн-журнал косметолога: клиенты, визиты, услуги, трафарет лица и шеи с отметками препаратов, фото, заметки и подарочные сертификаты с QR-кодами. Без аккаунта и облака — все данные остаются на устройстве.",
      task: "Собрать полноценное приложение для ежедневной работы косметолога: быстрый ввод визитов, история клиента, визуальные отметки на лице и шее, сертификаты и резервные копии — всё офлайн.",
      contrib: [
        "Продуктовая разработка на React 19 + TypeScript + Vite при поддержке AI-инструментов.",
        "Хранение данных в IndexedDB, PWA-режим и сборка Android-приложения на Capacitor.",
        "Трафарет лица и шеи, отметки препаратов, фото до/после, напоминания и локальные уведомления.",
        "Сертификаты с QR-кодами, резервное копирование, импорт и восстановление данных.",
        "58 unit-тестов и 12 e2e-сценариев Playwright."
      ],
      result: "Работающее PWA и Android APK 1.4.0. Приложение полностью офлайн, без рекламы и трекеров.",
      meta: [
        ["Стек", "React 19 · TypeScript · Vite"],
        ["Хранение", "IndexedDB · локально"],
        ["Платформы", "Web PWA · Android"],
        ["Роль", "Разработка · продукт · AI-ассистирование"]
      ],
      tags: ["AI", "React", "PWA", "Offline", "Android", "IndexedDB"],
      hero: "media/img/lume-face-hero.webp",
      heroAlt: "Lume Face: светлый интерфейс журнала косметолога с карточками клиентов",
      gallery: [],
      links: [],
      note: "AI-проект: разработка велась с использованием AI-инструментов. Исходники и APK хранятся локально."
    },
    steam: {
      title: "Steam Roulette",
      kicker: "AI · JavaScript · GitHub Pages",
      platform: "WEB · STEAM API · LOCAL-FIRST",
      summary: "Рулетка достижений Steam: выбирает, какое достижение закрыть следующим, ведёт вызов, таймер, историю и статистику. Без рекламы и трекеров — данные остаются в браузере.",
      task: "Сделать лёгкий веб-инструмент, который помогает выбирать достижения из библиотеки Steam и превращает их закрытие в понятную игровую сессию.",
      contrib: [
        "Разработка интерфейса и логики рулетки на JavaScript при поддержке AI.",
        "Интеграция Steam Web API и локальное хранение данных без серверной части.",
        "Демо-режим, двуязычный интерфейс RU/EN, история, статистика и таймер.",
        "Публикация проекта на GitHub Pages."
      ],
      result: "Рабочая веб-версия с демо-режимом, доступная по ссылке.",
      meta: [
        ["Стек", "JavaScript · Steam Web API"],
        ["Хранение", "localStorage · local-first"],
        ["Платформа", "Web · GitHub Pages"],
        ["Роль", "Разработка · AI-ассистирование"]
      ],
      tags: ["AI", "JavaScript", "Steam", "Web", "Local-first"],
      hero: "media/img/steam-roulette-hero.webp",
      heroAlt: "Steam Roulette: фиолетовый интерфейс с гачапоном и рулеткой достижений",
      gallery: [],
      links: [
        { label: "Открыть демо", href: "https://melilya2001.github.io/Steam-Roulette/", external: true, primary: true },
        { label: "Исходники на GitHub", href: "https://github.com/MelIlya2001/Steam-Roulette", external: true }
      ],
      note: "AI-проект: разработка велась с использованием AI-инструментов."
    }
  };

  const projectDialog = $("#project-dialog");
  const projectContent = $("#project-content");
  let projectOpener = null;

  function buildProjectCase(project) {
    let media = "";
    if (project.video) {
      media = `<div class="case__media"><video controls playsinline preload="none" poster="${escapeHTML(project.poster || "")}" aria-label="${escapeHTML(project.title)} — видео"><source src="${escapeHTML(project.video)}" type="video/mp4"></video></div>`;
    } else if (project.hero) {
      media = `<div class="case__media${project.heroContain ? " case__media--contain" : ""}"><img src="${escapeHTML(project.hero)}" alt="${escapeHTML(project.heroAlt || project.title)}" decoding="async"></div>`;
    }

    const meta = project.meta
      .map(([label, value]) => `<div><dt>${escapeHTML(label)}</dt><dd>${escapeHTML(value)}</dd></div>`)
      .join("");

    const contributions = project.contrib && project.contrib.length
      ? `<ul>${project.contrib.map((item) => `<li>${escapeHTML(item)}</li>`).join("")}</ul>`
      : "";

    const gallery = project.gallery && project.gallery.length
      ? `<div class="case__gallery">${project.gallery.map((item) => `
          <figure>
            <img src="${escapeHTML(item.src)}" alt="${escapeHTML(item.alt)}" loading="lazy" decoding="async">
            <figcaption>${escapeHTML(item.caption)}</figcaption>
          </figure>`).join("")}</div>`
      : "";

    const links = project.links && project.links.length
      ? `<div class="case__links">${project.links.map((link) => {
          const icon = link.download ? "i-download" : link.external ? "i-up-right" : "i-arrow";
          const attrs = [
            `class="btn ${link.primary ? "btn--ink" : "btn--ghost"}"`,
            `href="${escapeHTML(link.href)}"`,
            link.external ? 'target="_blank" rel="noopener"' : "",
            link.download ? "download" : ""
          ].filter(Boolean).join(" ");
          return `<a ${attrs}>${escapeHTML(link.label)}<svg class="icon" aria-hidden="true"><use href="#${icon}"></use></svg></a>`;
        }).join("")}</div>`
      : "";

    return `
      <header>
        <p class="case__kicker">${escapeHTML(project.kicker)}</p>
        <h2 class="case__title" id="project-title">${escapeHTML(project.title)}</h2>
        <p class="case__platform">${escapeHTML(project.platform)}</p>
      </header>
      ${media}
      <p class="case__summary">${escapeHTML(project.summary)}</p>
      <dl class="case__meta">${meta}</dl>
      <div class="case__cols">
        <section class="case__section">
          <h3>Задача</h3>
          <p>${escapeHTML(project.task)}</p>
        </section>
        <section class="case__section">
          <h3>Вклад</h3>
          ${contributions}
          <p class="case__result">${escapeHTML(project.result)}</p>
        </section>
      </div>
      <ul class="case__tags" aria-label="Теги проекта">${project.tags.map((tag) => `<li>${escapeHTML(tag)}</li>`).join("")}</ul>
      ${gallery}
      ${links}
      <p class="case__note">${escapeHTML(project.note)}</p>
    `;
  }

  function openProject(key, opener) {
    const project = projects[key];
    if (!project) return;
    projectOpener = opener || null;
    projectContent.innerHTML = buildProjectCase(project);
    if (!projectDialog.open) projectDialog.showModal();
    const close = $(".modal__close", projectDialog);
    if (close) close.focus({ preventScroll: true });
  }

  $$("[data-project]").forEach((button) => {
    button.addEventListener("click", () => openProject(button.dataset.project, button));
  });

  /* ------------------------------------------------------------------------
     Lightbox
     ------------------------------------------------------------------------ */
  const lightbox = $("#lightbox");
  const lightboxMedia = $("#lightbox-media");
  const lightboxCaption = $("#lightbox-caption");
  const lightboxCount = $("#lightbox-count");
  const lightboxPrev = $("#lightbox-prev");
  const lightboxNext = $("#lightbox-next");
  const artButtons = $$("#art-grid [data-lightbox]");
  const lightboxItems = artButtons.map((button) => ({
    src: button.dataset.full,
    type: button.dataset.type || "image",
    poster: button.dataset.poster || "",
    caption: button.dataset.caption || "",
    alt: button.dataset.alt || button.getAttribute("aria-label") || "",
    button
  }));
  let lightboxIndex = 0;
  let lightboxOpener = null;

  function renderLightbox() {
    const item = lightboxItems[lightboxIndex];
    if (!item) return;
    lightboxMedia.replaceChildren();

    if (item.type === "video") {
      const video = document.createElement("video");
      video.src = item.src;
      video.poster = item.poster;
      video.controls = true;
      video.autoplay = true;
      video.playsInline = true;
      video.preload = "metadata";
      video.setAttribute("aria-label", item.caption);
      lightboxMedia.append(video);
    } else {
      const image = document.createElement("img");
      image.src = item.src;
      image.alt = item.alt;
      image.decoding = "async";
      lightboxMedia.append(image);
    }

    lightboxCaption.textContent = item.caption;
    lightboxCount.textContent = `${pad(lightboxIndex + 1)} / ${pad(lightboxItems.length)}`;
    lightboxPrev.hidden = lightboxItems.length < 2;
    lightboxNext.hidden = lightboxItems.length < 2;
  }

  function openLightbox(index, opener) {
    if (!lightboxItems.length) return;
    lightboxIndex = (index + lightboxItems.length) % lightboxItems.length;
    lightboxOpener = opener || null;
    renderLightbox();
    if (!lightbox.open) lightbox.showModal();
    const close = $(".lightbox__close", lightbox);
    if (close) close.focus({ preventScroll: true });
  }

  function stepLightbox(delta) {
    if (!lightboxItems.length) return;
    lightboxIndex = (lightboxIndex + delta + lightboxItems.length) % lightboxItems.length;
    renderLightbox();
  }

  artButtons.forEach((button, index) => {
    button.addEventListener("click", () => openLightbox(index, button));
  });
  lightboxPrev.addEventListener("click", () => stepLightbox(-1));
  lightboxNext.addEventListener("click", () => stepLightbox(1));
  lightbox.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      stepLightbox(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      stepLightbox(1);
    }
  });
  $(".lightbox__frame", lightbox).addEventListener("click", (event) => {
    if (event.target === event.currentTarget || event.target === lightboxMedia || event.target === $(".lightbox__figure", lightbox)) {
      lightbox.close();
    }
  });

  /* ------------------------------------------------------------------------
     Document viewer
     ------------------------------------------------------------------------ */
  const docs = {
    diploma: {
      title: "Диплом о высшем образовании",
      note: "Скан оригинала · 2026. Бакалавр по направлению «Прикладная информатика».",
      src: "media/img/docs/diploma-full.webp?v=3",
      alt: "Скан диплома о высшем образовании на имя Мельникова Ильи Дмитриевича",
      pdf: "media/docs/scans/diploma.pdf"
    },
    "big-data": {
      title: "Специалист по большим данным",
      note: "Диплом о профессиональной переподготовке · 2023 · скан оригинала.",
      src: "media/img/docs/big-data-full.webp?v=3",
      alt: "Скан диплома «Специалист по большим данным» на имя Мельникова Ильи Дмитриевича",
      pdf: "media/docs/scans/big-data.pdf"
    },
    "digital-curator": {
      title: "Цифровой куратор",
      note: "Диплом о профессиональной переподготовке · 2023 · скан оригинала.",
      src: "media/img/docs/digital-curator-full.webp?v=3",
      alt: "Скан диплома «Цифровой куратор» на имя Мельникова Ильи Дмитриевича",
      pdf: "media/docs/scans/digital-curator.pdf"
    },
    "hse-jam": {
      title: "Сертификат геймджема ВШЭ",
      note: "Участие в финале геймджема ФКН с проектом Bunny Nightmare · скан оригинала.",
      src: "media/img/docs/hse-jam-full.webp?v=3",
      alt: "Скан сертификата геймджема ВШЭ на имя Мельникова Ильи",
      pdf: "media/docs/scans/hse-jam.pdf"
    }
  };

  const docDialog = $("#doc-dialog");
  const docTitle = $("#doc-title");
  const docNote = $("#doc-note");
  const docImage = $("#doc-image");
  const docPdf = $("#doc-pdf");
  let docOpener = null;

  function openDoc(key, opener) {
    const doc = docs[key];
    if (!doc) return;
    docOpener = opener || null;
    docTitle.textContent = doc.title;
    docNote.textContent = doc.note;
    docImage.src = doc.src;
    docImage.alt = doc.alt;
    docPdf.href = doc.pdf;
    if (!docDialog.open) docDialog.showModal();
    const close = $(".modal__close", docDialog);
    if (close) close.focus({ preventScroll: true });
  }

  $$("[data-doc]").forEach((button) => {
    button.addEventListener("click", () => openDoc(button.dataset.doc, button));
  });

  /* ------------------------------------------------------------------------
     Dialog plumbing
     ------------------------------------------------------------------------ */
  $$("[data-close-dialog]").forEach((button) => {
    button.addEventListener("click", () => {
      const dialog = button.closest("dialog");
      if (dialog) dialog.close();
    });
  });

  [projectDialog, lightbox, docDialog].forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
      $$("video", dialog).forEach((video) => video.pause());
    });
  });

  projectDialog.addEventListener("close", () => {
    if (projectOpener && projectOpener.isConnected) projectOpener.focus({ preventScroll: true });
  });
  docDialog.addEventListener("close", () => {
    if (docOpener && docOpener.isConnected) docOpener.focus({ preventScroll: true });
  });
  lightbox.addEventListener("close", () => {
    lightboxMedia.replaceChildren();
    if (lightboxOpener && lightboxOpener.isConnected) lightboxOpener.focus({ preventScroll: true });
  });

  /* ------------------------------------------------------------------------
     Copy email + toast
     ------------------------------------------------------------------------ */
  const toast = $("#toast");
  let toastTimer = 0;

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2300);
  }

  function fallbackCopy(text) {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    area.style.pointerEvents = "none";
    document.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (error) {
      ok = false;
    }
    area.remove();
    return ok;
  }

  async function copyEmail(text) {
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (error) {
      ok = false;
    }
    if (!ok) ok = fallbackCopy(text);
    showToast(ok ? "email скопирован" : `email: ${text}`);
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-copy]");
    if (!button) return;
    copyEmail(button.dataset.copy);
  });

  /* ------------------------------------------------------------------------
     Initial state
     ------------------------------------------------------------------------ */
  pages.forEach((page, index) => {
    page.inert = index !== 0;
    if (index !== 0) page.setAttribute("aria-hidden", "true");
  });
  setPage(0, { animate: false, focus: false });
})();
