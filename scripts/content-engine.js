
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
      slide.dataset.starsItem=item.id;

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
      card.dataset.starsItem=item.id;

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
      const response=await fetch("https://starsmanager-backend.onrender.com/api/instagram/feed?mode=live",{credentials:"omit",cache:"no-store"});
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
      card.dataset.starsItem="instagram-"+(item.id||item.permalink);card.href=item.permalink;card.target="_blank";card.rel="noopener noreferrer";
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

      const layouts=content.nativeLayouts||{};
      if((window.startStarsEditor||Object.keys(layouts).length)&&Object.values(layouts).every(validStarsLayout)){
        // Saved translations are pixels in the editor's device frame. Keep
        // the header, links and ticker in that same space at every width.
        const hero = document.querySelector(".hero");
        if (hero && !window.__starsPreviewDevice) {
          const frames = {desktop: [1920, 1080], mobile: [390, 844]};
          const fitHero = () => {
            const device = getDevice(wallpaper || content.sections[0]);
            const frame = Object.keys(layouts[device] || {}).length && frames[device];
            const width = document.documentElement.clientWidth;
            hero.classList.toggle("desktop-canvas", device === "desktop" && !!frame);
            hero.style.height = frame ? frame[1] + "px" : "";
            hero.style.zoom = frame && width ? String(width / frame[0]) : "";
            hero.style.webkitTextSizeAdjust = frame ? "100%" : "";
          };
          fitHero();
          window.addEventListener("resize", fitHero);
        }
        const objects=starsObjects(document,layouts,()=>getDevice(wallpaper||content.sections[0]),!!window.startStarsEditor);
        window.startStarsEditor?.(objects);
      }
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

// Shared by the dashboard, validation API, and generated pages. Both functions
// are self-contained so sandboxed previews need no network access or eval.
globalThis.validStarsLayout = function validStarsLayout(map) {
  const num = {
    x: [-20000, 20000],
    y: [-20000, 20000],
    sx: [0.05, 20],
    sy: [0.05, 20],
    rotation: [-360, 360],
    z: [-999, 999],
    opacity: [0, 100],
    radius: [0, 1000],
    padding: [0, 1000],
    margin: [-1000, 1000],
    size: [6, 500],
    border: [0, 100],
    duration: [50, 60000],
    delay: [0, 60000],
    intensity: [0, 500],
    repeat: [0, 100],
    threshold: [0, 100],
    focalX: [0, 100],
    focalY: [0, 100],
    gradientAngle: [0, 360],
    brightness: [0, 300],
    blur: [0, 100],
    width: [1, 20000],
    height: [1, 20000],
  };
  const actions =
    "none popup link tab show hide toggle scroll play pause lightbox close animate next previous";
  const options = {
    kind: "heading text button image video shape line section container gallery slideshow carousel menu logo social popup hotspot spacer top ticker",
    fit: "fill cover contain",
    position: "relative fixed sticky absolute",
    overflow: "hidden visible auto",
    font: "Arial Georgia Impact Verdana monospace serif",
    align: "left center right",
    effect:
      "none fade slide bounce scale zoom rotate float pulse reveal flip shake blur parallax",
    trigger: "entrance hover click continuous scroll exit",
    direction: "left right up down",
    easing: "linear ease ease-in ease-out ease-in-out",
    click: actions,
    hover: actions,
  };
  const id = /^v2-[a-z0-9-]{1,100}$/i;
  const object = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  return (
    object(map) &&
    Object.keys(map).length <= 1000 &&
    Object.entries(map).every(([k, g]) => {
      if (
        k.length > 500 ||
        !(
          id.test(k) || /^body>([a-z0-9-]+:nth-of-type\([0-9]+\)>?)+$/.test(k)
        ) ||
        !object(g) ||
        !["x", "y", "sx", "sy", "rotation"].every((p) => Number.isFinite(g[p]))
      )
        return false;
      return Object.entries(g).every(([p, v]) => {
        if (Object.hasOwn(num, p))
          return Number.isFinite(v) && v >= num[p][0] && v <= num[p][1];
        if (Object.hasOwn(options, p))
          return typeof v === "string" && options[p].split(" ").includes(v);
        if (["hidden", "locked", "shadow", "bold", "deleted"].includes(p))
          return typeof v === "boolean";
        if (p === "media")
          return (
            Array.isArray(v) &&
            v.length <= 40 &&
            v.every(
              (path) =>
                typeof path === "string" &&
                path.length <= 500 &&
                !path.includes("..") &&
                /^images\/[^\\\x00-\x1f]+\.(jpg|jpeg|gif|webp|avif|png|mp4|webm)$/i.test(
                  path,
                ),
            )
          );
        if (typeof v !== "string") return false;
        if (["group", "target", "copy", "parent"].includes(p))
          return id.test(v);
        if (["color", "background", "gradient", "stroke"].includes(p))
          return /^#[a-f0-9]{6}$/i.test(v);
        if (["url", "swap", "image"].includes(p))
          return /^(https?:\/\/|\/(?!\/)|#)[^\s\\<>"]{1,2048}$/i.test(v);
        return (
          (p === "message" && v.length <= 2000) ||
          (p === "text" && v.length <= 5000) ||
          (p === "name" && v.length <= 100)
        );
      });
    })
  );
};
globalThis.starsObjects = function starsObjects(
  doc,
  layouts,
  device,
  editing = false,
) {
  const win = doc.defaultView,
    nodes = new Map(),
    ids = new WeakMap(),
    base = new WeakMap(),
    animations = new WeakMap();
  let current = device(),
    map = layouts[current] || {},
    pending;
  const selector =
    "header,nav,main,section,article,aside,footer,h1,h2,h3,h4,h5,h6,p,a,span,strong,button,img,video,svg,div,figure,figcaption,li,ul,hr,[data-stars-custom]";
  function hash(str) {
    let a = 2166136261,
      b = 5381;
    for (const c of str) {
      a = Math.imul(a ^ c.charCodeAt(0), 16777619);
      b = Math.imul(b, 33) ^ c.charCodeAt(0);
    }
    return (a >>> 0).toString(36) + "-" + (b >>> 0).toString(36);
  }
  function identify(n) {
    if (!n || n === doc.body) return "root";
    if (ids.has(n)) return ids.get(n);
    const d = n.dataset,
      tag = n.localName,
      link = d.previewHref || d.websiteHref || n.getAttribute("href"),
      src = n
        .getAttribute("src")
        ?.split("?")[0]
        .replace(/^.*?\/images\//, "images/");
    const label = d.starsCustom || d.starsItem || d.smId || n.id;
    const role =
      label ||
      link ||
      (n.parentElement?.dataset.starsItem ? "artwork" : src) ||
      n.getAttribute("aria-label") ||
      [...n.classList]
        .filter(
          (c) =>
            !["active", "visible", "current", "playing", "show"].includes(c),
        )
        .sort()
        .join(".") ||
      (!n.children.length ? n.textContent.trim() : "");
    const key =
      "v2-" +
      hash((label ? "" : identify(n.parentElement)) + "|" + tag + "|" + role);
    ids.set(n, key);
    return key;
  }
  function play(n, g) {
    animations.get(n)?.cancel();
    const v = g.intensity ?? 40,
      x = g.direction === "left" ? -v : g.direction === "right" ? v : 0,
      y = x ? 0 : g.direction === "down" ? v : -v;
    const frames = {
      fade: [{ opacity: 0 }, {}],
      slide: [
        { transform: "translate(" + x + "px," + y + "px)", opacity: 0 },
        {},
      ],
      bounce: [{}, { transform: "translateY(-" + v + "px)" }, {}],
      scale: [{ transform: "scale(0.1)" }, {}],
      zoom: [{ transform: "scale(" + (1 + v / 100) + ")" }, {}],
      rotate: [{ transform: "rotate(180deg)" }, {}],
      float: [{}, { transform: "translateY(-" + v + "px)" }, {}],
      pulse: [{}, { transform: "scale(" + (1 + v / 200) + ")" }, {}],
      reveal: [
        { clipPath: "inset(0 100% 0 0)" },
        { clipPath: "inset(0 0 0 0)" },
      ],
      flip: [{ transform: "perspective(700px) rotateY(90deg)" }, {}],
      shake: [
        {},
        { transform: "translateX(-" + v + "px)" },
        { transform: "translateX(" + v + "px)" },
        {},
      ],
      blur: [{ filter: "blur(16px)" }, {}],
      parallax: [
        { transform: "translateY(" + v + "px)" },
        { transform: "translateY(-" + v + "px)" },
      ],
    }[g.effect];
    if (!frames || win.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    if (g.effect === "fade")
      frames.splice(
        0,
        2,
        { opacity: 0 },
        { opacity: Number(win.getComputedStyle(n).opacity) },
      );
    const a = n.animate(frames, {
      duration: g.duration || 750,
      delay: g.delay || 0,
      easing: g.easing || "ease-out",
      iterations:
        g.trigger === "continuous" || g.repeat === 0 ? Infinity : g.repeat || 1,
      direction: g.trigger === "exit" ? "reverse" : "normal",
      composite: g.effect === "fade" ? "replace" : "add",
    });
    animations.set(n, a);
    return a;
  }
  function action(n, g, type, e) {
    const t = nodes.get(g.target) || n,
      op = g[type];
    if (!op || op === "none" || (["next","previous"].includes(op) && !e.isTrusted)) return;
    e.preventDefault();
    e.stopPropagation();
    if (op === "tab" && g.url) win.open(g.url, "_blank", "noopener");
    if (op === "link" && g.url) win.location.assign(g.url);
    if (op === "scroll") t.scrollIntoView({ behavior: "smooth" });
    if (op === "animate") play(t, map[g.target] || g);
    if (["show", "hide", "toggle"].includes(op))
      t.style.visibility =
        op === "hide" ||
        (op === "toggle" && win.getComputedStyle(t).visibility !== "hidden")
          ? "hidden"
          : "visible";
    const media = t.matches("video,img") ? t : t.querySelector("video,img");
    if (op === "play") media?.play?.()?.catch(() => {});
    if (op === "pause") media?.pause?.();
    if (op === "next" || op === "previous")
      t.querySelector('[aria-label*="' + op + '" i],.' + op)?.click();
    if (op === "popup") {
      const popup = doc.createElement("dialog");
      popup.textContent = g.message || t.textContent;
      popup.style.cssText =
        "white-space:pre-wrap;padding:30px;max-width:min(420px,90%);border-radius:16px";
      const close = doc.createElement("button");
      close.textContent = "Close";
      close.onclick = () => popup.close();
      popup.append(close);
      popup.onclose = () => popup.remove();
      doc.body.append(popup);
      popup.showModal();
    }
    if (op === "close") doc.querySelector("dialog[open]")?.close();
    if (op === "lightbox" && media) {
      const box = doc.createElement("dialog"),
        copy = media.cloneNode(false);
      copy.style.cssText = "max-width:90vw;max-height:85vh;object-fit:contain";
      copy.controls = true;
      box.append(copy);
      box.onclick = () => box.close();
      box.onclose = () => box.remove();
      doc.body.append(box);
      box.showModal();
    }
  }
  function reset(n) {
    const old = base.get(n);
    if (!old) return;
    if (old.parent)
      old.parent.insertBefore(
        n,
        old.next?.parentNode === old.parent ? old.next : null,
      );
    old.abort.abort();
    old.observer?.disconnect();
    animations.get(n)?.cancel();
    for (const [p, v] of Object.entries(old.styles)) n.style[p] = v;
    if (old.text !== undefined) n.textContent = old.text;
    if (old.src) n.setAttribute("src", old.src);
    base.delete(n);
  }
  function geometry(n, g) {
    if (n.matches(".instagram-ticker")) {
      n.style.translate = "0px " + g.y + "px";
      n.style.scale = "none";
      n.style.rotate = "none";
      n.style.width = "100%";
      n.style.left = "0";
      const factor = Math.max(.05, Math.min(20, g.sy || 1));
      for (const child of n.querySelectorAll(".ticker-group a,.ticker-group,.ticker-caption,.ticker-caption button")) {
        const props = child.matches(".ticker-group a") ? ["width"] : child.matches(".ticker-group") ? ["gap","paddingRight"] : ["fontSize","gap","paddingTop","paddingBottom","paddingLeft","paddingRight"];
        for (const p of props) {
          const key = "starsTickerBase" + p;
          if (!child.dataset[key]) child.dataset[key] = String(parseFloat(win.getComputedStyle(child)[p]) || 0);
          child.style[p] = Number(child.dataset[key]) * factor + "px";
        }
      }
      return;
    }
    n.style.translate = g.x + "px " + g.y + "px";
    n.style.scale = g.sx + " " + g.sy;
    n.style.rotate = g.rotation + "deg";
  }
  function apply(n, g) {
    reset(n);
    if (!g) return;
    const old = { styles: {}, abort: new AbortController() };
    base.set(n, old);
    const parent = nodes.get(g.parent);
    if (
      parent &&
      parent !== n.parentElement &&
      !n.contains(parent) &&
      !parent.matches("video,img,hr")
    ) {
      old.parent = n.parentNode;
      old.next = n.nextSibling;
      parent.append(n);
    }
    const set = (p, v) => {
      if (v !== undefined) {
        old.styles[p] = n.style[p];
        n.style[p] = v;
      }
    };
    for (const p of ["translate", "scale", "rotate"])
      old.styles[p] = n.style[p];
    geometry(n, g);
    for (const [p, k] of Object.entries({
      radius: "borderRadius",
      padding: "padding",
      margin: "margin",
      size: "fontSize",
      width: "width",
      height: "height",
    }))
      if (g[p] != null && !(n.matches(".instagram-ticker") && ["width","height"].includes(p))) set(k, g[p] + "px");
    for (const [p, k] of Object.entries({
      fit: "objectFit",
      color: "color",
      background: "backgroundColor",
      font: "fontFamily",
      align: "textAlign",
      overflow: "overflow",
      position: "position",
      z: "zIndex",
    }))
      set(k, g[p]);
    if (g.position === "sticky") set("top", "0px");
    if (
      g.z != null &&
      !g.position &&
      win.getComputedStyle(n).position === "static"
    )
      set("position", "relative");
    if (g.opacity != null) set("opacity", g.opacity / 100);
    if (g.hidden) set("visibility", "hidden");
    if (g.deleted) set("display", "none");
    if (g.gradient)
      set(
        "backgroundImage",
        "linear-gradient(" +
          (g.gradientAngle || 0) +
          "deg," +
          (g.background || "#000000") +
          "," +
          g.gradient +
          ")",
      );
    if (g.focalX != null || g.focalY != null)
      set("objectPosition", (g.focalX ?? 50) + "% " + (g.focalY ?? 50) + "%");
    if (g.shadow) set("boxShadow", "0 10px 32px #0008");
    if (g.bold) set("fontWeight", "700");
    if (g.border != null)
      set("border", g.border + "px solid " + (g.stroke || "#ffffff"));
    if (g.blur != null || g.brightness != null)
      set(
        "filter",
        "blur(" +
          (g.blur || 0) +
          "px) brightness(" +
          (g.brightness ?? 100) +
          "%)",
      );
    if (g.text != null && !n.children.length && !n.matches("img,video,svg")) {
      old.text = n.textContent;
      n.textContent = g.text;
    }
    if (g.media?.length && n.matches("img,video")) {
      old.src = n.getAttribute("src");
      n.src = asset(g.media[0]);
    }
    if (g.image && n.matches("img,video")) {
      old.src = n.getAttribute("src");
      n.src = g.image;
    }
    if (editing) return;
    const signal = old.abort.signal;
    for (const [event, p] of [
      ["click", "click"],
      ["mouseenter", "hover"],
    ])
      n.addEventListener(
        event,
        (e) => {
          if (g.trigger === p) play(n, g);
          action(n, g, p, e);
        },
        { capture: true, signal },
      );
    if (g.swap && n.matches("img")) {
      const src = n.src;
      n.addEventListener("mouseenter", () => (n.src = g.swap), { signal });
      n.addEventListener("mouseleave", () => (n.src = src), { signal });
    }
    if (!g.effect || g.effect === "none") return;
    if (g.trigger === "scroll" || g.effect === "parallax") {
      const a = play(n, g);
      if (!a) return;
      a.pause();
      const update = () => {
        const r = n.getBoundingClientRect();
        a.currentTime =
          (g.delay || 0) +
          (g.duration || 750) *
            Math.max(
              0,
              Math.min(
                1,
                (win.innerHeight - r.top) / (win.innerHeight + r.height),
              ),
            );
      };
      win.addEventListener("scroll", update, { passive: true, signal });
      update();
    } else if (g.trigger === "continuous") play(n, g);
    else if (!["hover", "click"].includes(g.trigger)) {
      let seen = false;
      old.observer = new win.IntersectionObserver(
        ([r]) => {
          if (
            g.trigger === "exit" ? seen && !r.isIntersecting : r.isIntersecting
          )
            play(n, g);
          seen = r.isIntersecting;
        },
        { threshold: (g.threshold || 0) / 100 },
      );
      old.observer.observe(n);
    }
  }
  function asset(path) {
    const base = doc.querySelector("base")?.href;
    const raw = base?.match(
      /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/[^/]+\//,
    );
    return (
      (raw?.[0] || "/") + path.split("/").map(encodeURIComponent).join("/")
    );
  }
  function build(k, g) {
    const type = g.kind;
    const tags = {
      heading: "h2",
      text: "p",
      button: "button",
      image: "img",
      logo: "img",
      video: "video",
      section: "section",
      menu: "nav",
      popup: "button",
      social: "a",
      hotspot: "button",
      top: "button",
    };
    const n = doc.createElement(tags[type] || "div");
    n.dataset.starsCopy = k;
    n.style.cssText =
      "display:block;box-sizing:border-box;position:absolute;left:0;top:0;max-width:100%;z-index:5;color:white;padding:12px;background:#253451";
    if (type === "top") {
      n.textContent = "↑";
      n.onclick = () => win.scrollTo({ top: 0, behavior: "smooth" });
    }
    if (type === "video") {
      n.controls = true;
      n.playsInline = true;
    }
    if (type === "menu") {
      const nav = doc.querySelector("nav");
      if (nav)
        for (const a of nav.querySelectorAll("a")) n.append(a.cloneNode(true));
    }
    if (type === "ticker") {
      const ticker = doc.querySelector(".instagram-ticker");
      if (ticker) {
        const copy = ticker.cloneNode(true);
        copy.querySelectorAll("[id]").forEach((c) => c.removeAttribute("id"));
        copy.style.cssText = "position:relative;top:0;width:100%";
        n.append(copy);
      }
    }
    if (["gallery", "slideshow", "carousel"].includes(type)) {
      const track = doc.createElement("div");
      track.style.cssText =
        "display:flex;width:100%;height:100%;gap:8px;overflow:auto;scroll-snap-type:x mandatory";
      for (const path of g.media || []) {
        const m = doc.createElement(
          /\.(webm|mp4)$/i.test(path) ? "video" : "img",
        );
        m.controls = true;
        m.src = asset(path);
        m.style.cssText =
          "height:100%;min-width:0;object-fit:cover;scroll-snap-align:start;flex:0 0 " +
          (type === "gallery" ? "32%" : "100%");
        track.append(m);
      }
      n.append(track);
      const advance = (dir) =>
        track.scrollTo({
          left:
            (track.scrollLeft + dir * track.clientWidth + track.scrollWidth) %
            Math.max(1, track.scrollWidth),
          behavior: "smooth",
        });
      for (const dir of [-1, 1]) {
        const b = doc.createElement("button");
        b.textContent = dir < 0 ? "‹" : "›";
        b.setAttribute("aria-label", dir < 0 ? "Previous" : "Next");
        b.style.cssText =
          "position:absolute;top:45%;" + (dir < 0 ? "left" : "right") + ":8px";
        b.onclick = () => advance(dir);
        n.append(b);
      }
      if (type === "slideshow" && !editing) {
        const timer = win.setInterval(
          () => (n.isConnected ? advance(1) : win.clearInterval(timer)),
          5000,
        );
      }
    }
    if (type === "spacer" || type === "hotspot")
      n.style.background = "transparent";
    doc.body.append(n);
    return n;
  }
  function scan() {
    pending = 0;
    if (device() !== current) {
      for (const n of nodes.values()) {
        reset(n);
        if (n.dataset.starsCopy) n.remove();
      }
      current = device();
      map = layouts[current] || {};
    }
    nodes.clear();
    for (const n of doc.body.querySelectorAll(selector)) {
      if (n.closest("[data-stars-ui],[data-stars-copy]")) continue;
      const key = identify(n);
      if (!nodes.has(key)) nodes.set(key, n);
      else if (n.closest(".ticker-track") && map[key] && !base.has(n))
        apply(n, map[key]);
    }
    for (const [k, g] of Object.entries(map)) {
      if (k.startsWith("body>")) {
        const n = doc.querySelector(k);
        if (n && n.matches(selector)) {
          const id = identify(n);
          map[id] ??= g;
          delete map[k];
        }
      }
      if (g.kind && !g.copy && k.startsWith("v2-")) {
        const n =
          doc.querySelector('[data-stars-copy="' + k + '"]') || build(k, g);
        nodes.set(k, n);
        ids.set(n, k);
      }
      if (g.copy && nodes.has(g.copy)) {
        const src = nodes.get(g.copy);
        let n = doc.querySelector('[data-stars-copy="' + k + '"]');
        if (!n) {
          n = src.cloneNode(true);
          for (const child of [n, ...n.querySelectorAll("[id]")])
            child.removeAttribute("id");
          n.dataset.starsCopy = k;
          src.after(n);
        }
        nodes.set(k, n);
        ids.set(n, k);
      }
    }
    for (const [key, n] of nodes) {
      const g = map[key];
      if (!g || base.has(n)) continue;

      apply(n, g);
    }
  }
  scan();
  new win.MutationObserver(() => {
    if (!pending) pending = win.requestAnimationFrame(scan);
  }).observe(doc.body, { subtree: true, childList: true });
  win.addEventListener("resize", () => {
    if (current !== device()) scan();
  });
  return { nodes, ids, map, scan, geometry, apply, play, selector };
};

  initialize();

})();
