// Accounts for the Rosmo Digital controller catalogue: register (with email
// verification), sign in, sign out, lost password and set new password.
// Uses Supabase Auth with the PKCE flow so email links come back as ?code=...
// and do not clash with the site's #hash routes.
const { createClient } = window.supabase;

const cfg = window.RD_CONFIG || {};
const $ = s => document.querySelector(s);
const esc = v => v == null ? "" : String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const VIEWS = ["login", "register", "forgot", "reset", "account"];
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
  a.href = user ? "#account" : "#login";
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

function render(h) {
  if (!sb) {
    page("Accounts", "", `<div class="panel auth"><p class="msg">Accounts are not switched on yet. The catalogue works without an account.</p></div>`);
    return;
  }
  if (recovering && h !== "reset") { location.hash = "reset"; return; }
  if (user && (h === "login" || h === "register" || h === "forgot")) { location.hash = "account"; return; }
  if (!user && (h === "account" || (h === "reset" && !recovering))) { location.hash = "login"; return; }

  if (h === "login") {
    page("Sign in", "Sign in to your Rosmo Digital account.", form("f", [
      { name: "email", label: "Email", type: "email", ac: "email" },
      { name: "password", label: "Password", type: "password", ac: "current-password" }
    ], "Sign in", `<a href="#forgot">Forgot your password?</a> · <a href="#register">Create an account</a>`));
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
    $("#out").addEventListener("click", async () => { await sb.auth.signOut(); location.hash = "catalogue"; });
  }
}

window.RDAuth = { route(h) { if (!VIEWS.includes(h)) return false; render(h); return true; } };

if (sb) {
  sb.auth.onAuthStateChange((event, session) => {
    user = session?.user ?? null; nav();
    if (event === "PASSWORD_RECOVERY") { recovering = true; location.hash = "reset"; }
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
nav();
if (window.RDRoute) window.RDRoute();
