"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { logoutAction } from "@/app/login/actions";
import { PixelButton } from "@/components/PixelButton/PixelButton";
import { UserAvatar } from "@/components/UserAvatar/UserAvatar";
import type { UserRole } from "@/lib/auth/roles";

const householdNavigation = [
  { href: "/", label: "Home" },
  { href: "/calendar", label: "Calendar" },
  { href: "/events", label: "Events" },
  { href: "/updates", label: "Updates" },
  { href: "/contacts", label: "Contacts" },
];

const adminNavigation = [
  { href: "/users", label: "Users" },
  { href: "/settings", label: "Settings" },
];

type HeaderProps = {
  activeUserName: string;
  role: UserRole;
};

export function Header({
  activeUserName,
  role,
}: HeaderProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const isAdmin = role === "Admin";
  const visibleNavigationItems = isAdmin ? adminNavigation : householdNavigation;

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  function renderNavigation(className: string) {
    return (
      <nav className={className} aria-label="Main navigation">
        {visibleNavigationItems.map(({ href, label }) => (
          <PixelButton
            key={href}
            className="header-button"
            href={href}
            selected={pathname === href}
            onClick={() => setMenuOpen(false)}
          >
            {label}
          </PixelButton>
        ))}
      </nav>
    );
  }

  function renderAccountLink() {
    return (
      <Link
        href="/user"
        className="active-user-display"
        aria-current={pathname === "/user" ? "page" : undefined}
        onClick={() => setMenuOpen(false)}
      >
        <UserAvatar name={activeUserName} decorative />
        <span>{activeUserName}</span>
      </Link>
    );
  }

  return (
    <header className="site-header">
      <Link className="site-title" href={isAdmin ? "/users" : "/"}>
        <picture>
          <source media="(max-width: 42rem)" srcSet="/images/logo.png" />
          <Image
            className="pixel-art"
            src="/images/logo_flat.png"
            alt="Plan Your Chaos"
            width={176}
            height={64}
            unoptimized
          />
        </picture>
      </Link>

      <div className="desktop-actions">
        {renderNavigation("desktop-navigation")}
        {renderAccountLink()}
        <form action={logoutAction}>
          <PixelButton type="submit" className="header-button">
            Logout
          </PixelButton>
        </form>
      </div>

      <div className="mobile-actions">
        {renderAccountLink()}

        <button
          className="menu-button"
          type="button"
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Image
            className="menu-icon menu-icon-default"
            src={
              menuOpen
                ? "/images/menu-open.png"
                : "/images/menu-closed.png"
            }
            alt=""
            width={64}
            height={64}
            unoptimized
          />
          <Image
            className="menu-icon menu-icon-hover"
            src={
              menuOpen
                ? "/images/menu-open-hover.png"
                : "/images/menu-closed-hover.png"
            }
            alt=""
            width={64}
            height={64}
            unoptimized
          />
        </button>
      </div>

      {menuOpen && (
        <div id="mobile-navigation">
          {renderNavigation("mobile-navigation")}
          <div className="mobile-logout">
            <form action={logoutAction}>
              <PixelButton type="submit" className="header-button">
                Logout
              </PixelButton>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}
