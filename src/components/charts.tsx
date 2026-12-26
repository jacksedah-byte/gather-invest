"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AreaSeries, CandlestickSeries, createChart, HistogramSeries, type IChartApi } from "lightweight-charts";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const compact = (v: number) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(v), full = (v: number) => v.toLocaleString("en-KE", { maximumFractionDigits: 2 });
interface B { date: string; open: number | null; high: number | null; low: number | null; close: number; volume: number | null }
const RANGES = { "1M": 31, "6M": 183, "1Y": 366, "5Y": 1830 } as const;
export function PriceChart({ bars, currency }: { bars: B[]; currency: string }) {
  const el = useRef<HTMLDivElement>(null), [range, setRange] = useState<keyof typeof RANGES>("1Y"), [candles, setCandles] = useState(false), [tip, setTip] = useState<B | null>(null), ohlc = bars.some((b) => b.open && b.high && b.low);
  const shown = useMemo(() => { const last = bars.at(-1); if (!last) return []; const from = new Date(Date.parse(last.date) - RANGES[range] * 864e5).toISOString().slice(0, 10); return bars.filter((b) => b.date >= from); }, [bars, range]);
  useEffect(() => {
    if (!el.current || !shown.length) return; let chart: IChartApi | undefined;
    const draw = () => {
      chart?.remove(); chart = createChart(el.current!, { autoSize: true, layout: { background: { color: "transparent" }, textColor: css("--muted"), fontFamily: "Open Sans Variable, sans-serif", attributionLogo: true }, grid: { vertLines: { visible: false }, horzLines: { color: css("--line") } }, rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.08, bottom: 0.24 } }, timeScale: { borderVisible: false }, handleScroll: false, handleScale: false });
      const s = candles ? chart.addSeries(CandlestickSeries, { upColor: css("--up"), downColor: css("--down"), wickUpColor: css("--up"), wickDownColor: css("--down"), borderVisible: false }) : chart.addSeries(AreaSeries, { lineColor: css("--s1"), lineWidth: 2, topColor: css("--s1") + "44", bottomColor: css("--s1") + "00" });
      s.setData(shown.map((b) => (candles ? { time: b.date, open: b.open ?? b.close, high: b.high ?? b.close, low: b.low ?? b.close, close: b.close } : { time: b.date, value: b.close })) as never);
      if (shown.some((b) => b.volume)) { const v = chart.addSeries(HistogramSeries, { priceScaleId: "v", priceFormat: { type: "volume" }, color: css("--muted") + "55", lastValueVisible: false, priceLineVisible: false }); chart.priceScale("v").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } }); v.setData(shown.filter((b) => b.volume).map((b) => ({ time: b.date, value: b.volume! })) as never); }
      const by = new Map(shown.map((b) => [b.date, b])); chart.subscribeCrosshairMove((p) => setTip(p.time ? by.get(String(p.time)) ?? null : null)); chart.timeScale().fitContent();
    };
    draw(); const o = new MutationObserver(draw); o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] }); return () => { o.disconnect(); chart?.remove(); };
  }, [shown, candles]);
  if (!bars.length) return <p className="py-8 text-muted">No price history is stored for this security. It appears after a provider or an administrator import supplies daily closes.</p>;
  const t = tip ?? shown.at(-1)!;
  return <div><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><p className="text-[.85rem] tabular-nums text-muted" aria-live="off">{t.date}: close <strong className="text-ink">{currency} {full(t.close)}</strong>{t.high && t.low ? `, range ${full(t.low)} to ${full(t.high)}` : ""}{t.volume ? `, volume ${compact(t.volume)}` : ""}</p>
    <div className="flex gap-1" role="group" aria-label="Chart range">{(Object.keys(RANGES) as (keyof typeof RANGES)[]).map((r) => <button key={r} aria-pressed={r === range} onClick={() => setRange(r)} className={`btn btn-sm ${r === range ? "!bg-accent-soft" : ""}`}>{r}</button>)}{ohlc && <button aria-pressed={candles} onClick={() => setCandles(!candles)} className={`btn btn-sm ${candles ? "!bg-accent-soft" : ""}`}>Candles</button>}</div></div>
    <div ref={el} className="h-72 md:h-80" role="img" aria-label={`Price history, ${shown[0].date} to ${shown.at(-1)!.date}: from ${full(shown[0].close)} to ${full(shown.at(-1)!.close)} ${currency}`} /></div>;
}
const ax = { stroke: "var(--muted)", fontSize: 12, tickLine: false, axisLine: false } as const, tt = { contentStyle: { background: "var(--panel)", border: "1px solid var(--line)", borderRadius: 6, color: "var(--ink)", fontSize: 13 }, labelStyle: { color: "var(--muted)" }, itemStyle: { color: "var(--ink)" } };
export function Lines({ data, x, series, unit = "", height = 260, label }: { data: Record<string, string | number | null>[]; x: string; series: { key: string; name: string }[]; unit?: string; height?: number; label: string }) {
  return <div role="img" aria-label={label}><ResponsiveContainer width="100%" height={height}><LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}><CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey={x} {...ax} minTickGap={42} /><YAxis {...ax} width={56} tickFormatter={compact} domain={["auto", "auto"]} /><Tooltip {...tt} formatter={(v) => `${unit}${full(Number(v))}`} />{series.length > 1 && <Legend itemSorter={null} formatter={(v) => <span style={{ color: "var(--ink)", fontSize: 13 }}>{v}</span>} />}{series.map((s, i) => <Line key={s.key} dataKey={s.key} name={s.name} stroke={`var(--s${i + 1})`} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} connectNulls />)}</LineChart></ResponsiveContainer></div>;
}
export function Columns({ data, x, y, name, unit = "", height = 220 }: { data: Record<string, string | number>[]; x: string; y: string; name: string; unit?: string; height?: number }) {
  return <div role="img" aria-label={`${name} by ${x}`}><ResponsiveContainer width="100%" height={height}><BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}><CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey={x} {...ax} /><YAxis {...ax} width={56} tickFormatter={compact} /><Tooltip {...tt} cursor={{ fill: "var(--raised)" }} formatter={(v) => `${unit}${full(Number(v))}`} /><Bar dataKey={y} name={name} fill="var(--s1)" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} /></BarChart></ResponsiveContainer></div>;
}
