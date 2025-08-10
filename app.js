// Minted Games — app.js
(() => {
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

  const nowYear = new Date().getFullYear();
  $('#year').textContent = nowYear;

  // Simple router (hash-based)
  function setRoute(hash) {
    const route = (hash || location.hash || '#home').split('?')[0];
    $$('#app .view').forEach(v => v.classList.remove('active'));
    const el = $(route);
    if (el) el.classList.add('active');
    // set aria-current
    $$('.menu a').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === route ? 'page' : 'false'));
    // focus main for a11y
    $('#app').focus({ preventScroll: true });
  }
  window.addEventListener('hashchange', () => setRoute());
  setRoute();

  // Mobile menu
  const toggle = $('.nav-toggle');
  toggle?.addEventListener('click', () => {
    const menu = $('#menu');
    const open = !menu.classList.contains('open');
    menu.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
  });

  // Demo data
  const demoGames = [
    { id: 'hollow-knight', title: 'Hollow Knight', year: 2017, tags: ['Metroidvania','Soulslike','2D'], upvotes: 0, downvotes: 0 },
    { id: 'celeste', title: 'Celeste', year: 2018, tags: ['Platformer','Story-rich'], upvotes: 0, downvotes: 0 },
    { id: 'hadestown', title: 'Hades', year: 2020, tags: ['Roguelike','Action'], upvotes: 0, downvotes: 0 },
    { id: 'dredge', title: 'Dredge', year: 2023, tags: ['Fishing','Horror'], upvotes: 0, downvotes: 0 },
    { id: 'balatro', title: 'Balatro', year: 2024, tags: ['Deckbuilder','Strategy'], upvotes: 0, downvotes: 0 },
    { id: 'animal-well', title: 'ANIMAL WELL', year: 2024, tags: ['Puzzle','Exploration'], upvotes: 0, downvotes: 0 },
    { id: 'tunic', title: 'TUNIC', year: 2022, tags: ['Adventure','Isometric'], upvotes: 0, downvotes: 0 },
    { id: 'stardew', title: 'Stardew Valley', year: 2016, tags: ['Farming','Cozy'], upvotes: 0, downvotes: 0 }
  ];

  // LocalStorage helpers
  const LS_KEYS = {
    VOTES: 'minted_votes',
    COMMENTS: 'minted_comments'
  };

  const loadJSON = (k, fallback) => {
    try { return JSON.parse(localStorage.getItem(k)) ?? fallback; }
    catch { return fallback; }
  };
  const saveJSON = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  const votes = loadJSON(LS_KEYS.VOTES, {}); // id -> { vote: 1 | -1 }
  const comments = loadJSON(LS_KEYS.COMMENTS, {}); // id -> [ { text, ts } ]

  // Build lookups
  const gamesById = new Map(demoGames.map(g => [g.id, g]));
  const games = demoGames.map(g => {
    const v = votes[g.id]?.vote ?? 0;
    const up = Number(localStorage.getItem(`${g.id}_up`)) || g.upvotes;
    const down = Number(localStorage.getItem(`${g.id}_down`)) || g.downvotes;
    return { ...g, upvotes: up, downvotes: down, myVote: v };
  });

  function computeScore(g) { return g.upvotes - g.downvotes; }

  // Rendering
  const gameList = $('#game-list');
  const featuredList = $('#featured-list');
  const cardTpl = $('#game-card-template');

  function renderTags(ul, g) {
    ul.innerHTML = '';
    g.tags.forEach(t => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = `#browse?tag=${encodeURIComponent(t)}`;
      a.textContent = t;
      a.addEventListener('click', e => {
        e.preventDefault(); // let our filter handle it
        $('#search').value = '';
        filterAndRender({ tag: t });
        location.hash = '#browse';
      });
      li.appendChild(a);
      ul.appendChild(li);
    });
  }

  function createCard(g) {
    const node = cardTpl.content.firstElementChild.cloneNode(true);
    node.dataset.gameId = g.id;
    $('.card-title', node).textContent = g.title;
    $('.card-meta', node).textContent = `${g.year} • ${g.tags.join(' / ')}`;
    renderTags($('.tags', node), g);

    const score = $('.score', node);
    const upBtn = $('.btn-vote.up', node);
    const downBtn = $('.btn-vote.down', node);

    function syncVotes() {
      score.textContent = computeScore(g);
      upBtn.setAttribute('aria-pressed', String(g.myVote === 1));
      downBtn.setAttribute('aria-pressed', String(g.myVote === -1));
    }
    syncVotes();

    upBtn.addEventListener('click', () => {
      if (g.myVote === 1) {
        g.upvotes -= 1; g.myVote = 0; votes[g.id] = { vote: 0 };
      } else {
        if (g.myVote === -1) g.downvotes -= 1;
        g.upvotes += 1; g.myVote = 1; votes[g.id] = { vote: 1 };
      }
      // persist per-game visible tallies too (demo only)
      localStorage.setItem(`${g.id}_up`, String(g.upvotes));
      localStorage.setItem(`${g.id}_down`, String(g.downvotes));
      saveJSON(LS_KEYS.VOTES, votes);
      syncVotes();
    });

    downBtn.addEventListener('click', () => {
      if (g.myVote === -1) {
        g.downvotes -= 1; g.myVote = 0; votes[g.id] = { vote: 0 };
      } else {
        if (g.myVote === 1) g.upvotes -= 1;
        g.downvotes += 1; g.myVote = -1; votes[g.id] = { vote: -1 };
      }
      localStorage.setItem(`${g.id}_up`, String(g.upvotes));
      localStorage.setItem(`${g.id}_down`, String(g.downvotes));
      saveJSON(LS_KEYS.VOTES, votes);
      syncVotes();
    });

    // Comments
    const list = $('.comment-list', node);
    const form = $('.comment-form', node);
    const input = $('.comment-input', node);
    const suggest = $('.mention-suggest', node);
    const myComments = comments[g.id] ?? [];
    myComments.forEach(c => list.appendChild(renderComment(c)));

    form.addEventListener('submit', e => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      const parsed = linkifyMentions(text);
      const entry = { text: parsed, ts: Date.now() };
      const arr = comments[g.id] ?? [];
      arr.push(entry);
      comments[g.id] = arr;
      saveJSON(LS_KEYS.COMMENTS, comments);
      list.prepend(renderComment(entry));
      input.value = '';
    });

    // @ mention autocomplete
    input.addEventListener('input', () => {
      const caretWord = getCurrentWord(input);
      if (!caretWord || !caretWord.startsWith('@')) {
        suggest.classList.remove('open');
        suggest.innerHTML = '';
        return;
      }
      const q = caretWord.slice(1).toLowerCase();
      const results = games.filter(x => x.title.toLowerCase().includes(q)).slice(0, 6);
      if (!results.length) { suggest.classList.remove('open'); suggest.innerHTML = ''; return; }
      suggest.innerHTML = results.map((r, i) => `<div class="mention-item" role="option" data-id="${r.id}" aria-selected="${i===0?'true':'false'}">@${escapeHtml(r.title)}</div>`).join('');
      suggest.classList.add('open');
    });

    suggest.addEventListener('click', (e) => {
      const item = e.target.closest('.mention-item');
      if (!item) return;
      const gameId = item.dataset.id;
      insertMention(input, gameId);
      suggest.classList.remove('open');
      suggest.innerHTML = '';
      input.focus();
    });

    input.addEventListener('keydown', (e) => {
      if (!suggest.classList.contains('open')) return;
      const items = $$('.mention-item', suggest);
      const idx = items.findIndex(it => it.getAttribute('aria-selected') === 'true');
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const next = e.key === 'ArrowDown' ? (idx + 1) % items.length : (idx - 1 + items.length) % items.length;
        items.forEach((it, i) => it.setAttribute('aria-selected', String(i === next)));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const pick = items[Math.max(0, idx)];
        pick?.click();
      } else if (e.key === 'Escape') {
        suggest.classList.remove('open');
        suggest.innerHTML = '';
      }
    });

    return node;
  }

  function renderComment({ text, ts }) {
    const li = document.createElement('li');
    li.className = 'comment';
    const date = new Date(ts);
    li.innerHTML = `<div class="comment-body">${text}</div><time datetime="${date.toISOString()}">${date.toLocaleString()}</time>`;
    // enable filter on clicks of @tags
    li.querySelectorAll('a[data-game-id]').forEach(a => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const id = a.getAttribute('data-game-id');
        const g = gamesById.get(id);
        if (!g) return;
        $('#search').value = g.title;
        filterAndRender();
        location.hash = '#browse';
      });
    });
    return li;
  }

  // Mentions: transform "@Title" to links referencing game IDs
  function linkifyMentions(text) {
    const rx = /@([\w'!:.&\-\s]{2,30})/g;
    return text.replace(rx, (_, raw) => {
      const norm = raw.trim().toLowerCase();
      const match = games.find(g => g.title.toLowerCase() === norm);
      if (!match) return '@' + raw;
      return `<a href="#browse" data-game-id="${match.id}" title="Show ${escapeHtml(match.title)}">@${escapeHtml(match.title)}</a>`;
    }).replace(/\n/g, '<br>');
  }

  function insertMention(textarea, gameId) {
    const g = gamesById.get(gameId);
    if (!g) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const value = textarea.value;
    const { wordStart, wordEnd } = getWordBounds(value, start);
    const before = value.slice(0, wordStart);
    const after = value.slice(wordEnd);
    const insert = '@' + g.title + ' ';
    textarea.value = before + insert + after;
    const pos = (before + insert).length;
    textarea.setSelectionRange(pos, pos);
  }

  function getCurrentWord(textarea) {
    const pos = textarea.selectionStart;
    const value = textarea.value;
    const { wordStart, wordEnd } = getWordBounds(value, pos);
    return value.slice(wordStart, wordEnd);
  }

  function getWordBounds(value, pos) {
    const isWordChar = (ch) => /[\w@'!:.&\-\s]/.test(ch);
    let i = pos - 1, j = pos;
    while (i >= 0 && isWordChar(value[i])) i--;
    while (j < value.length && isWordChar(value[j])) j++;
    return { wordStart: i + 1, wordEnd: j };
  }

  function escapeHtml(str) {
    return str.replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
  }

  function renderFeatured() {
    featuredList.innerHTML = '';
    const picks = [...games].sort((a,b) => (b.upvotes - b.downvotes) - (a.upvotes - a.downvotes)).slice(0, 4);
    picks.forEach(g => featuredList.appendChild(createCard(g)));
  }

  function renderBrowse(list) {
    gameList.innerHTML = '';
    list.forEach(g => gameList.appendChild(createCard(g)));
  }

  function filterAndRender(opts = {}) {
    const q = ($('#search').value || '').toLowerCase();
    const tag = opts.tag;
    const base = [...games];
    const filtered = base.filter(g => {
      const matchQ = !q || g.title.toLowerCase().includes(q) || g.tags.some(t => t.toLowerCase().includes(q));
      const matchTag = !tag || g.tags.includes(tag);
      return matchQ && matchTag;
    });
    const sort = $('#sort').value;
    filtered.sort((a,b) => {
      if (sort === 'score') return (computeScore(b) - computeScore(a));
      if (sort === 'upvotes') return (b.upvotes - a.upvotes);
      if (sort === 'year') return (b.year - a.year);
      if (sort === 'title') return a.title.localeCompare(b.title);
      return 0;
    });
    renderBrowse(filtered);
  }

  // Search & sort
  $('#search').addEventListener('input', () => filterAndRender());
  $('#sort').addEventListener('change', () => filterAndRender());
  $('#clear-filters').addEventListener('click', () => { $('#search').value = ''; filterAndRender(); });

  // Initial render
  renderFeatured();
  filterAndRender();

})();