import { Link } from 'react-router-dom'
import { Logo } from '@shared/ui/components'

export function Hero() {
  return (
    <>
      <Logo />
      <h1>Spend less time scrolling. Together.</h1>
      <p className="lead">
        Create a group with your friends, pick the sites that eat your time, and see who spends the least.
        A browser extension does the measuring, and this site is your scoreboard.
      </p>
      <div className="features">
        <Feature icon="⏱" title="Automatic tracking">The extension counts time on the sites your group picks.</Feature>
        <Feature icon="🏆" title="Friendly competition">Live leaderboard, streaks and group chat.</Feature>
        <Feature icon="🔒" title="Only your totals">Only minutes per site are shared. Never your history or page content.</Feature>
      </div>
      <Link to="/install" className="btn btn-secondary">Get the browser extension</Link>
    </>
  )
}

function Feature({ icon, title, children }: { icon: string; title: string; children: string }) {
  return (
    <div className="feature">
      <span className="feature-icon">{icon}</span>
      <div>
        <strong>{title}</strong>
        <div className="muted small">{children}</div>
      </div>
    </div>
  )
}

export function Install() {
  return (
    <div className="page stack">
      <div className="row between">
        <Logo />
        <Link to="/" className="btn btn-ghost btn-sm">Back</Link>
      </div>
      <h1>Install the extension</h1>
      <p className="muted">Works in Chrome, Edge, Brave and other Chromium browsers.</p>
      <div className="card stack">
        <a className="btn btn-primary" href="/wellbeing-extension.zip" download>Download the extension (.zip)</a>
        <ol className="steps">
          <li>Unzip the downloaded file somewhere you will keep it.</li>
          <li>Open <code>chrome://extensions</code> and turn on <strong>Developer mode</strong>.</li>
          <li>Click <strong>Load unpacked</strong> and choose the unzipped folder.</li>
          <li>Pin the extension, open it, and sign in with the same account you use here.</li>
        </ol>
      </div>
      <p className="muted small">
        Only time per tracked site is stored. Browsing history and page content never leave your browser.
      </p>
    </div>
  )
}
