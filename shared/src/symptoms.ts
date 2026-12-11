/**
 * "Which doctor do I need?" is a fixed lookup table, not AI and not medical advice:
 * each symptom points to one or two specialties, and the specialties with the most points win.
 */
export interface Symptom {
  id: string;
  label: string;
  /** Specialty slugs, strongest match first. */
  specialties: string[];
  /** Symptoms that can't wait for an appointment. */
  urgent?: boolean;
}

export interface BodyArea {
  id: string;
  label: string;
  symptoms: Symptom[];
}

export const BODY_AREAS: BodyArea[] = [
  {
    id: 'general',
    label: 'Whole body',
    symptoms: [
      { id: 'fever', label: 'Fever or chills', specialties: ['general-physician'] },
      { id: 'tired', label: 'Tired all the time', specialties: ['general-physician'] },
      {
        id: 'weight',
        label: 'Unexplained weight change',
        specialties: ['general-physician', 'gastroenterology'],
      },
      { id: 'cold', label: 'Cold, cough or flu', specialties: ['general-physician', 'ent'] },
    ],
  },
  {
    id: 'head',
    label: 'Head and mind',
    symptoms: [
      { id: 'headache', label: 'Frequent headaches', specialties: ['neurology', 'general-physician'] },
      { id: 'dizzy', label: 'Dizziness or fainting', specialties: ['neurology', 'cardiology'] },
      { id: 'numb', label: 'Numbness or tingling', specialties: ['neurology'] },
      { id: 'sleep', label: 'Trouble sleeping', specialties: ['psychiatry', 'general-physician'] },
      { id: 'mood', label: 'Low mood or anxiety', specialties: ['psychiatry'] },
      {
        id: 'weak-side',
        label: 'Sudden weakness on one side or slurred speech',
        specialties: ['neurology'],
        urgent: true,
      },
    ],
  },
  {
    id: 'eyes',
    label: 'Eyes',
    symptoms: [
      { id: 'blurry', label: 'Blurry vision', specialties: ['ophthalmology'] },
      { id: 'red-eye', label: 'Red, itchy or watery eyes', specialties: ['ophthalmology'] },
      { id: 'eye-pain', label: 'Eye pain or strain', specialties: ['ophthalmology', 'neurology'] },
    ],
  },
  {
    id: 'ent',
    label: 'Ear, nose and throat',
    symptoms: [
      { id: 'ear-pain', label: 'Ear pain or ringing', specialties: ['ent'] },
      { id: 'hearing', label: 'Hearing loss', specialties: ['ent'] },
      { id: 'sinus', label: 'Blocked nose or sinus pain', specialties: ['ent'] },
      { id: 'throat', label: 'Sore throat or hoarse voice', specialties: ['ent', 'general-physician'] },
    ],
  },
  {
    id: 'mouth',
    label: 'Teeth and gums',
    symptoms: [
      { id: 'toothache', label: 'Toothache or sensitivity', specialties: ['dentistry'] },
      { id: 'gums', label: 'Bleeding or swollen gums', specialties: ['dentistry'] },
    ],
  },
  {
    id: 'chest',
    label: 'Chest and heart',
    symptoms: [
      { id: 'chest-pain', label: 'Chest pain or pressure', specialties: ['cardiology'], urgent: true },
      { id: 'palpitations', label: 'Racing or irregular heartbeat', specialties: ['cardiology'] },
      {
        id: 'breath',
        label: 'Short of breath on mild effort',
        specialties: ['cardiology', 'general-physician'],
      },
      { id: 'bp', label: 'High blood pressure', specialties: ['cardiology', 'general-physician'] },
    ],
  },
  {
    id: 'stomach',
    label: 'Stomach and digestion',
    symptoms: [
      { id: 'acidity', label: 'Acidity or heartburn', specialties: ['gastroenterology'] },
      {
        id: 'stomach-pain',
        label: 'Stomach pain or bloating',
        specialties: ['gastroenterology', 'general-physician'],
      },
      {
        id: 'bowel',
        label: 'Constipation or loose motions',
        specialties: ['gastroenterology', 'general-physician'],
      },
    ],
  },
  {
    id: 'bones',
    label: 'Bones and joints',
    symptoms: [
      { id: 'joint', label: 'Joint pain or stiffness', specialties: ['orthopedics'] },
      { id: 'back', label: 'Back or neck pain', specialties: ['orthopedics', 'neurology'] },
      { id: 'injury', label: 'Sprain or sports injury', specialties: ['orthopedics'] },
    ],
  },
  {
    id: 'skin',
    label: 'Skin and hair',
    symptoms: [
      { id: 'rash', label: 'Rash or itching', specialties: ['dermatology'] },
      { id: 'acne', label: 'Acne or pigmentation', specialties: ['dermatology'] },
      { id: 'hair', label: 'Hair fall or dandruff', specialties: ['dermatology'] },
    ],
  },
  {
    id: 'women',
    label: "Women's health",
    symptoms: [
      { id: 'periods', label: 'Irregular or painful periods', specialties: ['gynecology'] },
      { id: 'pregnancy', label: 'Pregnancy care', specialties: ['gynecology'] },
      { id: 'pelvic', label: 'Pelvic pain', specialties: ['gynecology', 'gastroenterology'] },
    ],
  },
];

export interface Suggestion {
  specialty: string;
  score: number;
  matched: string[];
}

/** Ranks specialties for the chosen symptoms. Children are pointed to a pediatrician first. */
export function suggestSpecialties(symptomIds: string[], forChild = false): Suggestion[] {
  const chosen = BODY_AREAS.flatMap((a) => a.symptoms).filter((s) => symptomIds.includes(s.id));
  if (chosen.length === 0) return [];

  const scores = new Map<string, Suggestion>();
  for (const symptom of chosen) {
    symptom.specialties.forEach((slug, index) => {
      const entry = scores.get(slug) ?? { specialty: slug, score: 0, matched: [] };
      entry.score += index === 0 ? 3 : 1;
      entry.matched.push(symptom.label);
      scores.set(slug, entry);
    });
  }
  const ranked = [...scores.values()].sort(
    (a, b) => b.score - a.score || a.specialty.localeCompare(b.specialty),
  );
  if (forChild) {
    const labels = chosen.map((s) => s.label);
    return [
      { specialty: 'pediatrics', score: Number.MAX_SAFE_INTEGER, matched: labels },
      ...ranked.filter((r) => r.specialty !== 'pediatrics'),
    ].slice(0, 3);
  }
  return ranked.slice(0, 3);
}

export function hasUrgentSymptom(symptomIds: string[]): boolean {
  return BODY_AREAS.some((a) => a.symptoms.some((s) => s.urgent && symptomIds.includes(s.id)));
}
