import { useState, useRef, useMemo, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, ChevronRight, Pin, X, Search } from 'lucide-react';
import { serviceCategories } from '../lib/services';
import './QuickServiceLauncher.css';

export default function QuickServiceLauncher() {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [search, setSearch] = useState('');
  const [openCats, setOpenCats] = useState({
    'Benefit Navigation': true,
    'Mobile & Carrier Services': true,
  });
  const rootRef = useRef(null);
  const hoverTimerRef = useRef(null);
  const canHover =
    typeof window !== 'undefined' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Hide on internal staff routes
  const isStaffRoute =
    location.pathname.startsWith('/tech') || location.pathname === '/login';

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return serviceCategories;
    return serviceCategories
      .map((cat) => ({
        ...cat,
        items: cat.items.filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            cat.name.toLowerCase().includes(q) ||
            (item.detail && item.detail.toLowerCase().includes(q))
        ),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [search]);

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setPinned(false);
        setOpen(false);
      }
    };

    const handlePointerDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target) && !pinned) {
        setOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [open, pinned]);

  if (isStaffRoute) return null;

  const handlePointerEnter = (e) => {
    if (e.pointerType !== 'mouse') return;
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    setOpen(true);
  };

  const handlePointerLeave = (e) => {
    if (e.pointerType !== 'mouse' || pinned) return;
    hoverTimerRef.current = setTimeout(() => {
      setOpen(false);
    }, 240);
  };

  const handleDockClick = () => {
    if (!canHover) {
      setOpen((prev) => !prev);
      setPinned(false);
      return;
    }
    if (open && pinned) {
      setPinned(false);
      setOpen(false);
    } else {
      setOpen(true);
      setPinned(true);
    }
  };

  const toggleCat = (catName) => {
    setOpenCats((prev) => ({ ...prev, [catName]: !prev[catName] }));
  };

  const handleNavigate = () => {
    if (!pinned || window.innerWidth <= 640) {
      setOpen(false);
      if (window.innerWidth <= 640) setPinned(false);
    }
  };

  const dockHint = !open
    ? canHover
      ? 'Hover or click to expand ↗'
      : 'Tap to expand ↗'
    : pinned
      ? 'Click to collapse ▾'
      : canHover
        ? 'Click to pin open'
        : 'Tap to collapse ▾';

  return (
    <div
      ref={rootRef}
      className="qsl-root"
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
    >
      {/* Expanded Floating Frosted Acrylic Command Drawer */}
      <div className={`qsl-drawer-anchor ${open ? 'open' : 'closed'}`}>
        <div
          className={`qsl-drawer acrylic-panel ${open ? 'open' : 'closed'}`}
          aria-hidden={!open}
        >
          {/* Subtle Optical Corner Glint */}
          <div className="lens-flare qsl-flare">
            <div className="lens-flare-streak" />
            <div className="lens-flare-core" />
          </div>

          <div className="qsl-drawer-header">
            <div className="qsl-drawer-brand">
              <img src="/logo.png" alt="6th Sense" className="qsl-drawer-logo" />
              <div className="qsl-drawer-brand-text">
                <div className="qsl-drawer-title">Quick-Service Launcher</div>
                <div className="qsl-drawer-sub">
                  {serviceCategories.length} categories · Pick a service
                </div>
              </div>
            </div>
          <div className="qsl-drawer-controls">
            <button
              type="button"
              className={`qsl-pin-btn ${pinned ? 'pinned' : ''}`}
              onClick={() => setPinned((p) => !p)}
              title={pinned ? 'Unpin drawer' : 'Pin drawer open'}
            >
              <Pin size={11} />
              <span>{pinned ? 'Pinned' : 'Pin'}</span>
            </button>
            <button
              type="button"
              className="qsl-close-btn"
              onClick={() => {
                setPinned(false);
                setOpen(false);
              }}
              aria-label="Close quick-service launcher"
            >
              <X size={13} />
            </button>
          </div>
        </div>

        <div className="qsl-search-wrap">
          <Search size={13} className="qsl-search-icon" />
          <input
            type="text"
            className="qsl-search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter services (e.g. eSIM, audit, unlock)..."
          />
        </div>

        <div className="qsl-categories-scroll">
          {filteredCategories.length === 0 ? (
            <div className="qsl-empty">No matching services found.</div>
          ) : (
            filteredCategories.map((cat) => {
              const CatIcon = cat.icon;
              const isExpanded = search.trim().length > 0 || !!openCats[cat.name];
              return (
                <div key={cat.name} className="qsl-cat-card">
                  <button
                    type="button"
                    className="qsl-cat-toggle"
                    onClick={() => toggleCat(cat.name)}
                    aria-expanded={isExpanded}
                  >
                    <div className="qsl-cat-left">
                      <span className={`qsl-cat-dot ${isExpanded ? 'active' : ''}`} />
                      <CatIcon size={13} className="qsl-cat-icon" />
                      <span className="qsl-cat-name">{cat.name}</span>
                    </div>
                    <div className="qsl-cat-right">
                      <span className="qsl-cat-count">{cat.items.length}</span>
                      <ChevronDown
                        size={13}
                        className={`qsl-cat-chevron ${isExpanded ? 'open' : ''}`}
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="qsl-items-list">
                      {cat.items.map((item) => (
                        <Link
                          key={item.id}
                          to={`/intake?service=${item.id}`}
                          className="qsl-service-item"
                          onClick={handleNavigate}
                        >
                          <span className="qsl-service-title">{item.title}</span>
                          <span className="qsl-service-price">
                            {item.price} <ChevronRight size={12} />
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="qsl-drawer-footer">
          <Link to="/services" className="qsl-footer-link" onClick={handleNavigate}>
            Full Service Menu
          </Link>
          <Link
            to="/intake?service=cost-saving-audit"
            className="qsl-footer-audit"
            onClick={handleNavigate}
          >
            Free Savings Audit →
          </Link>
        </div>
        </div>
      </div>

      {/* Collapsed Frosted Acrylic Trigger Pill */}
      <button
        type="button"
        className="qsl-dock acrylic-panel"
        onClick={handleDockClick}
        aria-expanded={open}
      >
        <span className="qsl-dock-beacon pulse-beacon" />
        <div className="qsl-dock-text">
          <div className="qsl-dock-title">
            <span>Quick-Service Launcher</span>
            <span className="qsl-dock-badge">{serviceCategories.length} Cats</span>
          </div>
          <div className="qsl-dock-hint">
            {dockHint}
          </div>
        </div>
      </button>
    </div>
  );
}
