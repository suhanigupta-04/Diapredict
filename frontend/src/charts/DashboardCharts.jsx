import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
} from "recharts";

const NAVY = "#163B5C";
const PRIMARY = "#1769AA";
const MUTED = "#6B7C8F";
const ACCENT = "#B45309";

const distributionColors = [PRIMARY, ACCENT];

export function ClassDistribution({ distribution }) {
  const data = [
    { name: "No diabetes recorded", value: distribution.no_diabetes_recorded ?? 0 },
    { name: "Diabetes recorded", value: distribution.diabetes_recorded ?? 0 },
  ];

  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          cx="50%"
          cy="50%"
          innerRadius="55%"
          outerRadius="80%"
          label
        >
          {data.map((entry, index) => (
            <Cell key={entry.name} fill={distributionColors[index % distributionColors.length]} />
          ))}
        </Pie>
        <Tooltip formatter={(value, name) => [value, name]} />
        <Legend />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function RecentTrends({ assessments }) {
  const data = [...assessments]
    .sort((a, b) => a.id - b.id)
    .slice(-15)
    .map((item) => ({
      id: item.id,
      probability: Number((item.predicted_probability * 100).toFixed(1)),
    }));

  if (data.length === 0) {
    return <p className="py-10 text-center text-sm text-muted">No assessments yet.</p>;
  }

  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E1E8EF" />
        <XAxis dataKey="id" tick={{ fontSize: 11, fill: MUTED }} label={{ value: "Assessment #", position: "insideBottom", offset: -4, fontSize: 11, fill: MUTED }} />
        <YAxis tick={{ fontSize: 11, fill: MUTED }} domain={[0, 100]} label={{ value: "Risk %", angle: -90, position: "insideLeft", fontSize: 11, fill: MUTED }} />
        <Tooltip formatter={(value) => [`${value}%`, "Predicted risk"]} />
        <Legend />
        <Bar dataKey="probability" fill={PRIMARY} radius={[4, 4, 0, 0]} name="Predicted risk" />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ProbabilityBands({ assessments }) {
  const bands = [0, 20, 40, 60, 80, 100];
  const counts = bands.slice(0, -1).map((start, index) => {
    const end = bands[index + 1];
    const count = assessments.filter((item) => {
      const p = item.predicted_probability * 100;
      return p >= start && p < end;
    }).length;
    return { name: `${start}–${end}%`, value: count };
  });

  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={counts} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E1E8EF" />
        <XAxis dataKey="name" tick={{ fontSize: 11, fill: MUTED }} />
        <YAxis tick={{ fontSize: 11, fill: MUTED }} />
        <Tooltip formatter={(value, name) => [value, "Assessments"]} />
        <Bar dataKey="value" fill={NAVY} radius={[4, 4, 0, 0]} name="Assessments">
          {counts.map((entry, index) => (
            <Cell key={entry.name} fill={distributionColors[index % distributionColors.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
