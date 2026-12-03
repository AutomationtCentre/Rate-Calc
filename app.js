// Rate Calc prototype front end.
// Uses the publishable key only (safe in the browser). Rate tables are readable
// only by the owner's Auth account under row level security.
const SUPABASE_URL = "https://coppiqeshafuqxisszcr.supabase.co";
const SUPABASE_KEY = "sb_publishable_ep-7ZznwG26-arfaIu1I6g_aOrrdQ7Y";

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  db: { schema: "core" },
  auth: { persistSession: true },
});

const $ = (id) => document.getElementById(id);
const money = (n) => (n == null ? "-" : "$" + Number(n).toFixed(2));

let lines = [];
let cardName = "";

function showView(name) {
  $("login").hidden = name !== "login";
  $("app").hidden = name !== "app";
  $("signout").hidden = name !== "app";
}

async function init() {
  const { data } = await sb.auth.getSession();
  if (data.session) {
    await loadApp();
  } else {
    showView("login");
  }
}

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("loginError").hidden = true;
  const { error } = await sb.auth.signInWithPassword({
    email: $("email").value.trim(),
    password: $("password").value,
  });
  if (error) {
    $("loginError").textContent = "Sign-in failed: " + error.message;
    $("loginError").hidden = false;
    return;
  }
  await loadApp();
});

$("signout").addEventListener("click", async () => {
  await sb.auth.signOut();
  showView("login");
});

async function loadApp() {
  lines = [];
  renderLines();
  populateQuoteControls();
  $("quoteOut").hidden = true;
  $("quoteNote").textContent = "";
  showView("app");
  const { data: cards, error: cardErr } = await sb
    .from("rate_cards")
    .select("id, name, status, valid_from, source_doc_url, notes")
    .eq("status", "active")
    .order("valid_from", { ascending: false })
    .limit(1);

  if (cardErr) {
    $("cardInfo").textContent = "Could not load rate card: " + cardErr.message;
    return;
  }
  if (!cards || cards.length === 0) {
    $("cardInfo").textContent = "No active rate card found.";
    return;
  }

  const card = cards[0];
  cardName = card.name;
  $("cardInfo").innerHTML = "";
  const title = document.createElement("div");
  title.innerHTML = `<strong>${escapeHtml(card.name)}</strong> &middot; valid from ${escapeHtml(card.valid_from || "-")}`;
  const notes = document.createElement("div");
  notes.className = "muted";
  notes.textContent = card.notes || "";
  $("cardInfo").append(title, notes);

  const { data: rows, error: lineErr } = await sb
    .from("rate_lines")
    .select("service_type, from_zone, to_zone, basis, min_qty, max_qty, rate, min_charge, max_charge, notes")
    .eq("rate_card_id", card.id)
    .order("service_type")
    .order("min_qty", { nullsFirst: true });

  if (lineErr) {
    $("lines").innerHTML = `<tr><td colspan="8">Could not load rate lines: ${escapeHtml(lineErr.message)}</td></tr>`;
    return;
  }
  lines = rows || [];
  renderLines();
  populateQuoteControls();
}

function renderLines() {
  $("lines").innerHTML = lines
    .map((l) => `<tr>
      <td>${escapeHtml(l.service_type)}</td>
      <td>${escapeHtml(l.to_zone || "")}</td>
      <td>${escapeHtml(l.basis)}</td>
      <td class="num">${l.min_qty ?? ""}</td>
      <td class="num">${l.max_qty == null || l.max_qty >= 999 ? "" : l.max_qty}</td>
      <td class="num">${money(l.rate)}</td>
      <td class="num">${money(l.min_charge)}</td>
      <td>${escapeHtml(l.notes || "")}</td>
    </tr>`)
    .join("");
}

function populateQuoteControls() {
  const services = [...new Set(lines.map((l) => l.service_type))];
  const origins = [...new Set(lines.map((l) => l.from_zone || ""))];
  $("origin").innerHTML = origins.map(zoneOption).join("");
  const zones = [...new Set(lines.map((l) => l.to_zone || ""))];
  $("service").innerHTML = services.map((s) => `<option>${escapeHtml(s)}</option>`).join("");
  $("zone").innerHTML = zones.map(zoneOption).join("");
}

function zoneOption(zone) {
  return `<option value="${escapeHtml(zone)}">${escapeHtml(zone || "Unspecified")}</option>`;
}

$("quoteBtn").addEventListener("click", () => {
  $("quoteError").hidden = true;
  $("quoteOut").hidden = true;
  $("quoteNote").textContent = "";

  const service = $("service").value;
  const zone = $("zone").value;
  const qty = Number($("qty").value);
  if (!Number.isFinite(qty) || qty <= 0) {
    showQuoteError("Enter a quantity above zero.");
    return;
  }

  const origin = $("origin").value;
  const matches = lines.filter((line) =>
    line.service_type === service && (line.from_zone || "") === origin &&
    (line.to_zone || "") === zone && qty >= (line.min_qty ?? 0) && qty <= (line.max_qty ?? Infinity)
  );
  if (!matches.length) return showQuoteError("No rate covers this service, lane and quantity.");
  if (matches.length > 1) return showQuoteError("Overlapping rates cover this selection. Check the rate card before quoting.");
  const line = matches[0];
  const units = { per_job: "job", per_hour: "hour", per_km: "km", per_pallet: "pallet" };
  const unit = units[line.basis];
  if (!unit) return showQuoteError("This pricing basis is not supported by the prototype.");
  if (line.rate == null || !Number.isFinite(Number(line.rate))) return showQuoteError("The rate is missing or invalid.");
  const min = line.min_charge == null ? -Infinity : Number(line.min_charge);
  const max = line.max_charge == null ? Infinity : Number(line.max_charge);
  if (Number.isNaN(min) || Number.isNaN(max) || min > max) return showQuoteError("Check the minimum and maximum charges.");
  const subtotal = (line.basis === "per_job" ? 1 : qty) * Number(line.rate);
  const price = Math.min(max, Math.max(min, subtotal));
  let note = `${money(line.rate)} per ${unit}.`;
  if (price > subtotal) note += ` Minimum charge ${money(min)} applied.`;
  if (price < subtotal) note += ` Maximum charge ${money(max)} applied.`;

  $("quoteOut").textContent = `${money(price)} ex-GST, before FAF`;
  $("quoteOut").hidden = false;
  $("quoteNote").textContent = note;
});

function showQuoteError(msg) {
  $("quoteError").textContent = msg;
  $("quoteError").hidden = false;
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

init();
