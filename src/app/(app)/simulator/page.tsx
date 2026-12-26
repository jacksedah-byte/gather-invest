import { Head } from "@/components/ui"; import { Simulator } from "./sim";
export const metadata = { title: "Investment simulator" };
export default async function P({ searchParams }: { searchParams: Promise<{ start?: string; yield?: string }> }) { const s = await searchParams, n = (x?: string) => (Number(x) > 0 && Number(x) < 1e12 ? Number(x) : 0); return <><Head title="Investment simulator" sub="See how regular investing could add up, and what fees, inflation, missed payments and market falls do to it." /><Simulator start={n(s.start)} yieldPct={n(s.yield)} /></>; }
