
(() => {
  "use strict";

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );

  let slideshowTimer = null;
  let currentSlide = 0;
  let paused = true;
  let lastFocused = null;

  function mediaURL(path) {
    if (
      typeof path !== "string" ||
      !path.startsWith("images/") ||
      path.includes("..") ||
      path.includes("\\")
    ) {
      throw new Error("Invalid media path.");
    }

    return new URL(
      path.split("/").map(encodeURIComponent).join("/"),
      document.baseURI
    ).href;
  }

  function number(value, fallback, min, max) {
    const result = Number(value);

    return Number.isFinite(result)
      ? Math.max(min, Math.min(max, result))
      : fallback;
  }

  function getItems(content, section) {
    if (!section || section.visible === false) {
      return [];
    }

    return section.items
      .filter(item => item.visible !== false)
      .map(item => ({
        ...item,
        asset: content.assets[item.assetId]
      }))
      .filter(item => item.asset);
  }

  function createMedia(asset, wallpaper = false) {
    const isVideo = asset.type === "video";

    const media = document.createElement(
      isVideo ? "video" : "img"
    );

    media.src = mediaURL(asset.path);

    if (isVideo) {
      media.playsInline = true;
      media.preload = "metadata";
      media.controls = !wallpaper;

      if (wallpaper) {
        media.muted = true;
        media.loop = true;
      }

    } else {
      media.alt = asset.alt || "";
      media.loading = wallpaper ? "eager" : "lazy";
      media.decoding = "async";
    }

    return media;
  }

  function renderWallpaper(content, section) {
    const wallpaper = document.querySelector(".wallpaper");

    const pauseButton =
      document.getElementById("pauseWallpaper");

    if (!wallpaper || !pauseButton) return;

    clearInterval(slideshowTimer);

    wallpaper.replaceChildren();

    const items = getItems(content, section);

    pauseButton.hidden = items.length === 0;

    if (!items.length) return;

    const settings = section.settings || {};

    const interval = number(
      settings.interval,
      9000,
      1000,
      60000
    );

    const transition = reducedMotion.matches
      ? 0
      : Math.min(
          interval,
          number(
            settings.transition,
            2000,
            0,
            10000
          )
        );

    const slides = items.map(item => {
      const slide = document.createElement("div");

      slide.className = "slide";

      slide.style.transition =
        `opacity ${transition}ms ease`;

      const media = createMedia(item.asset, true);

      Object.assign(media.style, {
        width: "100%",
        height: "100%",
        display: "block",
        objectFit:
          settings.fit === "contain"
            ? "contain"
            : "cover"
      });

      slide.append(media);
      wallpaper.append(slide);

      return slide;
    });

    currentSlide = 0;

    paused =
      reducedMotion.matches ||
      settings.autoplay === false;

    function updateSlides() {
      slides.forEach((slide, index) => {
        const active = index === currentSlide;

        slide.classList.toggle("active", active);

        const video = slide.querySelector("video");

        if (video) {
          if (active && !paused) {
            video.play().catch(() => {});
          } else {
            video.pause();
          }
        }
      });
    }

    function nextWallpaper() {
      currentSlide =
        (currentSlide + 1) % slides.length;

      updateSlides();
    }

    function startWallpaper() {
      clearInterval(slideshowTimer);

      if (slides.length > 1 && !paused) {
        slideshowTimer = setInterval(
          nextWallpaper,
          interval
        );
      }
    }

    function updatePauseButton() {
      pauseButton.textContent =
        paused ? "▶" : "Ⅱ";

      pauseButton.setAttribute(
        "aria-label",
        paused
          ? "Play wallpaper animation"
          : "Pause wallpaper animation"
      );
    }

    pauseButton.onclick = () => {
      paused = !paused;

      clearInterval(slideshowTimer);

      updateSlides();
      updatePauseButton();

      if (!paused) startWallpaper();
    };

    updateSlides();
    updatePauseButton();
    startWallpaper();
  }

  function renderSelectedWork(content, section) {
    const container = document.getElementById("work");

    const gallery = container?.querySelector(".gallery");

    if (!container || !gallery) return;

    gallery.replaceChildren();

    container.hidden =
      !section || section.visible === false;

    if (container.hidden) return;

    const settings = section.settings || {};

    gallery.classList.add("managed-gallery");

    gallery.style.setProperty(
      "--desktop-columns",
      Math.round(number(settings.columns, 2, 1, 6))
    );

    gallery.style.setProperty(
      "--tablet-columns",
      Math.round(number(settings.tabletColumns, 1, 1, 4))
    );

    gallery.style.setProperty(
      "--mobile-columns",
      Math.round(number(settings.mobileColumns, 1, 1, 3))
    );

    gallery.style.gap =
      `${number(settings.gap, 12, 0, 80)}px`;

    getItems(content, section).forEach(item => {
      const asset = item.asset;

      const isVideo = asset.type === "video";

      const canEnlarge =
        !isVideo && settings.lightbox !== false;

      const card = document.createElement(
        canEnlarge ? "button" : "div"
      );

      card.className = "gallery-item";

      if (canEnlarge) {
        card.type = "button";
      }

      const media = createMedia(asset);

      media.style.width = "100%";
      media.style.display = "block";

      card.append(media);

      if (canEnlarge) {
        card.onclick = () => {
          openLightbox(media, card);
        };
      }

      gallery.append(card);
    });
  }

  function openLightbox(media, trigger) {
    const lightbox =
      document.getElementById("lightbox");

    const image =
      document.getElementById("lightboxImage");

    const close =
      document.getElementById("lightboxClose");

    lastFocused = trigger;

    image.src = media.src;
    image.alt = media.alt;

    lightbox.classList.add("active");

    document.body.style.overflow = "hidden";

    close.focus();
  }

  function closeLightbox() {
    const lightbox =
      document.getElementById("lightbox");

    const image =
      document.getElementById("lightboxImage");

    lightbox.classList.remove("active");

    image.removeAttribute("src");

    document.body.style.overflow = "";

    lastFocused?.focus();
  }

  function initializeLightbox() {
    const lightbox =
      document.getElementById("lightbox");

    document.getElementById(
      "lightboxClose"
    ).onclick = closeLightbox;

    lightbox.onclick = event => {
      if (event.target === lightbox) {
        closeLightbox();
      }
    };

    document.addEventListener("keydown", event => {
      if (
        event.key === "Escape" &&
        lightbox.classList.contains("active")
      ) {
        closeLightbox();
      }
    });
  }

  function installStyles() {
    const style = document.createElement("style");

    style.textContent = `
      .gallery.managed-gallery {
        display: grid;
        grid-template-columns:
          repeat(
            var(--desktop-columns, 2),
            minmax(0, 1fr)
          );
      }

      .managed-gallery .gallery-item video {
        width: 100%;
        height: auto;
        display: block;
        background: #000;
      }

      [hidden] {
        display: none !important;
      }

      @media (max-width: 1024px) {
        .gallery.managed-gallery {
          grid-template-columns:
            repeat(
              var(--tablet-columns, 1),
              minmax(0, 1fr)
            );
        }
      }

      @media (max-width: 600px) {
        .gallery.managed-gallery {
          grid-template-columns:
            repeat(
              var(--mobile-columns, 1),
              minmax(0, 1fr)
            );
        }
      }
    `;

    document.head.append(style);
  }

  function validateContent(content) {
    if (
      content.schemaVersion !== 1 ||
      content.page !== "homepage" ||
      !Array.isArray(content.sections) ||
      !content.assets
    ) {
      throw new Error("Invalid homepage content.");
    }

    Object.values(content.assets).forEach(asset => {
      mediaURL(asset.path);
    });

    content.sections.forEach(section => {
      if (!Array.isArray(section.items)) {
        throw new Error("Invalid section items.");
      }
    });
  }

  async function initialize() {
    installStyles();
    initializeLightbox();

    try {
      const response = await fetch(
        "content/homepage.json",
        { cache: "no-store" }
      );

      if (!response.ok) {
        throw new Error("Could not load homepage content.");
      }

      const content = await response.json();

      validateContent(content);

      const wallpaper = content.sections.find(
        section => section.id === "wallpaper"
      );

      const selectedWork = content.sections.find(
        section => section.id === "selected-work"
      );

      renderWallpaper(content, wallpaper);

      renderSelectedWork(content, selectedWork);

      console.log(
        "STARSMANAGER Content Engine 0.9 initialized."
      );

    } catch (error) {
      console.error(
        "STARSMANAGER content error:",
        error
      );

      document.querySelectorAll(
        ".gallery-item"
      ).forEach(card => {
        const image = card.querySelector("img");

        if (image) {
          card.onclick = () => {
            openLightbox(image, card);
          };
        }
      });

      const pauseButton =
        document.getElementById("pauseWallpaper");

      if (pauseButton) {
        pauseButton.hidden = true;
      }
    }
  }

  initialize();

})();
