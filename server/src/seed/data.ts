/** Hand-written content for the demo data. Every person and clinic here is fictional. */
import type { SpecialtyIcon } from '@healthbooker/shared';

export const DEMO_EMAILS = {
  patient: 'demo.patient@healthbooker.demo',
  doctor: 'demo.doctor@healthbooker.demo',
  admin: 'demo.admin@healthbooker.demo',
} as const;

export interface SeedSpecialty {
  name: string;
  slug: string;
  icon: SpecialtyIcon;
  description: string;
  qualifications: string[];
  fee: [number, number];
  focus: string[];
  reasons: string[];
  prescription: [string, string, string, string, string][];
  advice: string;
}

export const SPECIALTIES: SeedSpecialty[] = [
  {
    name: 'General Physician',
    slug: 'general-physician',
    icon: 'stethoscope',
    description: 'Fevers, infections, diabetes, blood pressure and everyday health concerns.',
    qualifications: ['MBBS', 'MD (General Medicine)'],
    fee: [300, 700],
    focus: ['fevers and infections', 'diabetes care', 'preventive health checks'],
    reasons: [
      'Fever and body ache for three days',
      'Routine health check-up',
      'Persistent cough',
      'Follow-up on blood sugar reports',
    ],
    prescription: [
      ['Paracetamol 650 mg', '1 tablet', 'Three times a day', '3 days', 'After food'],
      ['Cetirizine 10 mg', '1 tablet', 'At night', '5 days', ''],
    ],
    advice:
      'Viral fever with mild throat infection. Plenty of fluids and rest. Come back if the fever lasts beyond three days.',
  },
  {
    name: 'Cardiology',
    slug: 'cardiology',
    icon: 'heart',
    description: 'Chest discomfort, blood pressure, cholesterol and heart rhythm problems.',
    qualifications: ['MBBS', 'MD (Medicine)', 'DM (Cardiology)'],
    fee: [800, 1500],
    focus: ['blood pressure management', 'heart rhythm problems', 'cardiac recovery'],
    reasons: [
      'High blood pressure readings at home',
      'Palpitations while climbing stairs',
      'Cholesterol follow-up',
      'Family history of heart disease',
    ],
    prescription: [
      ['Telmisartan 40 mg', '1 tablet', 'Every morning', '30 days', 'Check blood pressure weekly'],
      ['Atorvastatin 10 mg', '1 tablet', 'At night', '30 days', ''],
    ],
    advice: 'Blood pressure slightly high. Reduce salt, walk 30 minutes a day and keep a reading log.',
  },
  {
    name: 'Dermatology',
    slug: 'dermatology',
    icon: 'sparkles',
    description: 'Acne, rashes, pigmentation, hair fall and other skin and scalp concerns.',
    qualifications: ['MBBS', 'MD (Dermatology)'],
    fee: [500, 1200],
    focus: ['acne and pigmentation', 'eczema and allergies', 'hair and scalp health'],
    reasons: [
      'Acne that keeps coming back',
      'Itchy rash on both arms',
      'Hair fall for two months',
      'Dark patches on the face',
    ],
    prescription: [
      ['Adapalene gel 0.1%', 'Thin layer', 'At night', '8 weeks', 'Use sunscreen in the morning'],
      ['Sunscreen SPF 50', 'Two finger lengths', 'Every morning', 'Ongoing', ''],
    ],
    advice: 'Mild inflammatory acne. Gentle cleanser twice a day and no squeezing. Review in six weeks.',
  },
  {
    name: 'Pediatrics',
    slug: 'pediatrics',
    icon: 'baby',
    description: 'Health, growth and vaccinations for babies, children and teenagers.',
    qualifications: ['MBBS', 'MD (Pediatrics)'],
    fee: [400, 900],
    focus: ['childhood vaccinations', 'growth and nutrition', 'asthma in children'],
    reasons: [
      'Vaccination due this month',
      'Child has had a cold for a week',
      'Growth and diet advice',
      'Fever in my 4 year old',
    ],
    prescription: [
      ['Paracetamol syrup 120 mg/5 ml', '5 ml', 'When feverish, up to 4 times a day', '3 days', ''],
      ['Saline nasal drops', '2 drops', 'Before sleep', '5 days', ''],
    ],
    advice: 'Common cold, chest is clear. Keep fluids up and watch for fast breathing.',
  },
  {
    name: 'Orthopedics',
    slug: 'orthopedics',
    icon: 'bone',
    description: 'Joint, back and neck pain, fractures, sprains and sports injuries.',
    qualifications: ['MBBS', 'MS (Orthopaedics)'],
    fee: [600, 1200],
    focus: ['knee and shoulder pain', 'sports injuries', 'back and posture problems'],
    reasons: ['Knee pain after running', 'Lower back stiffness', 'Twisted ankle', 'Neck pain from desk work'],
    prescription: [
      ['Aceclofenac 100 mg', '1 tablet', 'Twice a day', '5 days', 'After food'],
      ['Diclofenac gel', 'Apply thinly', 'Three times a day', '7 days', ''],
    ],
    advice: 'Mild ligament strain. Ice twice a day, avoid running for two weeks, start the stretches shown.',
  },
  {
    name: 'Gynecology',
    slug: 'gynecology',
    icon: 'venus',
    description: 'Periods, pregnancy care, PCOS and other aspects of women’s health.',
    qualifications: ['MBBS', 'MS (Obstetrics & Gynaecology)'],
    fee: [600, 1300],
    focus: ['pregnancy care', 'PCOS and hormonal health', 'menstrual health'],
    reasons: ['Irregular periods', 'First pregnancy consultation', 'PCOS follow-up', 'Pelvic pain'],
    prescription: [
      ['Folic acid 5 mg', '1 tablet', 'Once a day', '90 days', ''],
      ['Iron + calcium supplement', '1 tablet', 'After lunch', '60 days', ''],
    ],
    advice: 'All readings normal. Continue supplements and book the next scan in four weeks.',
  },
  {
    name: 'ENT',
    slug: 'ent',
    icon: 'ear',
    description: 'Ear pain, hearing, sinus trouble, tonsils and voice problems.',
    qualifications: ['MBBS', 'MS (ENT)'],
    fee: [500, 1000],
    focus: ['sinus problems', 'hearing care', 'throat and voice disorders'],
    reasons: ['Blocked nose for weeks', 'Ear pain since yesterday', 'Hoarse voice', 'Ringing in one ear'],
    prescription: [
      ['Fluticasone nasal spray', '1 spray each side', 'Once a day', '14 days', 'Aim away from the middle'],
      ['Levocetirizine 5 mg', '1 tablet', 'At night', '7 days', ''],
    ],
    advice: 'Allergic sinusitis. Steam inhalation helps; avoid dust where possible.',
  },
  {
    name: 'Ophthalmology',
    slug: 'ophthalmology',
    icon: 'eye',
    description: 'Eye tests, glasses, dry eyes, cataract and other vision care.',
    qualifications: ['MBBS', 'MS (Ophthalmology)'],
    fee: [400, 1000],
    focus: ['dry eye and screen strain', 'cataract care', 'vision correction'],
    reasons: ['Blurry vision at night', 'Eyes burn after screen work', 'Yearly eye test', 'Red eye'],
    prescription: [
      ['Carboxymethylcellulose 0.5% drops', '1 drop each eye', 'Four times a day', '30 days', ''],
    ],
    advice: 'Dry eye from long screen hours. Follow the 20-20-20 rule and blink more often.',
  },
  {
    name: 'Neurology',
    slug: 'neurology',
    icon: 'brain',
    description: 'Migraine, seizures, numbness, memory and nerve conditions.',
    qualifications: ['MBBS', 'MD (Medicine)', 'DM (Neurology)'],
    fee: [900, 1500],
    focus: ['migraine and headache', 'nerve pain', 'memory concerns'],
    reasons: [
      'Migraine twice a week',
      'Tingling in the right hand',
      'Dizziness on standing',
      'Trouble remembering things',
    ],
    prescription: [
      ['Naproxen 250 mg', '1 tablet', 'At the start of a headache', 'As needed', 'Not more than twice a day'],
      ['Magnesium 250 mg', '1 tablet', 'At night', '30 days', ''],
    ],
    advice: 'Pattern fits migraine. Keep a headache diary and note sleep and screen time.',
  },
  {
    name: 'Psychiatry',
    slug: 'psychiatry',
    icon: 'smile',
    description: 'Anxiety, low mood, sleep and stress, with a listening, judgement-free approach.',
    qualifications: ['MBBS', 'MD (Psychiatry)'],
    fee: [800, 1500],
    focus: ['anxiety and stress', 'sleep problems', 'mood disorders'],
    reasons: [
      'Feeling anxious most days',
      'Can’t sleep through the night',
      'Work stress is overwhelming',
      'Follow-up session',
    ],
    prescription: [['Melatonin 3 mg', '1 tablet', '30 minutes before bed', '14 days', 'Avoid screens after']],
    advice: 'We discussed sleep habits and a daily wind-down routine. Next session in two weeks.',
  },
  {
    name: 'Dentistry',
    slug: 'dentistry',
    icon: 'tooth',
    description: 'Toothache, cleaning, fillings, braces and gum care.',
    qualifications: ['BDS', 'MDS (Conservative Dentistry)'],
    fee: [300, 800],
    focus: ['pain-free fillings', 'gum health', 'smile alignment'],
    reasons: ['Toothache on the left side', 'Teeth cleaning', 'Sensitivity to cold', 'Braces consultation'],
    prescription: [
      ['Sensitivity toothpaste', 'Pea-sized', 'Twice a day', '4 weeks', 'Don’t rinse right away'],
      ['Chlorhexidine mouthwash', '10 ml', 'Twice a day', '7 days', ''],
    ],
    advice: 'Small cavity filled today. Avoid hard food on that side for 24 hours.',
  },
  {
    name: 'Gastroenterology',
    slug: 'gastroenterology',
    icon: 'stomach',
    description: 'Acidity, bloating, liver health and other digestive problems.',
    qualifications: ['MBBS', 'MD (Medicine)', 'DM (Gastroenterology)'],
    fee: [800, 1500],
    focus: ['acid reflux', 'irritable bowel', 'liver health'],
    reasons: [
      'Acidity after every meal',
      'Bloating and stomach pain',
      'Fatty liver follow-up',
      'Irregular bowel habits',
    ],
    prescription: [
      ['Pantoprazole 40 mg', '1 tablet', 'Before breakfast', '14 days', ''],
      ['Probiotic sachet', '1 sachet', 'Once a day', '10 days', 'Mix in water'],
    ],
    advice: 'Likely acid reflux. Smaller meals, no food within three hours of sleep, less coffee.',
  },
];

/** [first, last, gender]: three per specialty, in the order of SPECIALTIES. The first is the demo doctor. */
export const DOCTOR_NAMES: [string, string, 'female' | 'male'][] = [
  ['Ananya', 'Rao', 'female'],
  ['Sameer', 'Khanna', 'male'],
  ['Pooja', 'Desai', 'female'],
  ['Vikram', 'Hegde', 'male'],
  ['Farah', 'Siddiqui', 'female'],
  ['Karthik', 'Subramanian', 'male'],
  ['Priya', 'Menon', 'female'],
  ['Rohan', 'Kapoor', 'male'],
  ['Ishita', 'Chatterjee', 'female'],
  ['Sneha', 'Kulkarni', 'female'],
  ['Arjun', 'Mehta', 'male'],
  ['Divya', 'Reddy', 'female'],
  ['Rahul', 'Deshpande', 'male'],
  ['Harpreet', 'Kaur', 'female'],
  ['Nikhil', 'Agarwal', 'male'],
  ['Meera', 'Nair', 'female'],
  ['Shalini', 'Gupta', 'female'],
  ['Lakshmi', 'Narayan', 'female'],
  ['Imran', 'Qureshi', 'male'],
  ['Nandini', 'Hegde', 'female'],
  ['Gaurav', 'Saxena', 'male'],
  ['Aditya', 'Joshi', 'male'],
  ['Kavya', 'Iyer', 'female'],
  ['Deepak', 'Yadav', 'male'],
  ['Sanjay', 'Pillai', 'male'],
  ['Neha', 'Bansal', 'female'],
  ['Abhishek', 'Bhatt', 'male'],
  ['Ritu', 'Sharma', 'female'],
  ['Joseph', 'Mathew', 'male'],
  ['Anjali', 'Verma', 'female'],
  ['Swati', 'Joshi', 'female'],
  ['Varun', 'Chopra', 'male'],
  ['Aishwarya', 'Pillai', 'female'],
  ['Pranav', 'Kulkarni', 'male'],
  ['Tanvi', 'Shah', 'female'],
  ['Harsh', 'Vora', 'male'],
];

export const CLINIC_AREAS: Record<string, string[]> = {
  Bengaluru: ['100 Feet Road, Indiranagar', '27th Main, HSR Layout', '4th Block, Jayanagar'],
  Hyderabad: ['Road No. 12, Banjara Hills', 'Madhapur Main Road', 'West Marredpally'],
  Mumbai: ['Linking Road, Bandra West', 'Hiranandani Gardens, Powai', 'Gokhale Road, Dadar'],
  Delhi: ['M Block Market, Greater Kailash II', 'Sector 12, Dwarka', 'Central Market, Lajpat Nagar'],
  Chennai: ['2nd Avenue, Anna Nagar', 'LB Road, Adyar', 'Usman Road, T. Nagar'],
  Pune: ['Baner Road, Baner', 'Lane 6, Koregaon Park', 'Karve Road, Kothrud'],
};

export const CLINIC_NAMES = [
  'Lotus Care Clinic',
  'Meridian Health',
  'Sunrise Family Clinic',
  'Banyan Tree Clinic',
  'Saffron Health Centre',
  'Tulsi Medical Centre',
  'Harmony Clinic',
  'Bluebell Specialists',
  'Neem Grove Clinic',
  'Monsoon Wellness',
  'Marigold Polyclinic',
  'Peepal Health Studio',
];

export const REVIEW_TEXTS: Record<number, string[]> = {
  5: [
    'Listened patiently and explained everything in simple words. I left feeling reassured.',
    'Seen right on time, and the treatment worked within a couple of days.',
    'Very thorough. Asked the questions nobody else had asked me before.',
    'Calm, kind and clear. Explained which tests I needed and which I could skip.',
    'The best consultation I have had in a long while. No rushing at all.',
    'My parents felt completely at ease. Follow-up advice was practical and easy to follow.',
    'Diagnosed the problem quickly and gave me a plan I could actually stick to.',
    'Clean clinic, friendly staff, and a doctor who really cares.',
    'The video visit was smooth and just as helpful as going in person.',
    'Took time to answer every one of my questions. Highly recommend.',
    'Did not push unnecessary medicines. Honest advice that made sense.',
    'Great with my daughter, who is usually terrified of doctors.',
  ],
  4: [
    'Good consultation and clear advice. Waited about fifteen minutes past my slot.',
    'Helpful and knowledgeable. The clinic was a little crowded.',
    'Explained the treatment well. Would visit again.',
    'Solid advice and the medicines helped. Parking nearby is tricky.',
    'Polite and professional. I would have liked a few more minutes to talk.',
    'Booking was easy and the doctor was attentive.',
    'Symptoms improved in a week. Happy overall.',
    'Friendly doctor. The video call had a short audio glitch at the start.',
  ],
  3: [
    'The advice was fine, but the visit felt a bit rushed.',
    'Had to wait forty minutes. The consultation itself was okay.',
    'Decent experience. I expected a more detailed explanation.',
    'Medicines helped partly. Planning a follow-up.',
  ],
  2: ['Long wait and a very short consultation.', 'Did not feel my concern was fully heard.'],
  1: ['The appointment started very late and ended in five minutes.'],
};

export const CONTACT_MESSAGES: [string, string, string, string][] = [
  [
    'Ramesh Iyer',
    'ramesh.iyer@example.com',
    'Listing our clinic',
    'We are a three-doctor clinic in Chennai. How can all of us join HealthBooker under one clinic name?',
  ],
  [
    'Simran Gill',
    'simran.gill@example.com',
    'Rescheduling an appointment',
    'I need to move my visit for next week but could not find the button on my phone. Can you help?',
  ],
  [
    'Tarun Sethi',
    'tarun.sethi@example.com',
    'Video visit question',
    'Do I need to install anything for a video consultation, or does it work in the browser?',
  ],
  [
    'Bhavna Patel',
    'bhavna.patel@example.com',
    'Receipt for insurance',
    'Is it possible to download a receipt for my consultation so that I can claim it?',
  ],
  [
    'Mohit Arora',
    'mohit.arora@example.com',
    'Suggestion: more cities',
    'Would love to see doctors in Jaipur. Any plans to expand there?',
  ],
  [
    'Celine D’Souza',
    'celine.dsouza@example.com',
    'Thank you',
    'Booked a dentist for my father in two minutes. Just wanted to say it was easy even for me.',
  ],
];
