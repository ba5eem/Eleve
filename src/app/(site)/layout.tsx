import "@fontsource-variable/instrument-sans";
import "@/ui/tokens.css";
import "@/ui/components.css";
import "@/ui/site.css";
import { MAKER } from "@/lib/maker";

const REPO = "https://github.com/ba5eem/Eleve";

/** The public pages (home, scanner, privacy, shared resumes) in the app's own design (Night Shift), so the site and the app read as one thing. */
export default function HomeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-theme="night-shift" className="ev site">
      <header className="bar">
        <div className="container bar__in">
          <a href="/" className="wordmark">
            Elevé<span className="visually-hidden"> home</span>
          </a>
          <nav aria-label="Main" className="site-nav">
            <a href="/#how">How it works</a>
            <a href="/#private">Private</a>
            <a href="/scan/" className="site-nav__wide">ATS scanner</a>
            <a href="/#hire-me">Hire me</a>
          </nav>
          <a href="/app/" className="btn btn--primary bar__end">
            Open the app
          </a>
        </div>
      </header>
      {children}
      <footer className="site-foot">
        <div className="container site-foot__in">
          <div>
            <p className="wordmark">Elevé</p>
            <p className="site-foot__note">Free and open source. Runs in your browser, with no account and no data collected.</p>
          </div>
          <nav aria-label="Footer" className="site-foot__links">
            <a href="/app/">Open the app</a>
            <a href="/scan/">Free ATS scanner</a>
            <a href="/app/library-format/">Career library format</a>
            <a href="/privacy/">Privacy policy</a>
            <a href={REPO} target="_blank" rel="noreferrer">
              Source on GitHub
            </a>
            <a href="/#hire-me">Designed by {MAKER.name}</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
