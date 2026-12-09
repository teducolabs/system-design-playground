import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, ArrowRight, Boxes, FileCode2, FolderOpen, GitCompare, HardDrive, Play } from 'lucide-react';
import { BRAND } from '../config/brand';
import { TEMPLATES } from '../templates/templates';
import { diagramApi } from '../services/api';
import { BrandMark } from '../components/BrandLogo';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const FEATURES = [
  {
    icon: Boxes,
    title: 'Drag-and-drop architecture',
    text: 'Load balancers, servers, caches, queues and databases with realistic capacity settings.',
  },
  {
    icon: Activity,
    title: 'Live load simulation',
    text: 'Push traffic through your design and watch latency, errors and saturation in real time.',
  },
  {
    icon: GitCompare,
    title: 'Versions and comparison',
    text: 'Save versions of a design and run two of them side by side to see what changed.',
  },
  {
    icon: FileCode2,
    title: 'Export to k6',
    text: 'Turn a scenario into a k6 load-test script to try against a real system.',
  },
];

/** Public home page: what SysLab is, and the ways into the playground. No sign-in. */
export const LandingPage: React.FC = () => {
  useDocumentTitle();
  const navigate = useNavigate();
  const [projectCount, setProjectCount] = useState(0);

  useEffect(() => {
    diagramApi.getAll().then((all) => setProjectCount(all.length));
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
            <Link to="/projects" className="h-8 inline-flex items-center px-3 rounded-lg text-[13px] font-medium text-slate-300 hover:text-white hover:bg-white/10">
              My projects
            </Link>
            <Link to="/editor" className="h-8 inline-flex items-center px-3 rounded-lg text-[13px] font-medium text-slate-300 hover:text-white hover:bg-white/10">
              Playground
            </Link>
          </nav>
        </header>

        <div className="max-w-6xl mx-auto px-6 pt-12 pb-20 flex flex-col items-center text-center">
          <img
            src={BRAND.assets.logo}
            alt={`${BRAND.name} – ${BRAND.tagline}`}
            className="w-[300px] sm:w-[400px] h-auto"
            width={1200}
            height={443}
          />
          <h1 className="sr-only">{BRAND.fullName}</h1>
          <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-slate-300">{BRAND.description}</p>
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
          <p className="mt-5 inline-flex items-center gap-1.5 text-[12px] text-slate-400">
            <HardDrive className="w-3.5 h-3.5" />
            No sign-up. Your projects are saved in this browser.
          </p>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-6xl mx-auto px-6 py-14">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="bg-white border border-border rounded-2xl p-5">
              <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 text-primary flex items-center justify-center mb-3">
                <Icon className="w-5 h-5" />
              </div>
              <h2 className="text-[14px] font-semibold text-ink">{title}</h2>
              <p className="text-[13px] text-muted mt-1 leading-relaxed">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Templates */}
      <section className="max-w-6xl mx-auto px-6 pb-16">
        <h2 className="text-[20px] font-bold tracking-tight">Start from a template</h2>
        <p className="text-[13px] text-muted mt-1 mb-4">Each template comes with a guided lesson and a load scenario that breaks something.</p>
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
              <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-semibold text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                Try it <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      <footer className="border-t border-border py-6 text-center text-[12px] text-muted">
        {BRAND.fullName} · Part of the {BRAND.parent} developer education ecosystem
      </footer>
    </div>
  );
};
