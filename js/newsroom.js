(() => {
  "use strict";
  const pageSize = 12;
  const topics = {business:"Business",community:"Community",crime:"Crime",environment:"Environment",health:"Health",history:"Island History",politics:"Politics",travel:"Travel"};
  const el = id => document.getElementById(id);
  const feed = el("story-feed"), status = el("story-status"), search = el("story-search");
  const topic = el("story-topic"), sort = el("story-sort"), controls = el("story-controls");
  const more = el("story-more"), retry = el("story-retry");
  const dateFormat = new Intl.DateTimeFormat("en-GB", {day:"numeric",month:"long",year:"numeric",timeZone:"UTC"});
  const searchAlternatives = new Map([["parking", ["car park", "park free", "free to park"]]]);
  const filenamePattern = /^[a-z0-9][a-z0-9_-]*\.json$/i;
  const textFromHtml = html => {
    if (typeof html !== "string") return "";
    const documentCopy = new DOMParser().parseFromString(html, "text/html");
    documentCopy.querySelectorAll("script,style,template").forEach(node => node.remove());
    return documentCopy.body.textContent.replace(/\s+/g," ").trim();
  };
  const excerpt = text => text.length <= 195 ? text : text.slice(0,195).replace(/\s+\S*$/,"") + "…";
  const node = (type, value, className) => {
    const element = document.createElement(type);
    if (value) element.textContent = value;
    if (className) element.className = className;
    return element;
  };
  let stories = [], limit = pageSize, unavailable = 0;

  async function getJson(path) {
    const response = await fetch(path, {cache:"no-cache", signal:AbortSignal.timeout(12000)});
    if (!response.ok) throw new Error("Could not load " + path);
    return response.json();
  }

  async function getStory(filename) {
    const record = await getJson("stories/" + filename);
    if (!record || typeof record.title !== "string" || !record.title.trim()) throw new Error("Missing title");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(record.date)) throw new Error("Invalid date");
    const date = record.date;
    const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(record.time) ? record.time : "00:00";
    const timestamp = Date.parse(date + "T" + time + ":00Z");
    if (!Number.isFinite(timestamp)) throw new Error("Invalid date");
    const tag = Object.hasOwn(topics, record.tag) ? record.tag : "";
    return {filename, title:record.title.trim(), date, timestamp, tag, text:textFromHtml(record.content)};
  }

  function makeCard(story, isLead) {
    const card = node("article", "", isLead ? "story lead" : "story");
    const meta = node("p", "", "meta");
    const time = node("time", dateFormat.format(Date.parse(story.date + "T00:00:00Z")));
    time.dateTime = story.date;
    meta.append(node("span", topics[story.tag] || "Island news", "badge"), time);
    const heading = node("h2");
    const link = node("a", story.title);
    link.href = "stories/" + story.filename.replace(/\.json$/i, ".html");
    heading.append(link);
    card.append(meta, heading);
    if (story.text) card.append(node("p", excerpt(story.text), "summary"));
    return card;
  }

  function render() {
    const words = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const matching = stories.filter(story => {
      if (topic.value && topic.value !== story.tag) return false;
      const haystack = (story.title + " " + story.text + " " + (topics[story.tag] || "")).toLowerCase();
      return words.every(word => haystack.includes(word) || searchAlternatives.get(word)?.some(term => haystack.includes(term)));
    });
    if (sort.value === 'oldest') matching.reverse();
    const visible = matching.slice(0,limit);
    feed.replaceChildren(...visible.map((story,index) => makeCard(story,index===0 && !words.length && !topic.value && sort.value!=="oldest")));
    status.textContent = matching.length ? "Showing " + visible.length + " of " + matching.length + (matching.length===1 ? " story." : " stories.") : words.length || topic.value ? "No stories match. Try another search or clear the filters." : "No stories to show yet.";
    if (unavailable) status.textContent += " Some stories couldn’t be loaded.";
    more.hidden = visible.length >= matching.length;
  }

  async function load() {
    controls.hidden = true;
    retry.hidden = true;
    more.hidden = true;
    el("edition-date").textContent = "";
    status.textContent = "Loading search and filters…";
    feed.setAttribute("aria-busy","true");
    try {
      const index = await getJson("stories/index.json");
      if (!Array.isArray(index)) throw new Error("Invalid story index");
      const files = [...new Set(index.filter(file => typeof file === "string" && filenamePattern.test(file)))];
      const results = [];
      for (let i=0;i<files.length;i+=8) results.push(...await Promise.allSettled(files.slice(i,i+8).map(getStory)));
      stories = results.filter(result => result.status === "fulfilled").map(result => result.value);
      stories.sort((a,b) => b.timestamp - a.timestamp || a.title.localeCompare(b.title,"en-GB"));
      unavailable = files.length - stories.length;
      if (unavailable && !stories.length) throw new Error("No story files loaded");
      const selected = topic.value;
      topic.replaceChildren(new Option("All topics",""));
      for (const [slug,label] of Object.entries(topics)) {
        if (stories.some(story => story.tag === slug)) topic.add(new Option(label,slug));
      }
      if ([...topic.options].some(option => option.value === selected)) topic.value = selected;
      controls.hidden = stories.length === 0;
      if (stories[0]) el("edition-date").textContent = "Latest edition · " + dateFormat.format(stories[0].timestamp);
      retry.hidden = unavailable === 0;
      render();
    } catch {
      status.textContent = "Search is temporarily unavailable. You can still read the stories shown or browse the archive.";
      retry.hidden = false;
    } finally {
      feed.removeAttribute("aria-busy");
    }
  }

  const update = () => { limit=pageSize; render(); };
  controls.addEventListener("submit", event => { event.preventDefault(); update(); });
  controls.addEventListener("reset", event => { event.preventDefault(); search.value=""; topic.value=""; sort.value="latest"; update(); search.focus(); });
  search.addEventListener("input",update);
  topic.addEventListener("change",update);
  sort.addEventListener("change",update);
  more.addEventListener("click",() => {
    const previousCount=feed.children.length;
    limit+=pageSize;
    render();
    feed.children[previousCount]?.querySelector("a")?.focus();
  });
  retry.addEventListener("click",load);
  load();
})();
