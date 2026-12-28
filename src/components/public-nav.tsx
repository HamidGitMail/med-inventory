import Link from "next/link";
import { ArrowRight, Boxes } from "lucide-react";

import { MobileDrawer } from "@/components/ui/mobile-drawer";

const links = [
  { href: "/", label: "Home" },
  { href: "/features", label: "Features" },
  { href: "/why-medstock", label: "Why MedStock" },
  { href: "/#pricing", label: "Subscribe" },
];

export function PublicNav({
  session,
  activePath,
}: {
  session: { isSuperAdmin?: boolean } | null;
  activePath?: string;
}) {
  return (
    <nav className="fixed top-0 left-0 right-0 z-50 border-b border-[var(--border)] bg-[var(--background)]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-[var(--radius-sm)] bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-glow">
            <Boxes size={16} />
          </span>
          <span className="text-base font-semibold tracking-tight text-[var(--text)]">MedStock</span>
        </Link>

        {/* Desktop */}
        <div className="hidden items-center gap-5 md:flex">
          {links.map((l) =>
            l.href === activePath ? (
              <span key={l.label} className="text-sm font-semibold text-[var(--text)]">{l.label}</span>
            ) : (
              <Link key={l.label} href={l.href} className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)] transition-colors">
                {l.label}
              </Link>
            ),
          )}
          {session ? (
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-teal)] px-5 py-2 text-sm font-semibold text-white shadow-glow transition hover:opacity-90"
            >
              Dashboard <ArrowRight size={14} />
            </Link>
          ) : (
            <>
              {activePath === "/login" ? (
                <span className="text-sm font-semibold text-[var(--text)]">Login</span>
              ) : (
                <Link href="/login" className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)] transition-colors">
                  Login
                </Link>
              )}
              <Link
                href="/subscribe?plan=trial"
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-teal)] px-5 py-2 text-sm font-semibold text-white shadow-glow transition hover:opacity-90"
              >
                Start free <ArrowRight size={14} />
              </Link>
            </>
          )}
        </div>

        {/* Mobile */}
        <div className="md:hidden">
          <MobileDrawer>
            <div className="flex flex-col gap-1">
              {links.map((l) => (
                <Link key={l.label} href={l.href} className={`rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium ${l.href === activePath ? "text-[var(--color-teal)] font-semibold" : "text-[var(--text)] hover:bg-[var(--surface-alt)]"}`}>
                  {l.label}
                </Link>
              ))}
              {!session && (
                <Link href="/login" className={`rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium ${activePath === "/login" ? "text-[var(--color-teal)] font-semibold" : "text-[var(--text)] hover:bg-[var(--surface-alt)]"}`}>
                  Login
                </Link>
              )}
              <div className="mt-3 border-t border-[var(--border)] pt-3">
                {session ? (
                  <Link href="/dashboard" className="block rounded-full bg-[var(--color-teal)] px-5 py-2.5 text-center text-sm font-semibold text-white shadow-glow">
                    Dashboard
                  </Link>
                ) : (
                  <Link href="/subscribe?plan=trial" className="block rounded-full bg-[var(--color-teal)] px-5 py-2.5 text-center text-sm font-semibold text-white shadow-glow">
                    Start free trial
                  </Link>
                )}
              </div>
            </div>
          </MobileDrawer>
        </div>
      </div>
    </nav>
  );
}
