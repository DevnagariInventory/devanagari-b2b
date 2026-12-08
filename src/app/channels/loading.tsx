/** Shown while the website figures are being read. */
export default function Loading() {
  const block = "animate-pulse rounded-2xl bg-muted";
  return (
    <div className="space-y-6" role="status" aria-label="Loading sales channels">
      <div className={`h-16 w-64 ${block}`} />
      <div className={`h-56 ${block}`} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`h-32 ${block}`} />
        ))}
      </div>
      <div className={`h-80 ${block}`} />
    </div>
  );
}
