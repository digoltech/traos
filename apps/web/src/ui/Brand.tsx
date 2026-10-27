import Image from "next/image";
import Link from "next/link";

export function Brand({
  className = "",
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <Link
      href="/"
      className={`digol-brand ${className}`}
      aria-label="Traos by DigolTech home"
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
