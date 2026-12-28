import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * CARBONA wordmark — pyramid mascot + Arabic "كربونة" over letterspaced
 * CARBONA, matching the live brand lockup.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <Image
      src="/mascot.png"
      alt="CARBONA"
      width={624}
      height={420}
      priority
      className={cn("h-10 w-auto", className)}
    />
  );
}

export function Logo({
  className,
  tone = "dark",
  size = "md",
}: {
  className?: string;
  tone?: "dark" | "light";
  size?: "sm" | "md";
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark className={size === "sm" ? "h-8 w-auto" : "h-10 w-auto"} />
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-arabic font-bold",
            size === "sm" ? "text-lg" : "text-xl",
            "text-gold",
          )}
          dir="rtl"
          lang="ar"
        >
          كربونة
        </span>
        <span
          className={cn(
            "font-sans font-bold uppercase tracking-[0.18em]",
            size === "sm" ? "text-[10px]" : "text-[11px]",
            tone === "light" ? "text-[#f9f5ec]" : "text-forest-900 dark:text-[#f9f5ec]",
          )}
        >
          CARBONA
        </span>
      </span>
    </span>
  );
}
