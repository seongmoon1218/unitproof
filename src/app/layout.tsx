import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import AgenticAssistant from '@/components/AgenticAssistant';
import './globals.css';
import './assistant.css';

export const metadata: Metadata = {
  title: 'UnitProof — Catch unit errors before the reviewer does',
  description:
    'Deterministic unit & dimension checker for engineering calculation sheets. Parsing and checks run in your browser; the LLM never does the math.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#2563eb',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="agent-manifest" href="/agent-manifest.json" />
      </head>
      <body>
        <header className="site-header">
          <div className="container site-header-inner">
            <Link href="/" className="brand" aria-label="UnitProof home">
              <span className="brand-mark">UP</span>
              <span>
                UnitProof
                <span style={{ fontWeight: 500, color: 'var(--ink-faint)', fontSize: 12.5, marginLeft: 8 }}>
                  unit checker for calculation sheets
                </span>
              </span>
            </Link>
            <nav className="nav-links" aria-label="Main navigation">
              <Link href="/" className="hide-mobile">
                Review a sheet
              </Link>
              <Link href="/reviews/" className="hide-mobile">
                Saved reviews
              </Link>
              <a
                href="https://github.com/seongmoon1218/unitproof"
                target="_blank"
                rel="noopener noreferrer"
                className="hide-mobile"
              >
                Docs
              </a>
            </nav>
          </div>
        </header>
        <main className="main">{children}</main>
        <AgenticAssistant />
        <footer className="site-footer">
          <div className="container site-footer-inner">
            <span>
              UnitProof — deterministic unit &amp; dimension engine (rules U1–U8). Workbook parsing and checks run in your
              browser; the optional assistant sends what it reads to the LLM provider you choose. The LLM never does the
              math.
            </span>
            <span>Built for AWS Amplify Your Ideas · MIT License</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
