interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div
      className={[
        "animate-pulse rounded-md bg-slate-200/80",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    />
  );
}

export function SkeletonCard() {
  return <Skeleton className="h-24 w-full rounded-2xl" />;
}
