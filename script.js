/* ---------- Tabs ---------- */
const navButtons = document.querySelectorAll(".nav-pill");
const tabPanels = document.querySelectorAll(".tab-panel");

navButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const targetId = `tab-${button.dataset.tab}`;

    navButtons.forEach((btn) => btn.classList.remove("active"));
    tabPanels.forEach((panel) => panel.classList.remove("active"));

    button.classList.add("active");
    document.getElementById(targetId).classList.add("active");
  });
});

/* ---------- Background music ---------- */
const bgMusic = document.getElementById("bg-music");
const musicToggle = document.getElementById("music-toggle");
const musicIcon = musicToggle?.querySelector(".music-icon");
const musicLabelLeft = musicToggle?.querySelector(".music-label-left");
const musicLabelRight = musicToggle?.querySelector(".music-label-right");

function syncMusicButton() {
  if (!bgMusic || !musicToggle) return;
  const isPlaying = !bgMusic.paused;
  musicToggle.classList.toggle("playing", isPlaying);
  musicToggle.setAttribute("aria-pressed", String(isPlaying));
  if (musicIcon) musicIcon.textContent = isPlaying ? "❚❚" : "▶";
  if (musicLabelLeft) musicLabelLeft.textContent = isPlaying ? "Pause" : "Play";
  if (musicLabelRight) musicLabelRight.textContent = "background music";
}

musicToggle?.addEventListener("click", async () => {
  if (!bgMusic) return;
  if (bgMusic.paused) {
    try {
      await bgMusic.play();
    } catch (err) {
      console.error("Audio playback failed:", err);
    }
  } else {
    bgMusic.pause();
  }
  syncMusicButton();
});

bgMusic?.addEventListener("play", syncMusicButton);
bgMusic?.addEventListener("pause", syncMusicButton);

/* ---------- Seamless moon video loop ----------
   Two copies of the video take turns: the next one fades in over the
   current one just before it ends, hiding the loop point. */
(function () {
  const vids = document.querySelectorAll(".banner-video");
  if (vids.length < 2) return;

  // Tell you in the browser console (F12) if the file can't be found/played
  window.addEventListener("load", () => {
    const v = vids[0];
    if (v.error || v.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) {
      console.warn(
        "moonbackground.mp4 could not be loaded. Check the file name (case-sensitive), " +
        "that it sits next to index.html, and that it is a browser-friendly MP4 (H.264)."
      );
    }
  });

  // "Reduce motion" users get a still frame instead of a blank box
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    vids[0].classList.add("is-active");
    vids[0].addEventListener("loadeddata", () => vids[0].pause(), { once: true });
    return;
  }

  const FADE = 1.5; // seconds; keep in sync with the CSS transition on .banner-video
  let active = 0;
  let swapping = false;

  vids[0].classList.add("is-active");
  const first = vids[0].play();
  if (first && first.catch) first.catch(() => {});

  function swap() {
    if (swapping) return;
    swapping = true;

    const cur = vids[active];
    const next = vids[1 - active];

    next.currentTime = 0;
    const p = next.play();
    if (p && p.catch) p.catch(() => {});

    cur.classList.remove("is-active");
    cur.classList.add("is-leaving"); // stays solid underneath while the new one fades in
    next.classList.add("is-active");
    active = 1 - active;

    setTimeout(() => {
      cur.classList.remove("is-leaving");
      cur.pause();
      swapping = false;
    }, FADE * 1000 + 150);
  }

  vids.forEach((v, i) => {
    v.addEventListener("timeupdate", () => {
      if (i !== active || !v.duration || !isFinite(v.duration)) return;
      const fade = Math.min(FADE, v.duration / 3); // never fade longer than a third of a short clip
      if (v.duration - v.currentTime <= fade) swap();
    });
    // safety net if timeupdate was throttled (e.g. background tab)
    v.addEventListener("ended", () => {
      if (i === active) swap();
    });
  });

  // resume if the browser paused the video while the tab was hidden
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      const p = vids[active].play();
      if (p && p.catch) p.catch(() => {});
    }
  });
})();

/* ---------- Posts: view posts / password-protected post form ----------
   NOTE: posts are saved in this browser's localStorage, so they are only
   visible on the device that made them. To show posts to every visitor you
   need a small backend (e.g. Firebase/Supabase); only loadPosts/savePosts
   below would need to change. */
(function () {
  const PASSWORD = "2007";
  const STORE_KEY = "moonlit-posts-v1";
  const MAX_IMG = 1000; // longest side in px, keeps photos small enough to store

  const subPills = document.querySelectorAll(".sub-pill");
  const subPanels = document.querySelectorAll(".sub-panel");
  const list = document.getElementById("post-list");
  const empty = document.getElementById("post-empty");
  const gate = document.getElementById("gate");
  const gateInput = document.getElementById("gate-input");
  const gateMsg = document.getElementById("gate-msg");
  const composer = document.getElementById("composer");
  const textEl = document.getElementById("post-text");
  const fileEl = document.getElementById("post-file");
  const preview = document.getElementById("post-preview");
  const composeMsg = document.getElementById("compose-msg");
  const lockBtn = document.getElementById("lock-btn");
  if (!list || !gate || !composer) return;

  let unlocked = false;
  let imageData = null;

  /* storage (swap these two for a backend later) */
  function loadPosts() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; }
    catch (e) { return []; }
  }
  function savePosts(posts) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(posts)); return true; }
    catch (e) { return false; }
  }

  function render() {
    const posts = loadPosts();
    list.replaceChildren();
    empty.hidden = posts.length > 0;

    posts.forEach((p) => {
      const card = document.createElement("article");
      card.className = "post";

      if (p.img) {
        const img = document.createElement("img");
        img.src = p.img;
        img.alt = "Post photo";
        img.loading = "lazy";
        card.append(img);
      }
      if (p.text) {
        const t = document.createElement("p");
        t.textContent = p.text; // textContent keeps posts from injecting HTML
        card.append(t);
      }

      const foot = document.createElement("div");
      foot.className = "post-foot";
      const time = document.createElement("time");
      time.textContent = new Date(p.ts).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
      foot.append(time);

      if (unlocked) {
        const del = document.createElement("button");
        del.type = "button";
        del.className = "btn-ghost btn-small";
        del.textContent = "delete";
        del.addEventListener("click", () => {
          if (!confirm("Delete this post?")) return;
          savePosts(loadPosts().filter((x) => x.id !== p.id));
          render();
        });
        foot.append(del);
      }

      card.append(foot);
      list.append(card);
    });
  }

  function setSub(name) {
    subPills.forEach((b) => b.classList.toggle("active", b.dataset.sub === name));
    subPanels.forEach((s) => s.classList.toggle("active", s.id === `sub-${name}`));
    if (name === "view") render();
  }
  subPills.forEach((b) => b.addEventListener("click", () => setSub(b.dataset.sub)));

  function setLocked(isLocked) {
    unlocked = !isLocked;
    gate.hidden = unlocked;
    composer.hidden = !unlocked;
    gateInput.value = "";
    gateMsg.textContent = "";
    composeMsg.textContent = "";
    render();
  }

  gate.addEventListener("submit", (e) => {
    e.preventDefault();
    if (gateInput.value.trim() === PASSWORD) {
      setLocked(false);
    } else {
      gateMsg.textContent = "that's not the password ☾";
      gateInput.value = "";
      gateInput.focus();
    }
  });
  lockBtn.addEventListener("click", () => setLocked(true));

  /* photo: resize + compress before storing */
  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const scale = Math.min(1, MAX_IMG / Math.max(img.width, img.height));
          const c = document.createElement("canvas");
          c.width = Math.round(img.width * scale);
          c.height = Math.round(img.height * scale);
          const ctx = c.getContext("2d");
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL("image/jpeg", 0.8));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  fileEl.addEventListener("change", async () => {
    const file = fileEl.files[0];
    imageData = null;
    preview.hidden = true;
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      composeMsg.textContent = "please choose an image file";
      fileEl.value = "";
      return;
    }
    try {
      imageData = await fileToDataUrl(file);
      preview.src = imageData;
      preview.hidden = false;
      composeMsg.textContent = "";
    } catch (err) {
      composeMsg.textContent = "couldn't read that photo, try another";
      fileEl.value = "";
    }
  });

  composer.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!unlocked) return;
    const text = textEl.value.trim();
    if (!text && !imageData) {
      composeMsg.textContent = "write something or add a photo first";
      return;
    }
    const posts = loadPosts();
    posts.unshift({ id: Date.now().toString(36), text, img: imageData, ts: Date.now() });
    if (!savePosts(posts)) {
      composeMsg.textContent = "couldn't save (storage is full). try a smaller photo or delete an old post";
      return;
    }
    textEl.value = "";
    fileEl.value = "";
    imageData = null;
    preview.hidden = true;
    composeMsg.textContent = "";
    setSub("view");
  });

  render();
})();