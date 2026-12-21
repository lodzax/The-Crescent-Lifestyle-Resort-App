import { BookOpen, Download, ExternalLink } from 'lucide-react';

const GUIDE_URL = '/training-guide.pdf';

// The staff training guide, read inside the app. Browsers that cannot show a PDF in a page (most phones)
// still get the buttons to open or download it.
export default function TrainingGuide() {
  const button = 'text-xs font-bold flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/30 bg-white/10 hover:bg-white/20 text-white cursor-pointer';
  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2"><BookOpen className="h-5 w-5" /> Training Guide</h2>
          <p className="text-sm text-white/85">Step-by-step instructions with screenshots for every part of the app.</p>
        </div>
        <div className="flex gap-2">
          <a href={GUIDE_URL} target="_blank" rel="noreferrer" className={button}><ExternalLink className="h-3.5 w-3.5" /> Open in new tab</a>
          <a href={GUIDE_URL} download="Crescent Training Guide.pdf" className={button}><Download className="h-3.5 w-3.5" /> Download</a>
        </div>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <iframe src={GUIDE_URL} title="Training Guide" className="w-full h-[75vh] min-h-[28rem]" />
      </div>
    </div>
  );
}
