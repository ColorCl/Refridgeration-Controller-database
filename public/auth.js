// Accounts for the Rosmo Digital controller catalogue: register (with email
// verification), sign in, sign out, lost password and set new password.
// Uses Supabase Auth with the PKCE flow so email links come back as ?code=...
// and do not clash with the site's #hash routes.
const { createClient } = window.supabase;

const cfg = window.RD_CONFIG || {};
const $ = s => document.querySelector(s);
const esc = v => v == null ? "" : String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const VIEWS = ["welcome", "login", "register", "forgot", "reset", "account"];
const MIN_PW = 10;
const base = location.origin + location.pathname;

let sb = null, user = null, recovering = false;
if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) {
  sb = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
    auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true }
  });
}

function nav() {
  const a = $("#nav-acc"); if (!a) return;
  a.textContent = user ? "Account" : "Sign in";
  a.href = user ? "#account" : "#welcome";
  for (const id of ["#nav-cat", "#nav-cmp"]) $(id)?.classList.toggle("hide", !user);
}
function page(title, lede, body) {
  $("#app").innerHTML = `<h1>${title}</h1>${lede ? `<p class="lede">${lede}</p>` : ""}${body}`;
}
function form(id, fields, button, links) {
  return `<form class="panel auth" id="${id}" novalidate>
    <p class="msg hide" role="status" aria-live="polite"></p>
    ${fields.map(f => `<label class="f">${f.label}<input name="${f.name}" type="${f.type}" autocomplete="${f.ac}" required ${f.extra || ""}></label>`).join("")}
    <button class="btn" type="submit">${button}</button>
    ${links ? `<p class="sub" style="margin:0">${links}</p>` : ""}
  </form>`;
}
function say(f, text, good) {
  const m = f.querySelector(".msg"); m.textContent = text; m.classList.toggle("good", !!good); m.classList.remove("hide");
}
function busy(f, on) { f.querySelector("button[type=submit]").disabled = on; }
const pwField = (name, label) => ({ name, label, type: "password", ac: "new-password", extra: `minlength="${MIN_PW}"` });
// Generic messages so the form never reveals whether an email is registered.
const friendly = e => {
  const t = (e && e.message || "").toLowerCase();
  if (t.includes("rate") || t.includes("too many")) return "Too many attempts. Wait a few minutes and try again.";
  if (t.includes("invalid login")) return "Wrong email or password.";
  if (t.includes("not confirmed")) return "Confirm your email first. Check your inbox for the link.";
  if (t.includes("weak") || t.includes("password")) return e.message;
  if (t.includes("code verifier")) return "Open the email link in the same browser you used to request it.";
  return "Something went wrong. Try again in a moment.";
};

function welcomeHTML() {
  return `<section class="welcome">
    <div class="w-head">
      <p class="kicker">Rosmo Digital</p>
      <h1>Every refrigeration controller in one place</h1>
      <p class="lede">Manuals, parameter lists and alarm codes for the controllers you meet on site, from <span id="w-makers">Danfoss, Carel, Dixell, Eliwell, Wurm and more</span>. Built for service technicians in Norway and the rest of Europe.</p>
    </div>
    <div class="w-body">
      <ul class="stats" id="w-stats" aria-label="What is in the catalogue"></ul>
      <ul class="feats">
        <li><b>Find the right manual fast.</b> Search by model, series or order code. Links go straight to the manufacturer's own documents.</li>
        <li><b>Look up any alarm or parameter code.</b> Type a code such as E01 or r01 and see what it means on each controller.</li>
        <li><b>Compare controllers side by side.</b> Line up setpoints, differentials and defrost settings across makers.</li>
      </ul>
    </div>
    ${form("f", [
      { name: "email", label: "Email", type: "email", ac: "email" },
      { name: "password", label: "Password", type: "password", ac: "current-password" }
    ], "Sign in", `<a href="#forgot">Forgot your password?</a><br>New here? <a href="#register"><b>Create a free account</b></a>`).replace('<form class="panel auth"', '<form class="panel auth signin" aria-label="Sign in"').replace('<p class="msg hide"', '<h2 style="margin:0">Sign in</h2><p class="msg hide"')}
  </section>`;
}
async function fillStats() {
  try {
    const r = await fetch("stats.json", { cache: "no-cache" }); if (!r.ok) return;
    const st = await r.json(); const ul = $("#w-stats"); if (!ul) return;
    ul.innerHTML = [[st.controllers, "controllers"], [st.makers.length, "makers"], [st.parameters, "parameters"], [st.alarms, "alarm codes"]]
      .map(([n, l]) => `<li><b>${esc(n)}</b>${esc(l)}</li>`).join("");
    const m = $("#w-makers"); if (m && st.makers.length) m.textContent = st.makers.slice(0, -1).join(", ") + " and " + st.makers.at(-1);
  } catch {}
}

function render(h) {
  if (!sb) {
    page("Controller catalogue", "", `<div class="panel auth"><p class="msg">Sign-in is not set up yet. Try again later.</p></div>`);
    return;
  }
  if (recovering && h !== "reset") { location.hash = "reset"; return; }
  if (user && (h === "login" || h === "welcome" || h === "register" || h === "forgot")) { location.hash = "catalogue"; return; }
  if (!user && (h === "account" || (h === "reset" && !recovering))) { location.hash = "welcome"; return; }

  if (h === "login" || h === "welcome") {
    $("#app").innerHTML = welcomeHTML();
    fillStats();
    $("#f").addEventListener("submit", async e => {
      e.preventDefault(); const f = e.target; busy(f, true);
      const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
      busy(f, false);
      if (error) say(f, friendly(error)); else location.hash = "catalogue";
    });
  } else if (h === "register") {
    page("Create an account", "Free for service technicians. We send a link to confirm your email.", form("f", [
      { name: "email", label: "Email", type: "email", ac: "email" },
      pwField("password", `Password (at least ${MIN_PW} characters)`),
      pwField("password2", "Repeat password")
    ], "Create account", `Already registered? <a href="#login">Sign in</a>`));
    $("#f").addEventListener("submit", async e => {
      e.preventDefault(); const f = e.target;
      if (f.password.value.length < MIN_PW) return say(f, `Use at least ${MIN_PW} characters.`);
      if (f.password.value !== f.password2.value) return say(f, "The two passwords do not match.");
      busy(f, true);
      const { error } = await sb.auth.signUp({ email: f.email.value.trim(), password: f.password.value, options: { emailRedirectTo: base + "#account" } });
      busy(f, false);
      if (error) say(f, friendly(error));
      else { f.reset(); say(f, "Check your inbox for a link to confirm your email, then sign in. Open the link in this browser.", true); }
    });
  } else if (h === "forgot") {
    page("Reset your password", "Enter your email and we send you a link to set a new password.", form("f", [
      { name: "email", label: "Email", type: "email", ac: "email" }
    ], "Send reset link", `<a href="#login">Back to sign in</a>`));
    $("#f").addEventListener("submit", async e => {
      e.preventDefault(); const f = e.target; busy(f, true);
      const { error } = await sb.auth.resetPasswordForEmail(f.email.value.trim(), { redirectTo: base + "?recover=1" });
      busy(f, false);
      if (error && /rate|too many/i.test(error.message)) say(f, friendly(error));
      else say(f, "If an account exists for that email, a reset link is on its way. Open it in this browser.", true);
    });
  } else if (h === "reset") {
    page("Set a new password", "", form("f", [pwField("password", `New password (at least ${MIN_PW} characters)`), pwField("password2", "Repeat new password")], "Save new password"));
    $("#f").addEventListener("submit", async e => {
      e.preventDefault(); const f = e.target;
      if (f.password.value.length < MIN_PW) return say(f, `Use at least ${MIN_PW} characters.`);
      if (f.password.value !== f.password2.value) return say(f, "The two passwords do not match.");
      busy(f, true);
      const { error } = await sb.auth.updateUser({ password: f.password.value });
      busy(f, false);
      if (error) say(f, friendly(error));
      else { recovering = false; f.reset(); say(f, "Password saved. You are signed in.", true); }
    });
  } else if (h === "account") {
    page("Your account", "", `<div class="panel auth">
      <p style="margin:0">Signed in as <b>${esc(user.email)}</b>.</p>
      <p class="sub" style="margin:0">Member since ${esc(new Date(user.created_at).toLocaleDateString())}.</p>
      <a class="btn" href="#reset" id="chg">Change password</a>
      <button class="btn" id="out" type="button">Sign out</button></div>`);
    $("#chg").addEventListener("click", e => { e.preventDefault(); recovering = true; location.hash = "reset"; });
    $("#out").addEventListener("click", async () => { await sb.auth.signOut(); location.replace(base + "#welcome"); location.reload(); });
  }
}

window.RDAuth = {
  route(h) {
    if (VIEWS.includes(h)) { render(h); return true; }
    if (!user) { render("welcome"); return true; }
    return false;
  }
};

if (sb) {
  sb.auth.onAuthStateChange((event, session) => {
    const was = user;
    user = session?.user ?? null; nav();
    if (event === "PASSWORD_RECOVERY") { recovering = true; location.hash = "reset"; }
    if (event === "SIGNED_OUT" && was) { location.replace(base + "#welcome"); location.reload(); return; }
    if (user && session && event === "SIGNED_IN") setTimeout(() => startApp(session), 0);
  });
  const { data } = await sb.auth.getSession();
  user = data.session?.user ?? null;
  const q = new URLSearchParams(location.search);
  if (q.has("recover") && user) recovering = true;
  if (q.has("code") || q.has("recover") || q.has("error_description")) {
    const err = q.get("error_description");
    history.replaceState(null, "", location.pathname + (recovering ? "#reset" : location.hash || (user ? "#account" : "")));
    if (err) { location.hash = "login"; setTimeout(() => { const f = $("#f"); if (f) say(f, "That link has expired or was already used. Request a new one."); }, 50); }
  }
}
function startApp(session) {
  if (!session || !window.RDApp || RDApp.loaded()) return;
  RDApp.load(session.access_token).catch(() => {});
}

nav();
if (sb && user) { const { data } = await sb.auth.getSession(); startApp(data.session); }
if (window.RDApp) RDApp.route();
