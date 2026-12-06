"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney } from "@/lib/utils";

type MonthlyPoint = {
  month: string;
  sales: number;
  purchases: number;
  expenses: number;
  received: number;
  paidOut: number;
};

type ExpensePoint = { expense: string; amount: number };
type ItemPoint = { item: string; qty: number; amount: number };
type AccountPoint = { account: string; balance: number };

export type DashboardChartData = {
  monthly: MonthlyPoint[];
  expenses: ExpensePoint[];
  topItems: ItemPoint[];
  topAccounts: AccountPoint[];
};

const palette = [
  "#047857",
  "#0d9488",
  "#0284c7",
  "#d97706",
  "#e11d48",
  "#7c3aed",
];

const tooltipStyle = {
  borderRadius: 12,
  border: "1px solid #e2e8f0",
  boxShadow: "0 10px 30px rgba(15, 23, 42, 0.08)",
  fontSize: 12,
  padding: "8px 12px",
};

const axisTick = { fontSize: 11, fill: "#64748b" };

function compact(value: number) {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${Math.round(value / 1_000)}k`;
  return `${Math.round(value)}`;
}

function shortLabel(value: string, max = 16) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: color }}
      />
      {label}
    </span>
  );
}

function ChartEmpty({ message }: { message: string }) {
  return (
    <div className="grid h-full min-h-[180px] place-items-center px-4 text-center">
      <p className="text-sm text-slate-500">{message}</p>
    </div>
  );
}

function MonthlyTrend({ data }: { data: MonthlyPoint[] }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>Sales, purchases &amp; expenses</CardTitle>
          <p className="mt-0.5 text-xs text-slate-500">Last 6 months</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-500">
          <LegendDot color="#047857" label="Sales" />
          <LegendDot color="#0284c7" label="Purchases" />
          <LegendDot color="#d97706" label="Expenses" />
        </div>
      </CardHeader>
      <CardBody className="h-[300px] pt-6">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 4, right: 8, left: -12, bottom: 0 }}
            barGap={4}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="#e2e8f0"
            />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              tick={axisTick}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={axisTick}
              tickFormatter={compact}
              width={52}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              cursor={{ fill: "rgba(148, 163, 184, 0.08)" }}
              formatter={(value) => formatMoney(value)}
            />
            <Bar
              dataKey="sales"
              name="Sales"
              fill="#047857"
              radius={[4, 4, 0, 0]}
              maxBarSize={26}
              isAnimationActive={false}
            />
            <Bar
              dataKey="purchases"
              name="Purchases"
              fill="#0284c7"
              radius={[4, 4, 0, 0]}
              maxBarSize={26}
              isAnimationActive={false}
            />
            <Bar
              dataKey="expenses"
              name="Expenses"
              fill="#d97706"
              radius={[4, 4, 0, 0]}
              maxBarSize={26}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </CardBody>
    </Card>
  );
}

function CashFlow({ data }: { data: MonthlyPoint[] }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>Cash flow</CardTitle>
          <p className="mt-0.5 text-xs text-slate-500">
            Payments received and made
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-500">
          <LegendDot color="#047857" label="Cash in" />
          <LegendDot color="#e11d48" label="Cash out" />
        </div>
      </CardHeader>
      <CardBody className="h-[230px] pt-5">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 4, right: 8, left: -12, bottom: 0 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="#e2e8f0"
            />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              tick={axisTick}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={axisTick}
              tickFormatter={compact}
              width={52}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value) => formatMoney(value)}
            />
            <Area
              type="monotone"
              dataKey="received"
              name="Cash in"
              stroke="#047857"
              strokeWidth={2}
              fill="#047857"
              fillOpacity={0.08}
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="paidOut"
              name="Cash out"
              stroke="#e11d48"
              strokeWidth={2}
              fill="#e11d48"
              fillOpacity={0.06}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </CardBody>
    </Card>
  );
}

function ExpenseSplit({ data }: { data: ExpensePoint[] }) {
  const total = data.reduce((sum, row) => sum + row.amount, 0);

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Expenses by category</CardTitle>
        <p className="mt-0.5 text-xs text-slate-500">Last 6 months</p>
      </CardHeader>
      <CardBody>
        {data.length === 0 ? (
          <ChartEmpty message="No expenses recorded yet." />
        ) : (
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <div className="relative h-[190px] w-full sm:w-1/2">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data}
                    dataKey="amount"
                    nameKey="expense"
                    innerRadius="60%"
                    outerRadius="90%"
                    paddingAngle={2}
                    stroke="none"
                    isAnimationActive={false}
                  >
                    {data.map((entry, index) => (
                      <Cell
                        key={entry.expense}
                        fill={palette[index % palette.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value) => formatMoney(value)}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 grid place-items-center">
                <div className="text-center">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Total
                  </p>
                  <p className="text-sm font-semibold tabular-nums text-slate-900">
                    {formatMoney(total)}
                  </p>
                </div>
              </div>
            </div>
            <ul className="w-full space-y-2 sm:w-1/2">
              {data.map((entry, index) => (
                <li
                  key={entry.expense}
                  className="flex items-center gap-2 text-xs"
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor: palette[index % palette.length],
                    }}
                  />
                  <span className="min-w-0 flex-1 truncate text-slate-600">
                    {entry.expense}
                  </span>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {compact(entry.amount)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function TopItems({ data }: { data: ItemPoint[] }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Top selling items</CardTitle>
        <p className="mt-0.5 text-xs text-slate-500">
          By sales value, last 6 months
        </p>
      </CardHeader>
      <CardBody className="h-[250px] pt-4">
        {data.length === 0 ? (
          <ChartEmpty message="No invoice lines in this period." />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout="vertical"
              margin={{ top: 4, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                horizontal={false}
                stroke="#e2e8f0"
              />
              <XAxis type="number" hide />
              <YAxis
                type="category"
                dataKey="item"
                width={104}
                tickLine={false}
                axisLine={false}
                tick={axisTick}
                tickFormatter={(value: string) => shortLabel(value)}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                cursor={{ fill: "rgba(148, 163, 184, 0.08)" }}
                formatter={(value) => formatMoney(value)}
              />
              <Bar
                dataKey="amount"
                name="Sales"
                fill="#0d9488"
                radius={[0, 4, 4, 0]}
                barSize={16}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardBody>
    </Card>
  );
}

function TopAccounts({ data }: { data: AccountPoint[] }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Outstanding balances</CardTitle>
        <p className="mt-0.5 text-xs text-slate-500">
          Largest customer dues
        </p>
      </CardHeader>
      <CardBody className="h-[250px] pt-4">
        {data.length === 0 ? (
          <ChartEmpty message="No outstanding customer balances." />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout="vertical"
              margin={{ top: 4, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                horizontal={false}
                stroke="#e2e8f0"
              />
              <XAxis type="number" hide />
              <YAxis
                type="category"
                dataKey="account"
                width={104}
                tickLine={false}
                axisLine={false}
                tick={axisTick}
                tickFormatter={(value: string) => shortLabel(value)}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                cursor={{ fill: "rgba(148, 163, 184, 0.08)" }}
                formatter={(value) => formatMoney(value)}
              />
              <Bar
                dataKey="balance"
                name="Balance"
                fill="#d97706"
                radius={[0, 4, 4, 0]}
                barSize={16}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardBody>
    </Card>
  );
}

export function DashboardCharts({ data }: { data: DashboardChartData }) {
  return (
    <div className="space-y-6">
      <MonthlyTrend data={data.monthly} />
      <div className="grid gap-6 lg:grid-cols-2">
        <CashFlow data={data.monthly} />
        <ExpenseSplit data={data.expenses} />
        <TopItems data={data.topItems} />
        <TopAccounts data={data.topAccounts} />
      </div>
    </div>
  );
}
