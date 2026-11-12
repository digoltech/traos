import Image from "next/image";
import Link from "next/link";

export function Brand({
  className = "",
  compact = false,
  href = "/",
}: {
  className?: string;
  compact?: boolean;
  href?: string;
}) {
  return (
    <Link
      href={href}
      className={`digol-brand ${className}`}
      aria-label={href === "/" ? "Traos by DigolTech home" : "Go to dashboard"}
    >
      <Image src="/digol-mark.svg" width={42} height={42} alt="" priority />
      {!compact && (
        <span>
          <strong>Traos</strong>
          <small>by DigolTech</small>
        </span>
      )}
    </Link>
  );
}
