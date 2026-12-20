import React, { useState } from 'react';
import { Menu, X, LogOut, LayoutDashboard } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../context/AuthContext';
import { ROLE_PORTALS } from '../lib/authTypes';

interface TopNavProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

const NAV_LINKS = [
  { label: 'Services', href: '#services' },
  { label: 'Care Journey', href: '#journey' },
  { label: 'Patients', href: '#patients' },
  { label: 'Professionals', href: '#professionals' },
  { label: 'Contact', href: '#contact' },
];

export function TopNav({ currentPath, onNavigate }: TopNavProps) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleAnchor = (href: string) => {
    setMobileOpen(false);
    if (currentPath !== '/') {
      onNavigate('/');
      setTimeout(() => {
        const el = document.querySelector(href);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 80);
    } else {
      const el = document.querySelector(href);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header className="sticky top-0 z-50 border-b border-[#d9d7ce]/80 bg-[#f6f3ec]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 lg:px-8">
        {/* Zone 1: Brand */}
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="shrink-0 whitespace-nowrap text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#285a4b] rounded-lg"
          aria-label="MediVision AI Home"
        >
          <BrandLogo />
        </button>

        {/* Zone 2: Informational Nav Links */}
        <nav className="hidden md:flex items-center gap-6 lg:gap-8" aria-label="Primary navigation">
          {NAV_LINKS.map((link) => (
            <button
              key={link.href}
              type="button"
              onClick={() => handleAnchor(link.href)}
              className="whitespace-nowrap shrink-0 text-[14px] font-medium text-[#3b4743] transition-colors hover:text-[#285a4b]"
            >
              {link.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Auth Actions */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          {user ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate(ROLE_PORTALS[user.role].dashboardPath)}
                className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#e1eee6] px-3.5 py-2 text-[13px] font-semibold text-[#285a4b] transition-colors hover:bg-[#d1e4d9]"
              >
                <LayoutDashboard className="h-4 w-4" />
                Dashboard
              </button>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  onNavigate('/');
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#d6d3ca] bg-[#f4f1ea] px-3 py-2 text-[13px] font-medium text-[#33403c] transition-colors hover:bg-[#eae6dd]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="whitespace-nowrap shrink-0 rounded-lg bg-[#285a4b] px-4 py-2 text-[13px] font-semibold text-[#f8f6f1] transition-colors hover:bg-[#1f473b]"
            >
              Sign In
            </button>
          )}
        </div>

        {/* Mobile Menu Trigger */}
        <button
          type="button"
          className="inline-flex md:hidden items-center justify-center rounded-lg border border-[#d6d3ca] p-2 text-[#2b3733]"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#dedbd2] bg-[#f4f1ea] px-5 py-4 md:hidden">
          <div className="flex flex-col gap-3">
            {NAV_LINKS.map((link) => (
              <button
                key={link.href}
                type="button"
                onClick={() => handleAnchor(link.href)}
                className="py-1.5 text-left text-[15px] font-medium text-[#2d3935] hover:text-[#285a4b]"
              >
                {link.label}
              </button>
            ))}
            <hr className="border-[#dcd9d0]" />
            {user ? (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onNavigate(ROLE_PORTALS[user.role].dashboardPath);
                  }}
                  className="rounded-lg bg-[#e1eee6] px-4 py-2.5 text-center text-[14px] font-semibold text-[#285a4b]"
                >
                  Open Dashboard
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setMobileOpen(false);
                    await logout();
                    onNavigate('/');
                  }}
                  className="rounded-lg border border-[#d6d3ca] bg-[#ebe8e0] px-4 py-2.5 text-center text-[14px] font-medium text-[#2d3935]"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onNavigate('/login');
                }}
                className="rounded-lg bg-[#285a4b] px-4 py-2.5 text-center text-[14px] font-semibold text-[#f8f6f1]"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
