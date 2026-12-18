
(() => {
  "use strict";

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );

  let content = null;
  let slideshowTimer = null;
  let resizeTimer = null;
  let currentSlide = 0;
  let currentDevice = null;
  let paused = true;
  let userPaused = null;
  let lastFocused = null;

  /* MEDIA PATHS */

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
      path.split("/")
        .map(encodeURIComponent)
        .join("/"),
      document.baseURI
    ).href;
  }

  function number(value, fallback, min, max) {
    const result = Number(value);

    return Number.isFinite(result)
      ? Math.max(min, Math.min(max, result))
      : fallback;
  }

  /* RESPONSIVE DEVICE DETECTION */

  function getDevice(section) {
    if(["desktop","tablet","mobile"].includes(window.__starsPreviewDevice))return window.__starsPreviewDevice;
    const breakpoints =
      section?.responsive?.breakpoints || {};

    const mobile = number(
      breakpoints.mobile,
      600,
      320,
      900
    );

    const tablet = number(
      breakpoints.tablet,
      1024,
      mobile + 1,
      1600
    );

    const width = window.innerWidth;

    if (width <= mobile) return "mobile";
    if (width <= tablet) return "tablet";

    return "desktop";
  }

  /* RESPONSIVE SETTINGS */

  function getSectionSettings(section, device) {
    const defaults = {
      interval: 9000,
      transition: 2000,
      autoplay: true,
      fit: "cover",
      zoom: 1,
      positionX: 50,
      positionY: 50,
      videoMuted: true,
      videoLoop: true
    };

    const base = {
      ...defaults,
      ...section.settings
    };

    const desktop =
      section.responsive?.desktop;

    const desktopSettings = {
      ...base,
      ...(desktop?.inherit === false
        ? desktop.settings
        : {})
    };

    if (device === "desktop") {
      return desktopSettings;
    }

    const profile =
      section.responsive?.[device];

    if (!profile || profile.inherit !== false) {
      return desktopSettings;
    }

    return {
      ...desktopSettings,
      ...profile.settings
    };
  }

  function getItemSettings(
    section,
    item,
    device
  ) {
    const sectionSettings =
      getSectionSettings(section, device);

    const desktop =
      item.responsive?.desktop;

    const desktopSettings = {
      ...item.settings,
      ...(desktop?.inherit === false
        ? desktop.settings
        : {})
    };

    const profile =
      item.responsive?.[device];

    return {
      ...sectionSettings,
      ...desktopSettings,
      ...(device !== "desktop" &&
          profile?.inherit === false
        ? profile.settings
        : {})
    };
  }

  /* RESPONSIVE ARTWORK ARRANGEMENT */

  function getSectionItems(section, device) {
    if (!section || section.visible === false) {
      return [];
    }

    const desktop =
      section.responsive?.desktop;

    const profile =
      section.responsive?.[device];

    let items = section.items || [];

    if (
      desktop?.inherit === false &&
      Array.isArray(desktop.items)
    ) {
      items = desktop.items;
    }

    if (
      device !== "desktop" &&
      profile?.inherit === false &&
      Array.isArray(profile.items)
    ) {
      items = profile.items;
    }

    return items
      .filter(item => item.visible !== false)
      .map(item => ({
        ...item,
        asset: content.assets[item.assetId]
      }))
      .filter(item => item.asset);
  }

  /* CREATE IMAGE, GIF OR VIDEO */

  function createMedia(
    asset,
    wallpaper = false,
    settings = {}
  ) {
    const isVideo = asset.type === "video";

    const media = document.createElement(
      isVideo ? "video" : "img"
    );

    media.src = mediaURL(asset.path);

    if (isVideo) {
      media.playsInline = true;
      media.setAttribute("playsinline", "");

      media.preload =
        wallpaper ? "metadata" : "none";

      media.controls = !wallpaper;

      if (wallpaper) {
        media.muted =
          settings.videoMuted !== false;

        media.defaultMuted = media.muted;

        media.loop =
          settings.videoLoop !== false;
      }

    } else {
      media.alt = wallpaper
        ? ""
        : asset.alt || "";

      media.loading =
        wallpaper ? "eager" : "lazy";

      media.decoding = "async";
      media.draggable = false;
    }

    return media;
  }

  /* ARTWORK FIT, ZOOM AND POSITION */

  function applyArtworkSettings(media, settings) {
    const fit =
      settings.fit === "contain"
        ? "contain"
        : "cover";

    const zoom = number(
      settings.zoom,
      1,
      1,
      3
    );

    const x = number(
      settings.positionX,
      50,
      0,
      100
    );

    const y = number(
      settings.positionY,
      50,
      0,
      100
    );

    Object.assign(media.style, {
      width: "100%",
      height: "100%",
      display: "block",
      objectFit: fit,
      objectPosition: `${x}% ${y}%`,
      transform: `scale(${zoom})`,
      transformOrigin: `${x}% ${y}%`
    });
  }

  /* WALLPAPER SLIDESHOW */

  function renderWallpaper(section) {
    const wallpaper =
      document.querySelector(".wallpaper");

    const pauseButton =
      document.getElementById("pauseWallpaper");

    if (!wallpaper || !pauseButton) return;

    clearInterval(slideshowTimer);

    wallpaper.querySelectorAll("video").forEach(
      video => video.pause()
    );

    wallpaper.replaceChildren();

    const device = getDevice(section);

    currentDevice = device;

    const items =
      getSectionItems(section, device);

    pauseButton.hidden = items.length === 0;

    if (!items.length) return;

    const settings =
      getSectionSettings(section, device);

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
      const slide =
        document.createElement("div");

      slide.className = "slide";

      slide.style.overflow = "hidden";

      slide.style.transition =
        `opacity ${transition}ms ease`;

      const artworkSettings =
        getItemSettings(
          section,
          item,
          device
        );

      const media = createMedia(
        item.asset,
        true,
        artworkSettings
      );

      applyArtworkSettings(
        media,
        artworkSettings
      );

      slide.append(media);
      wallpaper.append(slide);

      return slide;
    });

    currentSlide = 0;

    paused = reducedMotion.matches ||
      (
        userPaused !== null
          ? userPaused
          : settings.autoplay === false
      );

    function updateSlides() {
      slides.forEach((slide, index) => {
        const active =
          index === currentSlide;

        slide.classList.toggle(
          "active",
          active
        );

        const video =
          slide.querySelector("video");

        if (!video) return;

        if (
          active &&
          !paused &&
          !document.hidden
        ) {
          video.play().catch(() => {
            // Some browsers block autoplay.
            // The slideshow can still continue.
          });
        } else {
          video.pause();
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

      if (
        slides.length > 1 &&
        !paused &&
        !document.hidden
      ) {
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
          ? "Play wallpaper slideshow"
          : "Pause wallpaper slideshow"
      );
    }

    pauseButton.onclick = () => {
      paused = !paused;
      userPaused = paused;

      updateSlides();
      updatePauseButton();
      startWallpaper();
    };

    document.onvisibilitychange = () => {
      updateSlides();
      startWallpaper();
    };

    updateSlides();
    updatePauseButton();
    startWallpaper();

    console.log(
      `STARSMANAGER slideshow: ${device}`
    );
  }

  /* SELECTED WORK GALLERY */

  function renderSelectedWork(section) {
    const container =
      document.getElementById("work");

    const gallery =
      container?.querySelector(".gallery");

    if (!container || !gallery) return;

    gallery.replaceChildren();

    container.hidden =
      !section || section.visible === false;

    if (container.hidden) return;

    const settings = section.settings || {};

    gallery.classList.add("managed-gallery");

    gallery.style.setProperty(
      "--desktop-columns",
      Math.round(
        number(settings.columns, 2, 1, 6)
      )
    );

    gallery.style.setProperty(
      "--tablet-columns",
      Math.round(
        number(settings.tabletColumns, 1, 1, 4)
      )
    );

    gallery.style.setProperty(
      "--mobile-columns",
      Math.round(
        number(settings.mobileColumns, 1, 1, 3)
      )
    );

    gallery.style.gap =
      `${number(settings.gap, 12, 0, 80)}px`;

    const items =
      getSectionItems(section, getDevice(section));

    items.forEach(item => {
      const asset = item.asset;

      const isVideo =
        asset.type === "video";

      const canEnlarge =
        !isVideo &&
        settings.lightbox !== false;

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

  let instagramFeed = null, instagramLoading = false;
  async function refreshInstagramFeed() {
    if (instagramLoading) return;
    instagramLoading=true;
    try {
      const response=await fetch("https://starsmanager-backend.onrender.com/api/instagram/feed?mode=test",{credentials:"omit",cache:"no-store"});
      const result=await response.json();
      if(!response.ok || !result.success || !Array.isArray(result.media)) throw Error("Feed unavailable");
      instagramFeed=result.media;
      renderInstagramTicker();
    } catch { if(!instagramFeed) {instagramFeed=[];renderInstagramTicker();} }
    finally {instagramLoading=false;}
  }
  function bindTickerClip(video,clip={}) {
    const bounds=()=>{const d=Number.isFinite(video.duration)?video.duration:86400;const start=Math.min(Math.max(0,Number(clip.start)||0),Math.max(0,d-.1));return [start,Math.min(d,Math.max(start+.1,clip.end==null?d:Number(clip.end)))];};
    video.loop=false;
    video.muted=true;video.defaultMuted=true;video.playsInline=true;video.autoplay=true;video.preload="auto";video.setAttribute("playsinline","");video.setAttribute("muted","");
    const startPlayback=()=>{if(video.isConnected && video.paused)video.play().catch(()=>{});};
    video.addEventListener("canplay",startPlayback);video.addEventListener("loadeddata",startPlayback);requestAnimationFrame(startPlayback);
    video.addEventListener("loadedmetadata",()=>{video.currentTime=bounds()[0];});
    video.addEventListener("timeupdate",()=>{const [a,b]=bounds();if(video.currentTime>=b||video.currentTime<a-.1)video.currentTime=a;});
    video.addEventListener("ended",()=>{video.currentTime=bounds()[0];video.play().catch(()=>{});});
    if(video.readyState>=1)video.currentTime=bounds()[0];
  }
  function renderInstagramTicker() {
    const section=content.sections.find(entry=>entry.id==="instagram-feed");
    const ticker=document.querySelector(".instagram-ticker");
    const track=ticker?.querySelector(".ticker-track");
    if(!section || !track)return;
    const settings=section.settings || {};
    const ids=settings.instagramPostIds || [];
    const items=ids.map(id=>instagramFeed?.find(p=>p.id===id)).filter(Boolean);
    ticker.hidden=section.visible===false || !items.length;
    if(ticker.hidden)return;
    const device=getDevice(section);
    const prefix=device==="mobile"?"tickerMobile":device==="tablet"?"tickerTablet":"ticker";
    const size=number(settings[prefix+"Size"]??settings.tickerSize,180,60,320);
    const gap=number(settings[prefix+"Gap"]??settings.tickerGap,10,0,80);
    ticker.style.top=number(settings[prefix+"Top"]??settings.tickerTop,device==="mobile"?57:53,10,90)+"%";
    track.style.animationDuration=number(settings[prefix+"Duration"]??settings.tickerDuration,36,5,120)+"s";
    track.style.animationDirection=settings.tickerDirection==="left"?"reverse":"normal";
    const scrolling=settings.tickerAutoplay!==false && !reducedMotion.matches;
    track.style.animationName=scrolling?"":"none";
    ticker.querySelector(".ticker-window").style.overflowX=scrolling?"":"auto";
    const group=document.createElement("div");
    group.className="ticker-group";
    group.style.gap=gap+"px";group.style.paddingRight=gap+"px";
    const repeats=scrolling?Math.max(1,Math.ceil(window.innerWidth/(items.length*(size+gap)))):1;
    for(let i=0;i<repeats;i++)for(const item of items){
      const card=document.createElement("a");
      card.href=item.permalink;card.target="_blank";card.rel="noopener noreferrer";
      card.style.width=size+"px";
      const img=document.createElement(item.video?"video":"img");
      if(item.video){img.muted=true;img.defaultMuted=true;img.setAttribute("muted","");img.autoplay=true;img.loop=true;img.playsInline=true;img.poster=item.image;img.src=item.video;const clip=settings.instagramVideoClips?.[item.id]||{};img.dataset.clip=JSON.stringify(clip);bindTickerClip(img,clip);img.style.cssText="display:block;width:100%;height:100%;aspect-ratio:1;object-fit:cover;pointer-events:none";img.addEventListener("error",()=>{const fallback=document.createElement("img");fallback.src=item.image;fallback.alt="Instagram video";img.replaceWith(fallback);},{once:true});}else img.src=item.image;
      img.alt=item.media_type==="VIDEO"?"Instagram video":"Instagram post";
      card.append(img);group.append(card);
    }
    track.replaceChildren(group);
    if(scrolling){const duplicate=group.cloneNode(true);duplicate.setAttribute("aria-hidden","true");duplicate.querySelectorAll("a").forEach(a=>a.tabIndex=-1);track.append(duplicate);duplicate.querySelectorAll("video").forEach(v=>bindTickerClip(v,JSON.parse(v.dataset.clip||"{}")));}
  }
  setInterval(()=>{if(content)void refreshInstagramFeed();},120000);

  function renderFeaturedGalleries() {
    const destinations = {
      "featured-illustration": "/illustrations/",
      "featured-animation": "/animations/",
      "featured-client-work": "/client-projects/"
    };
    for (const [id, destination] of Object.entries(destinations)) {
      const section = content.sections.find(entry => entry.id === id);
      const container = document.getElementById(id);
      const row = container?.querySelector(".featured-row");
      if (!section || !row) continue;
      container.hidden = section.visible === false;
      const nav = document.querySelector('.hero-detail a[href="#' + id + '"]');
      if (nav) nav.hidden = container.hidden;
      const settings = section.settings || {};
      const gap = number(settings.gap, 12, 0, 80);
      row.style.gap = gap + "px";
      const device = getDevice(section);
      const columns = Math.round(number(device === "mobile" ? settings.mobileColumns : device === "tablet" ? settings.tabletColumns : settings.columns, device === "mobile" ? 1 : device === "tablet" ? 3 : 5, 1, 6));
      row.replaceChildren();
      for (const item of getSectionItems(section, device)) {
        const asset = item.asset;
        const card = document.createElement(asset.type === "video" ? "div" : "a");
        card.className = "featured-card";
        card.style.flexBasis = "calc((100% - " + (gap * (columns - 1)) + "px) / " + columns + ")";
        if (card.tagName === "A") {
          card.href = id === "featured-client-work" && asset.path.startsWith("images/clients/fishtank/") ? "/client-projects/clients/fishtank/" : id === "featured-client-work" && asset.path.startsWith("images/clients/dbs/") ? "/client-projects/clients/dbs/" : destination;
        }
        const media = createMedia(asset);
        media.style.width = "100%";
        const framing=getItemSettings(section,item,device);
        card.dataset.starsItem=item.id;
        const geometry=item.responsive?.[device]?.settings||{};
        const width=number(geometry.elementWidth,100,25,200),height=number(geometry.elementHeight,100,25,200);
        card.style.transform="translate("+number(geometry.offsetX,0,-100,100)+"%, "+number(geometry.offsetY,0,-100,100)+"%)";
        if(width!==100)card.style.flexBasis="calc((100% - "+(gap*(columns-1))+"px) / "+columns+" * "+(width/100)+")";
        const ratio=id==="featured-animation"||asset.type==="video"?"16 / 9":"1";
        const frame=document.createElement("div");
        frame.style.cssText="width:100%;overflow:hidden;aspect-ratio:"+ratio; if(height!==100){const [rw,rh]=ratio.split("/").map(Number);frame.style.aspectRatio=String(rw/rh*100/height);}
        applyArtworkSettings(media,{...framing,fit:framing.fit||(id==="featured-animation"?"contain":"cover")});
        frame.append(media);
        card.append(frame);
        const action=geometry.elementAction||"default",link=geometry.elementLink||"";
        if(action==="none"){card.removeAttribute("href");card.style.cursor="default";}
        if(action==="link"&&(/^https:\/\//i.test(link)||/^\/(?!\/)[^\\]*$/.test(link))){if(card.tagName==="A")card.href=link;else{card.tabIndex=0;card.setAttribute("role","link");card.addEventListener("click",()=>location.assign(link));card.addEventListener("keydown",e=>{if(e.key==="Enter")location.assign(link);});}}
        row.append(card);
        const effect=geometry.elementAnimation;
        if(effect&&effect!=="none"&&!matchMedia("(prefers-reduced-motion: reduce)").matches&&typeof frame.animate==="function"){
          const observer=new IntersectionObserver(entries=>{if(!entries.some(e=>e.isIntersecting))return;observer.disconnect();const first=effect==="slide"?{opacity:0,transform:"translateY(24px)"}:effect==="zoom"?{opacity:0,transform:"scale(.85)"}:{opacity:0};frame.animate([first,{opacity:1,transform:"none"}],{duration:650,easing:"ease-out"});});observer.observe(card);
        }
      }
    }
  }

  /* FULL-SCREEN ARTWORK VIEWER */

  function openLightbox(media, trigger) {
    const lightbox =
      document.getElementById("lightbox");

    const image =
      document.getElementById("lightboxImage");

    const close =
      document.getElementById("lightboxClose");

    if (!lightbox || !image || !close) return;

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

    if (!lightbox || !image) return;

    lightbox.classList.remove("active");

    image.removeAttribute("src");

    document.body.style.overflow = "";

    lastFocused?.focus();
  }

  function initializeLightbox() {
    const lightbox =
      document.getElementById("lightbox");

    const close =
      document.getElementById("lightboxClose");

    if (!lightbox || !close) return;

    close.onclick = closeLightbox;

    lightbox.onclick = event => {
      if (event.target === lightbox) {
        closeLightbox();
      }
    };

    document.addEventListener(
      "keydown",
      event => {
        if (
          event.key === "Escape" &&
          lightbox.classList.contains("active")
        ) {
          closeLightbox();
        }
      }
    );
  }

  /* RESPONSIVE STYLES */

  function installStyles() {
    if(!document.getElementById("stars-back-top")){const top=document.createElement("button");top.type="button";top.textContent="↑";top.setAttribute("aria-label","Scroll back to top");top.title="Back to top";top.style.cssText="position:fixed;right:18px;bottom:calc(18px + env(safe-area-inset-bottom, 0px));z-index:50;width:44px;height:44px;border:1px solid #777;border-radius:50%;background:#111;color:white;font-size:24px;cursor:pointer";top.hidden=true;document.body.append(top);const updateTop=()=>{top.hidden=window.scrollY<400;};window.addEventListener("scroll",updateTop,{passive:true});top.onclick=()=>window.scrollTo({top:0,behavior:reducedMotion.matches?"auto":"smooth"});updateTop();}
    const style =
      document.createElement("style");

    style.textContent = `
      .wallpaper .slide {
        overflow: hidden;
        pointer-events: none;
      }

      .wallpaper .slide img,
      .wallpaper .slide video {
        width: 100%;
        height: 100%;
        display: block;
      }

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

  /* DEVICE AND ORIENTATION CHANGES */

  function initializeResponsiveUpdates() {
    window.addEventListener(
      "resize",
      () => {
        clearTimeout(resizeTimer);

        resizeTimer = setTimeout(() => {
          if (!content) return;

          const wallpaper =
            content.sections.find(
              section =>
                section.id === "wallpaper"
            );

          if (!wallpaper) return;

          const nextDevice =
            getDevice(wallpaper);

          if (nextDevice !== currentDevice) {
            renderWallpaper(wallpaper);

            renderSelectedWork(
              content.sections.find(
                section =>
                  section.id === "selected-work"
              )
            );
          }
        }, 200);
      }
    );

    reducedMotion.addEventListener(
      "change",
      () => {
        const wallpaper =
          content?.sections.find(
            section =>
              section.id === "wallpaper"
          );

        if (wallpaper) {
          renderWallpaper(wallpaper);
        }
      }
    );
  }

  /* CONTENT VALIDATION */

  function validateContent(data) {
    if (
      data.schemaVersion !== 1 ||
      data.page !== "homepage" ||
      !Array.isArray(data.sections) ||
      !data.assets
    ) {
      throw new Error(
        "Invalid homepage content."
      );
    }

    Object.values(data.assets).forEach(asset => {
      mediaURL(asset.path);

      if (
        !["image", "gif", "video"]
          .includes(asset.type)
      ) {
        throw new Error(
          "Unsupported media type."
        );
      }
    });

    data.sections.forEach(section => {
      if (!Array.isArray(section.items)) {
        throw new Error(
          "Invalid section items."
        );
      }
    });
  }

  /* FALLBACK GALLERY */

  function initializeFallback() {
    document.querySelectorAll(
      ".gallery-item"
    ).forEach(card => {
      const image =
        card.querySelector("img");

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

  /* INITIALIZE CONTENT ENGINE */

  async function initialize() {
    installStyles();
    initializeLightbox();

    try {
      const response = await fetch(
        "content/homepage.json",
        {
          cache: "no-store"
        }
      );

      if (!response.ok) {
        throw new Error(
          "Could not load homepage content."
        );
      }

      const data = await response.json();

      validateContent(data);

      content = data;
      const headings={wallpaper:".hero h1","selected-work":"#work h2","featured-illustration":"#featured-illustration h2","featured-animation":"#featured-animation h2","featured-client-work":"#featured-client-work h2"};
      function applyHeadings(){
        for(const section of content.sections||[]){
          const selector=headings[section.id],heading=selector&&document.querySelector(selector);if(!heading)continue;
          if(typeof section.headingText==="string")heading.textContent=section.headingText;
          const g=section.headingGeometry?.[getDevice(section)]||{};
          heading.style.transform="translate("+number(g.x,0,-100,100)+"%, "+number(g.y,0,-100,100)+"%) scale("+number(g.size,100,50,200)/100+")";
          heading.style.transformOrigin="center";
        }
      }
      applyHeadings();window.addEventListener("resize",applyHeadings);
      const customHosts={wallpaper:".hero","selected-work":"#work","featured-illustration":"#featured-illustration","featured-animation":"#featured-animation","featured-client-work":"#featured-client-work"};
      for(const section of content.sections||[]){
        const host=customHosts[section.id]&&document.querySelector(customHosts[section.id]);if(!host||!section.customElements?.length)continue;
        const group=document.createElement("div");group.style.cssText="position:relative;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:12px;padding:16px;z-index:2";
        for(const e of section.customElements){
          let node;
          if(e.type==="image"||e.type==="video"){const asset=content.assets[e.assetId];if(!asset)continue;node=createMedia(asset);node.style.cssText="display:block;max-width:100%;width:240px;height:auto";if(e.type==="video")node.controls=true;}
          else if(e.type==="button"){node=document.createElement("a");node.textContent=e.text;node.href=e.link;node.style.cssText="display:inline-block;padding:12px 20px;border:1px solid currentColor;color:inherit";}
          else if(e.type==="shape"){node=document.createElement("div");node.style.cssText="width:100px;height:100px;background:#777";}
          else{node=document.createElement("p");node.textContent=e.text;node.style.cssText="margin:0;white-space:pre-wrap";}
          const action=e.action;
          if(action&&action.type!=="default"){
            if(node.tagName==="A")node.removeAttribute("href");
            if(action.type!=="none"){
              node.tabIndex=0;node.setAttribute("role",action.type==="link"?"link":"button");node.style.cursor="pointer";
              const activate=event=>{
                event.preventDefault();
                if(action.type==="link"&&(/^https:\/\//i.test(action.url)||/^\/(?!\/)[^\\]*$/.test(action.url)))location.assign(action.url);
                if(action.type==="scroll"){const behavior=matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth";if(action.target==="top")window.scrollTo({top:0,behavior});else document.getElementById(action.target)?.scrollIntoView({behavior});}
                if(action.type==="popup"){const dialog=document.createElement("dialog");dialog.style.cssText="max-width:min(90vw,480px);background:#111;color:white;border:1px solid #777;padding:24px";const message=document.createElement("p");message.textContent=action.text;message.style.whiteSpace="pre-wrap";const close=document.createElement("button");close.textContent="Close";close.onclick=()=>dialog.close();dialog.append(message,close);document.body.append(dialog);dialog.addEventListener("close",()=>{dialog.remove();node.focus();},{once:true});dialog.showModal();}
              };
              node.addEventListener("click",activate);node.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" ")activate(event);});
            }
          }
          node.dataset.starsCustom=e.id;group.append(node);
          let animation,observer,cleanup=()=>{};
          function setupEffect(){
            cleanup();animation?.cancel();observer?.disconnect();
            const f=e.effects?.[getDevice(section)];if(!f||f.effect==="none"||matchMedia("(prefers-reduced-motion: reduce)").matches||!node.animate)return;
            const n=f.intensity/100,dist=80*n,axis=["left","right"].includes(f.direction)?"X":"Y",sign=["left","up"].includes(f.direction)?-1:1;
            const shift="translate"+axis+"("+dist*sign+"px)",base=node.style.transform||"none",combine=t=>(base==="none"?"":base+" ")+t;
            const frames=f.effect==="fade"?[{opacity:0},{opacity:1}]:f.effect==="slide"?[{opacity:0,transform:combine(shift)},{opacity:1,transform:base}]:f.effect==="zoom"?[{opacity:0,transform:combine("scale("+Math.max(.2,1-n*.8)+")")},{opacity:1,transform:base}]:f.effect==="pulse"?[{transform:base},{transform:combine("scale("+(1+n*.2)+")")},{transform:base}]:[{transform:base},{transform:combine(shift)},{transform:base}];
            const play=()=>{animation?.cancel();animation=node.animate(frames,{duration:f.duration,delay:f.delay,easing:"ease-in-out",iterations:f.trigger==="continuous"?Infinity:1,direction:f.trigger==="continuous"?"alternate":"normal"});};
            if(f.trigger==="hover"){node.addEventListener("pointerenter",play);node.addEventListener("focus",play);cleanup=()=>{node.removeEventListener("pointerenter",play);node.removeEventListener("focus",play);};}
            else if(f.trigger==="continuous")play();
            else{observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){play();if(f.trigger==="entrance")observer.disconnect();}},{threshold:.15});observer.observe(node);}
          }

          const apply=()=>{
            const current=getDevice(section);
            node.hidden=!!e.hiddenOn?.[current];
            node.style.display=node.hidden?"none":"";
            const g=e.geometry?.[current]||{};
            node.style.position="relative";
            node.style.zIndex=String(Math.max(0,Math.min(99,Number(g.layer)||0)));
            node.style.transform="translate("+number(g.x,0,-200,200)+"%,"+number(g.y,0,-200,200)+"%) rotate("+number(g.rotation,0,-180,180)+"deg) scale("+number(g.width,100,25,200)/100+","+number(g.height,100,25,200)/100+")";
            const d=e.design?.[current]||{};
            node.style.color=d.textColor||"";
            node.style.backgroundColor=d.backgroundColor||(e.type==="shape"?"#777":"");
            node.style.fontFamily=d.fontFamily||"";
            node.style.fontSize=Number.isInteger(d.fontSize)?d.fontSize+"px":"";
            node.style.fontWeight=Number.isInteger(d.fontWeight)?String(d.fontWeight):"";
            node.style.borderWidth=Number.isInteger(d.borderWidth)?d.borderWidth+"px":"";
            node.style.borderStyle=d.borderWidth===0?"none":(d.borderWidth!==undefined||d.borderColor?"solid":"");
            node.style.borderColor=d.borderColor||"";
            node.style.borderRadius=Number.isInteger(d.borderRadius)?d.borderRadius+"px":"";
            node.style.opacity=Number.isInteger(d.opacity)?String(d.opacity/100):"";
            node.style.boxShadow=d.shadow?"0 8px 24px #0008":"";
          };apply();setupEffect();window.addEventListener("resize",()=>{apply();setupEffect();});
        }
        host.append(group);
      }

      const wallpaper =
        content.sections.find(
          section =>
            section.id === "wallpaper"
        );

      const selectedWork =
        content.sections.find(
          section =>
            section.id === "selected-work"
        );

      if (wallpaper) {
        renderWallpaper(wallpaper);
      }

      renderSelectedWork(selectedWork);
      renderFeaturedGalleries();
      renderInstagramTicker();
      void refreshInstagramFeed();
      let featuredWidth = window.innerWidth;
      window.addEventListener('resize', () => {
        if (window.innerWidth === featuredWidth) return;
        featuredWidth = window.innerWidth;
        renderFeaturedGalleries();
        renderInstagramTicker();
      });

      function applyNativeLayouts(){
        const device=window.__starsPreviewDevice||getDevice(wallpaper||content.sections[0]);
        for(const [key,g] of Object.entries(content.nativeLayouts?.[device]||{})){
          if(!/^body>([a-z0-9-]+:nth-of-type\([0-9]+\)>?)+$/.test(key)||!g||!["x","y","sx","sy","rotation"].every(k=>Number.isFinite(g[k])))continue;
          const node=document.querySelector(key);if(!node)continue;
          node.style.translate=g.x+"px "+g.y+"px";node.style.scale=g.sx+" "+g.sy;node.style.rotate=g.rotation+"deg";
        }
      }
      new MutationObserver(applyNativeLayouts).observe(document.body,{childList:true,subtree:true});
      window.addEventListener("resize",applyNativeLayouts);applyNativeLayouts();
      initializeResponsiveUpdates();

      console.log(
        "STARSMANAGER Responsive Content Engine initialized."
      );

    } catch (error) {
      console.error(
        "STARSMANAGER content error:",
        error
      );

      initializeFallback();
    }
  }

  initialize();

})();
