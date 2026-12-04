import { Chart as ChartJS, ArcElement, Tooltip, Legend } from "chart.js";
import { Doughnut } from "react-chartjs-2";
import { formatCurrency } from "../utils/format";

// Registered once here (not per-page) since several pages each need a donut —
// centralising it avoids every page re-registering ArcElement/Tooltip/Legend.
ChartJS.register(ArcElement, Tooltip, Legend);

// A labelled donut with a total pinned in the centre. `data` is
// [{ label, value, color }]; `centerLabel`/`centerValue` default to "Total"
// and the sum of `value`, but can be overridden (e.g. "per month").
export default function DonutChart({ data, centerLabel = "Total", centerValue, size = 180 }) {
  const total = data.reduce((sum, d) => sum + (d.value || 0), 0);
  const chartData = {
    labels: data.map((d) => d.label),
    datasets: [
      {
        data: data.map((d) => d.value),
        backgroundColor: data.map((d) => d.color || "#9ca3af"),
        borderWidth: 0,
      },
    ],
  };
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "72%",
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) => ` ${context.label}: ${formatCurrency(context.parsed)}`,
        },
      },
      // The dashboard's bar chart registers chartjs-plugin-datalabels globally
      // (Chart.js plugin registration isn't per-chart), so without this every
      // donut would also get its raw, unformatted values burned onto the arcs.
      datalabels: { display: false },
    },
  };

  return (
    <div className="position-relative d-inline-flex" style={{ width: size, height: size }}>
      <Doughnut data={chartData} options={options} />
      <div
        className="position-absolute top-50 start-50 translate-middle text-center"
        style={{ pointerEvents: "none" }}
      >
        <div className="fw-bold text-dark" style={{ fontSize: size * 0.13 }}>
          {centerValue !== undefined ? centerValue : formatCurrency(total)}
        </div>
        <div className="text-muted" style={{ fontSize: size * 0.07 }}>
          {centerLabel}
        </div>
      </div>
    </div>
  );
}
