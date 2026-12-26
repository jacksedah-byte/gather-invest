"use client";
export default function Err({ reset }: { reset: () => void }) { return <main className="mx-auto max-w-lg p-8"><h1>This page could not load</h1><p className="mt-2 text-muted">The database or a data source did not respond. Your records are unchanged.</p><button className="btn btn-primary mt-4" onClick={reset}>Try again</button></main>; }
