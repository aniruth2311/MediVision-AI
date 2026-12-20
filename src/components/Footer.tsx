import React from 'react';
import { BrandLogo } from './BrandLogo';
import { ROLE_ORDER, ROLE_PORTALS } from '../lib/authTypes';

interface FooterProps {
  onNavigate: (path: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const scrollToSection = (id: string) => {
    onNavigate('/');
    setTimeout(() => {
      const el = document.querySelector(id);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }, 80);
  };

  return (
    <footer className="border-t border-[#d7d4cb] bg-[#ece8df] text-[#2d3935]">
      <div className="mx-auto max-w-7xl px-5 py-12 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
          {/* Brand Column */}
          <div className="md:col-span-2 space-y-4">
            <BrandLogo />
            <p className="max-w-md text-[14px] leading-relaxed text-[#4f5d58]">
              MediVision AI supports patients, families, and healthcare professionals with guided
              health education, preventive wellness tracking, whole-body anatomy visualization, and
              structured clinical information workflows.
            </p>
            <p className="max-w-lg text-[12px] leading-relaxed text-[#5c6863]">
              <strong>Clinical Education Notice:</strong> MediVision AI provides educational health
              information and wellness estimates only. It is not a medical device and does not
              replace professional diagnosis, treatment, or emergency care.
            </p>
          </div>

          {/* Access Portals */}
          <div>
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#4e5b56]">
              Access Portals
            </h3>
            <ul className="mt-4 space-y-2.5 text-[14px]">
              {ROLE_ORDER.map((roleKey) => {
                const portal = ROLE_PORTALS[roleKey];
                return (
                  <li key={roleKey}>
                    <button
                      type="button"
                      onClick={() => onNavigate(portal.path)}
                      className="text-[#34423d] transition-colors hover:text-[#285a4b]"
                    >
                      {portal.shortTitle}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Platform Information */}
          <div>
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#4e5b56]">
              Platform Information
            </h3>
            <ul className="mt-4 space-y-2.5 text-[14px]">
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection('#services')}
                  className="text-[#34423d] transition-colors hover:text-[#285a4b]"
                >
                  Healthcare Services
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection('#journey')}
                  className="text-[#34423d] transition-colors hover:text-[#285a4b]"
                >
                  Care Journey
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection('#safety')}
                  className="text-[#34423d] transition-colors hover:text-[#285a4b]"
                >
                  Safety &amp; Privacy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection('#contact')}
                  className="text-[#34423d] transition-colors hover:text-[#285a4b]"
                >
                  Contact Support
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-[#d4d0c6] pt-6 text-[12px] text-[#57635f] sm:flex-row sm:items-center">
          <span>© {new Date().getFullYear()} MediVision AI · Preventive Healthcare &amp; Education</span>
          <span>Authorized account portals · Educational, non-diagnostic platform</span>
        </div>
      </div>
    </footer>
  );
}
