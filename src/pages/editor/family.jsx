import { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useToast } from "../../context/toast";
import { Plus, Trash2, Heart, Users } from "lucide-react";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";

const generateId = (name) =>
  name.toLowerCase().trim().replace(/\s+/g, "_") || `item_${Date.now()}`;

const generateInitial = (name) =>
  (name.trim().charAt(0) || "?").toUpperCase();

export default function Family() {
  useDocumentTitle("Family");
  // Shared editor state lives in EditorShell so edits are included when saving.
  const { payload: rawData, setPayload: setRawData } = useOutletContext();
  const { showToast } = useToast();

  const family = rawData?.family || { children: [], payers: [] };
  const expenses = rawData?.expenses || [];

  // Display alphabetically while keeping each person's original index so edit and
  // delete still target the right item in the underlying data.
  const orderedChildren = (family.children || [])
    .map((child, index) => ({ child, index }))
    .sort((a, b) => (a.child.name || "").localeCompare(b.child.name || ""));
  const orderedPayers = (family.payers || [])
    .map((payer, index) => ({ payer, index }))
    .sort((a, b) => (a.payer.name || "").localeCompare(b.payer.name || ""));

  // How many expenses still reference each child/payer — surfaced before a
  // delete so removing someone doesn't silently orphan existing data.
  const childExpenseCounts = useMemo(() => {
    const counts = {};
    (family.children || []).forEach((child) => {
      counts[child.id] = expenses.filter((exp) => (exp.children || []).includes(child.id)).length;
    });
    return counts;
  }, [family.children, expenses]);

  const payerExpenseCounts = useMemo(() => {
    const counts = {};
    (family.payers || []).forEach((payer) => {
      counts[payer.id] = expenses.filter(
        (exp) => exp.paidBy && Object.prototype.hasOwnProperty.call(exp.paidBy, payer.id)
      ).length;
    });
    return counts;
  }, [family.payers, expenses]);

  // Inline two-step delete, matching the dashboard's payment-entry pattern:
  // first click arms ("Confirm?"), second removes. Auto-disarms after a few
  // seconds so it never gets stuck.
  const [pendingDeleteChild, setPendingDeleteChild] = useState(null);
  const [pendingDeletePayer, setPendingDeletePayer] = useState(null);
  const deleteChildTimer = useRef(null);
  const deletePayerTimer = useRef(null);
  useEffect(() => () => {
    clearTimeout(deleteChildTimer.current);
    clearTimeout(deletePayerTimer.current);
  }, []);

  const updateChildName = (index, newName) => {
    const updatedChildren = [...family.children];
    const current = updatedChildren[index];
    updatedChildren[index] = {
      ...current,
      name: newName,
      id: generateId(newName),
      initial: current.initial || generateInitial(newName),
    };
    setRawData({
      ...rawData,
      family: { ...family, children: updatedChildren },
    });
  };

  const updateChildInitial = (index, newInitial) => {
    const updatedChildren = [...family.children];
    updatedChildren[index] = { ...updatedChildren[index], initial: newInitial };
    setRawData({
      ...rawData,
      family: { ...family, children: updatedChildren },
    });
  };

  const updateChildColor = (index, color) => {
    const updatedChildren = [...family.children];
    updatedChildren[index] = { ...updatedChildren[index], color };
    setRawData({
      ...rawData,
      family: { ...family, children: updatedChildren },
    });
  };

  const handleAddChild = () => {
    const defaultName = "New Child";
    const newChild = {
      id: generateId(defaultName),
      name: defaultName,
      initial: generateInitial(defaultName),
      color: "#2563eb",
    };
    setRawData({
      ...rawData,
      family: { ...family, children: [...family.children, newChild] },
    });
  };

  const handleDeleteChild = (index) => {
    const removed = family.children[index];
    const updated = family.children.filter((_, i) => i !== index);
    setRawData({
      ...rawData,
      family: { ...family, children: updated },
    });
    showToast({
      message: `Removed ${removed?.name || "child"}`,
      actionLabel: "Undo",
      onAction: () =>
        setRawData((prev) => {
          const list = [...(prev?.family?.children || [])];
          list.splice(Math.min(index, list.length), 0, removed);
          return { ...prev, family: { ...prev.family, children: list } };
        }),
    });
  };

  const handleDeleteChildClick = (index) => {
    if (deleteChildTimer.current) clearTimeout(deleteChildTimer.current);
    if (pendingDeleteChild === index) {
      setPendingDeleteChild(null);
      handleDeleteChild(index);
    } else {
      setPendingDeleteChild(index);
      deleteChildTimer.current = setTimeout(() => setPendingDeleteChild(null), 3500);
    }
  };

  const updatePayerName = (index, newName) => {
    const updatedPayers = [...family.payers];
    const current = updatedPayers[index];
    updatedPayers[index] = {
      ...current,
      name: newName,
      id: generateId(newName),
      initial: current.initial || generateInitial(newName),
    };
    setRawData({
      ...rawData,
      family: { ...family, payers: updatedPayers },
    });
  };

  const updatePayerInitial = (index, newInitial) => {
    const updatedPayers = [...family.payers];
    updatedPayers[index] = { ...updatedPayers[index], initial: newInitial };
    setRawData({
      ...rawData,
      family: { ...family, payers: updatedPayers },
    });
  };

  const updatePayerColor = (index, color) => {
    const updatedPayers = [...family.payers];
    updatedPayers[index] = { ...updatedPayers[index], color };
    setRawData({
      ...rawData,
      family: { ...family, payers: updatedPayers },
    });
  };

  const handleAddPayer = () => {
    const defaultName = "New Payer";
    const newPayer = {
      id: generateId(defaultName),
      name: defaultName,
      initial: generateInitial(defaultName),
      color: "#10b981",
    };
    setRawData({
      ...rawData,
      family: { ...family, payers: [...family.payers, newPayer] },
    });
  };

  const handleDeletePayer = (index) => {
    const removed = family.payers[index];
    const updated = family.payers.filter((_, i) => i !== index);
    setRawData({
      ...rawData,
      family: { ...family, payers: updated },
    });
    showToast({
      message: `Removed ${removed?.name || "payer"}`,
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
    if (deletePayerTimer.current) clearTimeout(deletePayerTimer.current);
    if (pendingDeletePayer === index) {
      setPendingDeletePayer(null);
      handleDeletePayer(index);
    } else {
      setPendingDeletePayer(index);
      deletePayerTimer.current = setTimeout(() => setPendingDeletePayer(null), 3500);
    }
  };

  return (
    <div className="container-fluid px-0 w-100" style={{ maxWidth: "100%", width: "100%" }}>
      {/* Top Header Row — same wrapper as Expenses/Categories/JSON (no action
          button here today, but the markup stays identical so one added later
          stacks correctly on mobile instead of silently reintroducing the
          squeeze-and-wrap bug fixed on Expenses). */}
      <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-sm-between gap-2 mb-4">
        <div>
          <h1 className="h3 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
            <span>Family Hub</span>
            <Heart size={20} className="text-danger fill-danger" />
          </h1>
          <p className="text-muted small mb-0">Manage household members, kids, and contributors.</p>
        </div>
      </div>

      <div className="row g-4">
        {/* Children Section */}
        <div className="col-12 col-xl-6">
          <div className="card border-0 shadow-sm p-4 rounded-4 bg-white h-100">
            <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 mb-3 pb-3 border-bottom">
              <div className="d-flex align-items-center gap-2">
                <span className="p-2 bg-primary bg-opacity-10 text-primary rounded-3">👶</span>
                <h2 className="h6 fw-bold mb-0 text-dark">Children</h2>
              </div>
              <button
                type="button"
                className="btn btn-dark btn-sm d-flex align-items-center justify-content-center gap-1 px-3 py-2 fw-semibold rounded-3 shadow-sm"
                onClick={handleAddChild}
              >
                <Plus size={16} />
                <span>Add child</span>
              </button>
            </div>

            <p className="text-muted small mb-3" style={{ fontSize: "0.75rem" }}>Configure household dependents linked to specific expenses.</p>

            <div className="d-flex flex-column gap-3">
              {orderedChildren.map(({ child, index }) => (
                <div key={child.id || index} className="p-3 rounded-4 border bg-light shadow-sm">
                  <div className="row g-2 align-items-center">
                    <div className="col-auto">
                      <input
                        type="color"
                        className="form-control form-control-color form-control-sm cursor-pointer bg-white border"
                        value={child.color || "#2563eb"}
                        onChange={(e) => updateChildColor(index, e.target.value)}
                        title="Choose badge color"
                      />
                    </div>
                    <div className="col-auto">
                      <input
                        type="text"
                        maxLength={2}
                        className="form-control form-control-sm text-center fw-bold bg-white"
                        style={{ width: "45px" }}
                        value={child.initial || generateInitial(child.name || "")}
                        onChange={(e) => updateChildInitial(index, e.target.value)}
                        title="Edit initial"
                      />
                    </div>
                    <div className="col">
                      <input
                        type="text"
                        className="form-control form-control-sm fw-semibold bg-white"
                        placeholder="Child Name"
                        value={child.name || ""}
                        onChange={(e) => updateChildName(index, e.target.value)}
                      />
                    </div>
                    <div className="col-auto">
                      <button
                        type="button"
                        className={`btn btn-sm rounded-3 ${
                          pendingDeleteChild === index ? "btn-danger px-2" : "btn-outline-danger p-2"
                        }`}
                        aria-label={pendingDeleteChild === index ? "Confirm delete child" : "Delete child"}
                        onClick={() => handleDeleteChildClick(index)}
                      >
                        {pendingDeleteChild === index ? (
                          <span className="fw-semibold" style={{ fontSize: "0.7rem" }}>
                            Confirm?
                          </span>
                        ) : (
                          <Trash2 size={14} />
                        )}
                      </button>
                    </div>
                  </div>
                  {pendingDeleteChild === index && childExpenseCounts[child.id] > 0 ? (
                    <p className="text-danger small mb-0 mt-2 fw-semibold">
                      {child.name || "This child"} is tagged on {childExpenseCounts[child.id]}{" "}
                      {childExpenseCounts[child.id] === 1 ? "expense" : "expenses"} — removing them won't
                      delete those expenses, but they'll lose this tag.
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Payers / Contributors Section */}
        <div className="col-12 col-xl-6">
          <div className="card border-0 shadow-sm p-4 rounded-4 bg-white h-100">
            <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 mb-3 pb-3 border-bottom">
              <div className="d-flex align-items-center gap-2">
                <span className="p-2 bg-success bg-opacity-10 text-success rounded-3">
                  <Users size={16} />
                </span>
                <h2 className="h6 fw-bold mb-0 text-dark">Payers / Contributors</h2>
              </div>
              <button
                type="button"
                className="btn btn-dark btn-sm d-flex align-items-center justify-content-center gap-1 px-3 py-2 fw-semibold rounded-3 shadow-sm"
                onClick={handleAddPayer}
              >
                <Plus size={16} />
                <span>Add Payer</span>
              </button>
            </div>

            <p className="text-muted small mb-3" style={{ fontSize: "0.75rem" }}>Manage individuals responsible for covering household costs.</p>

            <div className="d-flex flex-column gap-3">
              {orderedPayers.map(({ payer, index }) => (
                <div key={payer.id || index} className="p-3 rounded-4 border bg-light shadow-sm">
                  <div className="row g-2 align-items-center">
                    <div className="col-auto">
                      <input
                        type="color"
                        className="form-control form-control-color form-control-sm cursor-pointer bg-white border"
                        value={payer.color || "#10b981"}
                        onChange={(e) => updatePayerColor(index, e.target.value)}
                        title="Choose badge color"
                      />
                    </div>
                    <div className="col-auto">
                      <input
                        type="text"
                        maxLength={2}
                        className="form-control form-control-sm text-center fw-bold bg-white"
                        style={{ width: "45px" }}
                        value={payer.initial || generateInitial(payer.name || "")}
                        onChange={(e) => updatePayerInitial(index, e.target.value)}
                        title="Edit initial"
                      />
                    </div>
                    <div className="col">
                      <input
                        type="text"
                        className="form-control form-control-sm fw-semibold bg-white"
                        placeholder="Payer Name"
                        value={payer.name || ""}
                        onChange={(e) => updatePayerName(index, e.target.value)}
                      />
                    </div>
                    <div className="col-auto">
                      <button
                        type="button"
                        className={`btn btn-sm rounded-3 ${
                          pendingDeletePayer === index ? "btn-danger px-2" : "btn-outline-danger p-2"
                        }`}
                        aria-label={pendingDeletePayer === index ? "Confirm delete payer" : "Delete payer"}
                        onClick={() => handleDeletePayerClick(index)}
                      >
                        {pendingDeletePayer === index ? (
                          <span className="fw-semibold" style={{ fontSize: "0.7rem" }}>
                            Confirm?
                          </span>
                        ) : (
                          <Trash2 size={14} />
                        )}
                      </button>
                    </div>
                  </div>
                  {pendingDeletePayer === index && payerExpenseCounts[payer.id] > 0 ? (
                    <p className="text-danger small mb-0 mt-2 fw-semibold">
                      {payer.name || "This payer"} pays toward {payerExpenseCounts[payer.id]}{" "}
                      {payerExpenseCounts[payer.id] === 1 ? "expense" : "expenses"} — removing them won't
                      delete those expenses, but their share will be lost.
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}