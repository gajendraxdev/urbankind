import Link from "next/link";

/** Bundled demonstration photos retain a visible route to their attribution. */
export function PhotoCredit({ src }: { src: string | null }) {
  if (!src?.startsWith("/media/demo-v2/")) return null;
  const file = src.slice("/media/demo-v2/".length);
  return (
    <small className="fine">
      <Link className="text-link" href={`/photo-credits#${encodeURIComponent(file)}`}>
        Illustrative photo · Credits
      </Link>
    </small>
  );
}
