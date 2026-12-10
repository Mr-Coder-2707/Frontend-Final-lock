"use client";

import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * App page header — serif title + description on the left, actions on the
 * right. The dashboard variant shows the Nile/pyramids photo accent on the
 * trailing edge, mirroring the live product.
 */
export function PageHeader({
  title,
  description,
  actions,
  photoAccent = false,
  className,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  photoAccent?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden border-b border-border bg-background/95",
        className,
      )}
    >
      {photoAccent && (
        <div className="pointer-events-none absolute inset-y-0 end-0 hidden w-[46%] md:block" aria-hidden="true">
          <Image
            src="/hero-nile.png"
            alt=""
            fill
            sizes="46vw"
            className="object-cover object-[center_38%]"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-background via-background/55 to-transparent rtl:bg-gradient-to-l" />
        </div>
      )}
      <div className="relative flex flex-col gap-3 py-5 md:flex-row md:items-end md:justify-between md:gap-6 lg:px-8">
        <div className="min-w-0 px-4 lg:px-0">
          <h1 className="display text-[32px] font-bold leading-[38px] tracking-[-0.01em] text-foreground md:text-[28px] md:leading-[36px]">
            {title}
          </h1>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2 px-4 lg:px-0">{actions}</div>}
      </div>
    </div>
  );
}
