import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

interface DashboardData {
  balance: number;
  monthIncome: number;
  monthExpense: number;
  todayIncome: number;
  todayExpense: number;
  categoryBreakdown: { name: string; value: number }[];
  dailyTotals: { date: string; income: number; expense: number }[];
}

const CHART_COLORS = [
  "hsl(142, 76%, 36%)",
  "hsl(160, 60%, 35%)",
  "hsl(220, 70%, 40%)",
  "hsl(270, 60%, 45%)",
  "hsl(30, 70%, 45%)",
  "hsl(350, 65%, 40%)",
  "hsl(190, 70%, 35%)",
  "hsl(45, 80%, 45%)",
];

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

export default function Dashboard() {
  const { data, isLoading } = useQuery<DashboardData>({
    queryKey: ["/api/dashboard"],
  });

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  const d = data || {
    balance: 0,
    monthIncome: 0,
    monthExpense: 0,
    todayIncome: 0,
    todayExpense: 0,
    categoryBreakdown: [],
    dailyTotals: [],
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold" data-testid="text-page-title">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Visão geral das suas finanças</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <SummaryCard
          title="Saldo Geral"
          value={formatCurrency(d.balance)}
          icon={<Wallet className="h-4 w-4" />}
          variant={d.balance >= 0 ? "positive" : "negative"}
          testId="card-balance"
        />
        <SummaryCard
          title="Entradas do Mês"
          value={formatCurrency(d.monthIncome)}
          icon={<ArrowUpRight className="h-4 w-4" />}
          variant="positive"
          subtitle={`Hoje: ${formatCurrency(d.todayIncome)}`}
          testId="card-income"
        />
        <SummaryCard
          title="Saídas do Mês"
          value={formatCurrency(d.monthExpense)}
          icon={<ArrowDownRight className="h-4 w-4" />}
          variant="negative"
          subtitle={`Hoje: ${formatCurrency(d.todayExpense)}`}
          testId="card-expense"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-4">Gastos por Categoria</h3>
          {d.categoryBreakdown.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-sm text-muted-foreground">
              Nenhuma despesa registrada este mês
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={d.categoryBreakdown}
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    innerRadius={40}
                    paddingAngle={2}
                    dataKey="value"
                    nameKey="name"
                    label={({ name, percent }) =>
                      `${name} ${(percent * 100).toFixed(0)}%`
                    }
                    labelLine={false}
                  >
                    {d.categoryBreakdown.map((_, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={CHART_COLORS[index % CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number) => formatCurrency(value)}
                    contentStyle={{
                      borderRadius: "6px",
                      fontSize: "12px",
                      border: "1px solid hsl(var(--border))",
                      backgroundColor: "hsl(var(--card))",
                      color: "hsl(var(--card-foreground))",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-4">Entradas vs Saídas (últimos 7 dias)</h3>
          {d.dailyTotals.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-sm text-muted-foreground">
              Nenhuma transação nos últimos 7 dias
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d.dailyTotals}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="hsl(var(--border))"
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11 }}
                    stroke="hsl(var(--muted-foreground))"
                  />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    stroke="hsl(var(--muted-foreground))"
                    tickFormatter={(v) =>
                      v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v
                    }
                  />
                  <Tooltip
                    formatter={(value: number) => formatCurrency(value)}
                    contentStyle={{
                      borderRadius: "6px",
                      fontSize: "12px",
                      border: "1px solid hsl(var(--border))",
                      backgroundColor: "hsl(var(--card))",
                      color: "hsl(var(--card-foreground))",
                    }}
                  />
                  <Bar
                    dataKey="income"
                    name="Entradas"
                    fill="hsl(142, 76%, 36%)"
                    radius={[3, 3, 0, 0]}
                  />
                  <Bar
                    dataKey="expense"
                    name="Saídas"
                    fill="hsl(0, 84%, 40%)"
                    radius={[3, 3, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function SummaryCard({
  title,
  value,
  icon,
  variant,
  subtitle,
  testId,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
  variant: "positive" | "negative";
  subtitle?: string;
  testId: string;
}) {
  return (
    <Card className="p-4" data-testid={testId}>
      <div className="flex items-center justify-between gap-4 mb-2">
        <span className="text-sm text-muted-foreground">{title}</span>
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-md ${
            variant === "positive"
              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "bg-red-500/10 text-red-600 dark:text-red-400"
          }`}
        >
          {icon}
        </div>
      </div>
      <p
        className={`text-xl font-bold ${
          variant === "positive"
            ? "text-emerald-600 dark:text-emerald-400"
            : "text-red-600 dark:text-red-400"
        }`}
      >
        {value}
      </p>
      {subtitle && (
        <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
      )}
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-6 w-32 mb-1" />
        <Skeleton className="h-4 w-48" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <Card key={i} className="p-4">
            <Skeleton className="h-4 w-24 mb-3" />
            <Skeleton className="h-7 w-32" />
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <Skeleton className="h-4 w-40 mb-4" />
          <Skeleton className="h-64 w-full" />
        </Card>
        <Card className="p-4">
          <Skeleton className="h-4 w-52 mb-4" />
          <Skeleton className="h-64 w-full" />
        </Card>
      </div>
    </div>
  );
}
