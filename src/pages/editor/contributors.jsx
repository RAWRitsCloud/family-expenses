import { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Plus, Trash2, HandCoins, Users, Wallet, CalendarDays } from "lucide-react";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { useToast } from "../../context/toast";
import {
  getFamilyData,
  getExpenseData,
  getActiveExpensesPayload,
  GetPayeeTotalsWithNames,
  getChildPayerBreakdown,
} from "../../api/expensesApi";
import { generateId, generateInitial } from "../../utils/familyIds";
import { formatCurrency } from "../../utils/format";
import StatTile from "../../components/StatTile";
import DonutChart from "../../components/DonutChart";
import { BadgeList } from "../../components/BadgeList";

const TABS = ["By Contributor", "By Child", "By Expense"];

// One shared table shell for all three Contributors Details views, so they render through
// the same markup and can only ever differ by column/row data, never by drifted styling.
function DetailsTable({ columns, rows, rowKey }) {
  return (
    <table className="table table-sm align-middle mb-0">
      <thead>
        <tr className="text-uppercase text-muted" style={{ fontSize: "0.7rem" }}>
          {columns.map((col) => (
            <th
              key={col.key}
              className={["text-nowrap", col.align === "end" ? "text-end" : ""].filter(Boolean).join(" ")}
              style={col.headerStyle}
            >
              {col.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={rowKey(row, i)}>
            {columns.map((col) => (
              <td
                key={col.key}
                className={["text-nowrap", col.align === "end" ? "text-end" : "", col.bold ? "fw-semibold" : ""].filter(Boolean).join(" ")}
                style={col.cellStyle ? col.cellStyle(row) : undefined}
              >
                {col.render(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Contributors() {
  useDocumentTitle("Contributors");
  const { payload: rawData, setPayload: setRawData } = useOutletContext();
  const { showToast } = useToast();

  const family = rawData?.family || { children: [], payers: [] };
  const payers = family.payers || [];
  // Totals/percentages here must match Dashboard's, which only counts expenses
  // that are still active (not past their end date) — otherwise the same
  // contributor's "share" comes out different on each page.
  const activePayload = useMemo(() => getActiveExpensesPayload(rawData || {}), [rawData]);
  const expenses = useMemo(() => getExpenseData(activePayload), [activePayload]);
  const payeeTotals = useMemo(() => GetPayeeTotalsWithNames(activePayload), [activePayload]);
  const childPayerBreakdown = useMemo(() => getChildPayerBreakdown(activePayload), [activePayload]);
  const { children } = useMemo(() => getFamilyData(rawData || {}), [rawData]);

  const [activeTab, setActiveTab] = useState(TABS[0]);

  // Inline two-step delete, matching the Family page's original pattern.
  const [pendingDeleteIndex, setPendingDeleteIndex] = useState(null);
  const deleteTimer = useRef(null);
  useEffect(() => () => clearTimeout(deleteTimer.current), []);

  const payeeTotalMap = useMemo(() => new Map(payeeTotals.map((p) => [p.payerId, p.totalAmount])), [payeeTotals]);
  const totalContributions = payeeTotals.reduce((sum, p) => sum + p.totalAmount, 0);
  const activeContributors = payeeTotals.filter((p) => p.totalAmount > 0).length;
  const averageContribution = activeContributors > 0 ? totalContributions / activeContributors : 0;

  // Which children each payer actually covers (any expense where they pay > 0).
  const contributesToByPayer = useMemo(() => {
    const map = {};
    expenses.forEach((exp) => {
      Object.entries(exp.paidBy || {}).forEach(([payerId, amount]) => {
        if (!amount) return;
        if (!map[payerId]) map[payerId] = new Set();
        (exp.children || []).forEach((childId) => map[payerId].add(childId));
      });
    });
    return map;
  }, [expenses]);
  const childNameMap = useMemo(() => new Map(children.map((c) => [c.id, c])), [children]);

  const orderedPayers = payers
    .map((payer, index) => ({ payer, index }))
    .sort((a, b) => (a.payer.name || "").localeCompare(b.payer.name || ""));

  const updatePayer = (index, field, value) => {
    const updated = [...payers];
    const current = updated[index];
    if (field === "name") {
      updated[index] = { ...current, name: value, id: generateId(value), initial: current.initial || generateInitial(value) };
    } else {
      updated[index] = { ...current, [field]: value };
    }
    setRawData({ ...rawData, family: { ...family, payers: updated } });
  };

  const handleAddPayer = () => {
    const defaultName = "New Contributor";
    const newPayer = { id: generateId(defaultName), name: defaultName, initial: generateInitial(defaultName), color: "#10b981" };
    setRawData({ ...rawData, family: { ...family, payers: [...payers, newPayer] } });
  };

  const handleDeletePayer = (index) => {
    const removed = payers[index];
    const updated = payers.filter((_, i) => i !== index);
    setRawData({ ...rawData, family: { ...family, payers: updated } });
    showToast({
      message: `Removed ${removed?.name || "contributor"}`,
      actionLabel: "Undo",
      onAction: () =>
        setRawData((prev) => {
          const list = [...(prev?.family?.payers || [])];
          list.splice(Math.min(index, list.length), 0, removed);
          return { ...prev, family: { ...prev.family, payers: list } };
        }),
    });
  };

  const handleDeletePayerClick = (index) => {
    if (deleteTimer.current) clearTimeout(deleteTimer.current);
    if (pendingDeleteIndex === index) {
      setPendingDeleteIndex(null);
      handleDeletePayer(index);
    } else {
      setPendingDeleteIndex(index);
      deleteTimer.current = setTimeout(() => setPendingDeleteIndex(null), 3500);
    }
  };

  const donutData = payeeTotals
    .filter((p) => p.totalAmount > 0)
    .map((p) => ({ label: p.name, value: p.totalAmount, color: p.payerColor }));

  // Column/row configs for the one shared DetailsTable — this is the only place the three
  // tabs' content differs; the table markup itself is identical for all three.
  const byContributorColumns = [
    { key: "name", label: "Contributor", bold: true, render: (p) => p.name },
    { key: "monthly", label: "Monthly", align: "end", render: (p) => formatCurrency(p.totalAmount) },
    { key: "annual", label: "Annual", align: "end", render: (p) => formatCurrency(p.totalAmount * 12) },
    {
      key: "share",
      label: "Share",
      align: "end",
      render: (p) => `${(totalContributions > 0 ? (p.totalAmount / totalContributions) * 100 : 0).toFixed(0)}%`,
    },
    {
      key: "children",
      label: "Children",
      render: (p) => (
        <BadgeList
          items={Array.from(contributesToByPayer[p.payerId] || []).map((childId) => ({
            key: childId,
            label: childNameMap.get(childId)?.name || childId,
            color: childNameMap.get(childId)?.color,
          }))}
        />
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (p) => (
        <span
          className="badge rounded-pill text-bg-light border small fw-normal"
          style={{ color: p.totalAmount > 0 ? "#198754" : "#6c757d" }}
        >
          {p.totalAmount > 0 ? "Active" : "Inactive"}
        </span>
      ),
    },
  ];

  const byChildColumns = [
    { key: "child", label: "Child", bold: true, render: (c) => c.name },
    {
      key: "contributors",
      label: "Contributors",
      render: (c) => (
        <BadgeList items={c.payers.map((p) => ({ key: p.payerId, label: `${p.name}: ${formatCurrency(p.amount)}`, color: p.color }))} />
      ),
    },
    {
      key: "total",
      label: "Total / month",
      align: "end",
      render: (c) => formatCurrency(c.payers.reduce((s, p) => s + p.amount, 0)),
    },
  ];

  const byExpenseColumns = [
    { key: "expense", label: "Expense", bold: true, render: (exp) => exp.name },
    { key: "category", label: "Category", render: (exp) => exp.category },
    {
      key: "paidBy",
      label: "Paid by",
      render: (exp) => (
        <BadgeList
          items={Object.entries(exp.paidBy)
            .filter(([, amount]) => amount > 0)
            .map(([payerId, amount]) => {
              const payer = payers.find((p) => p.id === payerId);
              return { key: payerId, label: `${payer?.name || payerId}: ${formatCurrency(amount)}`, color: payer?.color };
            })}
        />
      ),
    },
    { key: "monthly", label: "Monthly", align: "end", render: (exp) => formatCurrency(exp.monthlyCost) },
  ];

  const detailsTable =
    activeTab === "By Contributor"
      ? { columns: byContributorColumns, rows: payeeTotals, rowKey: (p) => p.payerId }
      : activeTab === "By Child"
      ? { columns: byChildColumns, rows: childPayerBreakdown, rowKey: (c) => c.childId }
      : { columns: byExpenseColumns, rows: expenses, rowKey: (exp, i) => `${exp.name}-${i}` };

  return (
    <div className="container-fluid p-0">
      {/* Top Header Row — same stack-on-mobile pattern as the other editor pages. */}
      <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-sm-between gap-2 mb-3 mb-md-4">
        <div>
          <h1 className="h3 fw-bold mb-1 text-dark">Contributors</h1>
          <p className="text-muted small mb-0">Manage the people who contribute towards your household costs.</p>
        </div>
        <div className="d-flex align-items-center gap-2 justify-content-end">
          <button
            type="button"
            className="btn btn-dark btn-sm d-flex align-items-center gap-1 px-3 py-2 fw-semibold rounded-3 shadow-sm text-nowrap flex-shrink-0"
            onClick={handleAddPayer}
          >
            <Plus size={16} />
            <span>Add contributor</span>
          </button>
        </div>
      </div>

      {/* Stat tiles */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-lg-3">
          <StatTile icon={<HandCoins size={20} />} label="Total Contributions" value={formatCurrency(totalContributions)} subLabel="per month" color="primary" />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatTile icon={<Users size={20} />} label="Active Contributors" value={activeContributors} color="success" />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatTile icon={<Wallet size={20} />} label="Average Contribution" value={formatCurrency(averageContribution)} subLabel="per contributor" color="info" />
        </div>
        <div className="col-12 col-sm-6 col-lg-3">
          <StatTile icon={<CalendarDays size={20} />} label="Annual Contributions" value={formatCurrency(totalContributions * 12)} color="warning" />
        </div>
      </div>

      {/* Contributor card grid */}
      <div className="row g-3 mb-4">
        {orderedPayers.map(({ payer, index }) => {
          const total = payeeTotalMap.get(payer.id) || 0;
          const share = totalContributions > 0 ? (total / totalContributions) * 100 : 0;
          const coveredChildren = Array.from(contributesToByPayer[payer.id] || []);
          return (
            <div key={payer.id || index} className="col-12 col-md-6 col-xl-4">
              <div className="card border-0 shadow-sm rounded-4 bg-white h-100">
                <div className="card-body p-3">
                  <div className="d-flex align-items-center gap-2 mb-3">
                    <input
                      type="color"
                      className="form-control form-control-color form-control-sm cursor-pointer bg-white border flex-shrink-0"
                      value={payer.color || "#10b981"}
                      onChange={(e) => updatePayer(index, "color", e.target.value)}
                      title="Choose badge color"
                    />
                    <input
                      type="text"
                      className="form-control form-control-sm fw-bold bg-light flex-grow-1"
                      value={payer.name || ""}
                      onChange={(e) => updatePayer(index, "name", e.target.value)}
                    />
                    <button
                      type="button"
                      className={`btn btn-sm rounded-3 flex-shrink-0 ${pendingDeleteIndex === index ? "btn-danger px-2" : "btn-outline-danger p-2"}`}
                      aria-label={pendingDeleteIndex === index ? "Confirm delete contributor" : "Delete contributor"}
                      onClick={() => handleDeletePayerClick(index)}
                    >
                      {pendingDeleteIndex === index ? (
                        <span className="fw-semibold" style={{ fontSize: "0.7rem" }}>Confirm?</span>
                      ) : (
                        <Trash2 size={14} />
                      )}
                    </button>
                  </div>

                  <div className="d-flex align-items-baseline justify-content-between mb-2">
                    <span className="fw-bold fs-5 text-dark">{formatCurrency(total)}</span>
                    <span className="text-muted small">{share.toFixed(0)}% of total</span>
                  </div>
                  <div className="progress mb-3" style={{ height: "6px" }}>
                    <div
                      className="progress-bar"
                      role="progressbar"
                      style={{ width: `${Math.min(share, 100)}%`, backgroundColor: payer.color || "#10b981" }}
                      aria-valuenow={share}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    />
                  </div>

                  <div className="d-flex align-items-center flex-wrap gap-1">
                    <span className="text-muted small me-1">Contributes to</span>
                    {coveredChildren.length === 0 ? (
                      <span className="text-muted small fst-italic">no one yet</span>
                    ) : (
                      coveredChildren.map((childId) => {
                        const child = childNameMap.get(childId);
                        return (
                          <span key={childId} className="badge rounded-pill text-bg-light border small fw-normal">
                            {child?.name || childId}
                          </span>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        {orderedPayers.length === 0 && (
          <div className="col-12">
            <div className="text-muted small p-3 text-center border rounded-4 bg-white">
              No contributors yet — add one to start assigning who pays for what.
            </div>
          </div>
        )}
      </div>

      {/* Split donut + contributions-by-child */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-lg-5">
          <div className="card border-0 shadow-sm rounded-4 bg-white h-100">
            <div className="card-body p-3">
              <h2 className="h6 fw-bold mb-3">Contributors Split</h2>
              {donutData.length > 0 ? (
                <div className="d-flex flex-column flex-sm-row align-items-center gap-3">
                  <DonutChart data={donutData} centerLabel="per month" />
                  <div className="d-flex flex-column gap-2 flex-grow-1 w-100">
                    {payeeTotals.map((p) => (
                      <div key={p.payerId} className="d-flex align-items-center justify-content-between small">
                        <span className="d-flex align-items-center gap-2">
                          <span className="rounded-circle flex-shrink-0" style={{ width: 10, height: 10, backgroundColor: p.payerColor }} />
                          {p.name}
                        </span>
                        <span className="fw-semibold">{formatCurrency(p.totalAmount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-muted small">No contributions recorded yet.</div>
              )}
            </div>
          </div>
        </div>
        <div className="col-12 col-lg-7">
          <div className="card border-0 shadow-sm rounded-4 bg-white h-100">
            <div className="card-body p-3">
              <h2 className="h6 fw-bold mb-3">Contributions by Child</h2>
              <div className="d-flex flex-column gap-3">
                {childPayerBreakdown.map((child) => {
                  const childTotal = child.payers.reduce((sum, p) => sum + p.amount, 0);
                  return (
                    <div key={child.childId}>
                      <div className="d-flex align-items-center justify-content-between small mb-1">
                        <span className="fw-semibold" style={{ color: child.childColor }}>{child.name}</span>
                        <span className="text-muted">{formatCurrency(childTotal)}/month</span>
                      </div>
                      <div className="d-flex rounded-pill overflow-hidden" style={{ height: "10px" }}>
                        {child.payers.length === 0 ? (
                          <div className="bg-light flex-grow-1" />
                        ) : (
                          child.payers.map((p) => (
                            <div
                              key={p.payerId}
                              style={{ width: `${(p.amount / (childTotal || 1)) * 100}%`, backgroundColor: p.color }}
                              title={`${p.name}: ${formatCurrency(p.amount)}`}
                            />
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
                {childPayerBreakdown.length === 0 && <div className="text-muted small">No children yet.</div>}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Contributors Details table */}
      <div className="card border-0 shadow-sm rounded-4 bg-white">
        <div className="card-body p-3">
          <div className="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
            <h2 className="h6 fw-bold mb-0">Contributors Details</h2>
            <div className="btn-group btn-group-sm" role="group" aria-label="Details view">
              {TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={`btn ${activeTab === tab ? "btn-dark" : "btn-outline-secondary"}`}
                  onClick={() => setActiveTab(tab)}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="table-responsive">
            <DetailsTable columns={detailsTable.columns} rows={detailsTable.rows} rowKey={detailsTable.rowKey} />
          </div>
        </div>
      </div>
    </div>
  );
}
