import { BarChart3, FileText, Home, Scale, Target } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', Icon: Home },
  { id: 'evaluate', label: 'Evaluate', Icon: BarChart3 },
  { id: 'compare', label: 'Compare', Icon: Scale },
  { id: 'errors', label: 'Error Explorer', Icon: Target },
  { id: 'reports', label: 'Reports', Icon: FileText },
];

export function Sidebar({ activeTab, onSelectTab }) {
  return (
    <aside className="ms-sidebar glass-panel" aria-label="Primary studio navigation">
      <nav className="ms-nav-list">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              className={`ms-nav-btn ${isActive ? 'is-active' : ''}`}
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              data-testid={`nav-${id}`}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Pastel translucent 3D glass prisms illustration matching approved reference */}
      <div className="ms-sidebar-artwork" aria-hidden="true">
        <svg
          className="ms-sidebar-prisms"
          viewBox="0 0 160 120"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="prism1" x1="20" y1="60" x2="50" y2="112" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.82" />
              <stop offset="100%" stopColor="#C4B5FD" stopOpacity="0.45" />
            </linearGradient>
            <linearGradient id="prism2" x1="62" y1="36" x2="96" y2="112" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#67E8F9" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#60A5FA" stopOpacity="0.48" />
            </linearGradient>
            <linearGradient id="prism3" x1="106" y1="18" x2="142" y2="112" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F9A8D4" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#E879F9" stopOpacity="0.46" />
            </linearGradient>
          </defs>
          <rect x="20" y="60" width="28" height="46" rx="7" fill="url(#prism1)" stroke="#FFFFFF" strokeOpacity="0.8" />
          <rect x="64" y="38" width="28" height="68" rx="7" fill="url(#prism2)" stroke="#FFFFFF" strokeOpacity="0.85" />
          <rect x="108" y="18" width="28" height="88" rx="7" fill="url(#prism3)" stroke="#FFFFFF" strokeOpacity="0.85" />
        </svg>
      </div>

      <div className="ms-sidebar-footer">
        <div className="ms-version-row">
          <span className="ms-status-dot" aria-hidden="true" />
          <span>ModelScope v1.0</span>
        </div>
        <p className="ms-version-sub">ML Model Evaluation &amp; Comparison Studio</p>
      </div>
    </aside>
  );
}
