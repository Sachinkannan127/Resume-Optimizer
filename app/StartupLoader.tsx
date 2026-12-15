import { Logo } from "./Logo";

export function StartupLoader() {
  return (
    <div className="startup-screen" role="status" aria-label="Preparing ResumeLift">
      <div className="startup-card">
        <div className="startup-brand">
          <Logo />
        </div>
        <p className="startup-message">
          Preparing your workspace
          <span className="startup-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        </p>
        <div className="startup-progress" aria-hidden="true">
          <span />
        </div>
      </div>
    </div>
  );
}
