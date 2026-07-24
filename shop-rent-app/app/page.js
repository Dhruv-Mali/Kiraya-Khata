"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import { supabase as _supabase } from "../lib/supabaseClient";

const SUPABASE_CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

const supabase = _supabase;

const emptyForm = { name: "", phone: "", shopNo: "", rentAmount: "", dueDay: "5", notes: "" };

function todayISO() { return new Date().toISOString().slice(0, 10); }

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function monthLabel() {
  return new Date().toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

function getStatus(tenant) {
  const now = new Date();
  const dueDay = parseInt(tenant.dueDay, 10) || 1;
  if (tenant.lastPaidDate) {
    const paid = new Date(tenant.lastPaidDate + "T00:00:00");
    if (paid.getFullYear() === now.getFullYear() && paid.getMonth() === now.getMonth()) return "paid";
  }
  return now.getDate() > dueDay ? "overdue" : "due";
}

function getOverdueMonths(tenant) {
  if (!tenant.lastPaidDate) return 1;
  const paid = new Date(tenant.lastPaidDate + "T00:00:00");
  const now = new Date();
  return Math.max(1, (now.getFullYear() - paid.getFullYear()) * 12 + (now.getMonth() - paid.getMonth()));
}

const STATUS_META = {
  paid: { label: "Bhar Diya", cls: "paid" },
  due: { label: "Baaki Hai", cls: "due" },
  overdue: { label: "Der Ho Gayi", cls: "overdue" },
};

function fromRow(row) {
  return {
    id: row.id, name: row.name, phone: row.phone || "",
    shopNo: row.shop_no, rentAmount: row.rent_amount, dueDay: row.due_day,
    notes: row.notes || "", lastPaidDate: row.last_paid_date, createdAt: row.created_at,
  };
}

function toRow(form) {
  return {
    name: form.name, phone: form.phone || null, shop_no: form.shopNo,
    rent_amount: Number(form.rentAmount), due_day: Number(form.dueDay), notes: form.notes || null,
  };
}

function useDarkMode() {
  const [dark, setDark] = useState(false);
  useEffect(() => { if (localStorage.getItem("kiraya-dark") === "true") setDark(true); }, []);
  const toggle = useCallback(() => {
    setDark((d) => { const next = !d; localStorage.setItem("kiraya-dark", String(next)); return next; });
  }, []);
  return [dark, toggle];
}

function Dashboard({ onSignOut }) {
  const [dark, toggleDark] = useDarkMode();
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [receiptFor, setReceiptFor] = useState(null);
  const [receiptAmount, setReceiptAmount] = useState("");
  const [receiptDate, setReceiptDate] = useState(todayISO());
  const [receiptNo, setReceiptNo] = useState(null);
  const [historyFor, setHistoryFor] = useState(null);
  const [payments, setPayments] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => { if (SUPABASE_CONFIGURED) fetchTenants(); else setLoading(false); }, []);
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);

  async function fetchTenants() {
    setLoading(true);
    const { data, error } = await supabase.from("tenants").select("*").order("created_at", { ascending: true });
    if (error) { setErrorMsg(error.message); } else { setTenants(data.map(fromRow)); setErrorMsg(null); }
    setLoading(false);
  }

  async function openHistory(t) {
    setHistoryFor(t); setHistoryLoading(true);
    const { data, error } = await supabase.from("payments").select("*").eq("tenant_id", t.id).order("paid_date", { ascending: false });
    if (!error) setPayments(data || []);
    setHistoryLoading(false);
  }

  const summary = useMemo(() => {
    const s = { paid: 0, due: 0, overdue: 0, totalExpected: 0, totalCollected: 0 };
    tenants.forEach((t) => {
      const st = getStatus(t); s[st]++;
      s.totalExpected += Number(t.rentAmount);
      if (st === "paid") s.totalCollected += Number(t.rentAmount);
    });
    return s;
  }, [tenants]);

  const filteredTenants = useMemo(() => {
    const q = search.toLowerCase();
    return tenants.filter((t) => {
      const matchSearch = !q || t.name.toLowerCase().includes(q) || t.shopNo.toLowerCase().includes(q) || (t.phone && t.phone.includes(q));
      const matchStatus = filterStatus === "all" || getStatus(t) === filterStatus;
      return matchSearch && matchStatus;
    });
  }, [tenants, search, filterStatus]);

  const overdueList = useMemo(() => tenants.filter((t) => getStatus(t) === "overdue"), [tenants]);

  function openAddForm() { setForm(emptyForm); setEditingId(null); setFormOpen(true); }
  function openEditForm(t) {
    setForm({ name: t.name, phone: t.phone, shopNo: t.shopNo, rentAmount: t.rentAmount, dueDay: t.dueDay, notes: t.notes || "" });
    setEditingId(t.id); setFormOpen(true);
  }

  async function submitForm(e) {
    e.preventDefault();
    if (!form.name.trim() || !form.shopNo.trim() || !form.rentAmount) return;
    setSaving(true);
    let saveError = null;
    if (editingId) { const { error } = await supabase.from("tenants").update(toRow(form)).eq("id", editingId); saveError = error; }
    else { const { error } = await supabase.from("tenants").insert(toRow(form)); saveError = error; }
    setSaving(false);
    if (saveError) { setErrorMsg(saveError.message); } else { setErrorMsg(null); setFormOpen(false); await fetchTenants(); }
  }

  async function deleteTenant(id) {
    if (!window.confirm("Kya aap is kirayedar ko khata se hata dena chahte hain?")) return;
    const { error } = await supabase.from("tenants").delete().eq("id", id);
    if (error) { setErrorMsg(error.message); } else { setErrorMsg(null); await fetchTenants(); }
  }

  function openReceipt(t) { setReceiptFor(t.id); setReceiptAmount(t.rentAmount); setReceiptDate(todayISO()); setReceiptNo(Math.floor(1000 + Math.random() * 9000)); }

  async function confirmAndPrint() {
    const t = tenants.find((x) => x.id === receiptFor);
    if (!t) return;
    setSaving(true);
    const { error: updateError } = await supabase.from("tenants").update({ last_paid_date: receiptDate }).eq("id", t.id);
    const { error: insertError } = await supabase.from("payments").insert({ tenant_id: t.id, amount: Number(receiptAmount), paid_date: receiptDate, receipt_no: receiptNo });
    setSaving(false);
    if (updateError || insertError) { setErrorMsg((updateError || insertError).message); return; }
    setErrorMsg(null); await fetchTenants();
    setTimeout(() => window.print(), 50);
  }

  function sendWhatsApp(t) {
    const msg = encodeURIComponent(`Namaskar ${t.name} ji\n\nAapka is mahine ka dukaan kiraya Rs.${Number(t.rentAmount).toLocaleString("en-IN")} baaki hai.\n\nKripya jald bhar dein.\n\nShukriya.`);
    const phone = t.phone.replace(/\D/g, "");
    window.open(phone ? `https://wa.me/91${phone}?text=${msg}` : `https://wa.me/?text=${msg}`, "_blank");
  }

  const receiptTenant = tenants.find((t) => t.id === receiptFor) || null;
  const incomePercent = summary.totalExpected > 0 ? Math.round((summary.totalCollected / summary.totalExpected) * 100) : 0;

  return (
    <>
      <div className="no-print">
        <div style={{ maxWidth: 1020, margin: "0 auto", padding: "36px 24px 80px" }}>

          <header style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", borderBottom: "3px double var(--ink)", paddingBottom: 14, marginBottom: 26, flexWrap: "wrap", gap: 12 }}>
            <div>
              <div style={{ color: "var(--margin-red)", fontFamily: "'JetBrains Mono', monospace", fontSize: 12, letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 4 }}>Dukaan Kiraya Register</div>
              <h1 className="display" style={{ fontSize: 40, margin: 0 }}>Kiraya Khata</h1>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
              <div style={{ fontSize: 13, color: "var(--ink-soft)" }}>{monthLabel()}</div>
              <div className="mono" style={{ fontSize: 13 }}>
                <span style={{ color: "var(--paid)" }}>{summary.paid} bhare</span>{" · "}
                <span style={{ color: "var(--due)" }}>{summary.due} baaki</span>{" · "}
                <span style={{ color: "var(--overdue)" }}>{summary.overdue} der se</span>
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 2 }}>
                <button onClick={toggleDark} style={{ ...smallBtnStyle("var(--ink-soft)"), fontSize: 12, padding: "6px 10px" }}>{dark ? "Sun Light" : "Moon Dark"}</button>
                <button onClick={onSignOut} style={{ ...smallBtnStyle("var(--ink-soft)"), fontSize: 12 }}>Sign Out</button>
              </div>
            </div>
          </header>

          {errorMsg && (
            <div style={{ background: "var(--overdue-bg)", color: "var(--overdue)", padding: "10px 14px", borderRadius: 3, marginBottom: 16, fontSize: 13 }}>Error: {errorMsg}</div>
          )}

          <div style={{ background: "var(--card)", border: "1px solid var(--paper-line)", borderRadius: 4, padding: "16px 20px", marginBottom: 20, boxShadow: "var(--shadow)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, flexWrap: "wrap", gap: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>Is Mahine Ki Kamai</div>
              <div className="mono" style={{ fontSize: 13 }}>
                <span style={{ color: "var(--paid)", fontWeight: 700 }}>Rs.{summary.totalCollected.toLocaleString("en-IN")}</span>
                <span style={{ color: "var(--ink-soft)" }}> / Rs.{summary.totalExpected.toLocaleString("en-IN")}</span>
              </div>
            </div>
            <div style={{ background: "var(--paper-line)", borderRadius: 99, height: 8, overflow: "hidden" }}>
              <div style={{ height: "100%", borderRadius: 99, width: `${incomePercent}%`, background: incomePercent === 100 ? "var(--paid)" : incomePercent > 50 ? "var(--brass)" : "var(--overdue)", transition: "width 0.5s ease" }} />
            </div>
            <div style={{ fontSize: 12, color: "var(--ink-soft)", marginTop: 6 }}>{incomePercent}% wasool hua</div>
          </div>

          {overdueList.length > 0 && (
            <div style={{ background: "var(--overdue-bg)", border: "1px solid var(--overdue)", borderRadius: 4, padding: "14px 18px", marginBottom: 20 }}>
              <div style={{ fontWeight: 700, color: "var(--overdue)", marginBottom: 8, fontSize: 14 }}>Overdue Alert: {overdueList.length} Kirayedar Der Se Hain</div>
              {overdueList.map((t) => (
                <div key={t.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "4px 0", borderBottom: "1px solid rgba(181,67,61,0.15)", alignItems: "center" }}>
                  <span><strong>{t.name}</strong> — {t.shopNo}</span>
                  <span className="mono" style={{ color: "var(--overdue)", fontWeight: 700 }}>{getOverdueMonths(t)} mahine baaki</span>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap", alignItems: "center" }}>
            <input type="text" placeholder="Naam, dukaan ya number dhundein..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ ...inputStyle, flex: 1, minWidth: 200, maxWidth: 340 }} />
            {["all", "paid", "due", "overdue"].map((s) => (
              <button key={s} onClick={() => setFilterStatus(s)} style={{ ...smallBtnStyle(s === "all" ? "var(--ink-soft)" : s === "paid" ? "var(--paid)" : s === "due" ? "var(--brass)" : "var(--overdue)"), fontWeight: filterStatus === s ? 800 : 600, background: filterStatus === s ? (s === "all" ? "var(--paper-line)" : s === "paid" ? "var(--paid-bg)" : s === "due" ? "var(--due-bg)" : "var(--overdue-bg)") : "transparent", fontSize: 12, padding: "7px 12px" }}>
                {s === "all" ? "Sab" : s === "paid" ? "Bhare" : s === "due" ? "Baaki" : "Der Se"}
              </button>
            ))}
            <button onClick={openAddForm} style={{ ...addBtnStyle, marginLeft: "auto" }}>+ Naya Kirayedar</button>
          </div>

          {loading && <div style={{ textAlign: "center", padding: "60px 20px", color: "var(--ink-soft)" }}>Load ho raha hai...</div>}
          {!loading && tenants.length === 0 && <div style={{ textAlign: "center", padding: "60px 20px", color: "var(--ink-soft)", border: "1px dashed var(--paper-line)", borderRadius: 4 }}>Abhi tak koi kirayedar nahi joda gaya.</div>}
          {!loading && filteredTenants.length === 0 && tenants.length > 0 && <div style={{ textAlign: "center", padding: "40px 20px", color: "var(--ink-soft)", border: "1px dashed var(--paper-line)", borderRadius: 4 }}>Koi kirayedar nahi mila. Search ya filter badlein.</div>}

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {filteredTenants.map((t, i) => {
              const status = getStatus(t);
              const meta = STATUS_META[status];
              return (
                <div key={t.id} style={rowStyle}>
                  <div style={{ display: "flex", gap: 14, alignItems: "center", flex: 1, minWidth: 0, flexWrap: "wrap" }}>
                    <div className="mono" style={{ color: "var(--margin-red)", fontWeight: 700, width: 26, flexShrink: 0 }}>{String(i + 1).padStart(2, "0")}</div>
                    <div style={{ minWidth: 120 }}>
                      <div style={{ fontWeight: 600 }}>{t.name}</div>
                      <div style={{ fontSize: 13, color: "var(--ink-soft)" }} className="mono">{t.phone || "—"}</div>
                    </div>
                    <div style={{ minWidth: 90 }}>
                      <div style={{ fontSize: 11, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Dukaan</div>
                      <div style={{ fontWeight: 600 }}>{t.shopNo}</div>
                    </div>
                    <div style={{ minWidth: 90 }}>
                      <div style={{ fontSize: 11, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Kiraya</div>
                      <div className="mono" style={{ fontWeight: 700 }}>Rs.{Number(t.rentAmount).toLocaleString("en-IN")}</div>
                    </div>
                    <div style={{ minWidth: 100 }}>
                      <div style={{ fontSize: 11, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Aakhri Bhugtan</div>
                      <div className="mono" style={{ fontSize: 12 }}>{formatDate(t.lastPaidDate)}</div>
                    </div>
                    <div style={{ minWidth: 100 }}>
                      <span style={{ ...badgeStyle, background: `var(--${meta.cls}-bg)`, color: `var(--${meta.cls})` }}>{meta.label}</span>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexShrink: 0, flexWrap: "wrap" }}>
                    <button onClick={() => openReceipt(t)} style={smallBtnStyle("var(--paid)")}>Rasid</button>
                    {t.phone && <button onClick={() => sendWhatsApp(t)} style={smallBtnStyle("#25d366")}>WhatsApp</button>}
                    <button onClick={() => openHistory(t)} style={smallBtnStyle("var(--brass)")}>History</button>
                    <button onClick={() => openEditForm(t)} style={smallBtnStyle("var(--ink-soft)")}>Edit</button>
                    <button onClick={() => deleteTenant(t.id)} style={smallBtnStyle("var(--overdue)")}>Hatao</button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {formOpen && (
          <div style={overlayStyle} onClick={() => setFormOpen(false)}>
            <form onSubmit={submitForm} style={modalStyle} onClick={(e) => e.stopPropagation()}>
              <h2 className="display" style={{ marginTop: 0, fontSize: 24 }}>{editingId ? "Kirayedar Ki Jaankari Badlein" : "Naya Kirayedar"}</h2>
              <Field label="Naam"><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={inputStyle} /></Field>
              <Field label="Mobile Number"><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} style={inputStyle} placeholder="98xxxxxxxx" /></Field>
              <Field label="Dukaan Number / Naam"><input required value={form.shopNo} onChange={(e) => setForm({ ...form, shopNo: e.target.value })} style={inputStyle} placeholder="e.g. Shop 4" /></Field>
              <div style={{ display: "flex", gap: 12 }}>
                <Field label="Kiraya (Rs.)" style={{ flex: 1 }}><input required type="number" min="0" value={form.rentAmount} onChange={(e) => setForm({ ...form, rentAmount: e.target.value })} style={inputStyle} /></Field>
                <Field label="Due Tareek" style={{ flex: 1 }}><input required type="number" min="1" max="31" value={form.dueDay} onChange={(e) => setForm({ ...form, dueDay: e.target.value })} style={inputStyle} /></Field>
              </div>
              <Field label="Note (optional)"><input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} style={inputStyle} /></Field>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 18 }}>
                <button type="button" onClick={() => setFormOpen(false)} style={smallBtnStyle("var(--ink-soft)")}>Cancel</button>
                <button type="submit" disabled={saving} style={addBtnStyle}>{saving ? "Save ho raha hai..." : editingId ? "Save Karein" : "Jodein"}</button>
              </div>
            </form>
          </div>
        )}

        {receiptTenant && (
          <div style={overlayStyle} onClick={() => setReceiptFor(null)}>
            <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
              <h2 className="display" style={{ marginTop: 0, fontSize: 24 }}>Rasid Banayein — {receiptTenant.name}</h2>
              <Field label="Rakam Mili (Rs.)"><input type="number" value={receiptAmount} onChange={(e) => setReceiptAmount(e.target.value)} style={inputStyle} /></Field>
              <Field label="Payment Ki Tareek"><input type="date" value={receiptDate} onChange={(e) => setReceiptDate(e.target.value)} style={inputStyle} /></Field>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 18 }}>
                <button type="button" onClick={() => setReceiptFor(null)} style={smallBtnStyle("var(--ink-soft)")}>Cancel</button>
                <button type="button" disabled={saving} onClick={confirmAndPrint} style={addBtnStyle}>{saving ? "Save ho raha hai..." : "Bhara Maano aur Print Karein"}</button>
              </div>
            </div>
          </div>
        )}

        {historyFor && (
          <div style={overlayStyle} onClick={() => setHistoryFor(null)}>
            <div style={{ ...modalStyle, maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
                <h2 className="display" style={{ margin: 0, fontSize: 22 }}>{historyFor.name} — Payment History</h2>
                <button onClick={() => setHistoryFor(null)} style={{ ...smallBtnStyle("var(--ink-soft)"), padding: "4px 10px" }}>X</button>
              </div>
              {historyLoading ? (
                <div style={{ textAlign: "center", padding: "30px 0", color: "var(--ink-soft)" }}>Load ho raha hai...</div>
              ) : payments.length === 0 ? (
                <div style={{ textAlign: "center", padding: "30px 0", color: "var(--ink-soft)" }}>Abhi tak koi payment nahi mili.</div>
              ) : (
                <div style={{ maxHeight: 340, overflowY: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid var(--paper-line)" }}>
                        <th style={{ textAlign: "left", padding: "6px 8px", color: "var(--ink-soft)", fontWeight: 600, fontSize: 11, textTransform: "uppercase" }}>Rasid #</th>
                        <th style={{ textAlign: "left", padding: "6px 8px", color: "var(--ink-soft)", fontWeight: 600, fontSize: 11, textTransform: "uppercase" }}>Tareek</th>
                        <th style={{ textAlign: "right", padding: "6px 8px", color: "var(--ink-soft)", fontWeight: 600, fontSize: 11, textTransform: "uppercase" }}>Rakam</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map((p) => (
                        <tr key={p.id} style={{ borderBottom: "1px solid var(--paper-line)" }}>
                          <td style={{ padding: "8px 8px" }} className="mono">#{p.receipt_no || "—"}</td>
                          <td style={{ padding: "8px 8px" }}>{formatDate(p.paid_date)}</td>
                          <td style={{ padding: "8px 8px", textAlign: "right", fontWeight: 700 }} className="mono">Rs.{Number(p.amount).toLocaleString("en-IN")}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr style={{ borderTop: "2px double var(--ink)" }}>
                        <td colSpan={2} style={{ padding: "8px 8px", fontWeight: 700, fontSize: 12, color: "var(--ink-soft)" }}>Kul Mila</td>
                        <td style={{ padding: "8px 8px", textAlign: "right", fontWeight: 800 }} className="mono">Rs.{payments.reduce((s, p) => s + Number(p.amount), 0).toLocaleString("en-IN")}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {receiptTenant && (
        <div className="print-only">
          <Receipt tenant={receiptTenant} amount={receiptAmount} date={receiptDate} receiptNo={receiptNo} />
        </div>
      )}
    </>
  );
}

function Field({ label, children, style }) {
  return (
    <label style={{ display: "block", marginBottom: 14, ...style }}>
      <div style={{ fontSize: 12, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 5 }}>{label}</div>
      {children}
    </label>
  );
}

function Receipt({ tenant, amount, date, receiptNo }) {
  return (
    <div style={{ width: "640px", margin: "40px auto", padding: "40px 46px", border: "2px solid #24303d", fontFamily: "'Inter', sans-serif", color: "#24303d", position: "relative", background: "#fff" }}>
      <div style={{ position: "absolute", top: 36, right: 40, transform: "rotate(-14deg)", border: "3px solid #b5433d", color: "#b5433d", fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, fontSize: 22, padding: "6px 18px", letterSpacing: "0.1em", opacity: 0.85 }}>BHARA GAYA</div>
      <div style={{ textAlign: "center", borderBottom: "3px double #24303d", paddingBottom: 14, marginBottom: 20 }}>
        <div style={{ fontFamily: "'Rozha One', serif", fontSize: 30 }}>Kiraya Rasid</div>
        <div style={{ fontSize: 12, letterSpacing: "0.14em", color: "#5b6472", textTransform: "uppercase" }}>Rent Receipt</div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 20, fontFamily: "'JetBrains Mono', monospace" }}>
        <span>Rasid No. #{receiptNo}</span>
        <span>Tareek: {formatDate(date)}</span>
      </div>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 15 }}>
        <tbody>
          <ReceiptRow label="Kirayedar Ka Naam" value={tenant.name} />
          <ReceiptRow label="Mobile Number" value={tenant.phone || "—"} />
          <ReceiptRow label="Dukaan" value={tenant.shopNo} />
          <ReceiptRow label="Mahine Ka Kiraya" value={`Rs.${Number(tenant.rentAmount).toLocaleString("en-IN")}`} />
          <ReceiptRow label="Is Baar Mili Rakam" value={`Rs.${Number(amount).toLocaleString("en-IN")}`} bold />
        </tbody>
      </table>
      <div style={{ marginTop: 50, fontSize: 13 }}>Malik Ke Hastakshar: ______________________</div>
    </div>
  );
}

function ReceiptRow({ label, value, bold }) {
  return (
    <tr>
      <td style={{ padding: "9px 0", color: "#5b6472", borderBottom: "1px solid #d8cba8", width: "50%" }}>{label}</td>
      <td style={{ padding: "9px 0", borderBottom: "1px solid #d8cba8", fontWeight: bold ? 700 : 500, textAlign: "right" }}>{value}</td>
    </tr>
  );
}

const rowStyle = { display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--card)", border: "1px solid var(--paper-line)", borderRadius: 3, padding: "14px 18px", boxShadow: "var(--shadow)", flexWrap: "wrap", gap: 12 };
const badgeStyle = { display: "inline-block", padding: "3px 10px", borderRadius: 3, fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" };
const addBtnStyle = { background: "var(--ink)", color: "#fff", border: "none", borderRadius: 3, padding: "10px 18px", fontSize: 14, fontWeight: 600, cursor: "pointer" };
function smallBtnStyle(color) { return { background: "transparent", border: `1px solid ${color}`, color, borderRadius: 3, padding: "8px 12px", fontSize: 13, fontWeight: 600, cursor: "pointer" }; }
const overlayStyle = { position: "fixed", inset: 0, background: "rgba(36,48,61,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 50 };
const modalStyle = { background: "var(--card)", borderRadius: 4, padding: "28px 30px", width: "100%", maxWidth: 440, boxShadow: "0 20px 60px rgba(0,0,0,0.25)", maxHeight: "90vh", overflowY: "auto" };
const inputStyle = { width: "100%", padding: "9px 11px", border: "1px solid var(--paper-line)", borderRadius: 3, fontSize: 14, fontFamily: "inherit", background: "var(--card)", color: "var(--ink)" };

export default function Home() {
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    if (!SUPABASE_CONFIGURED) { setSession(null); return; }
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => { setSession(newSession); });
    return () => listener.subscription.unsubscribe();
  }, []);

  if (!SUPABASE_CONFIGURED) {
    return (
      <div style={{ maxWidth: 640, margin: "80px auto", padding: 24, textAlign: "center" }}>
        <h1 className="display" style={{ fontSize: 28 }}>Supabase Jodna Baaki Hai</h1>
        <p style={{ color: "var(--ink-soft)", lineHeight: 1.6 }}>
          Ye app chalane ke liye NEXT_PUBLIC_SUPABASE_URL aur NEXT_PUBLIC_SUPABASE_ANON_KEY environment variables set karein.
        </p>
      </div>
    );
  }
  if (session === undefined) return <div style={{ textAlign: "center", padding: "100px 20px", color: "var(--ink-soft)" }}>Check ho raha hai...</div>;
  if (!session) return <Login onSignedIn={(s) => setSession(s)} />;
  return <Dashboard onSignOut={() => supabase.auth.signOut()} />;
}

function Login({ onSignedIn }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault(); setBusy(true); setError(null);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) { setError("Email ya password galat hai."); } else { onSignedIn(data.session); }
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <form onSubmit={handleSubmit} style={{ ...modalStyle, maxWidth: 380 }}>
        <div style={{ color: "var(--margin-red)", fontFamily: "'JetBrains Mono', monospace", fontSize: 12, letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 6 }}>Kiraya Khata</div>
        <h2 className="display" style={{ marginTop: 0, marginBottom: 20, fontSize: 26 }}>Login Karein</h2>
        {error && <div style={{ background: "var(--overdue-bg)", color: "var(--overdue)", padding: "9px 12px", borderRadius: 3, marginBottom: 14, fontSize: 13 }}>{error}</div>}
        <Field label="Email"><input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} style={inputStyle} autoFocus /></Field>
        <Field label="Password"><input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} style={inputStyle} /></Field>
        <button type="submit" disabled={busy} style={{ ...addBtnStyle, width: "100%", marginTop: 10 }}>{busy ? "Check ho raha hai..." : "Login"}</button>
      </form>
    </div>
  );
}
