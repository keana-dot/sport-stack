// ── STATE ─────────────────────────────────────────────────────────────────────

let selectedLeagues = new Set();
let selectedTeams = {};   // { nfl: Set, nba: Set, ... }
let activeTeamLeague = null;

// ── INIT ──────────────────────────────────────────────────────────────────────

function init() {
  renderLeagueCards();
  showScreen('screen-home');
}

// ── NAVIGATION ────────────────────────────────────────────────────────────────

function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  window.scrollTo(0, 0);
}

function goToTeams() {
  if (selectedLeagues.size === 0) {
    showToast('Pick at least one sport first!');
    return;
  }
  renderTeamPicker();
  showScreen('screen-teams');
}

function goToResults() {
  renderResults();
  showScreen('screen-results');
}

function goToLeagues() {
  showScreen('screen-sports');
}

// ── LEAGUE SELECTION ──────────────────────────────────────────────────────────

function renderLeagueCards() {
  const container = document.getElementById('league-cards');
  container.innerHTML = '';
  Object.values(LEAGUES).forEach(league => {
    const card = document.createElement('div');
    card.className = 'league-card';
    card.dataset.id = league.id;
    card.style.setProperty('--league-color', league.color);
    card.innerHTML = `
      <div class="league-icon">${league.icon}</div>
      <div class="league-name">${league.name}</div>
      <div class="league-check">✓</div>`;
    card.addEventListener('click', () => toggleLeague(league.id, card));
    container.appendChild(card);
  });
}

function toggleLeague(id, card) {
  if (selectedLeagues.has(id)) {
    selectedLeagues.delete(id);
    if (selectedTeams[id]) delete selectedTeams[id];
    card.classList.remove('selected');
  } else {
    selectedLeagues.add(id);
    selectedTeams[id] = new Set();
    card.classList.add('selected');
  }
  updateLeagueCount();
}

function updateLeagueCount() {
  const btn = document.getElementById('btn-to-teams');
  const n = selectedLeagues.size;
  btn.textContent = n > 0 ? `Pick My Teams (${n} sport${n > 1 ? 's' : ''}) →` : 'Pick My Teams →';
}

// ── TEAM SELECTION ────────────────────────────────────────────────────────────

function renderTeamPicker() {
  const tabs = document.getElementById('team-tabs');
  const panel = document.getElementById('team-panel');
  tabs.innerHTML = '';

  const leagues = [...selectedLeagues];
  if (!activeTeamLeague || !leagues.includes(activeTeamLeague)) {
    activeTeamLeague = leagues[0];
  }

  leagues.forEach(id => {
    const league = LEAGUES[id];
    const tab = document.createElement('button');
    tab.className = 'team-tab' + (id === activeTeamLeague ? ' active' : '');
    tab.textContent = `${league.icon} ${league.name.split(' ')[0]}`;
    tab.onclick = () => {
      activeTeamLeague = id;
      document.querySelectorAll('.team-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      renderTeamPanel(id);
    };
    tabs.appendChild(tab);
  });

  renderTeamPanel(activeTeamLeague);
}

function renderTeamPanel(leagueId) {
  const panel = document.getElementById('team-panel');
  const teams = TEAMS[leagueId];
  const selected = selectedTeams[leagueId] || new Set();
  const league = LEAGUES[leagueId];

  let html = `<p class="panel-hint">Select your team(s) — or skip to see coverage for all ${league.name} fans</p>`;
  html += `<div class="team-grid">`;
  teams.forEach(team => {
    const isSelected = selected.has(team.abbr);
    html += `<button class="team-chip ${isSelected ? 'selected' : ''}"
      onclick="toggleTeam('${leagueId}', '${team.abbr}', this)"
      style="--league-color: ${league.color}">
      <span class="team-abbr">${team.abbr}</span>
      <span class="team-full">${team.name}</span>
    </button>`;
  });
  html += `</div>`;
  panel.innerHTML = html;
}

function toggleTeam(leagueId, abbr, el) {
  if (!selectedTeams[leagueId]) selectedTeams[leagueId] = new Set();
  if (selectedTeams[leagueId].has(abbr)) {
    selectedTeams[leagueId].delete(abbr);
    el.classList.remove('selected');
  } else {
    selectedTeams[leagueId].add(abbr);
    el.classList.add('selected');
  }
}

// ── RESULTS ───────────────────────────────────────────────────────────────────

function renderResults() {
  // Collect all required services across selected leagues
  const serviceMap = {};

  selectedLeagues.forEach(leagueId => {
    const league = LEAGUES[leagueId];
    [...league.essential, ...league.recommended].forEach(svcId => {
      if (!serviceMap[svcId]) serviceMap[svcId] = { service: SERVICES[svcId], leagues: [] };
      if (!serviceMap[svcId].leagues.includes(leagueId)) {
        serviceMap[svcId].leagues.push(leagueId);
      }
    });
  });

  const services = Object.values(serviceMap);
  const essential = services.filter(s =>
    [...selectedLeagues].some(lid => LEAGUES[lid].essential.includes(s.service.id))
  );
  const recommended = services.filter(s =>
    ![...selectedLeagues].some(lid => LEAGUES[lid].essential.includes(s.service.id))
  );

  // Monthly cost
  let monthlyTotal = 0;
  essential.forEach(s => monthlyTotal += s.service.price);

  // Extra costs (MLS Season Pass etc.)
  let extraCosts = [];
  selectedLeagues.forEach(leagueId => {
    const league = LEAGUES[leagueId];
    if (league.extra_cost) {
      extraCosts.push({ label: league.extra_label, cost: league.extra_cost });
      monthlyTotal += league.extra_cost;
    }
  });

  // vs cable baseline
  const cableBaseline = 130;
  const diff = monthlyTotal - cableBaseline;

  // Selected team names
  let teamSummary = [];
  selectedLeagues.forEach(leagueId => {
    const picked = selectedTeams[leagueId];
    if (picked && picked.size > 0) {
      const names = [...picked].map(abbr => {
        const t = TEAMS[leagueId].find(t => t.abbr === abbr);
        return t ? t.name : abbr;
      });
      teamSummary.push(...names);
    }
  });

  // Render
  document.getElementById('results-teams').innerHTML = teamSummary.length > 0
    ? `<div class="teams-watching">Watching: <strong>${teamSummary.join(', ')}</strong></div>`
    : '';

  // Essential services
  const essentialEl = document.getElementById('results-essential');
  essentialEl.innerHTML = essential.map(s => serviceCard(s, true)).join('');

  // Recommended
  const recEl = document.getElementById('results-recommended');
  const recSection = document.getElementById('rec-section');
  if (recommended.length > 0) {
    recEl.innerHTML = recommended.map(s => serviceCard(s, false)).join('');
    recSection.classList.remove('hidden');
  } else {
    recSection.classList.add('hidden');
  }

  // Cost summary
  document.getElementById('monthly-total').textContent = `$${monthlyTotal.toFixed(2)}/mo`;
  document.getElementById('annual-total').textContent = `$${(monthlyTotal * 12).toFixed(0)}/yr`;

  const vsEl = document.getElementById('vs-cable');
  if (diff > 0) {
    vsEl.textContent = `$${diff.toFixed(0)}/mo more than old cable`;
    vsEl.className = 'vs-cable worse';
  } else {
    vsEl.textContent = `$${Math.abs(diff).toFixed(0)}/mo less than old cable ($130/mo avg)`;
    vsEl.className = 'vs-cable better';
  }

  // League notes
  const notesEl = document.getElementById('league-notes');
  notesEl.innerHTML = [...selectedLeagues].map(lid => {
    const l = LEAGUES[lid];
    return `<div class="league-note">
      <span class="league-note-icon">${l.icon}</span>
      <div>
        <strong>${l.name}</strong>
        <p>${l.note}</p>
        ${l.cost_note ? `<p class="note-tip">💡 ${l.cost_note}</p>` : ''}
      </div>
    </div>`;
  }).join('');

  // Extra costs
  const extrasEl = document.getElementById('extra-costs');
  if (extraCosts.length > 0) {
    extrasEl.innerHTML = extraCosts.map(e =>
      `<div class="extra-cost-row"><span>${e.label}</span><span>+$${e.cost.toFixed(2)}/mo</span></div>`
    ).join('');
    extrasEl.classList.remove('hidden');
  } else {
    extrasEl.classList.add('hidden');
  }
}

function serviceCard(s, isEssential) {
  const svc = s.service;
  const leagueLabels = s.leagues.map(lid => `${LEAGUES[lid].icon} ${LEAGUES[lid].name.split(' ')[0]}`).join(', ');
  return `
    <div class="service-card" style="--svc-color: ${svc.color}">
      <div class="svc-top">
        <span class="svc-icon">${svc.icon}</span>
        <div class="svc-info">
          <div class="svc-name">${svc.name}</div>
          <div class="svc-tagline">${svc.tagline}</div>
        </div>
        <div class="svc-price">$${svc.price.toFixed(2)}<span>/mo</span></div>
      </div>
      <div class="svc-covers">${svc.covers}</div>
      <div class="svc-leagues">${leagueLabels}</div>
      <a href="${svc.url}" target="_blank" class="svc-link">Sign up →</a>
    </div>`;
}

// ── UTILS ─────────────────────────────────────────────────────────────────────

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2500);
}

// ── START ─────────────────────────────────────────────────────────────────────
init();
