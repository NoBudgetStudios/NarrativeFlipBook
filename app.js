/**
 * Flip Book — stable layout + scroll-safe + media-safe (video + audio)
 * Driven by: content/content.json
 */

const App = (() => {
  const CONFIG = {
    contentUrl: "content/content.json",
    resizeDebounceMs: 120,
    portraitBreakpointPx: 560,

    flip: {
      width: 420,
      height: 560,
      size: "stretch",
      minWidth: 280,
      maxWidth: 1800,
      minHeight: 360,
      maxHeight: 1400,
      maxShadowOpacity: 0.35,
      showCover: true,
      mobileScrollSupport: true
    }
  };

  /* ---------- DOM helpers ---------- */
  const Dom = {
    byId(id) {
      const el = document.getElementById(id);
      if (!el) throw new Error(`Missing element #${id}`);
      return el;
    },
    setText(el, text) {
      if (el) el.textContent = text ?? "";
    },
    setStatus(msg) {
      const s = document.getElementById("status");
      if (s) s.textContent = msg || "";
    }
  };

  /* ---------- utils ---------- */
  const Utils = {
    create(tag, { className, text, attrs } = {}) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = String(text);
      if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
      return node;
    },

    async loadJson(url) {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`Failed to load JSON (${res.status}) from ${url}`);
      return res.json();
    },

    debounce(fn, ms) {
      let t = null;
      return (...args) => {
        clearTimeout(t);
        t = setTimeout(() => fn(...args), ms);
      };
    },

    isSmallScreen() {
      return window.matchMedia(`(max-width: ${CONFIG.portraitBreakpointPx}px)`).matches;
    },

    refreshAfterMediaLoad(container, onRefresh) {
      const media = container.querySelectorAll("img, video, audio");
      let pending = media.length;
      if (pending === 0) return;

      const done = () => {
        pending -= 1;
        if (pending <= 0) onRefresh();
      };

      media.forEach((m) => {
        if (m.tagName === "IMG") {
          if (m.complete) done();
          else m.addEventListener("load", done, { once: true });
        } else {
          // video/audio
          m.addEventListener("loadedmetadata", done, { once: true });
          // some browsers may not fire metadata for audio quickly; fallback
          m.addEventListener("canplay", done, { once: true });
        }
      });
    }
  };

  /* ---------- interaction shielding ---------- */
  const Interaction = {
    enableInnerScroll(inner) {
      const stop = (e) => e.stopPropagation();
      inner.addEventListener("wheel", stop, { passive: true });
      inner.addEventListener("touchstart", stop, { passive: true });
      inner.addEventListener("touchmove", stop, { passive: true });
      inner.addEventListener("pointerdown", stop, { passive: true });
    },

    protectMediaControls(el) {
      // Allow scroll gestures above the media element
      const stopOnly = (e) => e.stopPropagation();
      el.addEventListener("wheel", stopOnly, { passive: true });
      el.addEventListener("touchmove", stopOnly, { passive: true });

      // Stop taps/clicks from starting a flip drag
      const stopTap = (e) => {
        e.stopPropagation();
        e.preventDefault();
      };

      ["pointerdown", "click", "dblclick", "touchstart"].forEach((evt) => {
        el.addEventListener(evt, stopTap, { passive: false });
      });
    }
  };

  /* ---------- renderer ---------- */
  const Renderer = {
    renderBlock(content, block) {
      if (!block || !block.kind) return;

      switch (block.kind) {
        case "text": {
          content.appendChild(Utils.create("p", { text: block.value ?? "" }));
          return;
        }

        case "quote": {
          content.appendChild(Utils.create("div", { className: "quote", text: `“${block.value ?? ""}”` }));
          return;
        }

        case "image": {
          const wrap = Utils.create("div", { className: "block" });
          const img = Utils.create("img", {
            className: "media",
            attrs: { src: block.src, alt: block.caption || "" }
          });
          wrap.appendChild(img);

          if (block.caption) wrap.appendChild(Utils.create("div", { className: "caption", text: block.caption }));
          content.appendChild(wrap);
          return;
        }

        case "video": {
          const wrap = Utils.create("div", { className: "block" });

          const video = document.createElement("video");
          video.className = "media";
          video.src = block.src;
          video.controls = block.controls ?? true;
          video.autoplay = !!block.autoplay;
          video.loop = !!block.loop;
          video.muted = !!block.muted;
          video.playsInline = true;
          video.preload = "metadata";
          if (block.poster) video.poster = block.poster;

          Interaction.protectMediaControls(video);

          wrap.appendChild(video);
          if (block.caption) wrap.appendChild(Utils.create("div", { className: "caption", text: block.caption }));
          content.appendChild(wrap);
          return;
        }

        /* ✅ NEW: audio block */
        case "audio": {
          const wrap = Utils.create("div", { className: "block audioWrap" });

          const audio = document.createElement("audio");
          audio.className = "media";
          audio.src = block.src;
          audio.controls = block.controls ?? true;
          audio.autoplay = !!block.autoplay;
          audio.loop = !!block.loop;
          audio.muted = !!block.muted;
          audio.preload = "metadata";

          Interaction.protectMediaControls(audio);

          wrap.appendChild(audio);
          if (block.caption) wrap.appendChild(Utils.create("div", { className: "caption", text: block.caption }));

          content.appendChild(wrap);
          return;
        }

        case "gallery": {
          const wrap = Utils.create("div", { className: "block" });
          const grid = Utils.create("div", { className: "gallery" });

          for (const item of block.items || []) {
            const cell = Utils.create("div");
            const img = Utils.create("img", {
              className: "media",
              attrs: { src: item.src, alt: item.caption || "" }
            });
            cell.appendChild(img);

            if (item.caption) cell.appendChild(Utils.create("div", { className: "caption", text: item.caption }));
            grid.appendChild(cell);
          }

          wrap.appendChild(grid);
          content.appendChild(wrap);
          return;
        }

        default:
          content.appendChild(Utils.create("p", { text: `Unsupported block kind: ${block.kind}` }));
      }
    },

    makePage(page) {
      const root = Utils.create("div", { className: "page" });
      const inner = Utils.create("div", { className: "inner" });

      Interaction.enableInnerScroll(inner);

      const header = Utils.create("div", { className: "content" });

      const tag = Utils.create("div", { className: "tag" });
      tag.appendChild(Utils.create("span", { className: "dot" }));
      tag.appendChild(document.createTextNode(` ${page.type || "page"}`));
      header.appendChild(tag);

      header.appendChild(Utils.create("h1", { text: page.title || "" }));
      header.appendChild(Utils.create("div", { className: "divider" }));

      const h2 = Utils.create("h2", { text: page.subtitle || "" });
      h2.style.fontWeight = "600";
      h2.style.fontSize = "18px";
      h2.style.color = "#3a352c";
      header.appendChild(h2);

      const content = Utils.create("div", { className: "content" });
      for (const block of page.blocks || []) Renderer.renderBlock(content, block);

      inner.appendChild(header);
      inner.appendChild(content);
      root.appendChild(inner);
      return root;
    }
  };

  /* ---------- flip ui ---------- */
  const FlipUI = {
    wireControls(pageFlip) {
      const prevBtn = document.getElementById("prevBtn");
      const nextBtn = document.getElementById("nextBtn");

      prevBtn?.addEventListener("click", () => pageFlip.flipPrev());
      nextBtn?.addEventListener("click", () => pageFlip.flipNext());

      window.addEventListener("keydown", (e) => {
        const t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
        if (e.key === "ArrowLeft") pageFlip.flipPrev();
        if (e.key === "ArrowRight") pageFlip.flipNext();
      });
    },

    wirePager(pageFlip) {
      const nowEl = document.getElementById("pageNow");
      const totalEl = document.getElementById("pageTotal");

      Dom.setText(totalEl, String(pageFlip.getPageCount()));
      Dom.setText(nowEl, String(pageFlip.getCurrentPageIndex() + 1));

      pageFlip.on("flip", (e) => Dom.setText(nowEl, String(e.data + 1)));
    }
  };

  /* ---------- responsive ---------- */
  const Responsive = {
    apply(pageFlip) {
      const small = Utils.isSmallScreen();
      try {
        if (typeof pageFlip.setPortrait === "function") pageFlip.setPortrait(small);
      } catch {}
      try { pageFlip.update(); } catch {}
    }
  };

  /* ---------- init ---------- */
  async function init() {
    try {
      Dom.setStatus("Loading content…");

      const bookEl = Dom.byId("book");
      const data = await Utils.loadJson(CONFIG.contentUrl);

      if (data.title) {
        document.title = data.title;
        Dom.setText(Dom.byId("brandTitle"), data.title);
      }

      if (!Array.isArray(data.pages) || data.pages.length === 0) {
        throw new Error("content.json: pages[] missing or empty");
      }

      const pageFlip = new St.PageFlip(bookEl, { ...CONFIG.flip });

      const pageNodes = data.pages.map(Renderer.makePage);
      pageFlip.loadFromHTML(pageNodes);

      FlipUI.wireControls(pageFlip);
      FlipUI.wirePager(pageFlip);

      Utils.refreshAfterMediaLoad(bookEl, () => {
        try { pageFlip.update(); } catch {}
      });

      const onResize = Utils.debounce(() => Responsive.apply(pageFlip), CONFIG.resizeDebounceMs);
      window.addEventListener("resize", onResize);

      Responsive.apply(pageFlip);

      Dom.setStatus("");
    } catch (err) {
      console.error(err);
      Dom.setStatus("Failed to load. Run: python -m http.server 8000 (then open http://localhost:8000)");
    }
  }

  return { init };
})();

document.addEventListener("DOMContentLoaded", () => App.init());
