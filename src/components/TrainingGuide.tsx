import { useMemo } from 'react';
import { marked } from 'marked';
import { BookOpen } from 'lucide-react';
import guide from '../../docs/training/README.md?raw';

// The guide's screenshots, bundled with the app so it also works on a closed network
const IMAGES = import.meta.glob('../../docs/training/images/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

// Same anchors as the guide's own links: lower case, punctuation dropped, spaces to hyphens
const slug = (text: string) => text.trim().toLowerCase().replace(/[^\w\- ]/g, '').replace(/ /g, '-');

// The guide is bundled with the app, so its HTML is trusted. Headings get anchors, screenshots point at the
// bundled files, and links to files in the repository (which do not exist here) become plain text.
function render(markdown: string): string {
  const doc = new DOMParser().parseFromString(marked.parse(markdown, { gfm: true, async: false }), 'text/html');
  doc.querySelectorAll('h1, h2, h3').forEach(h => { h.id = slug(h.textContent || ''); });
  doc.querySelectorAll('img').forEach(img => {
    const url = IMAGES[`../../docs/training/${img.getAttribute('src')}`];
    if (url) { img.src = url; } else img.remove();
  });
  doc.querySelectorAll('a').forEach(a => {
    if (!a.getAttribute('href')?.startsWith('#')) a.replaceWith(...Array.from(a.childNodes));
  });
  doc.querySelectorAll('table').forEach(t => {
    const wrap = doc.createElement('div');
    wrap.className = 'table-wrap';
    t.replaceWith(wrap);
    wrap.appendChild(t);
  });
  return doc.body.innerHTML;
}

const CSS = `
.guide { font-size: 14px; line-height: 1.65; color: #334155; }
.guide h1 { font-size: 1.6rem; font-weight: 700; color: #0f172a; margin: 0 0 .75rem; }
.guide h2 { font-size: 1.25rem; font-weight: 700; color: #0f3d2e; margin: 2.5rem 0 .75rem; padding-bottom: .5rem; border-bottom: 1px solid #e2e8f0; }
.guide h3 { font-size: 1rem; font-weight: 700; color: #0f172a; margin: 1.5rem 0 .5rem; }
.guide h1, .guide h2, .guide h3 { scroll-margin-top: 5rem; }
.guide p { margin: .5rem 0; }
.guide ul, .guide ol { margin: .5rem 0; padding-left: 1.5rem; }
.guide ul { list-style: disc; } .guide ol { list-style: decimal; }
.guide li { margin: .2rem 0; }
.guide li > ul, .guide li > ol { margin: .2rem 0; }
.guide li:has(> input[type=checkbox]) { list-style: none; margin-left: -1.25rem; }
.guide input[type=checkbox] { margin-right: .4rem; }
.guide strong { font-weight: 600; color: #0f172a; }
.guide a { color: #0f6b4d; text-decoration: underline; text-underline-offset: 2px; }
.guide code { background: #f1f5f9; border-radius: 4px; padding: 1px 5px; font-size: 12px; }
.guide hr { margin: 2rem 0; border: 0; border-top: 1px solid #e2e8f0; }
.guide blockquote { margin: .75rem 0; padding: .25rem 1rem; border-left: 4px solid #d9b94c; background: #fffbeb; border-radius: 0 8px 8px 0; }
.guide img { max-width: 100%; margin: .75rem 0; border: 1px solid #e2e8f0; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,.1); }
.guide .table-wrap { overflow-x: auto; margin: .75rem 0; }
.guide table { border-collapse: collapse; font-size: 12px; }
.guide th, .guide td { border: 1px solid #e2e8f0; padding: 6px 8px; vertical-align: top; text-align: left; }
.guide th { background: #f8fafc; font-weight: 700; }
`;

// The staff training guide, read inside the app
export default function TrainingGuide() {
  const html = useMemo(() => render(guide), []);
  return (
    <div className="space-y-4">
      <style>{CSS}</style>
      <div className="p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <h2 className="text-xl font-bold flex items-center gap-2"><BookOpen className="h-5 w-5" /> Training Guide</h2>
        <p className="text-sm text-white/85">Step-by-step instructions with screenshots for every part of the app.</p>
      </div>
      <article
        className="guide rounded-xl border border-slate-200 bg-white shadow-sm p-5 md:p-8 max-w-4xl"
        onClick={e => {
          const link = (e.target as HTMLElement).closest('a');
          const id = link?.getAttribute('href')?.slice(1);
          if (link && id) { e.preventDefault(); document.getElementById(id)?.scrollIntoView(); }
        }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
