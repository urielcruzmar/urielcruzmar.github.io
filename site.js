// Everything on the page is readable without this file: it only adds motion and small conveniences.
(function () {
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var save = navigator.connection && navigator.connection.saveData;

  // Reveals move with transform only, so the text is always readable.
  var rv = document.querySelectorAll(".rv");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("on"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    rv.forEach(function (el) { io.observe(el); });
  } else {
    rv.forEach(function (el) { el.classList.add("on"); });
  }

  // The section you are in, in the top bar.
  var links = document.querySelectorAll(".top nav a");
  if ("IntersectionObserver" in window) {
    var so = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (!en.isIntersecting) return;
        links.forEach(function (a) { a.setAttribute("aria-current", a.getAttribute("href") === "#" + en.target.id ? "true" : "false"); });
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    document.querySelectorAll("section.ch[id]").forEach(function (s) { so.observe(s); });
  }

  // YouTube: nothing loads until the visitor presses play.
  function embed(id, title) {
    var f = document.createElement("iframe");
    f.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0";
    f.title = title;
    f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    return f;
  }
  document.querySelectorAll("a.vid[data-yt]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      e.preventDefault();
      a.classList.add("on");
      a.replaceChildren(embed(a.getAttribute("data-yt"), a.getAttribute("aria-label").replace(/^Play /, "")));
    }, { once: true });
  });

  // Plugin cards: thumbnails drive the big picture; each plugin switches in its own way.
  document.querySelectorAll("[data-viewer]").forEach(function (v) {
    var stage = v.querySelector(".stage");
    var main = v.querySelector("[data-main]");
    var cap = v.querySelector("[data-cap]");
    var fx = v.getAttribute("data-fx");
    var buttons = Array.prototype.slice.call(v.querySelectorAll(".thumbs button"));
    function select(btn) {
      buttons.forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
      var old = stage.querySelector("iframe");
      if (old) old.remove();
      var w = stage.querySelector(".watch"); if (w) w.hidden = false;
      main.src = btn.getAttribute("data-img");
      main.alt = btn.getAttribute("data-name");
      cap.textContent = btn.getAttribute("data-name");
      if (fx === "scan") { stage.classList.remove("scan"); void stage.offsetWidth; stage.classList.add("scan"); }
      else { main.classList.remove("fx-slide", "fx-glitch"); void main.offsetWidth; main.classList.add("fx-" + fx); }
    }
    buttons.forEach(function (b, i) {
      b.addEventListener("click", function () { select(b); });
      b.addEventListener("mouseenter", function () { if (window.matchMedia("(hover:hover)").matches && b.getAttribute("aria-pressed") !== "true") select(b); });
      b.addEventListener("keydown", function (e) {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        var n = (i + (e.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
        select(buttons[n]); buttons[n].focus(); e.preventDefault();
      });
    });
    var watch = v.querySelector(".watch");
    if (watch) watch.addEventListener("click", function () {
      stage.appendChild(embed(watch.getAttribute("data-yt"), watch.getAttribute("aria-label").replace(/^Play /, "")));
      watch.hidden = true;
    });
  });

  // Counters climb to their number once they are on screen.
  var pending = Array.prototype.slice.call(document.querySelectorAll("[data-to]"));
  function run(el) {
    var to = Number(el.getAttribute("data-to")), t0 = performance.now(), d = 1100;
    (function tick(t) {
      var p = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - p, 4);
      el.textContent = Math.round(to * e);
      if (p < 1) requestAnimationFrame(tick);
    })(t0);
  }
  if (reduce) pending = [];
  else pending.forEach(function (n) { n.textContent = "0"; });

  // Scroll-linked bits in one frame loop: progress bar, counters, a slow drift of the hero panel.
  var prog = document.querySelector(".prog");
  var tri = document.querySelector(".tri");
  var ticking = false;
  function frame() {
    ticking = false;
    var y = window.scrollY, h = document.documentElement.scrollHeight - window.innerHeight;
    if (prog) prog.style.transform = "scaleX(" + (h > 0 ? y / h : 0) + ")";
    pending = pending.filter(function (el) {
      if (el.getBoundingClientRect().top < window.innerHeight * 0.92) { run(el); return false; }
      return true;
    });
    if (tri && !reduce && window.innerWidth > 1020) tri.style.transform = "translateY(" + Math.min(50, y * 0.06) + "px)";
  }
  function req() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  window.addEventListener("scroll", req, { passive: true });
  window.addEventListener("resize", req);
  frame();

  // Cover video: pauses off screen, stays a still when motion or data is unwanted.
  var vid = document.querySelector(".hero-video video");
  if (vid) {
    if (reduce || save) { vid.removeAttribute("autoplay"); vid.pause(); vid.preload = "none"; }
    else if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) {
        if (es[0].isIntersecting) { var p = vid.play(); if (p && p.catch) p.catch(function () {}); } else vid.pause();
      }, { threshold: 0.05 }).observe(vid);
    }
  }
})();
