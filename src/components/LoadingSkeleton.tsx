export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-12 w-full rounded-xl bg-gradient-to-r from-[#e2ece6] via-[#ebf2ee] to-[#e2ece6] animate-pulse"
        />
      ))}
    </div>
  );
}
