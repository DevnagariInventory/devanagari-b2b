"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { BucketUnit, MoneyPoint } from "@/lib/channel-math";
import { formatINR } from "@/lib/format";

const tick = { fontSize: 13, fill: "hsl(var(--muted-foreground))" };

const label = (date: string, unit: BucketUnit) =>
  new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", {
    timeZone: "UTC",
    month: "short",
    ...(unit === "month" ? { year: "2-digit" } : { day: "numeric" }),
  });

/** ₹950, ₹12k, ₹1.5L */
const short = (n: number) =>
  n >= 100000 ? `₹${+(n / 100000).toFixed(1)}L` : n >= 1000 ? `₹${+(n / 1000).toFixed(1)}k` : `₹${n}`;

function Details({ active, payload, unit }: { active?: boolean; payload?: { payload: MoneyPoint }[]; unit: BucketUnit }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  const line = (name: string, value: string, color?: string) => (
    <div className="flex items-center justify-between gap-6">
      <span className="flex items-center gap-2 text-muted-foreground">
        {color && <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />}
        {name}
      </span>
      <span className="font-semibold tabular-nums">{value}</span>
    </div>
  );
  return (
    <div className="min-w-[220px] space-y-1 rounded-xl border border-border bg-card p-3 text-sm shadow-lg">
      <p className="font-semibold">
        {unit === "week" ? "Week from " : ""}
        {label(p.date, unit)}
      </p>
      {line("B2B", formatINR(p.b2b), "var(--viz-b2b)")}
      {line("Website", formatINR(p.b2c), "var(--viz-b2c)")}
      {line("Total", formatINR(Math.round((p.b2b + p.b2c) * 100) / 100))}
      {line("Website orders", String(p.orders))}
    </div>
  );
}

export default function ChannelChart({ points, unit }: { points: MoneyPoint[]; unit: BucketUnit }) {
  return (
    <div className="h-[300px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="date" tickFormatter={(d) => label(String(d), unit)} tick={tick} tickLine={false} stroke="hsl(var(--border))" minTickGap={12} />
          <YAxis tickFormatter={(v) => short(Number(v))} tick={tick} tickLine={false} axisLine={false} width={56} />
          <Tooltip cursor={{ fill: "hsl(var(--muted))" }} content={<Details unit={unit} />} />
          <Bar dataKey="b2b" stackId="money" fill="var(--viz-b2b)" stroke="hsl(var(--card))" maxBarSize={30} />
          <Bar dataKey="b2c" stackId="money" fill="var(--viz-b2c)" stroke="hsl(var(--card))" maxBarSize={30} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
