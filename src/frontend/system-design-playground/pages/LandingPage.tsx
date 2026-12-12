import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Boxes,
  Check,
  FolderOpen,
  GitCompare,
  KeyRound,
  Play,
  ShieldCheck,
  X,
} from 'lucide-react';
import { BRAND } from '../config/brand';
import { TEMPLATES } from '../templates/templates';
import { diagramApi, peekGuestId } from '../services/api';
import { BrandMark } from '../components/BrandLogo';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const FEATURES = [
  {
    icon: Boxes,
    title: 'Drag-and-drop architecture',
    text: 'Clients, load balancers, servers, caches, queues and databases, each with realistic capacity settings.',
  },
  {
    icon: Activity,
    title: 'Live load simulation',
    text: 'Push traffic through your design and watch latency, errors, queues and saturation change in real time.',
  },
  {
    icon: GitCompare,
    title: 'Versions and comparison',
    text: 'Save versions of a design, then run two of them side by side to see which one holds up.',
  },
  {
    icon: ShieldCheck,
    title: 'Resilience and cost',
    text: 'Add retries, timeouts and circuit breakers to any connection, pick a load-balancing algorithm, and see what the design costs per month.',
  },
];

const STEPS = [
  { title: 'Start', text: 'Open the playground on a blank canvas, or pick a template that comes with a guided lesson.' },
  { title: 'Design and simulate', text: 'Connect components, set capacities, press Play and watch where the system breaks.' },
  { title: 'Save and compare', text: 'Save your project and its versions, compare them, or export them as JSON to share.' },
];

const STORED = [
  'The diagrams you save: their names, descriptions, components and versions',
  'A random workspace id (for example guest-3f2b…), created by your browser. It is kept in local storage only if you accept',
  'When each project was created and last changed, and when your workspace was last used',
];

const NOT_STORED = [
  'No account, name, email address or password',
  'No cookies at all, and no analytics or advertising trackers',
  'No raw IP addresses in our database or anti-spam counters (they use a one-way hash and expire within 48 hours)',
];

const FAQ = [
  {
    q: 'Is SysLab really free?',
    a: 'Yes. Every feature is free, with no trial, no paid plan and no sign-up.',
  },
  {
    q: 'How does SysLab know which projects are mine?',
    a: 'When you open the playground, your browser creates a random workspace id. Projects you save are linked to that id, and only a browser that holds it can open them. If you accept browser storage, the id is kept in local storage so your projects are still there next time; if you choose "This session only", it disappears when you close the tab.',
  },
  {
    q: 'Can I use my projects on another device or browser?',
    a: 'Each browser has its own workspace. To move a project, use Export JSON in the editor and Import JSON on the other device.',
  },
  {
    q: 'Does SysLab use cookies?',
    a: 'No. It sets no cookies and loads no analytics or ad trackers. It only asks whether it may keep the anonymous workspace id (and your unsaved draft) in local storage. You can change or withdraw that choice at any time in Settings.',
  },
  {
    q: 'How long are my projects kept?',
    a: 'As long as you keep using them. A workspace that has not been used for 12 months is deleted, and a "This session only" workspace is deleted 7 days after its last use, since nobody can open it again once the tab is closed. Deleted projects are removed for good after 30 days.',
  },
  {
    q: 'What happens if I clear my browser data?',
    a: 'The workspace id is deleted, so the projects linked to it can no longer be opened. Export anything you want to keep first.',
  },
  {
    q: 'Can other people see my projects?',
    a: 'No. There is no public listing, and another workspace id gets "not found" for your projects. Treat your workspace id like a password and do not share it.',
  },
  {
    q: 'Are there any limits?',
    a: 'To keep the service fair and free of spam, a workspace can keep up to 100 projects with up to 200 versions each, and requests are rate limited per network and per browser. Normal use never reaches these limits.',
  },
];

/** Public home page: what SysLab is, how it works and how data is handled. Fully anonymous: visiting it creates nothing. */
export const LandingPage: React.FC = () => {
  useDocumentTitle();
  const navigate = useNavigate();
  const [projectCount, setProjectCount] = useState(0);

  useEffect(() => {
    // Only a returning visitor has a workspace; do not create an id just by visiting the home page
    if (peekGuestId()) {
      diagramApi
        .getAll()
        .then((all) => setProjectCount(all.length))
        .catch(() => setProjectCount(0));
    }
  }, []);

  return (
    <div className="h-screen overflow-y-auto bg-canvas text-ink font-sans">
      {/* Hero */}
      <section className="bg-brand-navy text-white">
        <header className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2" aria-label={BRAND.name}>
            <BrandMark />
            <span className="text-[15px] font-bold tracking-tight">
              Sys<span className="text-brand-cyan">Lab</span>
            </span>
          </Link>
          <nav className="flex items-center gap-1">
            <a href="#how-it-works" className="hidden sm:inline-flex h-8 items-center px-3 rounded-lg text-[13px] font-medium text-slate-300 hover:text-white hover:bg-white/10">
              How it works
            </a>
            <a href="#privacy" className="hidden sm:inline-flex h-8 items-center px-3 rounded-lg text-[13px] font-medium text-slate-300 hover:text-white hover:bg-white/10">
              Privacy
            </a>
            <Link to="/projects" className="h-8 inline-flex items-center px-3 rounded-lg text-[13px] font-medium text-slate-300 hover:text-white hover:bg-white/10">
              My projects
            </Link>
          </nav>
        </header>

        <div className="max-w-6xl mx-auto px-6 pt-10 pb-20 flex flex-col items-center text-center">
          <img
            src={BRAND.assets.logo}
            alt={`${BRAND.name} – ${BRAND.tagline}`}
            className="w-[300px] sm:w-[400px] h-auto"
            width={1200}
            height={443}
          />
          <h1 className="sr-only">{BRAND.fullName}</h1>
          <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-slate-300">{BRAND.description}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-[12px] font-medium">
            {['100% free', 'No sign-up', 'No personal data'].map((label) => (
              <span key={label} className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-slate-200">
                <Check className="w-3.5 h-3.5 text-brand-cyan" />
                {label}
              </span>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/editor')}
              className="h-11 inline-flex items-center gap-2 px-5 rounded-xl bg-primary text-white text-[14px] font-semibold hover:bg-primary-hover shadow-lg shadow-blue-900/30"
            >
              <Play className="w-4 h-4" />
              Open the playground
            </button>
            <button
              type="button"
              onClick={() => navigate('/projects')}
              className="h-11 inline-flex items-center gap-2 px-5 rounded-xl border border-white/20 text-white text-[14px] font-semibold hover:bg-white/10"
            >
              <FolderOpen className="w-4 h-4" />
              My projects{projectCount > 0 ? ` (${projectCount})` : ''}
            </button>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-6xl mx-auto px-6 py-14" aria-labelledby="features-title">
        <h2 id="features-title" className="text-[20px] font-bold tracking-tight">What you can do</h2>
        <p className="text-[13px] text-muted mt-1 mb-5">Learn system design by building, breaking and fixing architectures, right in the browser.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="bg-white border border-border rounded-2xl p-5">
              <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 text-primary flex items-center justify-center mb-3">
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="text-[14px] font-semibold text-ink">{title}</h3>
              <p className="text-[13px] text-muted mt-1 leading-relaxed">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="max-w-6xl mx-auto px-6 pb-14 scroll-mt-4" aria-labelledby="how-title">
        <h2 id="how-title" className="text-[20px] font-bold tracking-tight">How it works</h2>
        <ol className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          {STEPS.map((step, index) => (
            <li key={step.title} className="bg-white border border-border rounded-2xl p-5">
              <span className="w-7 h-7 rounded-full bg-primary text-white text-[13px] font-bold inline-flex items-center justify-center">{index + 1}</span>
              <h3 className="mt-3 text-[14px] font-semibold text-ink">{step.title}</h3>
              <p className="text-[13px] text-muted mt-1 leading-relaxed">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Templates */}
      <section className="max-w-6xl mx-auto px-6 pb-14" aria-labelledby="templates-title">
        <h2 id="templates-title" className="text-[20px] font-bold tracking-tight">Start from a template</h2>
        <p className="text-[13px] text-muted mt-1 mb-4">Each template comes with a guided lesson and a load scenario that breaks something for you to fix.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              onClick={() => navigate(`/editor?template=${template.id}`)}
              className="group text-left bg-white border border-border rounded-xl p-4 hover:border-gray-300 hover:shadow-float transition-all"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-semibold text-ink">{template.title}</span>
                <span className="text-[10px] font-semibold uppercase text-muted">{template.tier}</span>
              </div>
              <p className="text-[12px] text-muted mt-1 line-clamp-2">{template.description}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-semibold text-primary opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity">
                Try it <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Privacy */}
      <section id="privacy" className="max-w-6xl mx-auto px-6 pb-14 scroll-mt-4" aria-labelledby="privacy-title">
        <div className="bg-white border border-border rounded-2xl p-6 sm:p-8">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h2 id="privacy-title" className="text-[20px] font-bold tracking-tight">Anonymous by design</h2>
          </div>
          <p className="text-[13px] text-muted mt-2 max-w-3xl leading-relaxed">
            You never sign up or tell us who you are, and visiting this page stores nothing. When you open the playground,
            your browser makes a random workspace id and the projects you save are linked to it. We ask before keeping
            that id in your browser, and you can change your answer in Settings at any time.
          </p>
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-[13px] font-semibold text-ink mb-2">What we store</h3>
              <ul className="space-y-2">
                {STORED.map((item) => (
                  <li key={item} className="flex gap-2 text-[13px] text-ink">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-[13px] font-semibold text-ink mb-2">What we never collect</h3>
              <ul className="space-y-2">
                {NOT_STORED.map((item) => (
                  <li key={item} className="flex gap-2 text-[13px] text-ink">
                    <X className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <p className="mt-6 flex gap-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-[13px] text-amber-900">
            <KeyRound className="w-4 h-4 shrink-0 mt-0.5" />
            Your workspace id works like a password for your projects. Keep it private, and do not put personal or
            confidential information in diagram names or descriptions.
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section className="max-w-3xl mx-auto px-6 pb-16" aria-labelledby="faq-title">
        <h2 id="faq-title" className="text-[20px] font-bold tracking-tight mb-4">Questions</h2>
        <div className="space-y-2">
          {FAQ.map(({ q, a }) => (
            <details key={q} className="group bg-white border border-border rounded-xl px-4 py-3">
              <summary className="cursor-pointer list-none flex items-center justify-between gap-3 text-[14px] font-semibold text-ink">
                {q}
                <ArrowRight className="w-4 h-4 text-muted transition-transform group-open:rotate-90" />
              </summary>
              <p className="mt-2 text-[13px] text-muted leading-relaxed">{a}</p>
            </details>
          ))}
        </div>
        <div className="mt-8 text-center">
          <button
            type="button"
            onClick={() => navigate('/editor')}
            className="h-11 inline-flex items-center gap-2 px-5 rounded-xl bg-primary text-white text-[14px] font-semibold hover:bg-primary-hover"
          >
            <Play className="w-4 h-4" />
            Open the playground
          </button>
        </div>
      </section>

      <footer className="border-t border-border py-6 text-center text-[12px] text-muted">
        {BRAND.fullName} · Free and anonymous · Part of the {BRAND.parent} developer education ecosystem
      </footer>
    </div>
  );
};
