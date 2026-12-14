// Designed text-template cards — "templates" in the CapCut sense: fixed typeset
// layouts (headline / subhead / accent / badge / CTA) that you fill with your
// own words, positioned and timed on the frame. Rendered by the same caption
// style engine, so preview and export match.

import type { TemplateSlot, TextTemplate } from '../../types';

export interface TemplateDef {
  id: string;
  name: string;
  hint: string;
  preview: { headline: string; subhead: string; badge?: string };
  slots: TemplateSlot[];
}

const slot = (
  id: string,
  label: string,
  x: number,
  y: number,
  scale: number,
  styleId: string,
  extra: Partial<TemplateSlot> = {},
): TemplateSlot => ({
  id,
  label,
  text: '',
  start: 0,
  end: 4,
  x,
  y,
  scale,
  styleId,
  color: '#ffffff',
  uppercase: false,
  letterSpacing: 0,
  align: 'center',
  backdrop: false,
  ...extra,
});

function build(def: TemplateDef, duration: number): TextTemplate {
  const slots: TemplateSlot[] = def.slots.map((s) => ({ ...s, text: defaultSlotText(def.id, s.id), end: Math.min(Math.max(1, duration), s.end || duration) }));
  return { id: def.id, name: def.name, slots };
}
export { build as buildTemplate };

export const TEMPLATE_LIBRARY: TemplateDef[] = [
  {
    id: 'bold-hook',
    name: 'Bold Hook',
    hint: 'Big top headline + punchy subhead, good for the first 3 seconds',
    preview: { headline: 'WAIT FOR IT', subhead: 'the trick nobody shows you' },
    slots: [
      { id: 'headline', label: 'Headline', text: '', start: 0, end: 3, x: 0.5, y: 0.2, scale: 0.13, styleId: 'yellow-pop', color: '#ffe234', uppercase: true, letterSpacing: 1, align: 'center', backdrop: false },
      { id: 'subhead', label: 'Subhead', text: '', start: 0, end: 3.5, x: 0.5, y: 0.31, scale: 0.055, styleId: 'boxed-clean', color: '#ffffff', uppercase: false, letterSpacing: 0, align: 'center', backdrop: true },
    ],
  },
  {
    id: 'lower-third',
    name: 'Lower Third',
    hint: 'Name + role bar in the corner, drop-in for interviews',
    preview: { headline: 'Nimal Perera', subhead: 'Product Designer · Colombo' },
    slots: [
      { id: 'headline', label: 'Name', text: '', start: 0.3, end: 5, x: 0.22, y: 0.78, scale: 0.075, styleId: 'lower-third', color: '#ffffff', uppercase: false, letterSpacing: 0, align: 'left', backdrop: true },
      { id: 'subhead', label: 'Role', text: '', start: 0.45, end: 5, x: 0.22, y: 0.86, scale: 0.042, styleId: 'classic-white', color: '#cfd6e4', uppercase: false, letterSpacing: 0, align: 'left', backdrop: false },
    ],
  },
  {
    id: 'quote-card',
    name: 'Quote Card',
    hint: 'Centred pull-quote with attribution',
    preview: { headline: '“Make it once, ship it everywhere.”', subhead: '— every editor, ever' },
    slots: [
      { id: 'headline', label: 'Quote', text: '', start: 0.2, end: 5, x: 0.5, y: 0.42, scale: 0.06, styleId: 'soft-serif', color: '#fdf6e3', uppercase: false, letterSpacing: 0, align: 'center', backdrop: false },
      { id: 'subhead', label: 'Attribution', text: '', start: 0.6, end: 5, x: 0.5, y: 0.55, scale: 0.038, styleId: 'minimal-mono', color: '#d7f9ff', uppercase: false, letterSpacing: 1, align: 'center', backdrop: false },
    ],
  },
  {
    id: 'countdown',
    name: 'Countdown',
    hint: 'Big number badge + label, one per section',
    preview: { headline: '3', subhead: 'reasons this works', badge: '#' },
    slots: [
      { id: 'badge', label: 'Number', text: '', start: 0, end: 2.5, x: 0.12, y: 0.18, scale: 0.12, styleId: '3d-gold', color: '#ffd700', uppercase: false, letterSpacing: 0, align: 'center', backdrop: false },
      { id: 'subhead', label: 'Label', text: '', start: 0.2, end: 3.5, x: 0.5, y: 0.82, scale: 0.05, styleId: 'pill-black', color: '#ffffff', uppercase: false, letterSpacing: 0, align: 'center', backdrop: true },
    ],
  },
  {
    id: 'cta-end',
    name: 'End CTA',
    hint: 'Subscribe/follow call-to-action on the last frame',
    preview: { headline: 'FOLLOW FOR MORE', subhead: 'new edits every week' },
    slots: [
      { id: 'cta', label: 'CTA', text: '', start: 0.2, end: 5, x: 0.5, y: 0.72, scale: 0.085, styleId: '3d-gold', color: '#ffd700', uppercase: true, letterSpacing: 1.5, align: 'center', backdrop: false },
      { id: 'subhead', label: 'Sub-line', text: '', start: 0.5, end: 5, x: 0.5, y: 0.84, scale: 0.04, styleId: 'classic-white', color: '#e7ecf5', uppercase: false, letterSpacing: 0, align: 'center', backdrop: false },
    ],
  },
  {
    id: 'versus',
    name: 'Before / After',
    hint: 'Two-column labels for comparisons',
    preview: { headline: 'BEFORE', subhead: 'AFTER' },
    slots: [
      { id: 'headline', label: 'Left', text: '', start: 0.1, end: 4, x: 0.24, y: 0.12, scale: 0.055, styleId: 'pill-black', color: '#ffffff', uppercase: true, letterSpacing: 0, align: 'center', backdrop: true },
      { id: 'subhead', label: 'Right', text: '', start: 0.1, end: 4, x: 0.76, y: 0.12, scale: 0.055, styleId: 'yellow-pop', color: '#ffe234', uppercase: true, letterSpacing: 0, align: 'center', backdrop: true },
    ],
  },
];

export const TEMPLATE_SLOT_TEXT: Record<string, Record<string, string>> = {
  'bold-hook': { headline: 'WAIT FOR IT', subhead: 'the trick nobody shows you' },
  'lower-third': { headline: 'Nimal Perera', subhead: 'Product Designer · Colombo' },
  'quote-card': { headline: '“Make it once, ship it everywhere.”', subhead: '— every editor, ever' },
  countdown: { badge: '3', subhead: 'reasons this works' },
  'cta-end': { cta: 'FOLLOW FOR MORE', subhead: 'new edits every week' },
  versus: { headline: 'BEFORE', subhead: 'AFTER' },
};

export function templateDef(id: string): TemplateDef | undefined {
  return TEMPLATE_LIBRARY.find((t) => t.id === id);
}

export function createTemplate(id: string, duration: number): TextTemplate | null {
  const def = templateDef(id);
  if (!def) return null;
  const slots: TemplateSlot[] = def.slots.map((s) => ({
    ...slot(s.id, s.label, s.x, s.y, s.scale, s.styleId, { ...s, end: Math.min(Math.max(1, duration), Math.max(s.end, 1)) }),
    text: defaultSlotText(def.id, s.id),
  }));
  return { id: def.id, name: def.name, slots };
}

/** Default text per slot for a template (editable afterwards). */
export function defaultSlotText(templateId: string, slotId: string): string {
  return TEMPLATE_SLOT_TEXT[templateId]?.[slotId] ?? slotId;
}

export function slotAt(template: TextTemplate | null | undefined, t: number): TemplateSlot[] {
  if (!template) return [];
  return template.slots.filter((s) => t >= s.start && t <= s.end);
}
void build;
