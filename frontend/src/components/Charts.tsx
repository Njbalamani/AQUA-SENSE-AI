import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export const CHART_COLORS = ["#37e0c4", "#35b7f0", "#8b5cf6", "#ffb454", "#ff6b6b", "#4ade80"];

const AXIS = { stroke: "rgba(125,190,210,0.25)", tick: { fill: "#6f8996", fontSize: 11 } };
const GRID = "rgba(125,190,210,0.08)";

function ChartFrame({ children, height = 280 }: { children: React.ReactNode; height?: number }) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        {children as any}
      </ResponsiveContainer>
    </div>
  );
}

interface Series {
  key: string;
  name: string;
  color?: string;
}

export function TrendLine({
  data,
  xKey,
  series,
  height = 280,
  xFormatter,
  yFormatter,
  area,
}: {
  data: any[];
  xKey: string;
  series: Series[];
  height?: number;
  xFormatter?: (value: any) => string;
  yFormatter?: (value: any) => string;
  area?: boolean;
}) {
  if (!data?.length) {
    return <div className="empty">No chart data available.</div>;
  }
  const Chart = area ? AreaChart : LineChart;
  return (
    <ChartFrame height={height}>
      <Chart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
        <XAxis dataKey={xKey} {...AXIS} tickFormatter={xFormatter} minTickGap={24} />
        <YAxis {...AXIS} tickFormatter={yFormatter} width={54} />
        <Tooltip formatter={(value: any) => (yFormatter ? yFormatter(value) : value)} />
        {series.length > 1 ? <Legend wrapperStyle={{ fontSize: 12 }} /> : null}
        {series.map((item, index) =>
          area ? (
            <Area
              key={item.key}
              type="monotone"
              dataKey={item.key}
              name={item.name}
              stroke={item.color ?? CHART_COLORS[index % CHART_COLORS.length]}
              fill={item.color ?? CHART_COLORS[index % CHART_COLORS.length]}
              fillOpacity={0.14}
              strokeWidth={2}
              dot={false}
            />
          ) : (
            <Line
              key={item.key}
              type="monotone"
              dataKey={item.key}
              name={item.name}
              stroke={item.color ?? CHART_COLORS[index % CHART_COLORS.length]}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
            />
          ),
        )}
      </Chart>
    </ChartFrame>
  );
}

export function BarSeries({
  data,
  xKey,
  series,
  height = 280,
  xFormatter,
  yFormatter,
  layout = "horizontal",
}: {
  data: any[];
  xKey: string;
  series: Series[];
  height?: number;
  xFormatter?: (value: any) => string;
  yFormatter?: (value: any) => string;
  layout?: "horizontal" | "vertical";
}) {
  if (!data?.length) {
    return <div className="empty">No chart data available.</div>;
  }
  return (
    <ChartFrame height={height}>
      <BarChart data={data} layout={layout} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={layout === "vertical"} horizontal={layout === "horizontal"} />
        {layout === "vertical" ? (
          <>
            <XAxis type="number" {...AXIS} />
            <YAxis dataKey={xKey} type="category" {...AXIS} width={110} tickFormatter={xFormatter} />
          </>
        ) : (
          <>
            <XAxis dataKey={xKey} {...AXIS} tickFormatter={xFormatter} minTickGap={16} />
            <YAxis {...AXIS} tickFormatter={yFormatter} width={54} />
          </>
        )}
        <Tooltip formatter={(value: any) => (yFormatter ? yFormatter(value) : value)} />
        {series.length > 1 ? <Legend wrapperStyle={{ fontSize: 12 }} /> : null}
        {series.map((item, index) => (
          <Bar
            key={item.key}
            dataKey={item.key}
            name={item.name}
            fill={item.color ?? CHART_COLORS[index % CHART_COLORS.length]}
            radius={[6, 6, 0, 0]}
            maxBarSize={46}
          />
        ))}
      </BarChart>
    </ChartFrame>
  );
}

export function Donut({
  data,
  colors = CHART_COLORS,
  height = 220,
  valueLabel = "Count",
}: {
  data: { name: string; value: number }[];
  colors?: string[];
  height?: number;
  valueLabel?: string;
}) {
  if (!data?.length || data.every((item) => !item.value)) {
    return <div className="empty">No data available.</div>;
  }
  return (
    <ChartFrame height={height}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          innerRadius="55%"
          outerRadius="82%"
          paddingAngle={2}
          stroke="none"
        >
          {data.map((_, index) => (
            <Cell key={index} fill={colors[index % colors.length]} />
          ))}
        </Pie>
        <Tooltip formatter={(value: any) => [`${value} ${valueLabel}`, ""]} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ChartFrame>
  );
}

export function ForecastChart({
  data,
  height = 300,
}: {
  data: { forecast_date: string; predicted_m3: number; lower_bound_m3: number; upper_bound_m3: number }[];
  height?: number;
}) {
  if (!data?.length) {
    return <div className="empty">No forecast data available.</div>;
  }
  return (
    <ChartFrame height={height}>
      <ComposedChart data={data} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
        <XAxis dataKey="forecast_date" {...AXIS} minTickGap={24} />
        <YAxis {...AXIS} width={60} tickFormatter={(value) => Number(value).toLocaleString()} />
        <Tooltip formatter={(value: any) => Number(value).toLocaleString()} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Area
          type="monotone"
          dataKey="upper_bound_m3"
          name="Upper bound"
          stroke="none"
          fill="#35b7f0"
          fillOpacity={0.12}
        />
        <Area
          type="monotone"
          dataKey="lower_bound_m3"
          name="Lower bound"
          stroke="none"
          fill="#060f16"
          fillOpacity={1}
        />
        <Line
          type="monotone"
          dataKey="predicted_m3"
          name="Predicted demand (m³)"
          stroke="#37e0c4"
          strokeWidth={2.5}
          dot={false}
        />
      </ComposedChart>
    </ChartFrame>
  );
}
