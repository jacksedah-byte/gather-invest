import Link from "next/link";
export default function NF() { return <main className="mx-auto max-w-lg p-8"><h1>Not found</h1><p className="mt-2 text-muted">This page does not exist, or you do not have access to it.</p><Link href="/" className="btn mt-4">Go to dashboard</Link></main>; }
