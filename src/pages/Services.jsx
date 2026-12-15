import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Tag, ChevronRight, Search } from 'lucide-react';
import { getSupabase } from '../lib/supabase';
import { serviceCategories } from '../lib/services';
import './Services.css';

export default function Services() {
  const [promotions, setPromotions] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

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

  return (
    <div className="page-container animate-fade-in">
      <div className="services-top-bar">
        <div>
          <span className="services-eyebrow">Transparent Flat-Rate Menu</span>
          <h1 className="services-page-title">Our Services</h1>
          <p className="services-subtitle">
            Calm, transparent home tech support right here in Confluence, PA — no gimmicks or upsells.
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

      {/* Scannable Category Sections */}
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
            return (
              <section key={cat.name} className="services-cat-section">
                <div className="services-cat-header">
                  <div className="services-cat-title">
                    <CatIcon size={17} className="category-icon" />
                    <h2>{cat.name}</h2>
                  </div>
                  <span className="unit-count">
                    {cat.items.length} {cat.items.length === 1 ? 'service' : 'services'}
                  </span>
                </div>

                <div className="services-cards-grid">
                  {cat.items.map((item) => (
                    <Link
                      key={item.id}
                      to={`/intake?service=${item.id}`}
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
                        <span>Start Intake</span>
                        <ChevronRight size={15} className="service-arrow" />
                      </div>
                    </Link>
                  ))}
                </div>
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
