import { ImageOff } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchReferenceImage } from "../../api/pillRecognition";
import { Skeleton } from "../ui/Skeleton";

/** A reference image served behind the login (fetched with the token, shown from memory). */
export function ReferenceImage({ url, alt }: { url: string; alt: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    setSrc(null);
    setFailed(false);
    fetchReferenceImage(url)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);

  if (failed) {
    return (
      <div className="flex aspect-[8/7] w-full items-center justify-center rounded-xl bg-slate-100 text-xs text-slate-500">
        <ImageOff className="mr-1 h-4 w-4" aria-hidden="true" /> Image unavailable
      </div>
    );
  }
  if (!src) return <Skeleton className="aspect-[8/7] w-full rounded-xl" />;
  return <img src={src} alt={alt} className="w-full rounded-xl border border-matcha-200 bg-slate-100" />;
}
