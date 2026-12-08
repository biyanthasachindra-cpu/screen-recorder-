// Main Track Mode controls (VN parity).
//
// This panel changes what editing does, so it spells out the consequence in
// plain language under the toggle rather than leaving the user to find out by
// deleting a clip. It also reports the live state of the track — gaps and
// overlaps — because in Pro mode those become normal and the user needs to see
// them.

import { Rows3, MoveHorizontal, Layers } from 'lucide-react';
import { useStudio } from '../state/store';
import { mainTrackOf, trackGaps, overlaps } from '../lib/timeline/mainTrack';

export default function MainTrackPanel() {
  const { state, mutateProject } = useStudio();
  const { project } = state;
  const settings = mainTrackOf(project);

  const setMode = (mode: 'quick' | 'pro') =>
    mutateProject((p) => ({ ...p, mainTrack: { ...mainTrackOf(p), mode } }));
  const setAutoRipple = (autoRipple: boolean) =>
    mutateProject((p) => ({ ...p, mainTrack: { ...mainTrackOf(p), autoRipple } }));
  const setPosition = (position: 'top' | 'bottom') =>
    mutateProject((p) => ({ ...p, mainTrack: { ...mainTrackOf(p), position } }));

  const gaps = trackGaps(project);
  const clash = overlaps(project);

  return (
    <div data-testid="main-track-panel" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="h2" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <Rows3 size={12} /> Main track <span style={{ color: 'var(--text-faint)' }}>· timeline behaviour</span>
      </div>

      {/* Mode */}
      <div className="seg-toggle" role="group" aria-label="Main track mode" data-testid="main-track-mode">
        <button
          aria-pressed={settings.mode === 'quick'}
          className="seg-toggle-btn"
          data-active={settings.mode === 'quick'}
          onClick={() => setMode('quick')}
          data-testid="mode-quick"
          title="Clips stay connected — edits close gaps"
        >
          Quick
        </button>
        <button
          aria-pressed={settings.mode === 'pro'}
          className="seg-toggle-btn"
          data-active={settings.mode === 'pro'}
          onClick={() => setMode('pro')}
          data-testid="mode-pro"
          title="Absolute timestamps — edits can leave gaps"
        >
          Pro
        </button>
      </div>

      <p className="faint" style={{ fontSize: 9.5, lineHeight: 1.5, margin: 0 }} data-testid="mode-explainer">
        {settings.mode === 'quick'
          ? 'Quick — deleting or trimming closes the gap and later clips slide left.'
          : 'Pro — clips keep their exact timestamps. Deleting leaves an editable gap.'}
      </p>

      {/* Auto-ripple is only meaningful in Pro. */}
      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          fontSize: 10.5,
          opacity: settings.mode === 'pro' ? 1 : 0.45,
        }}
        title={settings.mode === 'pro' ? 'Pull later clips closed after an edit' : 'Available in Pro mode'}
      >
        <input
          type="checkbox"
          checked={settings.autoRipple}
          disabled={settings.mode !== 'pro'}
          onChange={(e) => setAutoRipple(e.target.checked)}
          aria-label="Auto-ripple"
          data-testid="auto-ripple"
        />
        <MoveHorizontal size={11} /> Auto-ripple
        <span className="faint" style={{ fontSize: 9, marginLeft: 'auto' }}>
          {settings.mode === 'pro' ? (settings.autoRipple ? 'on — edits pull later clips' : 'off — gaps are kept') : 'Pro only'}
        </span>
      </label>

      {/* Position */}
      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5 }}>
        <Layers size={11} />
        <span className="dim">Position</span>
        <select
          value={settings.position}
          onChange={(e) => setPosition(e.target.value as 'top' | 'bottom')}
          aria-label="Main track position"
          data-testid="main-track-position"
          style={{ flex: 1, fontSize: 10, padding: '2px 4px' }}
        >
          <option value="bottom">Bottom of the stack</option>
          <option value="top">Top of the stack</option>
        </select>
      </label>

      {/* Live state — only shown when it is actually true. */}
      {gaps.length > 0 && (
        <p className="faint" style={{ fontSize: 9.5, margin: 0, lineHeight: 1.5 }} data-testid="gap-report">
          {gaps.length} gap{gaps.length === 1 ? '' : 's'} in the main track
          {gaps.length <= 3
            ? ` (${gaps.map((g) => `${g.start.toFixed(1)}–${g.end.toFixed(1)}s`).join(', ')})`
            : ''}
          . The backdrop shows through a gap in the export.
        </p>
      )}
      {clash.length > 0 && (
        <p style={{ fontSize: 9.5, margin: 0, lineHeight: 1.5, color: '#e0b060' }} data-testid="overlap-report">
          {clash.length} overlapping clip{clash.length === 1 ? '' : 's'} — the one starting later wins on
          screen. Drag a clip to separate them.
        </p>
      )}
    </div>
  );
}
