// How much of the room a floor builds, in whole desk islands (a back-to-back cluster of four).
// A floor for a few workers on a small machine needn't render the other islands. Split out of
// layout.ts so that file stays under its size budget (see tests/size.test.ts).

export type OfficeSize = 'small' | 'medium' | 'large';

export const OFFICE_SIZES: Record<OfficeSize, { label: string; islands: number; blurb: string }> = {
  small: { label: 'Small', islands: 1, blurb: '1 desk island · 4 desks · lightest' },
  medium: { label: 'Medium', islands: 2, blurb: '2 desk islands · 8 desks' },
  large: { label: 'Large', islands: 4, blurb: '4 desk islands · 16 desks · the whole room' },
};

/** An office size as read back from a saved plan (or anywhere else): the whole room when unsure. */
export function officeSize(size: unknown): OfficeSize {
  return size === 'small' || size === 'medium' ? size : 'large';
}

/** The room desks (desk-1…, in island order) a size builds. */
export function sizeDeskCap(size: OfficeSize): number {
  return OFFICE_SIZES[size].islands * 4;
}

/** The bits of a seat deskInSize looks at (a DeskDef, structurally, so this file needn't import layout). */
export interface SizeSeat {
  id: string;
  beanbag?: boolean;
  station?: unknown;
  room?: boolean;
  wing?: number;
}

/**
 * Whether a seat is part of an office of `size`: the room desks past the cap aren't (their island
 * isn't built). Bean bags, kiosks, meeting chairs and the back office's own desks always are:
 * they come out only when they're needed or built.
 */
export function deskInSize(desk: SizeSeat, size: OfficeSize): boolean {
  if (desk.beanbag || desk.station || desk.room || desk.wing) return true;
  const m = /^desk-(\d+)$/.exec(desk.id);
  return !m || Number(m[1]) <= sizeDeskCap(size);
}
