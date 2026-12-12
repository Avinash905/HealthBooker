import type { AppointmentDto } from '@healthbooker/shared';

/** Latin, Greek, Devanagari, Telugu, and the punctuation, currency and maths signs around them. */
const DRAWABLE: [number, number][] = [
  [0x09, 0x0a],
  [0x0d, 0x0d],
  [0x20, 0x24f],
  [0x370, 0x3ff],
  [0x900, 0x97f],
  [0xc00, 0xc7f],
  [0x1e00, 0x1eff],
  [0x200b, 0x200d],
  [0x2010, 0x2027],
  [0x2030, 0x205e],
  [0x20a0, 0x20bf],
  [0x2122, 0x2122],
  [0x2191, 0x2193],
  [0x2212, 0x2212],
  [0x25cc, 0x25cc],
];

const drawable = (char: string) => {
  const code = char.codePointAt(0)!;
  return DRAWABLE.some(([from, to]) => code >= from && code <= to);
};

/** False when the PDF would print some of this visit's text as the wrong characters. */
export function fitsPdfFonts(a: AppointmentDto) {
  return [
    a.doctor.name,
    a.doctor.specialty,
    a.doctor.clinic.name,
    a.doctor.clinic.city,
    a.patient.name,
    a.notes,
    ...a.prescription.flatMap((p) => [p.medicine, p.dosage, p.frequency, p.duration, p.instructions ?? '']),
  ].every((text) => [...text.normalize('NFC')].every(drawable));
}

export const NOT_A_PRESCRIPTION =
  'Demo document from a portfolio project. It is not a real prescription and cannot be used to get medicine.';
