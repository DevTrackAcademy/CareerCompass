/**
 * DevTrack V2 web app — what a person sees when the page itself fails (M40). Without this, React removes everything
 * and leaves an empty page. It says nothing about the cause and sends nothing anywhere.
 */
import { Component, type ReactNode } from 'react';
import { Button, ScreenHeading } from './ui.tsx';

export function StoppedScreen({ onReload }: { readonly onReload: () => void }) {
  return (
    <div className="dt-app">
      <header className="dt-header">
        <p className="dt-brand">DevTrack</p>
      </header>
      <main>
        <div className="dt-page">
          <ScreenHeading>This page stopped working</ScreenHeading>
          <p className="dt-lead">Something went wrong on our side. If you had started, your saved answers are not affected. Reload the page to carry on.</p>
          <div className="dt-actions">
            <Button onClick={onReload}>Reload this page</Button>
          </div>
        </div>
      </main>
    </div>
  );
}

export class Boundary extends Component<{ readonly children: ReactNode }, { readonly failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { readonly failed: boolean } {
    return { failed: true };
  }

  override render(): ReactNode {
    return this.state.failed ? <StoppedScreen onReload={() => window.location.reload()} /> : this.props.children;
  }
}
