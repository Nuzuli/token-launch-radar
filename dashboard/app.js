// Token Launch Radar's dashboard. It reads window.RADAR (written beside dashboard/ by main.ts) and
// renders the ranked board, the peer yardsticks, the method, and a detail view per protocol with
// its valuation breakdown and farm plan. No network: every byte it shows is in data.js.
//
// The page carries the model with it: impliedOf below recomputes any row from the snapshot's raw
// figures and the model's stated constants, and the farm plan generator is the same derivation
// main.ts writes into board.json, so what the page shows and what the board carries are one
// arithmetic, checked against each other in the detail view.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var M = DATA.model;
  var state = { q: '', category: 'all', chain: 'all', tier: 'all', sort: 'implied', dir: -1, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) { return (Math.round(n * 1000) / 1000) + 'x'; }
  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  // The model, recomputed in the page: peer multiple for the category, moved by momentum,
  // endurance and breadth, exactly as lib/model.ts computes it for board.json.
  function impliedOf(row) {
    var growth = row.change_7d === null || row.change_7d === undefined ? 1
      : 1 + (clamp(row.change_7d, M.growth_floor, M.growth_cap) / 100) * M.growth_weight;
    var endurance = row.age_days === null || row.age_days === undefined ? 1
      : M.endurance_floor + (Math.min(row.age_days, M.endurance_days) / M.endurance_days) * M.endurance_range;
    var breadth = 1 + M.breadth_per_chain * Math.min(Math.max((row.chains || []).length - 1, 0), M.breadth_cap);
    return Math.max(1, Math.round(row.tvl_usd * row.multiple * growth * endurance * breadth));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // The farm plan: the same derivation main.ts writes to board.json. Category, chains, TVL, age
  // and the seven-day change decide the action, the capital, the hold and every cost and time.
  // No name is special-cased.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function secondChainOf(p) { return p.chains && p.chains.length > 1 ? p.chains[1] : null; }
  function gasFor(chain) {
    var c = String(chain).toLowerCase();
    if (c === 'ethereum') return '$12-25 of gas on Ethereum';
    if (c === 'bitcoin') return '$2-6 of network fees on Bitcoin';
    if (c === 'solana') return 'under $0.50 of fees on Solana';
    if (['arbitrum', 'optimism', 'base', 'polygon', 'zksync era', 'linea', 'scroll', 'mantle', 'mode', 'blast'].indexOf(c) >= 0) return '$0.50-3 of gas on ' + chain;
    if (c === 'binance' || c === 'bsc') return '$1-3 of gas on ' + chain;
    return '$2-6 of gas on ' + chain;
  }
  function capitalFor(p) {
    if (p.tvl_usd >= 1e9) return 500;
    if (p.tvl_usd >= 250e6) return 250;
    if (p.tvl_usd >= 100e6) return 150;
    if (p.tvl_usd >= 25e6) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 45;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function pick(slug, options) {
    var h = 0;
    for (var i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
    return options[h % options.length];
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 && c.indexOf('uncollateral') < 0) return 'Supply $' + capital + ' of USDC or ETH as collateral in ' + name + ' on ' + chain + ', then borrow no more than 25% of it back and repay within the week, so the wallet shows a full lend-borrow-repay cycle.';
    if (c.indexOf('cdp') >= 0) return 'Open a vault in ' + name + ' on ' + chain + ' with $' + capital + ' of collateral and mint a small amount of its stablecoin against it, keeping the collateral ratio comfortably above the minimum.';
    if (c.indexOf('dex') >= 0) return 'Swap $' + capital + ' between two liquid assets in ' + name + ' on ' + chain + ', then park the proceeds in its deepest stable pool so the wallet holds a liquidity position, not just trades.';
    if (c.indexOf('curator') >= 0 || c.indexOf('risk') >= 0) return 'Deposit $' + capital + ' of USDC into a ' + name + ' curated vault on ' + chain + ' and keep the vault shares; the curator routes the funds into lending markets, and the shares are the position to hold.';
    if (c.indexOf('allocator') >= 0 || c.indexOf('collateral management') >= 0) return "Deposit $" + capital + " into a " + name + " vault on " + chain + " and keep the shares; check the vault's allocation page once so you know which markets the position rides on.";
    if (c.indexOf('rwa') >= 0) return "Deposit $" + capital + " into " + name + "'s tokenized real-world asset product on " + chain + " and hold the yield-bearing shares; read its lockup and minimum terms first, because RWA positions often cannot exit early.";
    if (c.indexOf('basis') >= 0) return "Deposit $" + capital + " of USDC into " + name + "'s delta-neutral basis vault on " + chain + " and keep the shares; the position earns the funding spread without a directional bet.";
    if (c.indexOf('yield') >= 0 && c.indexOf('aggregator') >= 0) return 'Deposit $' + capital + ' into the flagship ' + name + ' vault on ' + chain + ' and keep the shares; the aggregator moves the funds between farms, and the shares are what a snapshot counts.';
    if (c.indexOf('yield') >= 0 || c.indexOf('farm') >= 0) return "Deposit $" + capital + " into " + name + "'s main yield vault on " + chain + ' and keep the position open; compounding vault shares are the balance a rewards snapshot reads.';
    if (c.indexOf('restak') >= 0) return 'Restake $' + capital + ' of ETH or a liquid staking token through ' + name + ' on ' + chain + ' and keep the restaked position; note the withdrawal queue before you need the funds back.';
    if (c.indexOf('staking pool') >= 0) return "Stake $" + capital + " of the chain's native asset in " + name + ' on ' + chain + ' and keep the staking receipt in the wallet.';
    if (c.indexOf('derivative') >= 0 || c.indexOf('perpetual') >= 0 || c.indexOf('options') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedged trade, then close and reopen a similar trade each week so the account shows real, repeated use.';
    if (c.indexOf('chain') >= 0) return 'Bridge $' + capital + ' to ' + chain + ' and hold a working balance there, then use two of the network\'s native apps so the wallet reads as a resident, not a visitor.';
    if (c.indexOf('payment') >= 0) return 'Open a payment channel or balance of about $' + capital + ' through ' + name + ' and route two or three real small payments through it across separate weeks.';
    if (c.indexOf('insurance') >= 0) return 'Buy about $' + capital + ' of cover from ' + name + ' on ' + chain + ' against a position you actually hold, and keep the policy to its term.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' on ' + name + ' and take one small position in a liquid market, then settle it at resolution rather than selling out early.';
    if (c.indexOf('index') >= 0) return 'Buy $' + capital + ' of a ' + name + ' index product on ' + chain + ' and hold it; index shares are a balance a snapshot can read.';
    if (c.indexOf('privacy') >= 0) return "Deposit $" + capital + " into " + name + "'s shielded pool on " + chain + ' and, a week later, withdraw part of it to a second wallet you control, so both sides of the pool know the address.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC from ' + chain + ' to a second chain through ' + name + ', use the bridged funds in one app there, and bridge a smaller amount back the following week.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + ' and hold it in the wallet rather than swapping straight back out.';
    if (c.indexOf('card') >= 0) return 'Order the ' + name + ' card if it is offered in your country, load about $' + capital + ', and make two or three ordinary purchases across separate weeks.';
    if (c.indexOf('otc') >= 0 || c.indexOf('marketplace') >= 0) return 'Place one small completed trade of about $' + capital + ' on ' + name + " and keep the settlement record in the wallet's history.";
    if (c.indexOf('bitcoin') >= 0 || c.indexOf('btc') >= 0) return 'Deposit about $' + capital + ' of BTC into ' + name + ' on ' + chain + ' and keep the position; BTC-denominated products count balances, not trade counts.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open, then interact with one more of its products (a second vault, a borrow or a vote) so the wallet shows depth, not a single touch.';
  }
  function secondActionFor(p, capital) {
    var c = (p.category || '').toLowerCase();
    var second = secondChainOf(p);
    var half = Math.max(25, Math.round(capital / 2));
    if (c.indexOf('lend') >= 0 && c.indexOf('uncollateral') < 0) return 'In the second week, borrow a small amount against the same collateral and repay it before the week ends; two clean borrow-repay cycles read as a real user, not a drive-by deposit.';
    if (c.indexOf('dex') >= 0) return 'Add a second, smaller liquidity position (about $' + half + ') in a different ' + p.name + ' pool, so the wallet is active in more than one market.';
    if (c.indexOf('curator') >= 0 || c.indexOf('risk') >= 0 || c.indexOf('allocator') >= 0) return 'Split a second deposit of about $' + half + ' into a different ' + p.name + ' vault with a different risk profile, and note both vault addresses in the farm log.';
    if (second !== null) return 'Repeat the core position on ' + second + ", " + p.name + "'s second chain, with about $" + half + ': multi-chain activity is the pattern points programs most often reward.';
    return 'Deepen the same position once, adding about $' + half + ' in the second week, rather than opening a second wallet: one wallet with growing depth beats two thin ones.';
  }
  function momentumNote(p) {
    if (p.change_7d === null || p.change_7d === undefined) return 'DefiLlama reports no seven-day change for ' + p.name + ', so size the position steadily and re-check its TVL before adding more.';
    if (p.change_7d >= 5) return p.name + "'s TVL grew " + p.change_7d.toFixed(1) + '% in the last seven days, so momentum is building: start this week rather than waiting for a dip that may not come.';
    if (p.change_7d <= -10) return p.name + "'s TVL fell " + Math.abs(p.change_7d).toFixed(1) + '% in the last seven days: start with half the planned size and add the rest only if the TVL steadies next week.';
    return p.name + "'s TVL moved " + (p.change_7d >= 0 ? '+' : '') + p.change_7d.toFixed(1) + '% in the last seven days, a steady tape: the standard position size applies.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var weeks = Math.max(4, Math.round(hold / 7));
    var half = Math.max(25, Math.round(capital / 2));
    var opener = pick(p.slug, [
      'Set up a fresh wallet that holds only the funds you plan to farm with, and write its seed phrase on paper, offline.',
      'Start from a clean wallet funded only with what this farm needs, and keep its seed phrase offline on paper.',
      'Create a dedicated wallet for this farm, fund it from your main wallet, and store the seed phrase offline.'
    ]);
    return [
      { text: opener, cost: gasFor(chain), time: '10 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital, plus ' + gasFor(chain), time: '20 minutes to set up' },
      { text: secondActionFor(p, capital), cost: 'about $' + half + ' more capital, plus ' + gasFor(chain), time: '15 minutes in week two' },
      { text: 'Keep a weekly rhythm for ' + weeks + ' weeks: one qualifying action a week (a deposit, a swap, a borrow, a vote or a claim check) so the wallet is active in several snapshots, not one. ' + momentumNote(p), cost: 'about $2 of gas a week on a layer 2, $12-25 a week on Ethereum mainnet', time: '10 minutes a week for ' + weeks + ' weeks' },
      { text: "Once a week, open " + p.name + "'s own points, rewards or governance page from inside its app and record your balance and rank in the farm log; follow announcements only from links the app itself publishes, never from a search result or a direct message.", cost: 'nothing to check, and never pay anyone to claim or boost a balance', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days before unwinding. If ' + p.name + " announces a token or a points conversion, claim only from the protocol's own page, then withdraw in two steps a week apart so the exit does not erase the activity record.", cost: 'the $' + capital + ' stays in the position until the hold ends', time: hold + ' days minimum hold' }
    ].map(stepText);
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tier')) state.tier = params.get('tier');
    if (params.get('sort')) state.sort = params.get('sort');
    if (params.get('p')) state.selected = params.get('p');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tier !== 'all') params.set('tier', state.tier);
    if (state.sort !== 'implied') params.set('sort', state.sort);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Uncategorized') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.tier !== 'all' && r.tier !== state.tier) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category || '', (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? -Infinity : a.age_days; bv = b.age_days === null ? -Infinity : b.age_days; }
      else if (key === 'multiple') { av = a.multiple; bv = b.multiple; }
      else if (key === 'score') { av = a.radar_score; bv = b.radar_score; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function categoryStat(name) {
    for (var i = 0; i < DATA.categories.length; i++) if (DATA.categories[i].category === name) return DATA.categories[i];
    return null;
  }
  function rowBySlug(slug) {
    for (var i = 0; i < DATA.rows.length; i++) if (DATA.rows[i].slug === slug) return DATA.rows[i];
    return null;
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' },
        el('span', { class: 'mark' }),
        el('div', null,
          el('div', { class: 'brand-name', text: 'TOKEN LAUNCH RADAR' }),
          el('div', { class: 'brand-tag', text: 'Pre-token protocols, priced by their trading peers and ranked by implied value' })
        )
      ),
      el('div', { class: 'top-meta' },
        el('span', null, 'snapshot ', el('b', { text: DATA.as_of })),
        el('span', null, 'model ', el('b', { text: DATA.model_version })),
        el('span', null, 'source ', el('b', { text: 'DefiLlama protocol index' }))
      )
    );
  }

  function lede() {
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', null, DATA.watchlist_size + ' watchlist protocols covered, ', el('span', { class: 'hl', text: DATA.board_size + ' pre-token protocols ranked' })),
        el('p', { text: 'The watchlist is the floor: every protocol with at least ' + fmtUsd(DATA.floor_usd) + ' of TVL and no token on record. Below it, the radar adds ' + DATA.early_size + ' early protocols that pass the same hygiene rule. Each implied value is priced from the protocols that already trade in the same category. An implied value is a model, not a promise, and this board never predicts whether or when a token is issued.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Universe scanned' }), el('b', { text: String(DATA.universe_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Board rows' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Total implied' }), el('b', { text: fmtUsd(DATA.total_implied_usd) })),
        el('div', { class: 'fact' }, el('span', { text: 'Already trading' }), el('b', { text: String(DATA.live_size) }))
      )
    );
  }

  function methodStrip() {
    return el('section', { class: 'panel' },
      el('h2', { text: 'How the ranking works' }),
      el('div', { class: 'formula', text: 'implied value = TVL x category peer multiple x momentum x endurance x breadth' }),
      el('p', { class: 'sub', text: 'The multiple is what the market already pays per dollar of TVL in the protocol\'s own category: the median market-cap-to-TVL ratio of its trading peers, winsorized and shrunk toward the global median of ' + fmtMult(DATA.global_median) + ' by peer count. Momentum reads the seven-day TVL change, endurance the time the protocol has run with no token, breadth the chains it already runs on. The full method and every category multiple are printed below the board.' })
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Uncategorized'; }))).sort();
    var chainCounts = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { chainCounts[c] = (chainCounts[c] || 0) + 1; }); });
    var chains = Object.keys(chainCounts).sort(function (a, b) { return chainCounts[b] - chainCounts[a]; }).slice(0, 40);
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    function selectField(id, label, options, current, onChange) {
      var sel = el('select', { id: id, 'aria-label': label },
        options.map(function (o) { return el('option', { value: o.value, text: o.text, selected: o.value === current ? 'selected' : null }); }));
      sel.addEventListener('change', function () { onChange(sel.value); writeHash(); render(); });
      return el('div', { class: 'field' }, el('label', { for: id, text: label }), sel);
    }
    var shown = rows().length;
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      selectField('category', 'Category', [{ value: 'all', text: 'All categories' }].concat(categories.map(function (c) { return { value: c, text: c }; })), state.category, function (v) { state.category = v; }),
      selectField('chain', 'Chain', [{ value: 'all', text: 'All chains' }].concat(chains.map(function (c) { return { value: c, text: c + ' (' + chainCounts[c] + ')' }; })), state.chain, function (v) { state.chain = v; }),
      selectField('tier', 'Tier', [{ value: 'all', text: 'Watchlist + early' }, { value: 'watchlist', text: 'Watchlist only' }, { value: 'early', text: 'Early only' }], state.tier, function (v) { state.tier = v; }),
      selectField('sort', 'Sort by', [
        { value: 'implied', text: 'Implied value' }, { value: 'score', text: 'Radar score' }, { value: 'tvl', text: 'TVL' },
        { value: 'growth', text: '7d growth' }, { value: 'age', text: 'Age with no token' }, { value: 'multiple', text: 'Peer multiple' }, { value: 'name', text: 'Name' }
      ], state.sort, function (v) { state.sort = v; state.dir = v === 'name' ? 1 : -1; }),
      el('span', { class: 'count', text: shown + ' of ' + DATA.board_size + ' rows' })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = key === 'name' ? 1 : -1; } writeHash(); render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { class: 'sub', text: 'Clear the search or pick another category, chain or tier to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.tier = 'all'; writeHash(); render(); } })
      ));
    }
    var max = 0;
    DATA.rows.forEach(function (r) { if (r.implied_value_usd > max) max = r.implied_value_usd; });
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Uncategorized') + ' · ' + (r.chains && r.chains.length ? r.chains.slice(0, 3).join(', ') : 'chain unreported') })
        )),
        el('td', null, el('span', { class: 'chip ' + (r.tier === 'watchlist' ? 'watch' : 'early'), text: r.tier === 'watchlist' ? 'WATCHLIST' : 'EARLY' })),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: fmtMult(r.multiple) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', null, el('span', { class: 'score', text: String(r.radar_score) }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', { class: 'board' },
          el('caption', { text: 'Pre-token protocols, strongest implied value first. Select a row for its valuation breakdown and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            el('th', { scope: 'col', text: 'Tier' }),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('multiple', 'Multiple'),
            sortHeader('implied', 'Implied value'),
            sortHeader('score', 'Score')
          )),
          tbody
        )
      )
    );
  }

  function methodPanel() {
    var shownCats = DATA.categories.slice(0, 16);
    var catBody = el('tbody');
    shownCats.forEach(function (c) {
      catBody.appendChild(el('tr', null,
        el('td', { text: c.category }),
        el('td', { class: 'num', text: String(c.peers) }),
        el('td', { class: 'num', text: fmtMult(c.median) }),
        el('td', { class: 'num', text: fmtMult(c.multiple) })
      ));
    });
    return el('section', { class: 'panel' },
      el('h2', { text: 'The method, in full' }),
      el('p', { class: 'sub', text: 'Every figure below is computed from the snapshot itself at build time. No protocol name is special-cased, no value is typed in by hand, and the same program would rank a future snapshot the same way.' }),
      el('div', { class: 'method-grid' },
        el('div', null, el('b', { text: '1 · Peer multiple' }), el('p', { text: 'For each category, take every protocol whose token already trades and divide its market cap by its TVL. Winsorize each ratio to [0.02x, 4x] so one micro-cap cannot bend a category, take the median, then shrink it toward the global median (' + fmtMult(DATA.global_median) + ') with weight 4: a category with few peers borrows the market\'s average, one with many speaks for itself.' })),
        el('div', null, el('b', { text: '2 · Momentum x' + '0.6 weight' }), el('p', { text: 'The seven-day TVL change, clamped to [-40%, +80%], moves the value by up to +48% or -24%. A protocol gathering TVL into a launch is worth more than the same TVL standing still; one bleeding TVL is priced down, never out.' })),
        el('div', null, el('b', { text: '3 · Endurance x0.85 to x1.15' }), el('p', { text: 'The days since DefiLlama first tracked the protocol are the record of how long it has run with no token. Five years of sustained TVL earns the full premium; a protocol listed last month starts at a discount. No listing date, no adjustment.' })),
        el('div', null, el('b', { text: '4 · Breadth x1.015 a chain' }), el('p', { text: 'Each chain past the first adds 1.5%, capped at eight: a protocol already running on six chains launches to a wider first market than a single-chain one with the same TVL.' }))
      ),
      el('h3', { text: 'Category multiples in use' }),
      el('table', { class: 'mini' },
        el('thead', null, el('tr', null, el('th', { text: 'Category' }), el('th', { text: 'Trading peers' }), el('th', { text: 'Median mcap / TVL' }), el('th', { text: 'Multiple used' }))),
        catBody
      ),
      el('p', { class: 'sub', text: 'The ' + Math.min(16, DATA.categories.length) + ' best-evidenced of ' + DATA.categories.length + ' categories are shown; the rest are in the data and price their rows the same way. A category with no trading peer at all is priced at the global median.' }),
      el('h3', { text: 'What is not on the board' }),
      el('p', { class: 'sub', text: DATA.live_size + ' protocols already trade: they are the yardsticks above, never ranked, and the largest are tabled below. ' + DATA.set_aside_size + ' more records are set aside by the watchlist\'s own hygiene rule: exchanges, wrapped, staked and bridged products of tokens that already trade, and versioned pools of another protocol. A wrapped product of a trading token is not a launch still to come.' })
    );
  }

  function livePanel() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Uncategorized') + ' · ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'chain unreported') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', text: r.ratio === null ? 'n/a' : fmtMult(r.ratio) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) })
      ));
    });
    return el('section', { class: 'panel' },
      el('h2', { text: 'Already trading: the yardsticks' }),
      el('p', { class: 'sub', text: 'These protocols already have a token, so their value is a market fact, not a model. They are never ranked here; their market-cap-to-TVL ratios are what price the board.' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'board' },
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Mcap / TVL' }), el('th', { scope: 'col', text: '7d' }))),
          tbody
        )
      )
    );
  }

  function footer() {
    return el('footer', { class: 'foot', text: 'Implied value is this model\'s claim about what a launch would be worth if the protocol\'s record stayed as it is. It is not a price, a prediction that a token will be issued, or advice. Data: the sealed DefiLlama snapshot of ' + DATA.as_of + ', read once and never updated. Model ' + DATA.model_version + '.' });
  }

  function openDetail(slug) {
    state.selected = slug;
    writeHash();
    render();
    window.scrollTo(0, 0);
  }
  function closeDetail() {
    state.selected = null;
    writeHash();
    render();
  }

  function vrow(label, widthPct, valueText, total) {
    return el('div', { class: 'vrow' + (total ? ' total' : '') },
      el('span', { class: 'vlab', text: label }),
      el('div', { class: 'vbar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + clamp(widthPct, 3, 100) + '%' })),
      el('b', { class: 'num', text: valueText })
    );
  }
  function multWidth(m) { return ((m - 0.7) / 0.8) * 100; }

  function detailView(row) {
    var stat = categoryStat(row.category || 'Uncategorized');
    var recomputed = impliedOf(row);
    var inCategory = DATA.rows.filter(function (r) { return (r.category || 'Uncategorized') === (row.category || 'Uncategorized'); });
    var catRank = inCategory.filter(function (r) { return r.implied_value_usd > row.implied_value_usd; }).length + 1;
    var ageText = row.age_days === null ? 'an unreported start date, so it takes no endurance adjustment'
      : row.age_days >= 365 ? (row.age_days / 365).toFixed(1) + ' years (' + row.age_days + ' days) with no token'
      : row.age_days + ' days with no token';
    var why = row.name + ' ranks #' + row.rank + ' of ' + DATA.board_size + ' on this board, and #' + catRank + ' of ' + inCategory.length + ' in ' + (row.category || 'its category') + '. ' +
      (row.tier === 'watchlist'
        ? 'It sits on the watchlist: ' + fmtUsd(row.tvl_usd) + ' of TVL, above the ' + fmtUsd(DATA.floor_usd) + ' floor, with no token on record. '
        : 'It is an early find below the ' + fmtUsd(DATA.floor_usd) + ' watchlist floor: ' + fmtUsd(row.tvl_usd) + ' of TVL and no token on record. ') +
      (stat
        ? 'Its category\'s trading peers price at a median ' + fmtMult(stat.median) + ' of TVL across ' + stat.peers + ' protocol' + (stat.peers === 1 ? '' : 's') + '; shrunk toward the global median, the model prices this row at ' + fmtMult(row.multiple) + '. '
        : 'No protocol in its category trades yet in this snapshot, so the model prices this row at the global median multiple of ' + fmtMult(row.multiple) + '. ') +
      'Its TVL ' + (row.change_7d === null ? 'has no reported seven-day change' : (row.change_7d >= 0 ? 'grew ' : 'fell ') + Math.abs(row.change_7d).toFixed(1) + '% in seven days') +
      ' (momentum x' + row.growth_multiplier.toFixed(3) + '), and it has run ' + ageText + ' (endurance x' + row.endurance_multiplier.toFixed(3) + '), across ' + (row.chains || []).length + ' chain' + ((row.chains || []).length === 1 ? '' : 's') + ' (breadth x' + row.breadth_multiplier.toFixed(3) + '). ' +
      'TVL x multiple x momentum x endurance x breadth = ' + fmtUsd(row.implied_value_usd) + '.';

    var steps = farmSteps(row);
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(el('button', { class: 'backlink', type: 'button', text: '< Back to the board', onclick: function () { closeDetail(); } }));
    shell.appendChild(el('div', { class: 'detail-head' },
      el('span', { class: 'sub', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + ' · radar score ' + row.radar_score }),
      el('h2', { text: row.name }),
      el('p', { class: 'sub', text: (row.category || 'Uncategorized') + ' · no token on record · first tracked ' + (row.listed_at || 'unreported') }),
      el('div', { class: 'chips' },
        el('span', { class: 'chip ' + (row.tier === 'watchlist' ? 'watch' : 'early'), text: row.tier === 'watchlist' ? 'WATCHLIST' : 'EARLY' }),
        (row.chains || []).map(function (c) { return el('span', { class: 'tag', text: c }); })
      )
    ));
    shell.appendChild(el('div', { class: 'stat-grid' },
      el('div', { class: 'stat' }, el('span', { text: 'TVL' }), el('b', { text: fmtUsd(row.tvl_usd) })),
      el('div', { class: 'stat' }, el('span', { text: 'Implied value' }), el('b', { text: fmtUsd(row.implied_value_usd) })),
      el('div', { class: 'stat' }, el('span', { text: '7d TVL change' }), el('b', { text: fmtPct(row.change_7d) })),
      el('div', { class: 'stat' }, el('span', { text: 'Age with no token' }), el('b', { text: fmtAge(row.age_days) })),
      el('div', { class: 'stat' }, el('span', { text: 'Peer multiple' }), el('b', { text: fmtMult(row.multiple) })),
      el('div', { class: 'stat' }, el('span', { text: 'Radar score' }), el('b', { text: String(row.radar_score) }))
    ));
    shell.appendChild(el('section', { class: 'panel' },
      el('h2', { text: 'Why it ranks here' }),
      el('p', { class: 'why', text: why }),
      el('div', { class: 'valuation' },
        vrow('TVL', Math.max(4, (Math.log10(Math.max(row.tvl_usd, 1)) - 6) / 4 * 100), fmtUsd(row.tvl_usd), false),
        vrow('x peer multiple (' + (row.category || 'global') + ')', multWidth(row.multiple), fmtMult(row.multiple), false),
        vrow('x momentum (7d ' + fmtPct(row.change_7d) + ')', multWidth(row.growth_multiplier), 'x' + row.growth_multiplier.toFixed(3), false),
        vrow('x endurance (' + fmtAge(row.age_days) + ')', multWidth(row.endurance_multiplier), 'x' + row.endurance_multiplier.toFixed(3), false),
        vrow('x breadth (' + (row.chains || []).length + ' chains)', multWidth(row.breadth_multiplier), 'x' + row.breadth_multiplier.toFixed(3), false),
        vrow('Implied value', Math.max(4, (Math.log10(Math.max(row.implied_value_usd, 1)) - 6) / 4 * 100), fmtUsd(row.implied_value_usd), true)
      ),
      el('p', { class: 'sub', text: 'This page recomputes the row from the raw figures as ' + fmtUsd(recomputed) + (recomputed === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' An estimate, not a price.' })
    ));
    if (stat && stat.peers_named.length > 0) {
      var peerBody = el('tbody');
      stat.peers_named.forEach(function (peer) {
        peerBody.appendChild(el('tr', null,
          el('td', { text: peer.name }),
          el('td', { class: 'num', text: fmtUsd(peer.tvl_usd) }),
          el('td', { class: 'num', text: fmtUsd(peer.mcap_usd) }),
          el('td', { class: 'num', text: fmtMult(peer.ratio) })
        ));
      });
      shell.appendChild(el('section', { class: 'panel' },
        el('h2', { text: 'The yardsticks: ' + (row.category || 'category') + ' protocols that already trade' }),
        el('p', { class: 'sub', text: 'The largest trading peers in this category in the snapshot. Their median ratio, shrunk by peer count, is the multiple above.' }),
        el('table', { class: 'mini' },
          el('thead', null, el('tr', null, el('th', { text: 'Protocol' }), el('th', { text: 'TVL' }), el('th', { text: 'Market cap' }), el('th', { text: 'Mcap / TVL' }))),
          peerBody
        )
      ));
    }
    shell.appendChild(el('section', { class: 'panel' },
      el('h2', { text: 'Farm plan' }),
      el('p', { class: 'sub', text: 'Derived from ' + row.name + '\'s own record: its category, its chains, its TVL tier and its seven-day tape. Costs and times are per step.' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('span', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    shell.appendChild(footer());
    return shell;
  }

  function render() {
    var activeId = document.activeElement && document.activeElement.id;
    var selStart = activeId === 'q' ? document.activeElement.selectionStart : null;
    app.textContent = '';
    var selected = state.selected ? rowBySlug(state.selected) : null;
    if (selected) {
      app.appendChild(detailView(selected));
    } else {
      var shell = el('div', { class: 'shell' });
      shell.appendChild(header());
      shell.appendChild(lede());
      shell.appendChild(methodStrip());
      shell.appendChild(controls());
      shell.appendChild(boardTable());
      shell.appendChild(methodPanel());
      shell.appendChild(livePanel());
      shell.appendChild(footer());
      app.appendChild(shell);
    }
    app.setAttribute('aria-busy', 'false');
    if (activeId === 'q') {
      var q = document.getElementById('q');
      if (q) { q.focus(); if (selStart !== null) q.setSelectionRange(selStart, selStart); }
    }
  }

  readHash();
  render();
})();
