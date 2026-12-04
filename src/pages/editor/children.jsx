import { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import {
  Plus,
  Trash2,
  Pencil,
  ChevronLeft,
  ChevronRight,
  Wallet,
  CalendarDays,
  Receipt,
  PieChart,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { useToast } from "../../context/toast";
import {
  getFamilyData,
  getCategoryData,
  getExpenseData,
  getActiveExpensesPayload,
  getAllPaymentEntries,
  getChildPayerBreakdown,
  GetChildTotalsWithNames,
} from "../../api/expensesApi";
import { generateId, generateInitial } from "../../utils/familyIds";
import { formatCurrency } from "../../utils/format";
import StatTile from "../../components/StatTile";
import DonutChart from "../../components/DonutChart";

const TABS = ["Overview", "Expenses", "Payments", "Contributions", "History"];

export default function Children() {
  useDocumentTitle("Children");
  const { payload: rawData, setPayload: setRawData } = useOutletContext();
  const { showToast } = useToast();

  const family = rawData?.family || { children: [], payers: [] };
  const children = family.children || [];
  // "Current" totals (monthly cost, share, breakdowns) only count active
  // expenses — same rule Dashboard uses — so a child's numbers agree across
  // pages. Logged payment history stays unfiltered: a past payment on a since-
  // ended expense is still a real historical record, not a current total.
  const activePayload = useMemo(() => getActiveExpensesPayload(rawData || {}), [rawData]);
  const expenses = useMemo(() => getExpenseData(activePayload), [activePayload]);
  const categories = useMemo(() => getCategoryData(rawData || {}), [rawData]);
  const childTotals = useMemo(() => GetChildTotalsWithNames(activePayload), [activePayload]);
  const childPayerBreakdown = useMemo(() => getChildPayerBreakdown(activePayload), [activePayload]);
  const allPayments = useMemo(() => getAllPaymentEntries(rawData || {}), [rawData]);

  // Dashboard's child cards link here with ?child=<id> to preselect; once
  // consumed, drop it from the URL so subsequent in-page tab switches don't
  // keep overriding whatever the user picks next.
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedChildId = searchParams.get("child");
  const [selectedChildId, setSelectedChildId] = useState(
    () => requestedChildId || children[0]?.id || null
  );
  useEffect(() => {
    if (!selectedChildId && children.length > 0) setSelectedChildId(children[0].id);
  }, [children, selectedChildId]);
  useEffect(() => {
    if (!requestedChildId) return;
    if (children.some((c) => c.id === requestedChildId)) setSelectedChildId(requestedChildId);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("child");
      return next;
    }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedChildId]);

  const [activeTab, setActiveTab] = useState("Overview");
  const [editingChild, setEditingChild] = useState(false);

  // Inline two-step delete, matching the Family page's original pattern.
  const [pendingDeleteIndex, setPendingDeleteIndex] = useState(null);
  const deleteTimer = useRef(null);
  useEffect(() => () => clearTimeout(deleteTimer.current), []);

  const totalMonthlyCost = childTotals.reduce((sum, c) => sum + c.totalAmount, 0);
  const selectedIndex = children.findIndex((c) => c.id === selectedChildId);
  const selectedChild = children[selectedIndex];
  const selectedTotal = childTotals.find((c) => c.childId === selectedChildId)?.totalAmount || 0;
  const childExpenses = expenses.filter((e) => (e.children || []).includes(selectedChildId));
  const shareOfTotal = totalMonthlyCost > 0 ? (selectedTotal / totalMonthlyCost) * 100 : 0;

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.name, c])), [categories]);
  const categoryBreakdownForChild = useMemo(() => {
    const totals = new Map();
    childExpenses.forEach((exp) => {
      const perChild = exp.monthlyCost / (exp.children.length || 1);
      totals.set(exp.category, (totals.get(exp.category) || 0) + perChild);
    });
    return Array.from(totals.entries())
      .filter(([, value]) => value > 0)
      .map(([name, value]) => ({ label: name, value, color: categoryMap.get(name)?.color || "#9ca3af" }));
  }, [childExpenses, categoryMap]);

  const childPayers = childPayerBreakdown.find((c) => c.childId === selectedChildId)?.payers || [];

  const childPayments = useMemo(
    () => allPayments.filter((p) => p.childIds.includes(selectedChildId)).sort((a, b) => (a.date < b.date ? 1 : -1)),
    [allPayments, selectedChildId]
  );

  const thisMonth = new Date().toISOString().slice(0, 7);
  const paidThisMonth = childPayments
    .filter((p) => p.date.startsWith(thisMonth))
    .reduce((sum, p) => sum + p.amount / (expenses.find((e) => e.name === p.expenseName)?.children.length || 1), 0);
  // Not a due-date tracker — there's no concept of a payment being "due" in
  // this app, only logged entries. This just compares what's been logged this
  // month against the recurring monthly cost (same basis as Dashboard).
  const notYetLogged = Math.max(selectedTotal - paidThisMonth, 0);
  const coverage = selectedTotal > 0 ? Math.min((paidThisMonth / selectedTotal) * 100, 100) : 0;

  const goToChild = (delta) => {
    const next = (selectedIndex + delta + children.length) % children.length;
    setSelectedChildId(children[next]?.id);
    setEditingChild(false);
  };

  const updateChild = (field, value) => {
    const updated = [...children];
    const current = updated[selectedIndex];
    if (field === "name") {
      updated[selectedIndex] = { ...current, name: value, id: current.id, initial: current.initial || generateInitial(value) };
    } else {
      updated[selectedIndex] = { ...current, [field]: value };
    }
    setRawData({ ...rawData, family: { ...family, children: updated } });
  };
  // Name edits intentionally keep the existing id (unlike Contributors) since
  // a child's id is referenced by every expense's `children` array —
  // regenerating it on rename would silently orphan all of them.

  const handleAddChild = () => {
    const defaultName = "New Child";
    const newChild = { id: generateId(defaultName + Date.now()), name: defaultName, initial: generateInitial(defaultName), color: "#2563eb" };
    setRawData({ ...rawData, family: { ...family, children: [...children, newChild] } });
    setSelectedChildId(newChild.id);
    setActiveTab("Overview");
    // Jump straight into naming the new child instead of leaving them as
    // "New Child" until the user notices and clicks Edit separately.
    setEditingChild(true);
  };

  const handleDeleteChild = () => {
    const removed = children[selectedIndex];
    const updated = children.filter((_, i) => i !== selectedIndex);
    setRawData({ ...rawData, family: { ...family, children: updated } });
    setSelectedChildId(updated[0]?.id || null);
    setEditingChild(false);
    showToast({
      message: `Removed ${removed?.name || "child"}`,
      actionLabel: "Undo",
      onAction: () =>
        setRawData((prev) => {
          const list = [...(prev?.family?.children || [])];
          list.splice(Math.min(selectedIndex, list.length), 0, removed);
          return { ...prev, family: { ...prev.family, children: list } };
        }),
    });
  };

  const handleDeleteChildClick = () => {
    if (deleteTimer.current) clearTimeout(deleteTimer.current);
    if (pendingDeleteIndex === selectedIndex) {
      setPendingDeleteIndex(null);
      handleDeleteChild();
    } else {
      setPendingDeleteIndex(selectedIndex);
      deleteTimer.current = setTimeout(() => setPendingDeleteIndex(null), 3500);
    }
  };

  if (children.length === 0) {
    return (
      <div className="container-fluid p-0">
        <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-sm-between gap-2 mb-3 mb-md-4">
          <div>
            <h1 className="h3 fw-bold mb-1 text-dark">Children</h1>
            <p className="text-muted small mb-0">A breakdown of each child's expenses, payments and contributions.</p>
          </div>
          <button type="button" className="btn btn-dark btn-sm d-flex align-items-center gap-1 px-3 py-2 fw-semibold rounded-3 shadow-sm" onClick={handleAddChild}>
            <Plus size={16} />
            <span>Add child</span>
          </button>
        </div>
        <div className="text-muted small p-3 text-center border rounded-4 bg-white">No children yet — add one to get started.</div>
      </div>
    );
  }

  return (
    <div className="container-fluid p-0">
      {/* Top Header Row */}
      <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-sm-between gap-2 mb-3 mb-md-4">
        <div>
          <h1 className="h3 fw-bold mb-1 text-dark">Children</h1>
          <p className="text-muted small mb-0">A breakdown of each child's expenses, payments and contributions.</p>
        </div>
        <button type="button" className="btn btn-dark btn-sm d-flex align-items-center gap-1 px-3 py-2 fw-semibold rounded-3 shadow-sm text-nowrap flex-shrink-0" onClick={handleAddChild}>
          <Plus size={16} />
          <span>Add child</span>
        </button>
      </div>

      {/* Child switcher */}
      <div className="d-flex align-items-center gap-2 mb-4">
        <button type="button" className="btn btn-light border rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 d-none d-sm-flex" style={{ width: "40px", height: "40px" }} onClick={() => goToChild(-1)} aria-label="Previous child" disabled={children.length < 2}>
          <ChevronLeft size={18} />
        </button>
        <div className="d-flex gap-2 overflow-x-auto flex-grow-1 pb-1" style={{ scrollSnapType: "x mandatory" }}>
          {children.map((child) => {
            const total = childTotals.find((c) => c.childId === child.id)?.totalAmount || 0;
            const isSelected = child.id === selectedChildId;
            return (
              <button
                key={child.id}
                type="button"
                className={`btn text-start d-flex align-items-center gap-2 px-3 py-2 rounded-4 flex-shrink-0 ${isSelected ? "border border-primary border-2 bg-white shadow-sm" : "border bg-white"}`}
                style={{ scrollSnapAlign: "start", minWidth: "160px" }}
                onClick={() => {
                  setSelectedChildId(child.id);
                  setEditingChild(false);
                }}
              >
                <span className="rounded-circle d-flex align-items-center justify-content-center text-white fw-bold flex-shrink-0" style={{ width: 36, height: 36, backgroundColor: child.color || "#2563eb" }}>
                  {child.initial || generateInitial(child.name || "")}
                </span>
                <span>
                  <div className="fw-semibold text-dark">{child.name}</div>
                  <div className="text-muted small">{formatCurrency(total)}/month</div>
                </span>
              </button>
            );
          })}
        </div>
        <button type="button" className="btn btn-light border rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 d-none d-sm-flex" style={{ width: "40px", height: "40px" }} onClick={() => goToChild(1)} aria-label="Next child" disabled={children.length < 2}>
          <ChevronRight size={18} />
        </button>
      </div>

      {selectedChild && (
        <>
          {/* Tab strip — Bootstrap's own nav-tabs component, not a hand-rolled
              lookalike: the active tab's border blends into the white panel
              below it, same connected look as the Bootstrap docs example. */}
          <ul className="nav nav-tabs flex-nowrap overflow-x-auto mb-4" role="tablist">
            {TABS.map((tab) => (
              <li key={tab} className="nav-item flex-shrink-0" role="presentation">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  className={`nav-link text-nowrap ${activeTab === tab ? "active" : ""}`}
                  onClick={() => setActiveTab(tab)}
                >
                  {tab}
                </button>
              </li>
            ))}
          </ul>

          {activeTab === "Overview" && (
            <>
              <div className="d-flex align-items-center justify-content-between mb-3">
                <h2 className="h5 fw-bold mb-0">{selectedChild.name}'s Overview</h2>
                <div className="d-flex gap-2">
                  <button type="button" className="btn btn-outline-secondary btn-sm d-flex align-items-center gap-1" onClick={() => setEditingChild((v) => !v)}>
                    <Pencil size={14} />
                    <span>Edit child</span>
                  </button>
                </div>
              </div>

              {editingChild && (
                <div className="card border-0 shadow-sm rounded-4 bg-white mb-4">
                  <div className="card-body p-3">
                    <div className="row g-2 align-items-center">
                      <div className="col-auto">
                        <input type="color" className="form-control form-control-color form-control-sm bg-white border" value={selectedChild.color || "#2563eb"} onChange={(e) => updateChild("color", e.target.value)} title="Choose badge color" />
                      </div>
                      <div className="col-auto">
                        <input type="text" maxLength={2} className="form-control form-control-sm text-center fw-bold bg-white" style={{ width: "45px" }} value={selectedChild.initial || generateInitial(selectedChild.name || "")} onChange={(e) => updateChild("initial", e.target.value)} title="Edit initial" />
                      </div>
                      <div className="col">
                        <input
                          type="text"
                          className="form-control form-control-sm fw-semibold bg-white"
                          placeholder="Child Name"
                          value={selectedChild.name || ""}
                          onChange={(e) => updateChild("name", e.target.value)}
                          autoFocus
                          onFocus={(e) => e.target.select()}
                        />
                      </div>
                      <div className="col-auto">
                        <button type="button" className={`btn btn-sm rounded-3 ${pendingDeleteIndex === selectedIndex ? "btn-danger px-2" : "btn-outline-danger p-2"}`} aria-label={pendingDeleteIndex === selectedIndex ? "Confirm delete child" : "Delete child"} onClick={handleDeleteChildClick}>
                          {pendingDeleteIndex === selectedIndex ? <span className="fw-semibold" style={{ fontSize: "0.7rem" }}>Confirm?</span> : <Trash2 size={14} />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="row g-3 mb-4">
                <div className="col-12 col-sm-6 col-lg-3">
                  <StatTile icon={<Wallet size={20} />} label="Monthly Cost" value={formatCurrency(selectedTotal)} color="primary" />
                </div>
                <div className="col-12 col-sm-6 col-lg-3">
                  <StatTile icon={<CalendarDays size={20} />} label="Annual Cost" value={formatCurrency(selectedTotal * 12)} color="info" />
                </div>
                <div className="col-12 col-sm-6 col-lg-3">
                  <StatTile icon={<Receipt size={20} />} label="Expenses" value={childExpenses.length} color="warning" />
                </div>
                <div className="col-12 col-sm-6 col-lg-3">
                  <StatTile icon={<PieChart size={20} />} label="Share of Total" value={`${shareOfTotal.toFixed(1)}%`} color="success" />
                </div>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-12 col-lg-6">
                  <div className="card border-0 shadow-sm rounded-4 bg-white h-100">
                    <div className="card-body p-3">
                      <div className="d-flex align-items-center justify-content-between mb-2">
                        <h3 className="h6 fw-bold mb-0">{selectedChild.name}'s Expenses</h3>
                        <button type="button" className="btn btn-sm btn-link p-0" onClick={() => setActiveTab("Expenses")}>
                          View all →
                        </button>
                      </div>
                      <div className="d-flex flex-column gap-2">
                        {childExpenses.slice(0, 6).map((exp, i) => (
                          <div key={i} className="d-flex align-items-center justify-content-between small py-1 border-bottom">
                            <span>{exp.emoji} {exp.name}</span>
                            <span className="fw-semibold">{formatCurrency(exp.monthlyCost)}/month</span>
                          </div>
                        ))}
                        {childExpenses.length === 0 && <div className="text-muted small">No expenses linked yet.</div>}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="col-12 col-lg-6">
                  <div className="card border-0 shadow-sm rounded-4 bg-white h-100">
                    <div className="card-body p-3">
                      <h3 className="h6 fw-bold mb-3">Spending by Category</h3>
                      {categoryBreakdownForChild.length > 0 ? (
                        <div className="d-flex align-items-center gap-3">
                          <DonutChart data={categoryBreakdownForChild} centerLabel="per month" size={140} />
                          <div className="d-flex flex-column gap-1 small flex-grow-1">
                            {categoryBreakdownForChild.map((c) => (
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
                        <div className="text-muted small">No spending recorded yet.</div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="row g-3">
                <div className="col-12 col-lg-6">
                  <div className="card border-0 shadow-sm rounded-4 bg-white h-100">
                    <div className="card-body p-3">
                      <h3 className="h6 fw-bold mb-3">Contributions for {selectedChild.name}</h3>
                      <div className="d-flex flex-column gap-2">
                        {childPayers.map((p) => {
                          const pct = selectedTotal > 0 ? (p.amount / selectedTotal) * 100 : 0;
                          return (
                            <div key={p.payerId}>
                              <div className="d-flex align-items-center justify-content-between small mb-1">
                                <span>{p.name}</span>
                                <span className="fw-semibold">{formatCurrency(p.amount)} ({pct.toFixed(0)}%)</span>
                              </div>
                              <div className="progress" style={{ height: "6px" }}>
                                <div className="progress-bar" style={{ width: `${pct}%`, backgroundColor: p.color }} />
                              </div>
                            </div>
                          );
                        })}
                        {childPayers.length === 0 && <div className="text-muted small">No contributions recorded yet.</div>}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="col-12 col-lg-6">
                  <div className="card border-0 shadow-sm rounded-4 bg-white h-100">
                    <div className="card-body p-3">
                      <h3 className="h6 fw-bold mb-3">Payments Logged This Month</h3>
                      <div className="row g-2 mb-3">
                        <div className="col-4 text-center">
                          <CheckCircle2 size={18} className="text-success mb-1" />
                          <div className="small text-muted">Logged</div>
                          <div className="fw-bold">{formatCurrency(paidThisMonth)}</div>
                        </div>
                        <div className="col-4 text-center">
                          <Clock size={18} className="text-muted mb-1" />
                          <div className="small text-muted">Not Yet Logged</div>
                          <div className="fw-bold">{formatCurrency(notYetLogged)}</div>
                        </div>
                        <div className="col-4 text-center">
                          <PieChart size={18} className="text-info mb-1" />
                          <div className="small text-muted">Coverage</div>
                          <div className="fw-bold">{coverage.toFixed(0)}%</div>
                        </div>
                      </div>
                      <div className="progress" style={{ height: "8px" }}>
                        <div className="progress-bar bg-success" style={{ width: `${coverage}%` }} />
                      </div>
                      <div className="text-muted small mt-2">This calendar month to date.</div>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === "Expenses" && (
            <div className="card border-0 shadow-sm rounded-4 bg-white">
              <div className="card-body p-3">
                <h2 className="h6 fw-bold mb-3">{selectedChild.name}'s Expenses</h2>
                <div className="d-flex flex-column gap-2">
                  {childExpenses.map((exp, i) => (
                    <div key={i} className="d-flex align-items-center justify-content-between p-2 border rounded-3">
                      <span>{exp.emoji} {exp.name} <span className="badge rounded-pill text-bg-light border small fw-normal ms-1">{exp.category}</span></span>
                      <span className="fw-semibold">{formatCurrency(exp.monthlyCost)}/month</span>
                    </div>
                  ))}
                  {childExpenses.length === 0 && <div className="text-muted small">No expenses linked yet.</div>}
                </div>
              </div>
            </div>
          )}

          {activeTab === "Payments" && (
            <div className="card border-0 shadow-sm rounded-4 bg-white">
              <div className="card-body p-3">
                <h2 className="h6 fw-bold mb-3">{selectedChild.name}'s Payments</h2>
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead>
                      <tr className="text-uppercase text-muted" style={{ fontSize: "0.7rem" }}>
                        <th>Date</th>
                        <th>Description</th>
                        <th>Paid by</th>
                        <th className="text-end">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {childPayments.map((p) => (
                        <tr key={p.id}>
                          <td className="text-nowrap">{p.date}</td>
                          <td>{p.description}</td>
                          <td className={p.payerId ? "" : "text-muted fst-italic"}>{p.payerName}</td>
                          <td className="text-end fw-semibold">{formatCurrency(p.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {childPayments.length === 0 && <div className="text-muted small">No payments recorded yet.</div>}
                </div>
              </div>
            </div>
          )}

          {activeTab === "Contributions" && (
            <div className="card border-0 shadow-sm rounded-4 bg-white">
              <div className="card-body p-3">
                <h2 className="h6 fw-bold mb-3">Contributions for {selectedChild.name}</h2>
                <div className="d-flex flex-column gap-3">
                  {childPayers.map((p) => {
                    const pct = selectedTotal > 0 ? (p.amount / selectedTotal) * 100 : 0;
                    return (
                      <div key={p.payerId}>
                        <div className="d-flex align-items-center justify-content-between small mb-1">
                          <span className="fw-semibold">{p.name}</span>
                          <span>{formatCurrency(p.amount)} ({pct.toFixed(0)}%)</span>
                        </div>
                        <div className="progress" style={{ height: "8px" }}>
                          <div className="progress-bar" style={{ width: `${pct}%`, backgroundColor: p.color }} />
                        </div>
                      </div>
                    );
                  })}
                  {childPayers.length === 0 && <div className="text-muted small">No contributions recorded yet.</div>}
                </div>
              </div>
            </div>
          )}

          {activeTab === "History" && (
            <div className="card border-0 shadow-sm rounded-4 bg-white">
              <div className="card-body p-3">
                <h2 className="h6 fw-bold mb-3">History</h2>
                <div className="d-flex flex-column gap-2">
                  {childPayments.map((p) => (
                    <div key={p.id} className="d-flex align-items-center justify-content-between p-2 border-bottom">
                      <div>
                        <div className="fw-semibold small">{p.description}</div>
                        <div className="text-muted" style={{ fontSize: "0.75rem" }}>
                          {p.date} · <span className={p.payerId ? "" : "fst-italic"}>{p.payerName}</span>
                        </div>
                      </div>
                      <span className="fw-bold small">{formatCurrency(p.amount)}</span>
                    </div>
                  ))}
                  {childPayments.length === 0 && <div className="text-muted small">Nothing recorded yet.</div>}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
