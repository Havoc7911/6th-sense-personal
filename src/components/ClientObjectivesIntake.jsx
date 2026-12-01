import { Plus, Trash2, Sparkles, HelpCircle } from 'lucide-react';
import {
  CLIENT_PRIORITY_OPTIONS,
  CLIENT_GOAL_EXAMPLES,
  createClientObjectiveDraft,
} from '../lib/consultingSchema';
import './PortalComponents.css';

export default function ClientObjectivesIntake({
  objectives = [],
  onChange,
  required = true,
}) {
  const safeList =
    Array.isArray(objectives) && objectives.length > 0
      ? objectives
      : [createClientObjectiveDraft()];

  const updateItem = (id, field, value) => {
    onChange(safeList.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
  };

  const addItem = () => {
    const nextTier = safeList.length === 0 ? 'Primary' : 'Secondary';
    onChange([...safeList, createClientObjectiveDraft({ tier: nextTier })]);
  };

  const removeItem = (id) => {
    if (safeList.length <= 1) return;
    onChange(safeList.filter((item) => item.id !== id));
  };

  const applyExample = (example) => {
    const emptyIdx = safeList.findIndex((item) => !String(item.title || '').trim());
    if (emptyIdx !== -1) {
      const target = safeList[emptyIdx];
      const next = safeList.map((item, idx) =>
        idx === emptyIdx
          ? {
              ...item,
              title: example.title,
              details: item.details || example.details || '',
              obstaclesOrNeeds: item.obstaclesOrNeeds || example.obstaclesOrNeeds || '',
              tier: idx === 0 ? 'Primary' : item.tier || 'Secondary',
            }
          : item
      );
      onChange(next);
      return;
    }

    onChange([
      ...safeList,
      createClientObjectiveDraft({
        title: example.title,
        details: example.details || '',
        obstaclesOrNeeds: example.obstaclesOrNeeds || '',
        tier: safeList.length === 0 ? 'Primary' : 'Secondary',
      }),
    ]);
  };

  return (
    <div className="client-goals-section animate-fade-in">
      <div className="client-goals-header">
        <div>
          <h2 className="form-section-title" style={{ marginBottom: '0.4rem', borderBottom: 'none', paddingBottom: 0 }}>
            What Would You Like Help With?
          </h2>
          <p className="client-goals-subtitle">
            Tell us in your own words what you&apos;d like to get done or figure out. You don&apos;t need to know any technical terms — we&apos;ll organize the steps together during your consultation.
          </p>
        </div>
      </div>

      {/* Clickable starter ideas */}
      <div className="client-goal-examples">
        <div className="client-goal-examples-label">
          <Sparkles size={14} /> Need ideas? Tap an example to fill one in, then adjust it in your own words:
        </div>
        <div className="client-goal-chips">
          {CLIENT_GOAL_EXAMPLES.map((ex) => (
            <button
              key={ex.label}
              type="button"
              className="client-goal-chip"
              onClick={() => applyExample(ex)}
            >
              <Plus size={12} /> {ex.label}
            </button>
          ))}
        </div>
      </div>

      {/* Goal / Request Cards */}
      <div className="client-goals-list">
        {safeList.map((item, idx) => (
          <div key={item.id || idx} className="client-goal-card">
            <div className="client-goal-card-header">
              <div className="client-goal-card-title">
                <span className="client-goal-num">Goal #{idx + 1}</span>
                {idx === 0 && (
                  <span className="client-goal-main-tag">Main Focus</span>
                )}
              </div>
              {safeList.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  className="slog-icon-btn danger"
                  title="Remove this goal"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>

            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label className="form-label">
                What would you like to accomplish or get help with? {required && idx === 0 ? '*' : ''}
              </label>
              <input
                type="text"
                className="form-input"
                required={required && idx === 0}
                placeholder="e.g., Get help applying for a free laptop through the Somerset County Digital Navigator Program"
                value={item.title || ''}
                onChange={(e) => updateItem(item.id, 'title', e.target.value)}
              />
            </div>

            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label className="form-label">
                Tell us a little more <span className="optional-label">(optional)</span>
              </label>
              <textarea
                className="form-input"
                rows={2}
                placeholder="Any helpful context — deadlines, program names, places you need to go, or where you've gotten stuck..."
                value={item.details || ''}
                onChange={(e) => updateItem(item.id, 'details', e.target.value)}
              />
            </div>

            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label className="form-label">How important is this to you?</label>
              <div className="client-priority-grid">
                {CLIENT_PRIORITY_OPTIONS.map((opt) => {
                  const selected = (item.tier || 'Primary') === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={`client-priority-btn ${selected ? 'active' : ''}`}
                      onClick={() => updateItem(item.id, 'tier', opt.value)}
                    >
                      <span className="client-priority-label">{opt.label}</span>
                      <span className="client-priority-hint">{opt.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <HelpCircle size={14} style={{ color: 'var(--primary)' }} />
                Anything you already have or might also need help with? <span className="optional-label">(optional)</span>
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g., I'll need a ride to the library, I don't have a library card yet, I already have my ID"
                value={item.obstaclesOrNeeds || ''}
                onChange={(e) => updateItem(item.id, 'obstaclesOrNeeds', e.target.value)}
              />
            </div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: '0.85rem' }}>
        <button
          type="button"
          onClick={addItem}
          className="button secondary small-btn"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
        >
          <Plus size={15} /> Add Another Thing I Need Help With
        </button>
      </div>
    </div>
  );
}
