import React, { useSyncExternalStore } from 'react';
import { Cookie } from 'lucide-react';
import { getConsent, setConsent, subscribeConsent } from '../services/localStore';

/** The visitor's storage choice, re-rendering when it changes */
export const useConsent = () => useSyncExternalStore(subscribeConsent, getConsent, getConsent);

/**
 * Storage consent, shown at the bottom of every page until the visitor answers. Not a modal: the site works
 * either way. SysLab sets no cookies; the question is whether the anonymous workspace id may be kept in
 * localStorage so projects are still there on the next visit.
 */
export const ConsentBanner: React.FC = () => {
  const consent = useConsent();
  if (consent !== null) return null;

  return (
    <div
      role="region"
      aria-label="Storage consent"
      className="fixed inset-x-0 bottom-0 z-[60] p-3 sm:p-4 pointer-events-none"
    >
      <div className="pointer-events-auto mx-auto max-w-3xl bg-white border border-border rounded-2xl shadow-float p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex gap-3 flex-1 min-w-0">
          <div className="w-9 h-9 shrink-0 rounded-xl bg-blue-50 border border-blue-100 text-primary flex items-center justify-center">
            <Cookie className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-ink">Keep your projects on this browser?</p>
            <p className="text-[12px] text-muted mt-0.5 leading-relaxed">
              SysLab uses no cookies and no tracking. With your OK, we save a random anonymous id in this browser's
              local storage so your projects are still here next time. Without it, everything lasts only until you
              close this tab.{' '}
              <a href="/#privacy" className="text-primary font-medium hover:underline">
                Learn more
              </a>
            </p>
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setConsent('session')}
            className="h-9 px-3.5 rounded-lg border border-border text-[13px] font-medium text-ink hover:bg-gray-50"
          >
            This session only
          </button>
          <button
            type="button"
            onClick={() => setConsent('accepted')}
            className="h-9 px-3.5 rounded-lg bg-primary text-white text-[13px] font-semibold hover:bg-primary-hover"
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
};
