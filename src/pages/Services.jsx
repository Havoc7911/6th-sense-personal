import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Tag, ChevronRight, ChevronDown, Search } from 'lucide-react';
import { getSupabase } from '../lib/supabase';
import { serviceCategories } from '../lib/services';
import './Services.css';

export default function Services() {
  const [promotions, setPromotions] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCategories, setExpandedCategories] = useState({});

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    sb.from('promotions')
      .select('*')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) setPromotions(data);
      });
  }, []);

  const allCategories = useMemo(() => {
    if (promotions.length === 0) return serviceCategories;
    const promoCategory = {
      name: 'Current Promotions',
      icon: Tag,
      items: promotions.map((p) => {
        const parts = (p.description || '').split('|||');
        let promoId = `promo-${encodeURIComponent(p.title)}`;
        if (p.title.toLowerCase().includes('audit')) promoId = 'cost-saving-audit';
        if (p.title.toLowerCase().includes('landline')) promoId = 'landline-to-mobile';

        return {
          id: promoId,
          title: p.title,
          detail: parts[0].replace(/\*\*/g, '').trim(),
          price: parts.length > 1 ? parts[1].trim() : 'Promo',
        };
      }),
    };
    return [promoCategory, ...serviceCategories];
  }, [promotions]);

  const filterNames = useMemo(
    () => ['All', ...allCategories.map((c) => c.name)],
    [allCategories]
  );

  const visibleCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCategories
      .filter((cat) => selectedCategory === 'All' || cat.name === selectedCategory)
      .map((cat) => ({
        ...cat,
        items: cat.items.filter(
          (item) =>
            !q ||
            item.title.toLowerCase().includes(q) ||
            (item.detail && item.detail.toLowerCase().includes(q)) ||
            cat.name.toLowerCase().includes(q)
        ),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [allCategories, selectedCategory, searchQuery]);

  const isFilteredView = searchQuery.trim().length > 0 || selectedCategory !== 'All';
  const isCategoryExpanded = (catName) =>
    isFilteredView || Boolean(expandedCategories[catName]);
  const allExpanded =
    visibleCategories.length > 0 &&
    visibleCategories.every((cat) => Boolean(expandedCategories[cat.name]));

  const toggleCategory = (catName) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [catName]: !prev[catName],
    }));
  };

  const handleToggleAllCategories = () => {
    if (allExpanded) {
      setExpandedCategories({});
    } else {
      const next = {};
      visibleCategories.forEach((cat) => {
        next[cat.name] = true;
      });
      setExpandedCategories(next);
    }
  };

  return (
    <div className="page-container animate-fade-in">
      <div className="services-top-bar">
        <div>
          <span className="services-eyebrow">01 // Transparent Flat-Rate Menu</span>
          <h1 className="services-page-title">Our Services</h1>
          <p className="services-subtitle">
            Practical, flat-rate tech support &amp; consulting in Confluence, PA — no gimmicks or upsells.
          </p>
        </div>

        <div className="services-search-wrap">
          <Search size={16} className="services-search-icon" />
          <input
            type="text"
            className="form-input services-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search services (e.g. eSIM, audit, cloud)..."
          />
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="services-filter-bar">
        <div className="services-filter-pills">
          {filterNames.map((name) => (
            <button
              key={name}
              type="button"
              className={`services-pill ${selectedCategory === name ? 'active' : ''}`}
              onClick={() => setSelectedCategory(name)}
            >
              {name}
            </button>
          ))}
        </div>
        {!isFilteredView && visibleCategories.length > 0 && (
          <button
            type="button"
            className="services-expand-all-btn"
            onClick={handleToggleAllCategories}
          >
            {allExpanded ? 'Collapse All' : 'Expand All'}
          </button>
        )}
      </div>

      {/* Collapsible Scannable Category Sections */}
      <div className="services-sections-list">
        {visibleCategories.length === 0 ? (
          <div className="glass-panel services-empty-state">
            <p>No services match &ldquo;{searchQuery}&rdquo;.</p>
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('All');
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          visibleCategories.map((cat) => {
            const CatIcon = cat.icon;
            const isExpanded = isCategoryExpanded(cat.name);
            return (
              <section key={cat.name} className={`services-cat-section ${isExpanded ? 'open' : 'collapsed'}`}>
                <button
                  type="button"
                  className="services-cat-header-btn"
                  aria-expanded={isExpanded}
                  onClick={() => toggleCategory(cat.name)}
                >
                  <div className="services-cat-title">
                    <span className={`orb-medallion orb-sm ${cat.name === 'Current Promotions' ? 'orb-orange' : 'orb-cyan'}`}>
                      <CatIcon size={15} />
                    </span>
                    <h2>{cat.name}</h2>
                  </div>
                  <div className="services-cat-meta">
                    <span className="unit-count">
                      {cat.items.length} {cat.items.length === 1 ? 'service' : 'services'}
                    </span>
                    <ChevronDown
                      size={16}
                      className={`services-cat-chevron ${isExpanded ? 'open' : ''}`}
                    />
                  </div>
                </button>

                {isExpanded && (
                  <div className="services-cards-grid animate-fade-in">
                    {cat.items.map((item) => (
                      <Link
                        key={item.id}
                        to={item.actionRoute || `/intake?service=${item.id}`}
                        className="glass-panel service-grid-card"
                      >
                        <div className="service-grid-card-top">
                          <h3>{item.title}</h3>
                          {item.price && (
                            <span className="service-price">{item.price}</span>
                          )}
                        </div>
                        {item.detail && (
                          <p className="service-detail">{item.detail}</p>
                        )}
                        <div className="service-grid-card-footer">
                          <span>{item.actionRoute ? 'Request Info' : 'Start Intake'}</span>
                          <ChevronRight size={14} className="service-arrow" />
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            );
          })
        )}
      </div>

      <div className="services-cta glass-panel text-center">
        <h2>Don&apos;t see what you need?</h2>
        <p>We offer customized solutions for unique tech problems.</p>
        <Link to="/request-info" className="button">
          Request Information <ChevronRight size={18} />
        </Link>
      </div>
    </div>
  );
}
