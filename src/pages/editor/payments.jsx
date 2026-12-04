import { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Plus, Search, Pencil, Trash2, Receipt, Wallet, Users } from "lucide-react";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { useToast } from "../../context/toast";
import { getFamilyData, getCategoryData, getExpenseData, getAllPaymentEntries } from "../../api/expensesApi";
import { formatCurrency } from "../../utils/format";
import { useEntryMutations } from "../../hooks/useEntryMutations";
import StatTile from "../../components/StatTile";
import DonutChart from "../../components/DonutChart";
import Sheet from "../../components/Sheet";
import { BadgeList } from "../../components/BadgeList";

const TABS = ["All Payments", "By Child", "By Category", "By Contributor"];

function today() {
  return new Date().toISOString().slice(0, 10);
}

export default function Payments() {
  useDocumentTitle("Payments");
  const { payload: rawData, setPayload: setRawData } = useOutletContext();
  const { showToast } = useToast();

  const { children, payers } = useMemo(() => getFamilyData(rawData || {}), [rawData]);
  const categories = useMemo(() => getCategoryData(rawData || {}), [rawData]);
  const expenses = useMemo(() => getExpenseData(rawData || {}), [rawData]);
  const payments = useMemo(() => getAllPaymentEntries(rawData || {}), [rawData]);
  const childMap = useMemo(() => new Map(children.map((c) => [c.id, c])), [children]);

  // Keep a ref to the latest payload so a deferred action (the delete toast's
  // Undo) never operates on a stale pre-deletion snapshot — same pattern as
  // the dashboard's entry mutations.
  const rawDataRef = useRef(rawData);
  rawDataRef.current = rawData;

  const { mutateEntries } = useEntryMutations(
    () => rawDataRef.current?.expenses || [],
    (nextExpenses) => setRawData({ ...rawDataRef.current, expenses: nextExpenses })
  );

  const [activeTab, setActiveTab] = useState(TABS[0]);
  const [search, setSearch] = useState("");
  const [childFilter, setChildFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [payerFilter, setPayerFilter] = useState("all");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null); // null = add mode
  const [form, setForm] = useState(null);

  // Inline two-step delete, matching the confirm pattern used on every other
  // editor page: first click arms ("Confirm?"), second removes. Auto-disarms
  // after a few seconds so it never gets stuck.
  const [pendingDeleteId, setPendingDeleteId] = useState(null);
  const deleteTimer = useRef(null);
  useEffect(() => () => clearTimeout(deleteTimer.current), []);

  const filteredPayments = useMemo(() => {
    return payments
      .filter((p) => (search ? `${p.description} ${p.expenseName}`.toLowerCase().includes(search.toLowerCase()) : true))
      .filter((p) => (childFilter === "all" ? true : p.childIds.includes(childFilter)))
      .filter((p) => (categoryFilter === "all" ? true : p.category === categoryFilter))
      .filter((p) => (payerFilter === "all" ? true : p.payerId === payerFilter))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }, [payments, search, childFilter, categoryFilter, payerFilter]);

  const resetFilters = () => {
    setSearch("");
    setChildFilter("all");
    setCategoryFilter("all");
    setPayerFilter("all");
  };

  const thisMonth = today().slice(0, 7);
  const totalPaidThisMonth = payments.filter((p) => p.date.startsWith(thisMonth)).reduce((sum, p) => sum + p.amount, 0);
  const contributorsCount = new Set(payments.map((p) => p.payerId).filter(Boolean)).size;

  const byChildTotals = useMemo(() => {
    const totals = new Map();
    payments.forEach((p) => {
      const share = p.amount / (p.childIds.length || 1);
      p.childIds.forEach((childId) => totals.set(childId, (totals.get(childId) || 0) + share));
    });
    return Array.from(totals.entries()).map(([childId, value]) => ({
      label: childMap.get(childId)?.name || childId,
      value,
      color: childMap.get(childId)?.color || "#9ca3af",
    }));
  }, [payments, childMap]);

  const byCategoryTotals = useMemo(() => {
    const totals = new Map();
    payments.forEach((p) => totals.set(p.category, (totals.get(p.category) || 0) + p.amount));
    const categoryMap = new Map(categories.map((c) => [c.name, c]));
    return Array.from(totals.entries())
      .map(([name, value]) => ({ label: name, value, color: categoryMap.get(name)?.color || "#9ca3af" }))
      .sort((a, b) => b.value - a.value);
  }, [payments, categories]);

  const byContributorTotals = useMemo(() => {
    const totals = new Map();
    payments.forEach((p) => totals.set(p.payerId || "unattributed", (totals.get(p.payerId || "unattributed") || 0) + p.amount));
    return Array.from(totals.entries()).map(([payerId, value]) => ({
      payerId,
      name: payerId === "unattributed" ? "Unattributed" : payers.find((p) => p.id === payerId)?.name || "Unknown",
      color: payers.find((p) => p.id === payerId)?.color,
      value,
    }));
  }, [payments, payers]);

  const maxCategoryValue = Math.max(...byCategoryTotals.map((c) => c.value), 1);

  const openAddPayment = () => {
    setEditingPayment(null);
    setForm({ expenseIndex: expenses.length > 0 ? 0 : null, date: today(), description: "", amount: "", payerId: "" });
    setSheetOpen(true);
  };

  const openEditPayment = (payment) => {
    setEditingPayment(payment);
    setForm({
      expenseIndex: payment.expenseIndex,
      date: payment.date,
      description: payment.description,
      amount: String(payment.amount),
      payerId: payment.payerId || "",
    });
    setSheetOpen(true);
  };

  const formValid = Boolean(form) && form.expenseIndex !== null && form.description.trim() && Number.isFinite(Number(form.amount)) && Number(form.amount) >= 0;

  const savePayment = () => {
    if (!formValid) return;
    const entry = { date: form.date || today(), description: form.description.trim(), amount: Number(form.amount), payerId: form.payerId || null };
    if (editingPayment) {
      // The expense may have changed — remove from the old one and add to the new one.
      if (editingPayment.expenseIndex === form.expenseIndex) {
        mutateEntries(form.expenseIndex, (entries) => entries.map((e, i) => (i === editingPayment.entryIndex ? entry : e)));
      } else {
        mutateEntries(editingPayment.expenseIndex, (entries) => entries.filter((_, i) => i !== editingPayment.entryIndex));
        mutateEntries(form.expenseIndex, (entries) => [...entries, entry]);
      }
    } else {
      mutateEntries(form.expenseIndex, (entries) => [...entries, entry]);
    }
  };

  const deletePayment = (payment) => {
    mutateEntries(payment.expenseIndex, (entries) => entries.filter((_, i) => i !== payment.entryIndex));
    showToast({
      message: "Payment deleted",
      actionLabel: "Undo",
      onAction: () =>
        mutateEntries(payment.expenseIndex, (entries) => {
          const next = [...entries];
          next.splice(Math.min(payment.entryIndex, next.length), 0, {
            date: payment.date,
            description: payment.description,
            amount: payment.amount,
            payerId: payment.payerId,
          });
          return next;
        }),
    });
  };

  const handleDeleteClick = (payment) => {
    if (deleteTimer.current) clearTimeout(deleteTimer.current);
    if (pendingDeleteId === payment.id) {
      setPendingDeleteId(null);
      deletePayment(payment);
    } else {
      setPendingDeleteId(payment.id);
      deleteTimer.current = setTimeout(() => setPendingDeleteId(null), 3500);
    }
  };

  return (
    <div className="container-fluid p-0">
      {/* Top Header Row */}
      <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-sm-between gap-2 mb-3 mb-md-4">
        <div>
          <h1 className="h3 fw-bold mb-1 text-dark">Payments</h1>
          <p className="text-muted small mb-0">Track actual payments made towards your expenses.</p>
        </div>
        <button type="button" className="btn btn-dark btn-sm d-flex align-items-center gap-1 px-3 py-2 fw-semibold rounded-3 shadow-sm text-nowrap flex-shrink-0" onClick={openAddPayment} disabled={expenses.length === 0}>
          <Plus size={16} />
          <span>Add payment</span>
        </button>
      </div>

      {/* Stat tiles */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-lg-4">
          <StatTile icon={<Wallet size={20} />} label="Total Paid (This Month)" value={formatCurrency(totalPaidThisMonth)} color="primary" />
        </div>
        <div className="col-12 col-sm-6 col-lg-4">
          <StatTile icon={<Receipt size={20} />} label="Total Payments" value={payments.length} color="info" />
        </div>
        <div className="col-12 col-lg-4">
          <StatTile icon={<Users size={20} />} label="Contributors" value={contributorsCount} color="success" />
        </div>
      </div>

      {/* Donut + category bars */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-lg-5">
          <div className="card border-0 shadow-sm rounded-4 bg-white h-100">
            <div className="card-body p-3">
              <h2 className="h6 fw-bold mb-3">Payments by Child</h2>
              {byChildTotals.length > 0 ? (
                <div className="d-flex align-items-center gap-3">
                  <DonutChart data={byChildTotals} centerLabel="paid" />
                  <div className="d-flex flex-column gap-1 small flex-grow-1">
                    {byChildTotals.map((c) => (
                      <div key={c.label} className="d-flex align-items-center justify-content-between">
                        <span className="d-flex align-items-center gap-2">
                          <span className="rounded-circle flex-shrink-0" style={{ width: 8, height: 8, backgroundColor: c.color }} />
                          {c.label}
                        </span>
                        <span>{formatCurrency(c.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-muted small">No payments recorded yet.</div>
              )}
            </div>
          </div>
        </div>
        <div className="col-12 col-lg-7">
          <div className="card border-0 shadow-sm rounded-4 bg-white h-100">
            <div className="card-body p-3">
              <h2 className="h6 fw-bold mb-3">Payments by Category</h2>
              <div className="d-flex flex-column gap-2">
                {byCategoryTotals.map((c) => (
                  <div key={c.label}>
                    <div className="d-flex align-items-center justify-content-between small mb-1">
                      <span>{c.label}</span>
                      <span className="fw-semibold">{formatCurrency(c.value)}</span>
                    </div>
                    <div className="progress" style={{ height: "8px" }}>
                      <div className="progress-bar" style={{ width: `${(c.value / maxCategoryValue) * 100}%`, backgroundColor: c.color }} />
                    </div>
                  </div>
                ))}
                {byCategoryTotals.length === 0 && <div className="text-muted small">No payments recorded yet.</div>}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs + filters + table */}
      <div className="card border-0 shadow-sm rounded-4 bg-white">
        <div className="card-body p-3">
          <div className="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
            <div className="btn-group btn-group-sm flex-wrap" role="group" aria-label="Payments view">
              {TABS.map((tab) => (
                <button key={tab} type="button" className={`btn ${activeTab === tab ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setActiveTab(tab)}>
                  {tab}
                </button>
              ))}
            </div>
            <div className="input-group input-group-sm" style={{ maxWidth: "220px" }}>
              <span className="input-group-text"><Search size={14} /></span>
              <input type="text" className="form-control" placeholder="Search payments..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>

          {activeTab === "All Payments" && (
            <>
              <div className="row g-2 align-items-end mb-3">
                <div className="col-6 col-md-3">
                  <label className="form-label small text-muted mb-1">For child</label>
                  <select className="form-select form-select-sm" value={childFilter} onChange={(e) => setChildFilter(e.target.value)}>
                    <option value="all">All children</option>
                    {children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label small text-muted mb-1">Category</label>
                  <select className="form-select form-select-sm" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                    <option value="all">All categories</option>
                    {categories.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                  </select>
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label small text-muted mb-1">Paid by</label>
                  <select className="form-select form-select-sm" value={payerFilter} onChange={(e) => setPayerFilter(e.target.value)}>
                    <option value="all">All contributors</option>
                    {payers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div className="col-6 col-md-3">
                  <button type="button" className="btn btn-sm btn-outline-secondary w-100" onClick={resetFilters}>
                    Reset
                  </button>
                </div>
              </div>

              <div className="table-responsive">
                <table className="table table-sm align-middle mb-0">
                  <thead>
                    <tr className="text-uppercase text-muted" style={{ fontSize: "0.7rem" }}>
                      <th>Date</th>
                      <th>Description</th>
                      <th>Category</th>
                      <th>Child</th>
                      <th>Paid by</th>
                      <th className="text-end">Amount</th>
                      <th style={{ width: "70px" }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPayments.map((p) => (
                      <tr key={p.id}>
                        <td className="text-nowrap">{p.date}</td>
                        <td>{p.description}</td>
                        <td>
                          <BadgeList items={[{ key: p.category, label: p.category, color: p.categoryColor }]} />
                        </td>
                        <td>
                          <BadgeList
                            items={p.childIds.map((id) => ({
                              key: id,
                              label: childMap.get(id)?.name || id,
                              color: childMap.get(id)?.color,
                            }))}
                          />
                        </td>
                        <td>
                          {p.payerId ? (
                            <BadgeList items={[{ key: p.payerId, label: p.payerName, color: p.payerColor }]} />
                          ) : (
                            <span className="text-muted fst-italic small">{p.payerName}</span>
                          )}
                        </td>
                        <td className="text-end fw-semibold">{formatCurrency(p.amount)}</td>
                        <td className="text-end">
                          <div className="d-flex justify-content-end gap-1">
                            <button type="button" className="btn btn-sm btn-link text-secondary p-0 icon-btn" aria-label="Edit payment" onClick={() => openEditPayment(p)}>
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              className={`btn btn-sm rounded-3 ${pendingDeleteId === p.id ? "btn-danger px-2 py-0" : "btn-link text-danger p-0 icon-btn"}`}
                              aria-label={pendingDeleteId === p.id ? "Confirm delete payment" : "Delete payment"}
                              onClick={() => handleDeleteClick(p)}
                            >
                              {pendingDeleteId === p.id ? (
                                <span className="fw-semibold" style={{ fontSize: "0.7rem" }}>
                                  Confirm?
                                </span>
                              ) : (
                                <Trash2 size={15} />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredPayments.length === 0 && <div className="text-muted small py-3 text-center">No payments match these filters.</div>}
              </div>
            </>
          )}

          {activeTab === "By Child" && (
            <div className="d-flex flex-column gap-2">
              {byChildTotals.map((c) => (
                <div key={c.label} className="d-flex align-items-center justify-content-between p-2 border rounded-3">
                  <BadgeList items={[{ key: c.label, label: c.label, color: c.color }]} />
                  <span className="fw-semibold">{formatCurrency(c.value)}</span>
                </div>
              ))}
              {byChildTotals.length === 0 && <div className="text-muted small">No payments recorded yet.</div>}
            </div>
          )}

          {activeTab === "By Category" && (
            <div className="d-flex flex-column gap-2">
              {byCategoryTotals.map((c) => (
                <div key={c.label} className="d-flex align-items-center justify-content-between p-2 border rounded-3">
                  <BadgeList items={[{ key: c.label, label: c.label, color: c.color }]} />
                  <span className="fw-semibold">{formatCurrency(c.value)}</span>
                </div>
              ))}
              {byCategoryTotals.length === 0 && <div className="text-muted small">No payments recorded yet.</div>}
            </div>
          )}

          {activeTab === "By Contributor" && (
            <div className="d-flex flex-column gap-2">
              {byContributorTotals.map((c) => (
                <div key={c.payerId} className="d-flex align-items-center justify-content-between p-2 border rounded-3">
                  {c.payerId === "unattributed" ? (
                    <span className="fst-italic text-muted small">{c.name}</span>
                  ) : (
                    <BadgeList items={[{ key: c.payerId, label: c.name, color: c.color }]} />
                  )}
                  <span className="fw-semibold">{formatCurrency(c.value)}</span>
                </div>
              ))}
              {byContributorTotals.length === 0 && <div className="text-muted small">No payments recorded yet.</div>}
            </div>
          )}
        </div>
      </div>

      {sheetOpen && (
        <Sheet title={editingPayment ? "Edit payment" : "Add payment"} onClose={() => setSheetOpen(false)} width={460}>
          {({ close }) => (
            <div className="d-flex flex-column gap-2 px-3 pb-3">
              <div>
                <label className="form-label small text-muted mb-1">Expense</label>
                <select className="form-select form-select-sm" value={form?.expenseIndex ?? ""} onChange={(e) => setForm((f) => ({ ...f, expenseIndex: Number(e.target.value) }))}>
                  {expenses.map((exp, i) => (
                    <option key={i} value={i}>{exp.emoji} {exp.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label small text-muted mb-1">Date</label>
                <input type="date" className="form-control form-control-sm" value={form?.date || ""} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
              </div>
              <div>
                <label className="form-label small text-muted mb-1">Description</label>
                <input type="text" className="form-control form-control-sm" placeholder="Description" value={form?.description || ""} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
              </div>
              <div>
                <label className="form-label small text-muted mb-1">Paid by</label>
                <select className="form-select form-select-sm" value={form?.payerId || ""} onChange={(e) => setForm((f) => ({ ...f, payerId: e.target.value }))}>
                  <option value="">Unattributed</option>
                  {payers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label small text-muted mb-1">Amount</label>
                <div className="input-group input-group-sm">
                  <span className="input-group-text">£</span>
                  <input type="number" step="0.01" min="0" className="form-control" value={form?.amount || ""} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} />
                </div>
              </div>
              <div className="d-flex justify-content-end gap-2 mt-2">
                <button type="button" className="btn btn-light border" onClick={close}>Cancel</button>
                <button type="button" className="btn btn-primary" disabled={!formValid} onClick={() => { savePayment(); close(); }}>
                  {editingPayment ? "Save changes" : "Add payment"}
                </button>
              </div>
            </div>
          )}
        </Sheet>
      )}
    </div>
  );
}
