(function () {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
  document.documentElement.classList.add("fx-on");

  // Outlined chapter numbers behind each section
  document.querySelectorAll("section.ch:not(.inv)").forEach(function (s) {
    var n = s.querySelector(".num");
    var m = n && n.textContent.match(/^\s*(\d\d)/);
    if (!m) return;
    var g = document.createElement("span");
    g.className = "ghost-n"; g.setAttribute("aria-hidden", "true"); g.textContent = m[1];
    s.insertBefore(g, s.firstChild);
  });

  // Big outlined name before the footer
  var foot = document.querySelector("footer");
  if (foot) {
    var wm = document.createElement("div");
    wm.className = "wordmark"; wm.setAttribute("aria-hidden", "true"); wm.textContent = "Uriel Cruz";
    foot.parentNode.insertBefore(wm, foot);
  }

  // Headlines rise word by word
  var heads = document.querySelectorAll("main h2");
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting || e.boundingClientRect.top < 0) { e.target.classList.add("go"); io.unobserve(e.target); } });
  }, { threshold: 0.2 });
  heads.forEach(function (h) {
    var n = 0;
    (function split(el) {
      Array.prototype.slice.call(el.childNodes).forEach(function (c) {
        if (c.nodeType === 1) return split(c);
        if (c.nodeType !== 3) return;
        var f = document.createDocumentFragment();
        c.textContent.split(/(\s+)/).forEach(function (p) {
          if (!p) return;
          if (/^\s+$/.test(p)) return f.appendChild(document.createTextNode(p));
          var w = document.createElement("span"), i = document.createElement("i");
          w.className = "w"; i.textContent = p; i.style.setProperty("--i", n++); w.appendChild(i); f.appendChild(w);
        });
        el.replaceChild(f, c);
      });
    })(h);
    io.observe(h);
  });

  // Words that slide with the scroll
  var bands = [];
  function band(before, words, dir) {
    var t = document.querySelector(before);
    if (!t) return;
    var el = document.createElement("div"), row = document.createElement("div");
    el.className = "band"; el.setAttribute("aria-hidden", "true");
    var one = words.map(function (w, i) { return i % 3 === 0 ? "<b>" + w + "</b>" : w; }).join(" / ") + " / ";
    row.innerHTML = one + one + one;
    el.appendChild(row); t.parentNode.insertBefore(el, t);
    bands.push({ el: el, row: row, dir: dir });
  }
  band("#experience", ["Gameplay", "Traversal", "Motion matching", "FPS", "Boss fights", "Combat", "3Cs", "AI", "Unreal Engine 5"], 1);
  band("#plugins", ["Vault", "Mantle", "Climb", "Ledge hang", "Slide", "Drop down", "Gap jump", "Wall run", "Wall jump", "Tic-tac"], -1);

  var grow = document.querySelectorAll(".pcard .stage"), queued = false;
  function frame() {
    queued = false;
    var vh = innerHeight;
    heads.forEach(function (h) { if (h.getBoundingClientRect().top < vh * 0.9) h.classList.add("go"); });
    bands.forEach(function (b) {
      var r = b.el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      var third = b.row.offsetWidth / 3, x = ((vh - r.top) * 0.35) % third;
      b.row.style.transform = "translateX(" + (b.dir < 0 ? -x : x - third) + "px)";
    });
    grow.forEach(function (g) {
      var p = Math.min(1, Math.max(0, (vh - g.getBoundingClientRect().top) / (vh * 0.7)));
      g.style.setProperty("--grow", (0.93 + 0.07 * p).toFixed(4));
    });
  }
  function ask() { if (!queued) { queued = true; requestAnimationFrame(frame); } }
  addEventListener("scroll", ask, { passive: true });
  addEventListener("resize", ask);
  frame();

  // Pointer light and a slight tilt, mouse only
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  document.querySelectorAll(".game, .vid, .gunteaser").forEach(function (c) {
    var tilt = !c.classList.contains("gunteaser");
    c.addEventListener("pointermove", function (e) {
      var r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      c.style.setProperty("--mx", x * 100 + "%"); c.style.setProperty("--my", y * 100 + "%");
      if (tilt) c.style.transform = "perspective(900px) rotateX(" + (0.5 - y) * 3 + "deg) rotateY(" + (x - 0.5) * 3 + "deg)";
    });
    c.addEventListener("pointerleave", function () { c.style.transform = ""; });
  });
})();
