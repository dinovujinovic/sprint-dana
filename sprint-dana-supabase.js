
(() => {
  "use strict";

  // SUPABASE POSTAVKE
  const SUPABASE_URL = "https://rhmprpvunhvuyyrjthgo.supabase.co";
  const SUPABASE_KEY = "sb_publishable_jcOWmopQm181w2_V-8k3lA_Dvk78iYO";

  if (!window.supabase) {
    alert("Supabase biblioteka nije učitana. Provjeri internet vezu i script oznaku u index.html.");
    return;
  }

  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  let currentUser = null;
  let currentGroup = null;

  const style = document.createElement("style");
  style.textContent = `
    #sd-account-overlay {
      position:fixed; inset:0; z-index:999999;
      background:rgba(0,0,0,.78); display:none;
      align-items:center; justify-content:center;
      padding:16px; overflow:auto;
    }
    #sd-account-box {
      width:100%; max-width:440px; max-height:90vh;
      overflow:auto; background:#171923; color:white;
      border:1px solid #383b49; border-radius:18px;
      padding:22px; font-family:Arial,sans-serif;
    }
    #sd-account-box h2 {margin:0 0 16px;font-size:23px}
    #sd-account-box input {
      box-sizing:border-box;width:100%;padding:12px;
      margin:6px 0 10px;border-radius:9px;
      border:1px solid #44495b;background:#242735;
      color:white;font-size:15px;
    }
    #sd-account-box button {
      padding:11px 14px;border:0;border-radius:9px;
      cursor:pointer;font-weight:bold;margin:4px 3px 4px 0;
    }
    .sd-primary {background:#d9ff43;color:#171923}
    .sd-secondary {background:#34394a;color:white}
    .sd-danger {background:#8c3434;color:white}
    #sd-account-box .sd-muted {color:#aeb3c3;font-size:13px}
    #sd-account-box .sd-section {
      border-top:1px solid #383b49;margin-top:17px;padding-top:15px;
    }
    #sd-account-box button:disabled {opacity:.5;cursor:wait}
    #sd-message {margin:10px 0;color:#d9ff43;font-size:14px}
    #sd-leaderboard {padding-left:22px;line-height:1.9}
    #sd-close {float:right;background:transparent;color:white;font-size:22px}
  `;
  document.head.appendChild(style);

  document.body.insertAdjacentHTML("beforeend", `
    <div id="sd-account-overlay">
      <div id="sd-account-box">
        <button id="sd-close" type="button">✕</button>
        <h2>SPRINT DANA</h2>
        <button class="sd-secondary" id="sd-stats" type="button">📊 Moja statistika</button>
        <div id="sd-content"></div>
        <div id="sd-message"></div>
      </div>
    </div>
  `);

  const overlay = document.getElementById("sd-account-overlay");
  const content = document.getElementById("sd-content");
  const message = document.getElementById("sd-message");

  function say(text) {
    message.textContent = text || "";
  }

  function show() {
    overlay.style.display = "flex";
    say("");
    render();
  }

  function hide() {
    overlay.style.display = "none";
  }

  document.getElementById("sd-close").onclick = hide;
  overlay.addEventListener("click", e => {
    if (e.target === overlay) hide();
  });

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&":"&amp;", "<":"&lt;", ">":"&gt;",
      '"':"&quot;", "'":"&#039;"
    })[c]);
  }

  const miniSynced = new Set();
  async function syncMini() {
    if (!currentUser) return;
    const rows = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key.startsWith("sprint-mini:") || miniSynced.has(currentUser.id + key)) continue;
      try {
        const v = JSON.parse(localStorage.getItem(key));
        rows.push({ key, data: { user_id: currentUser.id, game_date: key.slice(12),
          correct: v.ok, total: v.n, meters: v.m } });
      } catch {}
    }
    if (!rows.length) return;
    // Vrijedi prvi pokušaj dana: postojeći zapis se ne prepisuje.
    const { error } = await db.from("mini_results").upsert(rows.map(r => r.data),
      { onConflict: "user_id,game_date", ignoreDuplicates: true });
    if (error) return console.error("Mini igra nije spremljena:", error.message);
    rows.forEach(r => miniSynced.add(currentUser.id + r.key));
  }

  async function showStats() {
    say("Učitavanje statistike...");
    const days = {}, mini = {};
    let miniError = false;
    if (currentUser) {
      await syncDailyResult();
      await syncMini();
      const res = await db.from("mini_results")
        .select("game_date,correct,total,meters")
        .eq("user_id", currentUser.id);
      miniError = !!res.error;
      (res.data || []).forEach(r => {
        mini[r.game_date] = { ok: r.correct, n: r.total, m: Number(r.meters) };
      });
      const { data, error } = await db.from("daily_results")
        .select("game_date,answers")
        .eq("user_id", currentUser.id);
      if (error) console.error("Statistika:", error.message);
      (data || []).forEach(row => {
        if (Array.isArray(row.answers)) days[row.game_date] = { r: row.answers.map(a => Number(a.m) || 0) };
      });
    }
    content.innerHTML = window.sprintStats(days, mini) +
      '<p class="sd-muted">' + (!currentUser ? "Prijavi se kako bi se statistika spremala na profil." :
        miniError ? "Statistika mini igre trenutačno se ne može učitati s računa." :
        "Statistika je spremljena na tvom profilu. Kod mini igre broji se prvi pokušaj dana.") + '</p>' +
      '<button class="sd-primary" id="sd-back">← Natrag na profil</button>';
    document.getElementById("sd-back").onclick = () => { say(""); render(); };
    say("");
  }

  document.getElementById("sd-stats").onclick = showStats;

  function renderLogin() {
    content.innerHTML = `
      <p class="sd-muted">Prijavi se ili izradi novi račun kako bi mogao spremati rezultate i sudjelovati u grupama.</p>
      <label>E-mail</label>
      <input id="sd-email" type="email" placeholder="Tvoj e-mail">
      <label>Lozinka</label>
      <input id="sd-password" type="password" placeholder="Lozinka">
      <button class="sd-primary" id="sd-login">Prijava</button>
      <button class="sd-secondary" id="sd-register">Izradi račun</button>
    `;

    document.getElementById("sd-login").onclick = login;
    document.getElementById("sd-register").onclick = register;
  }

  async function login() {
    const email = document.getElementById("sd-email").value.trim();
    const password = document.getElementById("sd-password").value;

    if (!email || !password) return say("Unesi e-mail i lozinku.");

    say("Prijava u tijeku...");

    const { error } = await db.auth.signInWithPassword({
      email, password
    });

    if (error) return say(error.message);

    await refreshUser();
    render();
  }

  async function register() {
    const email = document.getElementById("sd-email").value.trim();
    const password = document.getElementById("sd-password").value;

    if (!email || !password) return say("Unesi e-mail i lozinku.");
    if (password.length < 6) return say("Lozinka mora imati najmanje 6 znakova.");

    say("Izrada računa u tijeku...");

    const { data, error } = await db.auth.signUp({
      email, password
    });

    if (error) return say(error.message);

    if (!data.session) {
      return say("Račun je izrađen. Provjeri e-mail i potvrdi registraciju, a zatim se prijavi.");
    }

    await refreshUser();
    render();
  }

  async function refreshUser() {
    const { data } = await db.auth.getUser();
    currentUser = data.user || null;

    if (!currentUser) {
      currentGroup = null;
      return;
    }

    await loadGroup();
    await syncDailyResult();
  }

  async function loadGroup() {
    currentGroup = null;

    const { data: membership } = await db
      .from("group_members")
      .select("group_id")
      .eq("user_id", currentUser.id)
      .limit(1)
      .maybeSingle();

    if (!membership) return;

    const { data } = await db
      .from("groups")
      .select("*")
      .eq("id", membership.group_id)
      .maybeSingle();

    currentGroup = data || null;
  }

  async function saveNickname() {
    const nickname = document.getElementById("sd-nickname").value.trim();

    if (nickname.length < 2) return say("Nadimak mora imati najmanje 2 znaka.");

    const { error } = await db.from("profiles").upsert({
      user_id: currentUser.id,
      nickname,
      created_at: new Date().toISOString()
    }, { onConflict: "user_id" });

    if (error) return say(error.message);

    say("Nadimak je spremljen.");
    render();
  }

  async function createGroup() {
    if (currentGroup) return say("Već si član jedne grupe.");

    const name = document.getElementById("sd-group-name").value.trim();
    if (name.length < 2) return say("Unesi naziv grupe.");

    const code = makeCode();

    const { data, error } = await db.from("groups").insert({
      name,
      code,
      owner_id: currentUser.id
    }).select().single();

    if (error) return say(error.message);

    const { error: memberError } = await db.from("group_members").insert({
      group_id: data.id,
      user_id: currentUser.id
    });

    if (memberError) return say(memberError.message);

    await loadGroup();
    say("Grupa je izrađena. Kod grupe: " + code);
    render();
  }

  function makeCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let result = "";
    for (let i = 0; i < 8; i++) {
      result += chars[Math.floor(Math.random() * chars.length)];
    }
    return result;
  }

  async function joinGroup() {
    if (currentGroup) return say("Već si član jedne grupe.");

    const code = document.getElementById("sd-group-code").value.trim().toUpperCase();

    if (code.length !== 8) return say("Kod grupe mora imati 8 znakova.");

    const { data: group, error } = await db
      .from("groups")
      .select("*")
      .eq("code", code)
      .maybeSingle();

    if (error || !group) return say("Grupa s tim kodom ne postoji.");

    const { error: joinError } = await db.from("group_members").insert({
      group_id: group.id,
      user_id: currentUser.id
    });

    if (joinError) return say(joinError.message);

    await loadGroup();
    say("Uspješno si se pridružio grupi.");
    render();
  }

  async function leaveGroup() {
    if (!currentGroup) return;

    if (!confirm("Želiš li napustiti ovu grupu?")) return;

    const { error } = await db.from("group_members")
      .delete()
      .eq("group_id", currentGroup.id)
      .eq("user_id", currentUser.id);

    if (error) return say(error.message);

    currentGroup = null;
    say("Napustio si grupu.");
    render();
  }

  async function showLeaderboard() {
    if (!currentGroup) return;

    say("Učitavanje ljestvice...");

    const today = localDate();

    const { data: members, error } = await db
      .from("group_members")
      .select("user_id")
      .eq("group_id", currentGroup.id);

    if (error) return say(error.message);

    const ids = (members || []).map(m => m.user_id);
    if (!ids.length) return say("Grupa još nema članova.");

    const { data: profiles } = await db
      .from("profiles")
      .select("user_id,nickname")
      .in("user_id", ids);

    const { data: results } = await db
      .from("daily_results")
      .select("user_id,meters")
      .eq("game_date", today)
      .in("user_id", ids);

    const board = ids.map(id => {
      const profile = (profiles || []).find(p => p.user_id === id);
      const result = (results || []).find(r => r.user_id === id);
      return {
        name: profile?.nickname || "Igrač",
        meters: result?.meters || 0
      };
    }).sort((a, b) => b.meters - a.meters);

    content.querySelector("#sd-leaderboard").innerHTML =
      board.map((p, i) =>
        `<li>${escapeHTML(p.name)} — <b>${p.meters} m</b></li>`
      ).join("");

    say("Dnevna ljestvica — " + today);
  }

  function localDate() {
    const d = new Date();
    return d.getFullYear() + "-" +
      String(d.getMonth() + 1).padStart(2, "0") + "-" +
      String(d.getDate()).padStart(2, "0");
  }

  async function syncDailyResult(dateOverride) {
    if (!currentUser) return false;

    const date = dateOverride || localDate();
    const key = "sprint-dana:" + date;

    let saved;
    try {
      saved = JSON.parse(localStorage.getItem(key) || "null");
    } catch {
      return false;
    }

    if (!saved || !Array.isArray(saved.res) || saved.res.length !== 8) return false;

    const meters = saved.res.reduce((sum, item) => {
      return sum + (Number(item.m) || 0);
    }, 0);

    const { error } = await db.from("daily_results").upsert({
      user_id: currentUser.id,
      game_date: date,
      meters,
      answers: saved.res,
      updated_at: new Date().toISOString()
    }, { onConflict: "user_id,game_date" });

    if (error) {
      console.error("Greška pri spremanju rezultata:", error.message);
      return false;
    }
    return true;
  }

  // Vraća ukupne rezultate svih korisnika koji su završili današnji izazov.
  // Svaki rezultat predstavlja zbroj svih 8 odgovora (najviše 800 m).
  async function getTodayScores(gameDate) {
    const date = gameDate || localDate();

    // Prvo spremi vlastiti dovršeni izazov kako bi i on ušao u današnju raspodjelu.
    if (currentUser) await syncDailyResult(date);

    const { data, error } = await db
      .from("daily_results")
      .select("meters")
      .eq("game_date", date)
      .not("meters", "is", null);

    if (error) {
      console.error("Greška pri dohvaćanju današnjih rezultata:", error.message);
      throw error;
    }

    return (data || [])
      .map(row => Number(row.meters))
      .filter(Number.isFinite);
  }

  async function logout() {
    await db.auth.signOut();
    currentUser = null;
    currentGroup = null;
    render();
  }

  async function render() {
    if (!currentUser) {
      renderLogin();
      return;
    }

    const { data: profile } = await db.from("profiles")
      .select("nickname")
      .eq("user_id", currentUser.id)
      .maybeSingle();

    const nickname = profile?.nickname || "";

    let groupHTML = "";

    if (currentGroup) {
      groupHTML = `
        <div class="sd-section">
          <h3>Moja grupa</h3>
          <p><b>${escapeHTML(currentGroup.name)}</b></p>
          <p class="sd-muted">Kod grupe: ${escapeHTML(currentGroup.code)}</p>
          <button class="sd-primary" id="sd-board">Ljestvica grupe</button>
          <button class="sd-danger" id="sd-leave">Napusti grupu</button>
          <ol id="sd-leaderboard"></ol>
        </div>
      `;
    } else {
      groupHTML = `
        <div class="sd-section">
          <h3>Izradi grupu</h3>
          <input id="sd-group-name" placeholder="Naziv grupe">
          <button class="sd-primary" id="sd-create">Izradi grupu</button>
          <h3>Pridruži se grupi</h3>
          <input id="sd-group-code" maxlength="8" placeholder="Kod grupe">
          <button class="sd-secondary" id="sd-join">Pridruži se</button>
        </div>
      `;
    }

    content.innerHTML = `
      <p class="sd-muted">Prijavljen si kao ${escapeHTML(currentUser.email)}</p>
      <div class="sd-section">
        <h3>Moj profil</h3>
        <input id="sd-nickname" maxlength="24"
          placeholder="Unesi nadimak"
          value="${escapeHTML(nickname)}">
        <button class="sd-primary" id="sd-save-name">Spremi nadimak</button>
      </div>
      ${groupHTML}
      <div class="sd-section">
        <p class="sd-muted">Rezultati dnevnog izazova automatski se sinkroniziraju nakon svih 8 pitanja.</p>
        <button class="sd-danger" id="sd-logout">Odjava</button>
      </div>
    `;

    document.getElementById("sd-save-name").onclick = saveNickname;
    document.getElementById("sd-logout").onclick = logout;

    if (currentGroup) {
      document.getElementById("sd-board").onclick = showLeaderboard;
      document.getElementById("sd-leave").onclick = leaveGroup;
    } else {
      document.getElementById("sd-create").onclick = createGroup;
      document.getElementById("sd-join").onclick = joinGroup;
    }
  }

  // Presretanje postojećih gumba za profil u igri
  document.addEventListener("click", event => {
    const target = event.target.closest("#pbtn, #ipbtn");
    if (!target) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    show();
  }, true);

  // Provjera postojeće prijave
  db.auth.getSession().then(async ({ data }) => {
    currentUser = data.session?.user || null;
    if (currentUser) {
      await refreshUser();
    }
  });

  // Sinkronizacija rezultata dnevnog izazova
  setInterval(() => {
    if (currentUser) { syncDailyResult(); syncMini(); }
  }, 2000);

  // Javni API koji index.html koristi za crtanje Gaussove krivulje.
  window.SprintData = Object.assign(window.SprintData || {}, {
    getTodayScores,
    syncDailyResult
  });

})();
