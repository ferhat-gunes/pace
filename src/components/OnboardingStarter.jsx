import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { DISCOVER_PRESETS } from '../lib/discoverCatalog.js';
import { Button, StatusMarker } from './ui/index.js';

const STARTER_PRESETS = DISCOVER_PRESETS.slice(0, 4);

export default function OnboardingStarter({ onAddStarterHabits, onOpenCustomModal }) {
  const [selectedIds, setSelectedIds] = useState(() => STARTER_PRESETS.slice(0, 2).map((p) => p.id));
  const [submitting, setSubmitting] = useState(false);

  const togglePreset = (id) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const handleStartSelected = async () => {
    if (selectedIds.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      const chosen = STARTER_PRESETS.filter((p) => selectedIds.includes(p.id)).map((p) => ({
        name: p.name,
        tracking: p.tracking,
        direction: p.direction,
        unit: p.unit,
        target: p.target,
        schedule: p.schedule,
        progression: { enabled: false, step: 0 },
        debt: { enabled: false },
      }));
      await onAddStarterHabits?.(chosen);
      if (typeof window !== 'undefined' && window.scrollTo) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="hf-room hf-room--sky"
      style={{
        padding: 'var(--space-6)',
        border: 'var(--border-hairline) solid var(--border)',
        background: 'var(--surface-1)',
        textAlign: 'left',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)', marginBottom: 'var(--space-4)' }}>
        <div>
          <h2 style={{ fontSize: '20px', color: 'var(--fg)', margin: '0 0 var(--space-1)', fontWeight: 800 }}>
            Günlük düzenini 30 saniyede kur
          </h2>
          <p style={{ color: 'var(--fg-muted)', fontSize: '14px', margin: 0, lineHeight: 1.45 }}>
            En fazla 3 alışkanlık seç; bugün ilk adımını hemen işaretle.
          </p>
        </div>
        <span data-pacey-dock="seat" data-pacey-drag="" style={{ '--pacey-size': '56px' }} />
      </div>

      <div
        role="group"
        aria-label="Başlangıç alışkanlıkları"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 'var(--space-2)',
          margin: 'var(--space-4) 0',
        }}
      >
        {STARTER_PRESETS.map((preset) => {
          const isSelected = selectedIds.includes(preset.id);
          return (
            <button
              key={preset.id}
              type="button"
              data-pacey-host=""
              aria-pressed={isSelected}
              onClick={() => togglePreset(preset.id)}
              className="starter-preset-btn"
              style={{
                minHeight: '56px',
                padding: 'var(--space-3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 'var(--space-3)',
                textAlign: 'left',
                border: isSelected ? '2px solid var(--border-strong)' : '1.5px solid var(--border)',
                background: isSelected ? 'var(--hf-butter-soft, var(--surface-2))' : 'var(--bg)',
                color: 'var(--fg)',
                borderRadius: 'var(--radius-card, 20px)',
                cursor: 'pointer',
              }}
            >
              <span data-pacey-dock="perch" style={{ '--pacey-size': '30px' }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--fg)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {preset.name}
                </div>
                <div className="mono" style={{ fontSize: '11px', color: 'var(--fg-muted)', marginTop: '2px' }}>
                  {preset.durationLabel}
                </div>
              </div>
              <StatusMarker status={isSelected ? 'done' : 'missed'} size={14} />
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
        <Button
          variant="primary"
          size="md"
          data-pacey-cheer="hop"
          disabled={selectedIds.length === 0 || submitting}
          loading={submitting}
          style={{ flex: '1 1 180px' }}
          onClick={handleStartSelected}
        >
          {submitting ? 'Ekleniyor…' : `Seçilenlerle Başla (${selectedIds.length})`}
        </Button>
        <Button
          variant="secondary"
          size="md"
          onClick={() => onOpenCustomModal?.()}
        >
          <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>Kendin Yaz</span>
        </Button>
      </div>
    </div>
  );
}
