import { AlertTriangle, Download, KeyRound, RefreshCw } from 'lucide-react';
import type { ApiErrorState } from '../types/song';

interface SetupNoticeProps {
  error: ApiErrorState;
  onRetry: () => void;
}

export function SetupNotice({ error, onRetry }: SetupNoticeProps) {
  const isMissingKey = error.kind === 'missing_key';
  const isQuota = error.kind === 'quota_exceeded';

  return (
    <section
      role="alert"
      className="rounded-2xl border border-white/[0.1] bg-[#15171c] p-6 sm:p-8 max-w-2xl"
    >
      <div className="flex items-start gap-4">
        <div
          className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
            isMissingKey
              ? 'bg-[#1ed760]/12 text-[#1ed760]'
              : 'bg-amber-400/12 text-amber-300'
          }`}
        >
          {isMissingKey ? <KeyRound size={20} /> : <AlertTriangle size={20} />}
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-semibold text-white tracking-[-0.01em]">
            {error.title}
          </h2>
          <p className="text-[14px] leading-relaxed text-zinc-300 mt-1.5">
            {error.message}
          </p>

          {(isMissingKey || error.kind === 'invalid_key') && (
            <div className="mt-5 rounded-xl bg-[#0c0d10] border border-white/[0.08] p-4">
              <p className="text-[12.5px] font-medium text-zinc-300 mb-2">
                Quick setup
              </p>
              <ol className="text-[13px] text-zinc-400 space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>
                  Enable <span className="text-zinc-200 font-medium">YouTube Data API v3</span> in
                  Google Cloud Console and create an API key.
                </li>
                <li>
                  Download the single-file{' '}
                  <span className="text-zinc-200 font-medium">songplay.html</span> below, or set{' '}
                  <code className="font-mono text-[12px] text-[#1ed760]">VITE_YOUTUBE_API_KEY</code>{' '}
                  in your project environment.
                </li>
                <li>Replace the placeholder line at the top of the script with your key:</li>
              </ol>
              <pre className="mt-3 px-3.5 py-2.5 rounded-lg bg-[#14161b] border border-white/[0.06] font-mono text-[12px] text-zinc-200 overflow-x-auto">
                <code>const YOUTUBE_API_KEY = &quot;PASTE_YOUR_API_KEY_HERE&quot;;</code>
              </pre>
            </div>
          )}

          {isQuota && (
            <p className="mt-3 text-[13px] text-zinc-400 leading-relaxed">
              Your saved Favorites and History tabs still work offline in this browser, and you can
              retry once your quota resets.
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-sm font-medium text-white transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#1ed760]"
            >
              <RefreshCw size={15} />
              Try again
            </button>
            <a
              href="/songplay.html"
              download="songplay.html"
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-sm font-semibold text-[#07110a] transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white"
            >
              <Download size={15} />
              Download songplay.html
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
