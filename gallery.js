// 1. Arranges the cards in a new random order each time the page is opened,
// with every column ending at the same height.
// Without this file they simply flow down the columns in the order of the page.
const list = document.querySelector(".gallery");
const cards = [...list.children];
const wall = document.createElement("div");
wall.className = "gallery level";
list.replaceWith(wall);

const isPicture = card => card.classList.contains("picture");
const maker = card => card.querySelector("span").textContent;
const clash = (a, b) => a && b && (maker(a) === maker(b) || (a.className === "music" && b.className === "music"));

// A new number each visit gives a new order; within a visit the order can be repeated.
const visit = Math.floor(Math.random() * 2 ** 32);
const dice = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
function shuffled(group, random) {
  const mixed = [...group];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  return mixed;
}
// Pictures of the same place in one column
const repeats = group => {
  const places = group.filter(isPicture).map(maker);
  return places.length - new Set(places).size;
};

// Shares out the pictures, then the rest, always to the shortest column.
function deal(mixed, count, height) {
  const stacks = Array.from({ length: count }, () => ({ cards: [], total: 0 }));
  for (const card of [...mixed.filter(isPicture), ...mixed.filter(c => !isPicture(c))]) {
    const shortest = stacks.reduce((a, b) => (b.total < a.total ? b : a));
    shortest.cards.push(card);
    shortest.total += height.get(card);
  }
  // Swap cards between two columns for as long as that makes them more even.
  for (let better = true, round = 0; better && round < 60; round++) {
    better = false;
    for (const a of stacks) for (const b of stacks) {
      if (a === b) continue;
      let best = null, left = Math.abs(a.total - b.total) - 0.5;
      a.cards.forEach((x, i) => b.cards.forEach((y, j) => {
        if (isPicture(x) !== isPicture(y)) return;
        const shift = height.get(y) - height.get(x);
        const difference = Math.abs(a.total + shift - (b.total - shift));
        if (difference < left) { left = difference; best = [i, j, shift]; }
      }));
      if (!best) continue;
      const [i, j, shift] = best;
      [a.cards[i], b.cards[j]] = [b.cards[j], a.cards[i]];
      a.total += shift;
      b.total -= shift;
      better = true;
    }
  }
  return stacks;
}

function arrange() {
  // How many columns fit, from the "columns" and "gap" values in style.css
  const style = getComputedStyle(wall);
  const gap = parseFloat(style.columnGap);
  const fit = Math.floor((wall.clientWidth + gap) / ((parseFloat(style.columnWidth) || 0) + gap));
  const count = Math.max(1, Math.min(+style.columnCount || 1, fit));

  const columns = Array.from({ length: count }, () => document.createElement("ul"));
  columns.forEach((column, i) => column.append(...cards.filter((_, j) => j % count === i)));
  wall.replaceChildren(...columns);
  const height = new Map(cards.map(card => [card, card.getBoundingClientRect().height + gap]));

  // Deal the cards out at random many times and keep the most even result.
  const random = dice(visit);
  let stacks = null, best = Infinity;
  for (let round = 0; round < 60 && best > 4; round++) {
    const trial = deal(shuffled(cards, random), count, height);
    const totals = trial.map(stack => stack.total);
    const score = Math.max(...totals) - Math.min(...totals) + 25 * trial.reduce((sum, stack) => sum + repeats(stack.cards), 0);
    if (score < best) { best = score; stacks = trial; }
  }
  // Within a column, spread the pictures out and keep the same author or two songs apart.
  const start = Math.floor(random() * 4);
  stacks.forEach((stack, i) => {
    const inOrder = shuffled(stack.cards, random);
    const pictures = inOrder.filter(isPicture), words = inOrder.filter(c => !isPicture(c));
    for (let k = 1; k < words.length; k++) {
      if (!clash(words[k - 1], words[k])) continue;
      const other = words.findIndex((c, m) => m > k && !clash(words[k - 1], c));
      if (other > 0) [words[k], words[other]] = [words[other], words[k]];
    }
    const total = stack.cards.length, step = total / (pictures.length || 1);
    const places = new Set(pictures.map((_, k) => Math.floor((k + [0, 0.55, 0.25, 0.8][(i + start) % 4]) * step)));
    columns[i].append(...Array.from({ length: total }, (_, k) => (places.has(k) ? pictures : words).shift()));
  });
}
// The text gets its final height once the fonts are in, so the cards show then (or after a second).
wall.style.visibility = "hidden";
arrange();
const show = () => { arrange(); wall.style.visibility = ""; };
Promise.race([document.fonts.ready, new Promise(done => setTimeout(done, 1000))]).then(show);
document.fonts.ready.then(arrange);
let width = wall.clientWidth, pause;
new ResizeObserver(() => {
  if (wall.clientWidth === width) return;
  width = wall.clientWidth;
  clearTimeout(pause);
  pause = setTimeout(arrange, 120);
}).observe(wall);

// 2. Opens a picture larger on the page. Without this file the link still opens the picture.
const viewer = document.createElement("dialog");
viewer.className = "viewer";
viewer.innerHTML = '<img alt=""><div><span></span><button type="button">Close</button></div>';
document.body.append(viewer);
const [picture, caption] = [viewer.querySelector("img"), viewer.querySelector("span")];

wall.addEventListener("click", event => {
  const link = event.target.closest("a");
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  const small = link.querySelector("img");
  viewer.style.setProperty("--ratio", small.getAttribute("width") / small.getAttribute("height"));
  picture.style.backgroundImage = `url("${small.src}")`; // shows while the larger copy loads
  picture.src = link.href;
  picture.alt = small.alt;
  caption.innerHTML = link.nextElementSibling.innerHTML.replace("<br>", ". ");
  viewer.setAttribute("aria-label", caption.textContent);
  viewer.showModal();
});
viewer.addEventListener("click", event => { if (event.target !== caption) viewer.close(); });
viewer.addEventListener("close", () => picture.removeAttribute("src"));
