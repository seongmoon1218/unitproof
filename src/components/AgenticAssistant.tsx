'use client';

import { useEffect, useState } from 'react';
import Script from 'next/script';
import { installUnitProofBridge } from '@/lib/agent-bridge';

/**
 * Mounts the Open Agentic Web (OAW) assistant section.
 *
 * The markup follows the agentify-website skill's `assistant-section.html`: the runtime
 * in `public/runtime/` fills the `data-ns-slot` elements inside `#agent-app` and reports
 * its state in `#assistant-status`. `public/site.js` boots the runtime only after the
 * page has hydrated and `window.UnitProofBridge` is installed, so the site actions call
 * the same deterministic engine as the page UI.
 *
 * If the runtime fails to load, the status line says so and the page keeps working.
 */
export default function AgenticAssistant() {
  const [bridgeReady, setBridgeReady] = useState(false);

  useEffect(() => {
    installUnitProofBridge();
    setBridgeReady(true);
  }, []);

  return (
    <section id="assistant" className="assistant" aria-labelledby="assistant-heading">
      <div className="assistant-container">
        <h2 id="assistant-heading">Ask UnitProof</h2>
        <p className="assistant-intro">
          Ask the assistant to load a public sample calculation sheet, run the deterministic unit review (rules U1–U8)
          in this tab, list the flags and explain one flag. It acts on this page through the same engine the buttons use.
          When a unit&apos;s definition, SI prefix or conversion factor is in question, it can also ask the partner site{' '}
          <a href="https://seongmoon1218.github.io/unitatlas/" target="_blank" rel="noopener noreferrer">
            UnitAtlas
          </a>{' '}
          — a separate agentic site — after you approve the contact on a card.
        </p>
        <p className="assistant-note">
          The assistant runs in your browser with your own AI provider key. Your messages and the review summary and flags
          it reads are sent to the LLM provider you choose in AI model settings below. Workbook parsing and the U1–U8
          checks still run in this tab — the model never does the math. There is nothing here that cannot be undone, so
          nothing asks for confirmation before it runs; a contact with UnitAtlas happens only after you approve it on a
          consent card.
        </p>
        <p id="assistant-status" role="status">
          Connecting the assistant… If this message stays, the assistant could not load. You can still use the page
          directly.
        </p>
        <div id="agent-app">
          <div data-ns-slot="header"></div>
          <div className="assistant-panels">
            <div data-ns-slot="chat"></div>
            <div data-ns-slot="agents"></div>
          </div>
          <div data-ns-slot="settings"></div>
        </div>
      </div>
      {bridgeReady ? <Script src="/site.js" type="module" strategy="afterInteractive" /> : null}
    </section>
  );
}
