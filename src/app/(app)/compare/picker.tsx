"use client"; import { useRouter } from "next/navigation"; import { SecuritySearch } from "@/components/client";
export function Picker({ ids }: { ids: string[] }) { const r = useRouter(); return <SecuritySearch key={ids.join()} kind="tradable" placeholder="Add a security to compare" onPick={(h) => h && !ids.includes(h.id) && r.push(`/compare?ids=${[...ids, h.id].slice(0, 6).join(",")}`)} />; }
