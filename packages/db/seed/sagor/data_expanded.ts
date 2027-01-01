import type { SeedBrand, SeedGeneric, SeedInteractionRule } from './data.js';

// 25 additional widely used everyday Bangladesh generics (total = 15 Zakaria + 15 Sagor + 25 = 55 generics).
export const EXPANDED_GENERICS: SeedGeneric[] = [
  // Gastric & GI
  { nameEn: 'Dexlansoprazole', nameBn: 'ডেক্সল্যানসোপ্রাজল', category: 'Gastric', isNti: false },
  { nameEn: 'Famotidine', nameBn: 'ফ্যামোটিডিন', category: 'Gastric', isNti: false },
  { nameEn: 'Ondansetron', nameBn: 'অনড্যানসেট্রন', category: 'Gastric & Nausea', isNti: false },
  { nameEn: 'Hyoscine Butylbromide', nameBn: 'হায়োসিন বিউটাইলব্রোমাইড', category: 'Stomach Pain', isNti: false },
  // Pain & Inflammation
  { nameEn: 'Diclofenac Sodium', nameBn: 'ডাইক্লোফেনাক সোডিয়াম', category: 'NSAID / Pain', isNti: false },
  { nameEn: 'Etoricoxib', nameBn: 'ইটোরিকক্সিব', category: 'NSAID / Pain', isNti: false },
  { nameEn: 'Aceclofenac', nameBn: 'এসিফ্লোফেনাক', category: 'NSAID / Pain', isNti: false },
  // Allergy & Asthma
  { nameEn: 'Cetirizine', nameBn: 'সেটিরিজিন', category: 'Allergy', isNti: false },
  { nameEn: 'Desloratadine', nameBn: 'ডেসলোর্যাটাডিন', category: 'Allergy', isNti: false },
  { nameEn: 'Salbutamol', nameBn: 'সালবিউটামল', category: 'Allergy & Asthma', isNti: false },
  { nameEn: 'Doxofylline', nameBn: 'ডক্সোফাইলিন', category: 'Allergy & Asthma', isNti: false },
  // Antibiotics & Infections
  { nameEn: 'Amoxicillin', nameBn: 'অ্যামোক্সিসিলিন', category: 'Antibiotic', isNti: false },
  { nameEn: 'Cefuroxime', nameBn: 'সেফিউরক্সিম', category: 'Antibiotic', isNti: false },
  { nameEn: 'Metronidazole', nameBn: 'মেট্রোনিডাজল', category: 'Antibiotic', isNti: false },
  { nameEn: 'Levofloxacin', nameBn: 'লিভোফ্লক্সাসিন', category: 'Antibiotic', isNti: false },
  { nameEn: 'Fluconazole', nameBn: 'ফ্লুকোনাজল', category: 'Antifungal', isNti: false },
  { nameEn: 'Albendazole', nameBn: 'অ্যালবেনডাজল', category: 'Deworming', isNti: false },
  // Diabetes
  { nameEn: 'Sitagliptin', nameBn: 'সিটাগ্লিপটিন', category: 'Diabetes', isNti: false },
  { nameEn: 'Empagliflozin', nameBn: 'এমপাগ্লিফ্লোজিন', category: 'Diabetes', isNti: false },
  // Blood Pressure & Cardiac
  { nameEn: 'Olmesartan', nameBn: 'ওলমেসার্টান', category: 'Blood Pressure', isNti: false },
  { nameEn: 'Valsartan', nameBn: 'ভালসার্টান', category: 'Blood Pressure', isNti: false },
  { nameEn: 'Propranolol', nameBn: 'প্রোপ্রানোলল', category: 'Cardiac', isNti: false },
  // Vitamins & Supplements
  { nameEn: 'Cholecalciferol', nameBn: 'ভিটামিন ডি৩ (কোলিক্যালসিফেরল)', category: 'Supplement', isNti: false },
  { nameEn: 'Folic Acid', nameBn: 'ফলিক অ্যাসিড', category: 'Supplement', isNti: false },
  { nameEn: 'Zinc Sulfate', nameBn: 'জিংক সালফেট', category: 'Supplement', isNti: false },
];

// Helper to keep data compact, consistent, and zero-typo.
// All prices are DEMO MRP ONLY (lastVerifiedAt stays null).
function b(
  medicineCode: string,
  nameEn: string,
  nameBn: string,
  company: string,
  dosageForm: SeedBrand['dosageForm'],
  releaseType: SeedBrand['releaseType'],
  unitPrice: number,
  packSize: number,
  pillColor: string,
  pillShape: string,
  genericNameEn: string,
  strengthValue: number,
  strengthUnit: SeedBrand['ingredients'][number]['strengthUnit'],
): SeedBrand {
  return {
    medicineCode,
    nameEn,
    nameBn,
    company,
    dosageForm,
    releaseType,
    unitPrice,
    priceUnit: 'piece',
    packSize,
    pillColor,
    pillShape,
    ingredients: [{ genericNameEn, strengthValue, strengthUnit }],
  };
}

// Extra brands boost every existing generic to 5-6 total brands (4-5 alternatives),
// plus 5-6 popular Bangladeshi brands for each of the 25 new generics.
export const EXPANDED_BRANDS: SeedBrand[] = [
  // ---- A. Extra brands for Zakaria's 15 existing generics (exact composition match!) ----

  // 1. Esomeprazole 20mg capsule DR (2 existing -> +4 = 6 total / 5 alternatives)
  b('SAG-EXP-ESOM-1', 'Nexum 20mg', 'নেক্সাম ২০ মি.গ্রা.', 'Square', 'capsule', 'DR', 7.0, 10, 'বেগুনি', 'ক্যাপসুল', 'Esomeprazole', 20, 'mg'),
  b('SAG-EXP-ESOM-2', 'Esonix 20mg', 'ইসোনিক্স ২০ মি.গ্রা.', 'Incepta', 'capsule', 'DR', 6.0, 10, 'হালকা গোলাপি', 'ক্যাপসুল', 'Esomeprazole', 20, 'mg'),
  b('SAG-EXP-ESOM-3', 'Opton 20mg', 'অপটন ২০ মি.গ্রা.', 'Beximco', 'capsule', 'DR', 5.8, 10, 'নীল', 'ক্যাপসুল', 'Esomeprazole', 20, 'mg'),
  b('SAG-EXP-ESOM-4', 'Eso 20mg', 'ইসো ২০ মি.গ্রা.', 'ACME', 'capsule', 'DR', 5.5, 10, 'কমলা', 'ক্যাপসুল', 'Esomeprazole', 20, 'mg'),

  // 2. Omeprazole 20mg capsule DR (2 existing -> +4 = 6 total / 5 alternatives)
  b('SAG-EXP-OMEP-1', 'Omez 20mg', 'ওমেজ ২০ মি.গ্রা.', 'Incepta', 'capsule', 'DR', 5.2, 10, 'সাদা-গোলাপি', 'ক্যাপসুল', 'Omeprazole', 20, 'mg'),
  b('SAG-EXP-OMEP-2', 'Xeldrin 20mg', 'জেলড্রিন ২০ মি.গ্রা.', 'ACI', 'capsule', 'DR', 5.0, 10, 'সবুজ-হলুদ', 'ক্যাপসুল', 'Omeprazole', 20, 'mg'),
  b('SAG-EXP-OMEP-3', 'Proceptin 20mg', 'প্রোসেপটিন ২০ মি.গ্রা.', 'Beximco', 'capsule', 'DR', 4.8, 10, 'লাল-সাদা', 'ক্যাপসুল', 'Omeprazole', 20, 'mg'),
  b('SAG-EXP-OMEP-4', 'Omid 20mg', 'ওমিড ২০ মি.গ্রা.', 'Opsonin', 'capsule', 'DR', 4.5, 10, 'কমলা-সাদা', 'ক্যাপসুল', 'Omeprazole', 20, 'mg'),

  // 3. Pantoprazole 40mg tablet DR (2 existing -> +3 = 5 total / 4 alternatives)
  b('SAG-EXP-PANT-1', 'Pantobex 40mg', 'প্যান্টোবেক্স ৪০ মি.গ্রা.', 'Square', 'tablet', 'DR', 5.8, 10, 'হলুদ', 'লম্বাটে', 'Pantoprazole', 40, 'mg'),
  b('SAG-EXP-PANT-2', 'Trupan 40mg', 'ট্রুপ্যান ৪০ মি.গ্রা.', 'Renata', 'tablet', 'DR', 5.5, 10, 'হালকা হলুদ', 'গোল', 'Pantoprazole', 40, 'mg'),
  b('SAG-EXP-PANT-3', 'Pantodac 40mg', 'প্যান্টোড্যাক ৪০ মি.গ্রা.', 'ACI', 'tablet', 'DR', 5.0, 10, 'হলুদ', 'লম্বাটে', 'Pantoprazole', 40, 'mg'),

  // 4. Rabeprazole 20mg tablet DR (2 existing -> +3 = 5 total / 4 alternatives)
  b('SAG-EXP-RABE-1', 'Rabeca 20mg', 'র‍্যাবেকা ২০ মি.গ্রা.', 'Square', 'tablet', 'DR', 6.5, 10, 'হলুদ', 'গোল', 'Rabeprazole', 20, 'mg'),
  b('SAG-EXP-RABE-2', 'Rabeton 20mg', 'র‍্যাবেটন ২০ মি.গ্রা.', 'Incepta', 'tablet', 'DR', 6.0, 10, 'গোলাপি', 'গোল', 'Rabeprazole', 20, 'mg'),
  b('SAG-EXP-RABE-3', 'Rabid 20mg', 'র‍্যাবিড ২০ মি.গ্রা.', 'Beximco', 'tablet', 'DR', 5.5, 10, 'হালকা হলুদ', 'গোল', 'Rabeprazole', 20, 'mg'),

  // 5. Domperidone 10mg tablet IR (2 existing -> +3 = 5 total / 4 alternatives)
  b('SAG-EXP-DOMP-1', 'Deflux 10mg', 'ডিফ্লাক্স ১০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 3.2, 10, 'সাদা', 'গোল', 'Domperidone', 10, 'mg'),
  b('SAG-EXP-DOMP-2', 'Domiren 10mg', 'ডমিরেন ১০ মি.গ্রা.', 'Renata', 'tablet', 'IR', 2.8, 10, 'সাদা', 'গোল', 'Domperidone', 10, 'mg'),
  b('SAG-EXP-DOMP-3', 'Ridon 10mg', 'রিডন ১০ মি.গ্রা.', 'Eskayef', 'tablet', 'IR', 2.5, 10, 'সাদা', 'গোল', 'Domperidone', 10, 'mg'),

  // 6. Amlodipine 5mg tablet IR (2 existing -> +4 = 6 total / 5 alternatives)
  b('SAG-EXP-AMLO-1', 'Amlopin 5mg', 'অ্যামলোপিন ৫ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 4.8, 10, 'সাদা', 'গোল', 'Amlodipine', 5, 'mg'),
  b('SAG-EXP-AMLO-2', 'Amlocard 5mg', 'অ্যামলোকার্ড ৫ মি.গ্রা.', 'Renata', 'tablet', 'IR', 4.5, 10, 'সাদা', 'গোল', 'Amlodipine', 5, 'mg'),
  b('SAG-EXP-AMLO-3', 'Amlovas 5mg', 'অ্যামলোভাস ৫ মি.গ্রা.', 'ACME', 'tablet', 'IR', 4.0, 10, 'সাদা', 'গোল', 'Amlodipine', 5, 'mg'),
  b('SAG-EXP-AMLO-4', 'Cardopin 5mg', 'কার্ডোপিন ৫ মি.গ্রা.', 'Popular', 'tablet', 'IR', 3.8, 10, 'সাদা', 'গোল', 'Amlodipine', 5, 'mg'),

  // 7. Losartan 50mg tablet IR (2 existing -> +4 = 6 total / 5 alternatives)
  b('SAG-EXP-LOSA-1', 'Losacar 50mg', 'লোসাকার ৫০ মি.গ্রা.', 'Renata', 'tablet', 'IR', 7.5, 10, 'সাদা', 'লম্বাটে', 'Losartan', 50, 'mg'),
  b('SAG-EXP-LOSA-2', 'Losart 50mg', 'লোসার্ট ৫০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 7.0, 10, 'সাদা', 'গোল', 'Losartan', 50, 'mg'),
  b('SAG-EXP-LOSA-3', 'Losatan 50mg', 'লোসাট্যান ৫০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 6.2, 10, 'সাদা', 'লম্বাটে', 'Losartan', 50, 'mg'),
  b('SAG-EXP-LOSA-4', 'Lozar 50mg', 'লোজার ৫০ মি.গ্রা.', 'Opsonin', 'tablet', 'IR', 5.8, 10, 'সাদা', 'গোল', 'Losartan', 50, 'mg'),

  // 8. Telmisartan 40mg tablet IR (2 existing -> +3 = 5 total / 4 alternatives)
  b('SAG-EXP-TELM-1', 'Telsar 40mg', 'টেলসার ৪০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 9.0, 10, 'সাদা', 'লম্বাটে', 'Telmisartan', 40, 'mg'),
  b('SAG-EXP-TELM-2', 'Telmipres 40mg', 'টেলমিপ্রেস ৪০ মি.গ্রা.', 'Renata', 'tablet', 'IR', 8.5, 10, 'সাদা', 'লম্বাটে', 'Telmisartan', 40, 'mg'),
  b('SAG-EXP-TELM-3', 'Sartel 40mg', 'সার্টেল ৪০ মি.গ্রা.', 'Eskayef', 'tablet', 'IR', 7.5, 10, 'সাদা', 'লম্বাটে', 'Telmisartan', 40, 'mg'),

  // 9. Metoprolol 50mg tablet IR (2 existing -> +3 = 5 total / 4 alternatives)
  b('SAG-EXP-METO-1', 'Cardopro 50mg', 'কার্ডোপ্রো ৫০ মি.গ্রা.', 'Square', 'tablet', 'IR', 5.5, 10, 'সাদা', 'গোল', 'Metoprolol', 50, 'mg'),
  b('SAG-EXP-METO-2', 'Metopress 50mg', 'মেটোপ্রেস ৫০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 5.0, 10, 'সাদা', 'গোল', 'Metoprolol', 50, 'mg'),
  b('SAG-EXP-METO-3', 'Metoloc 50mg', 'মেটোলক ৫০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 4.2, 10, 'সাদা', 'গোল', 'Metoprolol', 50, 'mg'),

  // 10. Bisoprolol 5mg tablet IR (2 existing -> +3 = 5 total / 4 alternatives)
  b('SAG-EXP-BISO-1', 'Bisocor 5mg', 'বিসোকর ৫ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 8.2, 10, 'হলুদ', 'গোল', 'Bisoprolol', 5, 'mg'),
  b('SAG-EXP-BISO-2', 'Bisoloc 5mg', 'বিসোলক ৫ মি.গ্রা.', 'Renata', 'tablet', 'IR', 7.8, 10, 'হালকা হলুদ', 'গোল', 'Bisoprolol', 5, 'mg'),
  b('SAG-EXP-BISO-3', 'Cardobiso 5mg', 'কার্ডোবিসো ৫ মি.গ্রা.', 'ACME', 'tablet', 'IR', 6.5, 10, 'হলুদ', 'গোল', 'Bisoprolol', 5, 'mg'),

  // 11. Aspirin 75mg tablet DR (2 existing -> +3 = 5 total / 4 alternatives)
  b('SAG-EXP-ASPI-1', 'Aspin 75mg', 'অ্যাসপিন ৭৫ মি.গ্রা.', 'Beximco', 'tablet', 'DR', 1.4, 10, 'সাদা', 'গোল', 'Aspirin', 75, 'mg'),
  b('SAG-EXP-ASPI-2', 'Solprin 75mg', 'সলপ্রিন ৭৫ মি.গ্রা.', 'Incepta', 'tablet', 'DR', 1.1, 10, 'সাদা', 'গোল', 'Aspirin', 75, 'mg'),
  b('SAG-EXP-ASPI-3', 'Cardi-Asp 75mg', 'কার্ডি-অ্যাস্প ৭৫ মি.গ্রা.', 'Opsonin', 'tablet', 'DR', 1.0, 10, 'সাদা', 'গোল', 'Aspirin', 75, 'mg'),

  // 12. Clopidogrel 75mg tablet IR (2 existing -> +3 = 5 total / 4 alternatives)
  b('SAG-EXP-CLOP-1', 'Clocard 75mg', 'ক্লোকার্ড ৭৫ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 11.0, 10, 'গোলাপি', 'গোল', 'Clopidogrel', 75, 'mg'),
  b('SAG-EXP-CLOP-2', 'Reclot 75mg', 'রিক্লট ৭৫ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 10.5, 10, 'গোলাপি', 'গোল', 'Clopidogrel', 75, 'mg'),
  b('SAG-EXP-CLOP-3', 'Plagrel 75mg', 'প্লাগ্রেল ৭৫ মি.গ্রা.', 'Renata', 'tablet', 'IR', 9.0, 10, 'হালকা গোলাপি', 'গোল', 'Clopidogrel', 75, 'mg'),

  // 13. Atorvastatin 10mg tablet IR (2 existing -> +3 = 5 total / 4 alternatives)
  b('SAG-EXP-ATOR-1', 'Atorlip 10mg', 'অ্যাটরলিপ ১০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 9.5, 10, 'সাদা', 'লম্বাটে', 'Atorvastatin', 10, 'mg'),
  b('SAG-EXP-ATOR-2', 'Lipidown 10mg', 'লিপিডাউন ১০ মি.গ্রা.', 'Renata', 'tablet', 'IR', 8.8, 10, 'সাদা', 'লম্বাটে', 'Atorvastatin', 10, 'mg'),
  b('SAG-EXP-ATOR-3', 'Torsin 10mg', 'টরসিন ১০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 7.5, 10, 'সাদা', 'লম্বাটে', 'Atorvastatin', 10, 'mg'),

  // 14. Rosuvastatin 10mg tablet IR (2 existing -> +3 = 5 total / 4 alternatives)
  b('SAG-EXP-ROSU-1', 'Rosutin 10mg', 'রোসুটিন ১০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 13.0, 10, 'গোলাপি', 'গোল', 'Rosuvastatin', 10, 'mg'),
  b('SAG-EXP-ROSU-2', 'Rozucor 10mg', 'রোজুকর ১০ মি.গ্রা.', 'Renata', 'tablet', 'IR', 12.0, 10, 'হালকা গোলাপি', 'গোল', 'Rosuvastatin', 10, 'mg'),
  b('SAG-EXP-ROSU-3', 'Rosulip 10mg', 'রোসুলিপ ১০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 10.2, 10, 'গোলাপি', 'গোল', 'Rosuvastatin', 10, 'mg'),

  // 15. Metformin 500mg tablet IR (2 existing -> +4 = 6 total / 5 alternatives)
  b('SAG-EXP-METF-1', 'Informet 500mg', 'ইনফরমেট ৫০০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 3.8, 10, 'সাদা', 'লম্বাটে', 'Metformin', 500, 'mg'),
  b('SAG-EXP-METF-2', 'Glucofast 500mg', 'গ্লুকোফাস্ট ৫০০ মি.গ্রা.', 'Renata', 'tablet', 'IR', 3.5, 10, 'সাদা', 'গোল', 'Metformin', 500, 'mg'),
  b('SAG-EXP-METF-3', 'Glymet 500mg', 'গ্লাইমেট ৫০০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 3.0, 10, 'সাদা', 'লম্বাটে', 'Metformin', 500, 'mg'),
  b('SAG-EXP-METF-4', 'Diabet 500mg', 'ডায়াবেট ৫০০ মি.গ্রা.', 'Popular', 'tablet', 'IR', 2.8, 10, 'সাদা', 'গোল', 'Metformin', 500, 'mg'),

  // ---- B. Extra brands for Sagor's 15 existing generics ----

  // 16. Gliclazide 80mg (3 -> +2 = 5)
  b('SAG-EXP-GLIC-1', 'Glumax 80mg', 'গ্লুম্যাক্স ৮০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 6.8, 30, 'সাদা', 'গোল', 'Gliclazide', 80, 'mg'),
  b('SAG-EXP-GLIC-2', 'Glicla 80mg', 'গ্লিক্লা ৮০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 5.2, 30, 'সাদা', 'গোল', 'Gliclazide', 80, 'mg'),

  // 17. Glimepiride 2mg (3 -> +2 = 5)
  b('SAG-EXP-GLIM-1', 'Glimet 2mg', 'গ্লিমেট ২ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 7.2, 30, 'গোলাপি', 'লম্বাটে', 'Glimepiride', 2, 'mg'),
  b('SAG-EXP-GLIM-2', 'Diapride 2mg', 'ডায়াপ্রাইড ২ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 5.5, 30, 'হালকা গোলাপি', 'গোল', 'Glimepiride', 2, 'mg'),

  // 18. Vildagliptin 50mg (3 -> +2 = 5)
  b('SAG-EXP-VILD-1', 'Vilda 50mg', 'ভিলডা ৫০ মি.গ্রা.', 'Square', 'tablet', 'IR', 22.0, 30, 'সাদা', 'গোল', 'Vildagliptin', 50, 'mg'),
  b('SAG-EXP-VILD-2', 'Viglip 50mg', 'ভিগ্লিপ ৫০ মি.গ্রা.', 'Renata', 'tablet', 'IR', 15.0, 30, 'হালকা হলুদ', 'গোল', 'Vildagliptin', 50, 'mg'),

  // 19. Levothyroxine 50mcg (NTI, 3 -> +2 = 5)
  b('SAG-EXP-LEVO-1', 'Thyronorm 50mcg', 'থাইরোনর্ম ৫০ মাইক্রোগ্রাম', 'Square', 'tablet', 'IR', 3.0, 90, 'সাদা', 'গোল', 'Levothyroxine', 50, 'mcg'),
  b('SAG-EXP-LEVO-2', 'Levo-T 50mcg', 'লিভো-টি ৫০ মাইক্রোগ্রাম', 'Incepta', 'tablet', 'IR', 2.2, 90, 'সাদা', 'গোল', 'Levothyroxine', 50, 'mcg'),

  // 20. Paracetamol 500mg (3 -> +3 = 6 total / 5 alternatives)
  b('SAG-EXP-PARA-1', 'Fast 500mg', 'ফাস্ট ৫০০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 1.1, 10, 'সাদা', 'লম্বাটে', 'Paracetamol', 500, 'mg'),
  b('SAG-EXP-PARA-2', 'Reset 500mg', 'রিসেট ৫০০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 1.0, 10, 'সাদা', 'গোল', 'Paracetamol', 500, 'mg'),
  b('SAG-EXP-PARA-3', 'Pyrenol 500mg', 'পাইরেনল ৫০০ মি.গ্রা.', 'Renata', 'tablet', 'IR', 0.9, 10, 'সাদা', 'গোল', 'Paracetamol', 500, 'mg'),

  // 21. Ibuprofen 400mg (3 -> +2 = 5)
  b('SAG-EXP-IBUP-1', 'Ibufen 400mg', 'আইবুফেন ৪০০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 2.2, 10, 'গোলাপি', 'গোল', 'Ibuprofen', 400, 'mg'),
  b('SAG-EXP-IBUP-2', 'Advil-G 400mg', 'অ্যাডভিল-জি ৪০০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 1.9, 10, 'সাদা', 'গোল', 'Ibuprofen', 400, 'mg'),

  // 22. Naproxen 500mg (3 -> +2 = 5)
  b('SAG-EXP-NAPR-1', 'Napro-A 500mg', 'ন্যাপ্রো-এ ৫০০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 9.2, 10, 'হলুদ', 'লম্বাটে', 'Naproxen', 500, 'mg'),
  b('SAG-EXP-NAPR-2', 'Synap 500mg', 'সিন্যাপ ৫০০ মি.গ্রা.', 'Square', 'tablet', 'IR', 9.0, 10, 'হালকা হলুদ', 'লম্বাটে', 'Naproxen', 500, 'mg'),

  // 23. Ketorolac 10mg (3 -> +2 = 5)
  b('SAG-EXP-KETO-1', 'Ketorac 10mg', 'কিটোর‍্যাক ১০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 10.5, 10, 'সাদা', 'গোল', 'Ketorolac', 10, 'mg'),
  b('SAG-EXP-KETO-2', 'Torax 10mg', 'টোর‍্যাক্স ১০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 9.0, 10, 'সাদা', 'গোল', 'Ketorolac', 10, 'mg'),

  // 24. Montelukast 10mg (3 -> +3 = 6 total / 5 alternatives)
  b('SAG-EXP-MONT-1', 'Montene 10mg', 'মন্টিন ১০ মি.গ্রা.', 'Square', 'tablet', 'IR', 15.0, 15, 'গোলাপি', 'গোল', 'Montelukast', 10, 'mg'),
  b('SAG-EXP-MONT-2', 'Aromont 10mg', 'অ্যারোমন্ট ১০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 12.5, 15, 'হালকা গোলাপি', 'গোল', 'Montelukast', 10, 'mg'),
  b('SAG-EXP-MONT-3', 'Reversair 10mg', 'রিভার্সএয়ার ১০ মি.গ্রা.', 'Renata', 'tablet', 'IR', 11.0, 15, 'হালকা হলুদ', 'গোল', 'Montelukast', 10, 'mg'),

  // 25. Fexofenadine 120mg (3 -> +3 = 6 total / 5 alternatives)
  b('SAG-EXP-FEXO-1', 'Fexofast 120mg', 'ফেক্সোফাস্ট ১২০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 8.0, 10, 'গোলাপি', 'লম্বাটে', 'Fexofenadine', 120, 'mg'),
  b('SAG-EXP-FEXO-2', 'Axofen 120mg', 'অ্যাক্সোফেন ১২০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 7.0, 10, 'হালকা কমলা', 'লম্বাটে', 'Fexofenadine', 120, 'mg'),
  b('SAG-EXP-FEXO-3', 'Fexotab 120mg', 'ফেক্সোট্যাব ১২০ মি.গ্রা.', 'ACI', 'tablet', 'IR', 6.2, 10, 'গোলাপি', 'লম্বাটে', 'Fexofenadine', 120, 'mg'),

  // 26. Ciprofloxacin 500mg (3 -> +2 = 5)
  b('SAG-EXP-CIPR-1', 'Ciproflox 500mg', 'সিপ্রোফ্লক্স ৫০০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 13.0, 10, 'সাদা', 'লম্বাটে', 'Ciprofloxacin', 500, 'mg'),
  b('SAG-EXP-CIPR-2', 'Flontin 500mg', 'ফ্লন্টিন ৫০০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 11.5, 10, 'সাদা', 'লম্বাটে', 'Ciprofloxacin', 500, 'mg'),

  // 27. Azithromycin 500mg (3 -> +2 = 5)
  b('SAG-EXP-AZIT-1', 'Azimac 500mg', 'অ্যাজিম্যাক ৫০০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 32.0, 6, 'সাদা', 'লম্বাটে', 'Azithromycin', 500, 'mg'),
  b('SAG-EXP-AZIT-2', 'Odaz 500mg', 'ওডাজ ৫০০ মি.গ্রা.', 'ACI', 'tablet', 'IR', 28.0, 6, 'হালকা নীল', 'লম্বাটে', 'Azithromycin', 500, 'mg'),

  // 28. Cefixime 200mg capsule IR (3 -> +3 = 6 total / 5 alternatives)
  b('SAG-EXP-CEFI-1', 'Cefix 200mg', 'সেফিক্স ২০০ মি.গ্রা.', 'Incepta', 'capsule', 'IR', 35.0, 8, 'সাদা-নীল', 'ক্যাপসুল', 'Cefixime', 200, 'mg'),
  b('SAG-EXP-CEFI-2', 'Trixim 200mg', 'ট্রিক্সিম ২০০ মি.গ্রা.', 'Beximco', 'capsule', 'IR', 31.0, 8, 'সাদা-হলুদ', 'ক্যাপসুল', 'Cefixime', 200, 'mg'),
  b('SAG-EXP-CEFI-3', 'Cefim 200mg', 'সেফিম ২০০ মি.গ্রা.', 'Renata', 'capsule', 'IR', 28.0, 8, 'নীল-সাদা', 'ক্যাপসুল', 'Cefixime', 200, 'mg'),

  // 29. Calcium Carbonate 500mg (3 -> +2 = 5)
  b('SAG-EXP-CALC-1', 'Calcin 500mg', 'ক্যালসিন ৫০০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 6.5, 30, 'সাদা', 'লম্বাটে', 'Calcium Carbonate', 500, 'mg'),
  b('SAG-EXP-CALC-2', 'Cal-D 500mg', 'ক্যাল-ডি ৫০০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 5.5, 30, 'সাদা', 'লম্বাটে', 'Calcium Carbonate', 500, 'mg'),

  // 30. Furosemide 40mg (3 -> +2 = 5)
  b('SAG-EXP-FURO-1', 'Furosec 40mg', 'ফিউরোসেক ৪০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 2.0, 20, 'সাদা', 'গোল', 'Furosemide', 40, 'mg'),
  b('SAG-EXP-FURO-2', 'Urex 40mg', 'ইউরেক্স ৪০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 1.6, 20, 'সাদা', 'গোল', 'Furosemide', 40, 'mg'),

  // ---- C. Brands for 25 NEW everyday popular Bangladesh generics ----

  // 31. Dexlansoprazole 30mg cap (5 brands)
  b('SAG-EXP-DEXL-1', 'Dexilant 30mg', 'ডেক্সিল্যান্ট ৩০ মি.গ্রা.', 'Radiant', 'capsule', 'DR', 14.0, 10, 'নীল-সাদা', 'ক্যাপসুল', 'Dexlansoprazole', 30, 'mg'),
  b('SAG-EXP-DEXL-2', 'Dexlan 30mg', 'ডেক্সল্যান ৩০ মি.গ্রা.', 'Square', 'capsule', 'DR', 11.0, 10, 'নীল', 'ক্যাপসুল', 'Dexlansoprazole', 30, 'mg'),
  b('SAG-EXP-DEXL-3', 'Dexpro 30mg', 'ডেক্সপ্রো ৩০ মি.গ্রা.', 'Incepta', 'capsule', 'DR', 10.0, 10, 'সবুজ-সাদা', 'ক্যাপসুল', 'Dexlansoprazole', 30, 'mg'),
  b('SAG-EXP-DEXL-4', 'Dexbex 30mg', 'ডেক্সবেক্স ৩০ মি.গ্রা.', 'Beximco', 'capsule', 'DR', 9.5, 10, 'নীল-সাদা', 'ক্যাপসুল', 'Dexlansoprazole', 30, 'mg'),
  b('SAG-EXP-DEXL-5', 'Dexa-R 30mg', 'ডেক্সা-আর ৩০ মি.গ্রা.', 'Renata', 'capsule', 'DR', 8.5, 10, 'হালকা নীল', 'ক্যাপসুল', 'Dexlansoprazole', 30, 'mg'),

  // 32. Famotidine 20mg tab (5 brands)
  b('SAG-EXP-FAMO-1', 'Famotack 20mg', 'ফ্যামোট্যাক ২০ মি.গ্রা.', 'Square', 'tablet', 'IR', 2.5, 10, 'হালকা গোলাপি', 'গোল', 'Famotidine', 20, 'mg'),
  b('SAG-EXP-FAMO-2', 'Famo 20mg', 'ফ্যামো ২০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 2.2, 10, 'সাদা', 'গোল', 'Famotidine', 20, 'mg'),
  b('SAG-EXP-FAMO-3', 'Famodin 20mg', 'ফ্যামোডিন ২০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 2.0, 10, 'গোলাপি', 'গোল', 'Famotidine', 20, 'mg'),
  b('SAG-EXP-FAMO-4', 'Gastotac 20mg', 'গ্যাস্টোট্যাক ২০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 1.8, 10, 'সাদা', 'গোল', 'Famotidine', 20, 'mg'),
  b('SAG-EXP-FAMO-5', 'Pepcid-B 20mg', 'পেপসিড-বি ২০ মি.গ্রা.', 'Opsonin', 'tablet', 'IR', 1.5, 10, 'সাদা', 'গোল', 'Famotidine', 20, 'mg'),

  // 33. Ondansetron 8mg tab (5 brands)
  b('SAG-EXP-ONDA-1', 'Emistat 8mg', 'এমিস্ট্যাট ৮ মি.গ্রা.', 'Healthcare', 'tablet', 'IR', 10.0, 10, 'হলুদ', 'লম্বাটে', 'Ondansetron', 8, 'mg'),
  b('SAG-EXP-ONDA-2', 'Onaseron 8mg', 'ওনাসেরন ৮ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 8.5, 10, 'হালকা হলুদ', 'গোল', 'Ondansetron', 8, 'mg'),
  b('SAG-EXP-ONDA-3', 'Onda 8mg', 'অনডা ৮ মি.গ্রা.', 'Square', 'tablet', 'IR', 8.0, 10, 'সাদা', 'গোল', 'Ondansetron', 8, 'mg'),
  b('SAG-EXP-ONDA-4', 'Vomiset 8mg', 'ভমিসেট ৮ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 7.2, 10, 'সাদা', 'গোল', 'Ondansetron', 8, 'mg'),
  b('SAG-EXP-ONDA-5', 'Zofer 8mg', 'জোফার ৮ মি.গ্রা.', 'Renata', 'tablet', 'IR', 6.5, 10, 'হালকা হলুদ', 'গোল', 'Ondansetron', 8, 'mg'),

  // 34. Hyoscine Butylbromide 10mg tab (5 brands)
  b('SAG-EXP-HYOS-1', 'Butapan 10mg', 'বিউটাপ্যান ১০ মি.গ্রা.', 'Square', 'tablet', 'IR', 4.5, 10, 'সাদা', 'গোল', 'Hyoscine Butylbromide', 10, 'mg'),
  b('SAG-EXP-HYOS-2', 'Buscopan 10mg', 'বাস্কোপ্যান ১০ মি.গ্রা.', 'Radiant', 'tablet', 'IR', 5.0, 10, 'সাদা', 'গোল', 'Hyoscine Butylbromide', 10, 'mg'),
  b('SAG-EXP-HYOS-3', 'Spasmo 10mg', 'স্প্যাজমো ১০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 3.8, 10, 'সাদা', 'গোল', 'Hyoscine Butylbromide', 10, 'mg'),
  b('SAG-EXP-HYOS-4', 'Hysomide 10mg', 'হাইসোমাইড ১০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 3.5, 10, 'সাদা', 'গোল', 'Hyoscine Butylbromide', 10, 'mg'),
  b('SAG-EXP-HYOS-5', 'Spasmex 10mg', 'স্প্যাজমেক্স ১০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 3.2, 10, 'সাদা', 'গোল', 'Hyoscine Butylbromide', 10, 'mg'),

  // 35. Diclofenac Sodium 50mg tab (5 brands)
  b('SAG-EXP-DICL-1', 'Clofenac 50mg', 'ক্লোফেনাক ৫০ মি.গ্রা.', 'Square', 'tablet', 'IR', 3.0, 10, 'কমলা', 'গোল', 'Diclofenac Sodium', 50, 'mg'),
  b('SAG-EXP-DICL-2', 'Voltaren 50mg', 'ভোল্টারেন ৫০ মি.গ্রা.', 'Radiant', 'tablet', 'IR', 3.8, 10, 'বাদামি', 'গোল', 'Diclofenac Sodium', 50, 'mg'),
  b('SAG-EXP-DICL-3', 'Diclofen 50mg', 'ডাইক্লোফেন ৫০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 2.5, 10, 'কমলা', 'গোল', 'Diclofenac Sodium', 50, 'mg'),
  b('SAG-EXP-DICL-4', 'Flexin 50mg', 'ফ্লেক্সিন ৫০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 2.2, 10, 'হালকা কমলা', 'গোল', 'Diclofenac Sodium', 50, 'mg'),
  b('SAG-EXP-DICL-5', 'A-Fenac 50mg', 'এ-ফেনাক ৫০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 1.8, 10, 'হলুদ', 'গোল', 'Diclofenac Sodium', 50, 'mg'),

  // 36. Etoricoxib 90mg tab (5 brands)
  b('SAG-EXP-ETOR-1', 'Etorix 90mg', 'ইটোরিক্স ৯০ মি.গ্রা.', 'Eskayef', 'tablet', 'IR', 12.0, 10, 'সাদা', 'গোল', 'Etoricoxib', 90, 'mg'),
  b('SAG-EXP-ETOR-2', 'Tory 90mg', 'টরি ৯০ মি.গ্রা.', 'Square', 'tablet', 'IR', 13.0, 10, 'সবুজ', 'গোল', 'Etoricoxib', 90, 'mg'),
  b('SAG-EXP-ETOR-3', 'Arcoxia 90mg', 'আর্কোক্সিয়া ৯০ মি.গ্রা.', 'Healthcare', 'tablet', 'IR', 15.0, 10, 'সাদা', 'গোল', 'Etoricoxib', 90, 'mg'),
  b('SAG-EXP-ETOR-4', 'Etocox 90mg', 'ইটোকক্স ৯০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 10.5, 10, 'সাদা', 'গোল', 'Etoricoxib', 90, 'mg'),
  b('SAG-EXP-ETOR-5', 'Coxet 90mg', 'কক্সেট ৯০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 9.5, 10, 'হালকা সবুজ', 'গোল', 'Etoricoxib', 90, 'mg'),

  // 37. Aceclofenac 100mg tab (5 brands)
  b('SAG-EXP-ACEC-1', 'Flexi 100mg', 'ফ্লেক্সি ১০০ মি.গ্রা.', 'Square', 'tablet', 'IR', 5.0, 10, 'সাদা', 'গোল', 'Aceclofenac', 100, 'mg'),
  b('SAG-EXP-ACEC-2', 'Aceloc 100mg', 'এসিলক ১০০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 4.5, 10, 'সাদা', 'গোল', 'Aceclofenac', 100, 'mg'),
  b('SAG-EXP-ACEC-3', 'Clofen 100mg', 'ক্লোফেন ১০০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 4.2, 10, 'সাদা', 'গোল', 'Aceclofenac', 100, 'mg'),
  b('SAG-EXP-ACEC-4', 'Aceta 100mg', 'অ্যাসিটা ১০০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 3.8, 10, 'সাদা', 'গোল', 'Aceclofenac', 100, 'mg'),
  b('SAG-EXP-ACEC-5', 'Zerodol 100mg', 'জেরোডল ১০০ মি.গ্রা.', 'Renata', 'tablet', 'IR', 3.5, 10, 'সাদা', 'গোল', 'Aceclofenac', 100, 'mg'),

  // 38. Cetirizine 10mg tab (6 brands / 5 alternatives)
  b('SAG-EXP-CETI-1', 'Alatrol 10mg', 'অ্যালাট্রল ১০ মি.গ্রা.', 'Square', 'tablet', 'IR', 3.5, 10, 'সাদা', 'লম্বাটে', 'Cetirizine', 10, 'mg'),
  b('SAG-EXP-CETI-2', 'Cetzin 10mg', 'সেটজিন ১০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 3.0, 10, 'সাদা', 'গোল', 'Cetirizine', 10, 'mg'),
  b('SAG-EXP-CETI-3', 'Atrizin 10mg', 'অ্যাট্রিজিন ১০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 2.8, 10, 'সাদা', 'লম্বাটে', 'Cetirizine', 10, 'mg'),
  b('SAG-EXP-CETI-4', 'Zyrtec 10mg', 'জিরটেক ১০ মি.গ্রা.', 'Healthcare', 'tablet', 'IR', 4.0, 10, 'সাদা', 'লম্বাটে', 'Cetirizine', 10, 'mg'),
  b('SAG-EXP-CETI-5', 'Cezin 10mg', 'সেজিন ১০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 2.5, 10, 'সাদা', 'গোল', 'Cetirizine', 10, 'mg'),
  b('SAG-EXP-CETI-6', 'Cetirin 10mg', 'সেটিরিন ১০ মি.গ্রা.', 'Renata', 'tablet', 'IR', 2.2, 10, 'সাদা', 'গোল', 'Cetirizine', 10, 'mg'),

  // 39. Desloratadine 5mg tab (5 brands)
  b('SAG-EXP-DESL-1', 'Deslor 5mg', 'ডেসলোর ৫ মি.গ্রা.', 'Square', 'tablet', 'IR', 4.5, 10, 'নীল', 'গোল', 'Desloratadine', 5, 'mg'),
  b('SAG-EXP-DESL-2', 'Neotack 5mg', 'নিওট্যাক ৫ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 4.0, 10, 'হালকা নীল', 'গোল', 'Desloratadine', 5, 'mg'),
  b('SAG-EXP-DESL-3', 'Deso 5mg', 'ডেসো ৫ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 3.5, 10, 'নীল', 'গোল', 'Desloratadine', 5, 'mg'),
  b('SAG-EXP-DESL-4', 'Sedno 5mg', 'সেডনো ৫ মি.গ্রা.', 'Eskayef', 'tablet', 'IR', 3.2, 10, 'হালকা নীল', 'গোল', 'Desloratadine', 5, 'mg'),
  b('SAG-EXP-DESL-5', 'D-Lor 5mg', 'ডি-লোর ৫ মি.গ্রা.', 'ACME', 'tablet', 'IR', 3.0, 10, 'নীল', 'গোল', 'Desloratadine', 5, 'mg'),

  // 40. Salbutamol 4mg tab (5 brands)
  b('SAG-EXP-SALB-1', 'Sultolin 4mg', 'সালটোলিন ৪ মি.গ্রা.', 'Square', 'tablet', 'IR', 1.2, 10, 'সাদা', 'গোল', 'Salbutamol', 4, 'mg'),
  b('SAG-EXP-SALB-2', 'Salmolin 4mg', 'স্যালমোলিন ৪ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 1.0, 10, 'সাদা', 'গোল', 'Salbutamol', 4, 'mg'),
  b('SAG-EXP-SALB-3', 'Ventolin 4mg', 'ভেন্টোলিন ৪ মি.গ্রা.', 'Healthcare', 'tablet', 'IR', 1.5, 10, 'সাদা', 'গোল', 'Salbutamol', 4, 'mg'),
  b('SAG-EXP-SALB-4', 'Brody 4mg', 'ব্রডি ৪ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 0.9, 10, 'সাদা', 'গোল', 'Salbutamol', 4, 'mg'),
  b('SAG-EXP-SALB-5', 'Asmalin 4mg', 'অ্যাজমালিন ৪ মি.গ্রা.', 'ACME', 'tablet', 'IR', 0.8, 10, 'সাদা', 'গোল', 'Salbutamol', 4, 'mg'),

  // 41. Doxofylline 400mg tab (5 brands)
  b('SAG-EXP-DOXO-1', 'Doxiva 400mg', 'ডক্সিভা ৪০০ মি.গ্রা.', 'Square', 'tablet', 'IR', 10.0, 10, 'সাদা', 'লম্বাটে', 'Doxofylline', 400, 'mg'),
  b('SAG-EXP-DOXO-2', 'Doxoma 400mg', 'ডক্সোমা ৪০০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 9.0, 10, 'সাদা', 'লম্বাটে', 'Doxofylline', 400, 'mg'),
  b('SAG-EXP-DOXO-3', 'Doxofyl 400mg', 'ডক্সোফাইল ৪০০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 8.5, 10, 'সাদা', 'লম্বাটে', 'Doxofylline', 400, 'mg'),
  b('SAG-EXP-DOXO-4', 'Xanthium 400mg', 'জ্যান্থিয়াম ৪০০ মি.গ্রা.', 'Renata', 'tablet', 'IR', 8.0, 10, 'সাদা', 'গোল', 'Doxofylline', 400, 'mg'),
  b('SAG-EXP-DOXO-5', 'Doxovent 400mg', 'ডক্সোভেন্ট ৪০০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 7.5, 10, 'সাদা', 'লম্বাটে', 'Doxofylline', 400, 'mg'),

  // 42. Amoxicillin 500mg cap (5 brands)
  b('SAG-EXP-AMOX-1', 'Moxacil 500mg', 'মক্সাসিল ৫০০ মি.গ্রা.', 'Square', 'capsule', 'IR', 7.0, 10, 'লাল-হলুদ', 'ক্যাপসুল', 'Amoxicillin', 500, 'mg'),
  b('SAG-EXP-AMOX-2', 'Fimoxyl 500mg', 'ফিমোক্সিল ৫০০ মি.গ্রা.', 'Renata', 'capsule', 'IR', 6.5, 10, 'কমলা-সাদা', 'ক্যাপসুল', 'Amoxicillin', 500, 'mg'),
  b('SAG-EXP-AMOX-3', 'Tycil 500mg', 'টাইসিল ৫০০ মি.গ্রা.', 'Beximco', 'capsule', 'IR', 6.2, 10, 'লাল-সাদা', 'ক্যাপসুল', 'Amoxicillin', 500, 'mg'),
  b('SAG-EXP-AMOX-4', 'Moxin 500mg', 'মক্সিন ৫০০ মি.গ্রা.', 'Incepta', 'capsule', 'IR', 5.8, 10, 'নীল-হলুদ', 'ক্যাপসুল', 'Amoxicillin', 500, 'mg'),
  b('SAG-EXP-AMOX-5', 'Amoxil 500mg', 'অ্যামক্সিল ৫০০ মি.গ্রা.', 'ACI', 'capsule', 'IR', 5.5, 10, 'হলুদ-সাদা', 'ক্যাপসুল', 'Amoxicillin', 500, 'mg'),

  // 43. Cefuroxime 250mg tab (5 brands)
  b('SAG-EXP-CEFU-1', 'Kilbac 250mg', 'কিলব্যাক ২৫০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 25.0, 10, 'সাদা', 'লম্বাটে', 'Cefuroxime', 250, 'mg'),
  b('SAG-EXP-CEFU-2', 'Cefotil 250mg', 'সেফোটিল ২৫০ মি.গ্রা.', 'Square', 'tablet', 'IR', 26.0, 10, 'সাদা', 'লম্বাটে', 'Cefuroxime', 250, 'mg'),
  b('SAG-EXP-CEFU-3', 'Furocef 250mg', 'ফিউরোসেফ ২৫০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 23.0, 10, 'সাদা', 'লম্বাটে', 'Cefuroxime', 250, 'mg'),
  b('SAG-EXP-CEFU-4', 'Zinnat 250mg', 'জিনাট ২৫০ মি.গ্রা.', 'Healthcare', 'tablet', 'IR', 30.0, 10, 'সাদা', 'লম্বাটে', 'Cefuroxime', 250, 'mg'),
  b('SAG-EXP-CEFU-5', 'Cefuron 250mg', 'সেফুরন ২৫০ মি.গ্রা.', 'Renata', 'tablet', 'IR', 21.0, 10, 'সাদা', 'লম্বাটে', 'Cefuroxime', 250, 'mg'),

  // 44. Metronidazole 400mg tab (5 brands)
  b('SAG-EXP-METR-1', 'Filmet 400mg', 'ফিলমেট ৪০০ মি.গ্রা.', 'Square', 'tablet', 'IR', 2.0, 10, 'হলুদ', 'গোল', 'Metronidazole', 400, 'mg'),
  b('SAG-EXP-METR-2', 'Flagyl 400mg', 'ফ্ল্যাজিল ৪০০ মি.গ্রা.', 'Healthcare', 'tablet', 'IR', 2.5, 10, 'সাদা', 'গোল', 'Metronidazole', 400, 'mg'),
  b('SAG-EXP-METR-3', 'Amodis 400mg', 'অ্যামোডিস ৪০০ মি.গ্রা.', 'Square', 'tablet', 'IR', 1.9, 10, 'হলুদ', 'গোল', 'Metronidazole', 400, 'mg'),
  b('SAG-EXP-METR-4', 'Metryl 400mg', 'মেট্রিল ৪০০ মি.গ্রা.', 'Opsonin', 'tablet', 'IR', 1.6, 10, 'সাদা', 'গোল', 'Metronidazole', 400, 'mg'),
  b('SAG-EXP-METR-5', 'Dirozyl 400mg', 'ডিরোজিল ৪০০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 1.5, 10, 'সাদা', 'গোল', 'Metronidazole', 400, 'mg'),

  // 45. Levofloxacin 500mg tab (5 brands)
  b('SAG-EXP-LEVF-1', 'Levoxin 500mg', 'লিভোক্সিন ৫০০ মি.গ্রা.', 'Square', 'tablet', 'IR', 16.0, 10, 'হালকা গোলাপি', 'লম্বাটে', 'Levofloxacin', 500, 'mg'),
  b('SAG-EXP-LEVF-2', 'Trevox 500mg', 'ট্রেভক্স ৫০০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 15.0, 10, 'কমলা', 'লম্বাটে', 'Levofloxacin', 500, 'mg'),
  b('SAG-EXP-LEVF-3', 'Levo 500mg', 'লিভো ৫০০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 14.0, 10, 'হালকা গোলাপি', 'লম্বাটে', 'Levofloxacin', 500, 'mg'),
  b('SAG-EXP-LEVF-4', 'Evo 500mg', 'ইভো ৫০০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 13.0, 10, 'গোলাপি', 'লম্বাটে', 'Levofloxacin', 500, 'mg'),
  b('SAG-EXP-LEVF-5', 'Tavanic 500mg', 'ট্যাভানিক ৫০০ মি.গ্রা.', 'Healthcare', 'tablet', 'IR', 22.0, 10, 'হালকা কমলা', 'লম্বাটে', 'Levofloxacin', 500, 'mg'),

  // 46. Fluconazole 150mg cap (5 brands)
  b('SAG-EXP-FLUC-1', 'Flugal 150mg', 'ফ্লুগাল ১৫০ মি.গ্রা.', 'Square', 'capsule', 'IR', 25.0, 6, 'নীল-সাদা', 'ক্যাপসুল', 'Fluconazole', 150, 'mg'),
  b('SAG-EXP-FLUC-2', 'Omastin 150mg', 'ওমাস্টিন ১৫০ মি.গ্রা.', 'Beximco', 'capsule', 'IR', 22.0, 6, 'সবুজ-সাদা', 'ক্যাপসুল', 'Fluconazole', 150, 'mg'),
  b('SAG-EXP-FLUC-3', 'Lucan-R 150mg', 'লুক্যান-আর ১৫০ মি.গ্রা.', 'Renata', 'capsule', 'IR', 20.0, 6, 'হালকা নীল', 'ক্যাপসুল', 'Fluconazole', 150, 'mg'),
  b('SAG-EXP-FLUC-4', 'Flucon 150mg', 'ফ্লুকন ১৫০ মি.গ্রা.', 'Incepta', 'capsule', 'IR', 18.0, 6, 'সাদা-নীল', 'ক্যাপসুল', 'Fluconazole', 150, 'mg'),
  b('SAG-EXP-FLUC-5', 'Diflucan 150mg', 'ডিফ্লুকান ১৫০ মি.গ্রা.', 'Radiant', 'capsule', 'IR', 30.0, 6, 'নীল', 'ক্যাপসুল', 'Fluconazole', 150, 'mg'),

  // 47. Albendazole 400mg tab (5 brands)
  b('SAG-EXP-ALBE-1', 'Almex 400mg', 'অ্যালমেক্স ৪০০ মি.গ্রা.', 'Square', 'tablet', 'IR', 6.0, 10, 'সাদা', 'গোল', 'Albendazole', 400, 'mg'),
  b('SAG-EXP-ALBE-2', 'Alben 400mg', 'অ্যালবেন ৪০০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 5.0, 10, 'সাদা', 'গোল', 'Albendazole', 400, 'mg'),
  b('SAG-EXP-ALBE-3', 'Zentel 400mg', 'জেন্টেল ৪০০ মি.গ্রা.', 'Healthcare', 'tablet', 'IR', 8.0, 10, 'সাদা', 'গোল', 'Albendazole', 400, 'mg'),
  b('SAG-EXP-ALBE-4', 'Bexozole 400mg', 'বেক্সোজল ৪০০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 4.5, 10, 'সাদা', 'গোল', 'Albendazole', 400, 'mg'),
  b('SAG-EXP-ALBE-5', 'Abendol 400mg', 'অ্যাবেনডল ৪০০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 4.0, 10, 'সাদা', 'গোল', 'Albendazole', 400, 'mg'),

  // 48. Sitagliptin 50mg tab (5 brands)
  b('SAG-EXP-SITA-1', 'Januvia 50mg', 'জানুভিয়া ৫০ মি.গ্রা.', 'Radiant', 'tablet', 'IR', 38.0, 14, 'বাদামি', 'গোল', 'Sitagliptin', 50, 'mg'),
  b('SAG-EXP-SITA-2', 'Sitaglip 50mg', 'সিটাগ্লিপ ৫০ মি.গ্রা.', 'Square', 'tablet', 'IR', 22.0, 14, 'হালকা বাদামি', 'গোল', 'Sitagliptin', 50, 'mg'),
  b('SAG-EXP-SITA-3', 'Sigliptin 50mg', 'সিগ্লিপটিন ৫০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 20.0, 14, 'গোলাপি', 'গোল', 'Sitagliptin', 50, 'mg'),
  b('SAG-EXP-SITA-4', 'Sitapin 50mg', 'সিটাপিন ৫০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 18.0, 14, 'হালকা গোলাপি', 'গোল', 'Sitagliptin', 50, 'mg'),
  b('SAG-EXP-SITA-5', 'Sitalin 50mg', 'সিটালিন ৫০ মি.গ্রা.', 'Renata', 'tablet', 'IR', 16.0, 14, 'বাদামি', 'গোল', 'Sitagliptin', 50, 'mg'),

  // 49. Empagliflozin 10mg tab (5 brands)
  b('SAG-EXP-EMPA-1', 'Jardiance 10mg', 'জার্ডিয়ান্স ১০ মি.গ্রা.', 'Radiant', 'tablet', 'IR', 48.0, 10, 'হালকা হলুদ', 'গোল', 'Empagliflozin', 10, 'mg'),
  b('SAG-EXP-EMPA-2', 'Empaglif 10mg', 'এমপাগ্লিফ ১০ মি.গ্রা.', 'Square', 'tablet', 'IR', 25.0, 10, 'হলুদ', 'গোল', 'Empagliflozin', 10, 'mg'),
  b('SAG-EXP-EMPA-3', 'Empa 10mg', 'এমপা ১০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 22.0, 10, 'হালকা হলুদ', 'গোল', 'Empagliflozin', 10, 'mg'),
  b('SAG-EXP-EMPA-4', 'Emploz 10mg', 'এমপ্লজ ১০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 20.0, 10, 'সাদা', 'গোল', 'Empagliflozin', 10, 'mg'),
  b('SAG-EXP-EMPA-5', 'Empazin 10mg', 'এমপাজিন ১০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 18.0, 10, 'হালকা হলুদ', 'গোল', 'Empagliflozin', 10, 'mg'),

  // 50. Olmesartan 20mg tab (5 brands)
  b('SAG-EXP-OLME-1', 'Olmesan 20mg', 'ওলমেসান ২০ মি.গ্রা.', 'Square', 'tablet', 'IR', 10.0, 10, 'সাদা', 'গোল', 'Olmesartan', 20, 'mg'),
  b('SAG-EXP-OLME-2', 'Olmecar 20mg', 'ওলমেকার ২০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 9.0, 10, 'সাদা', 'গোল', 'Olmesartan', 20, 'mg'),
  b('SAG-EXP-OLME-3', 'Ransar 20mg', 'র‍্যানসার ২০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 8.5, 10, 'সাদা', 'গোল', 'Olmesartan', 20, 'mg'),
  b('SAG-EXP-OLME-4', 'Olme 20mg', 'ওলমে ২০ মি.গ্রা.', 'Renata', 'tablet', 'IR', 8.0, 10, 'সাদা', 'গোল', 'Olmesartan', 20, 'mg'),
  b('SAG-EXP-OLME-5', 'Benicar 20mg', 'বেনিকার ২০ মি.গ্রা.', 'Healthcare', 'tablet', 'IR', 13.0, 10, 'সাদা', 'গোল', 'Olmesartan', 20, 'mg'),

  // 51. Valsartan 80mg tab (5 brands)
  b('SAG-EXP-VALS-1', 'Valcard 80mg', 'ভ্যালকার্ড ৮০ মি.গ্রা.', 'Square', 'tablet', 'IR', 12.0, 10, 'কমলা', 'গোল', 'Valsartan', 80, 'mg'),
  b('SAG-EXP-VALS-2', 'Diovan 80mg', 'ডায়োভ্যান ৮০ মি.গ্রা.', 'Radiant', 'tablet', 'IR', 16.0, 10, 'হালকা কমলা', 'লম্বাটে', 'Valsartan', 80, 'mg'),
  b('SAG-EXP-VALS-3', 'Valsar 80mg', 'ভ্যালসার ৮০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 10.5, 10, 'হালকা কমলা', 'গোল', 'Valsartan', 80, 'mg'),
  b('SAG-EXP-VALS-4', 'Valtan 80mg', 'ভ্যালট্যান ৮০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 9.5, 10, 'কমলা', 'গোল', 'Valsartan', 80, 'mg'),
  b('SAG-EXP-VALS-5', 'Valtec 80mg', 'ভ্যালটেক ৮০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 8.8, 10, 'হালকা গোলাপি', 'গোল', 'Valsartan', 80, 'mg'),

  // 52. Propranolol 10mg tab (5 brands)
  b('SAG-EXP-PROP-1', 'Inderal 10mg', 'ইন্ডেরাল ১০ মি.গ্রা.', 'Healthcare', 'tablet', 'IR', 1.5, 20, 'গোলাপি', 'গোল', 'Propranolol', 10, 'mg'),
  b('SAG-EXP-PROP-2', 'Propranol 10mg', 'প্রোপ্রানল ১০ মি.গ্রা.', 'Square', 'tablet', 'IR', 1.2, 20, 'হালকা গোলাপি', 'গোল', 'Propranolol', 10, 'mg'),
  b('SAG-EXP-PROP-3', 'Betanol 10mg', 'বিটানল ১০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 1.0, 20, 'গোলাপি', 'গোল', 'Propranolol', 10, 'mg'),
  b('SAG-EXP-PROP-4', 'Procure 10mg', 'প্রোকিউর ১০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 0.9, 20, 'সাদা', 'গোল', 'Propranolol', 10, 'mg'),
  b('SAG-EXP-PROP-5', 'Prolol 10mg', 'প্রোলল ১০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 0.8, 20, 'হালকা গোলাপি', 'গোল', 'Propranolol', 10, 'mg'),

  // 53. Cholecalciferol (Vitamin D3) 20000 IU cap (5 brands)
  b('SAG-EXP-VITD-1', 'D-Rise 20000 IU', 'ডি-রাইজ ২০০০০ আইইউ', 'Beximco', 'capsule', 'IR', 25.0, 10, 'হলুদ', 'ক্যাপসুল', 'Cholecalciferol', 20000, 'IU'),
  b('SAG-EXP-VITD-2', 'Osteo-D 20000 IU', 'অস্টিও-ডি ২০০০০ আইইউ', 'Square', 'capsule', 'IR', 24.0, 10, 'হালকা হলুদ', 'ক্যাপসুল', 'Cholecalciferol', 20000, 'IU'),
  b('SAG-EXP-VITD-3', 'D-Cal 20000 IU', 'ডি-ক্যাল ২০০০০ আইইউ', 'Incepta', 'capsule', 'IR', 22.0, 10, 'স্বচ্ছ হলুদ', 'ক্যাপসুল', 'Cholecalciferol', 20000, 'IU'),
  b('SAG-EXP-VITD-4', 'Defol 20000 IU', 'ডিফল ২০০০০ আইইউ', 'Renata', 'capsule', 'IR', 20.0, 10, 'হলুদ', 'ক্যাপসুল', 'Cholecalciferol', 20000, 'IU'),
  b('SAG-EXP-VITD-5', 'V-D3 20000 IU', 'ভি-ডি৩ ২০০০০ আইইউ', 'ACME', 'capsule', 'IR', 18.0, 10, 'সোনালি', 'ক্যাপসুল', 'Cholecalciferol', 20000, 'IU'),

  // 54. Folic Acid 5mg tab (5 brands)
  b('SAG-EXP-FOLI-1', 'Folison 5mg', 'ফলিসন ৫ মি.গ্রা.', 'Square', 'tablet', 'IR', 0.8, 30, 'হলুদ', 'গোল', 'Folic Acid', 5, 'mg'),
  b('SAG-EXP-FOLI-2', 'Folvite 5mg', 'ফলভাইট ৫ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 0.7, 30, 'হলুদ', 'গোল', 'Folic Acid', 5, 'mg'),
  b('SAG-EXP-FOLI-3', 'Foli 5mg', 'ফলি ৫ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 0.6, 30, 'হালকা হলুদ', 'গোল', 'Folic Acid', 5, 'mg'),
  b('SAG-EXP-FOLI-4', 'Folicap 5mg', 'ফলিক্যাপ ৫ মি.গ্রা.', 'Renata', 'tablet', 'IR', 0.6, 30, 'হলুদ', 'গোল', 'Folic Acid', 5, 'mg'),
  b('SAG-EXP-FOLI-5', 'Folin 5mg', 'ফলিন ৫ মি.গ্রা.', 'ACME', 'tablet', 'IR', 0.5, 30, 'হলুদ', 'গোল', 'Folic Acid', 5, 'mg'),

  // 55. Zinc Sulfate 20mg tab (5 brands)
  b('SAG-EXP-ZINC-1', 'Xinc 20mg', 'জিংক ২০ মি.গ্রা.', 'Square', 'tablet', 'IR', 3.0, 10, 'সাদা', 'গোল', 'Zinc Sulfate', 20, 'mg'),
  b('SAG-EXP-ZINC-2', 'Ziska 20mg', 'জিসকা ২০ মি.গ্রা.', 'Beximco', 'tablet', 'IR', 2.8, 10, 'সাদা', 'গোল', 'Zinc Sulfate', 20, 'mg'),
  b('SAG-EXP-ZINC-3', 'Zincal 20mg', 'জিংক্যাল ২০ মি.গ্রা.', 'Incepta', 'tablet', 'IR', 2.5, 10, 'সাদা', 'গোল', 'Zinc Sulfate', 20, 'mg'),
  b('SAG-EXP-ZINC-4', 'Zinx 20mg', 'জিংক্স ২০ মি.গ্রা.', 'ACME', 'tablet', 'IR', 2.2, 10, 'সাদা', 'গোল', 'Zinc Sulfate', 20, 'mg'),
  b('SAG-EXP-ZINC-5', 'E-Zinc 20mg', 'ই-জিংক ২০ মি.গ্রা.', 'Opsonin', 'tablet', 'IR', 2.0, 10, 'সাদা', 'গোল', 'Zinc Sulfate', 20, 'mg'),
];

// Additional draft drug interaction rules for newly added everyday medicines (reviewStatus: 'draft').
export const EXPANDED_INTERACTION_RULES: SeedInteractionRule[] = [
  {
    genericAEn: 'Aspirin',
    genericBEn: 'Diclofenac Sodium',
    severity: 'RED',
    warningBn: 'একসাথে খেলে পাকস্থলীতে রক্তক্ষরণ ও আলসারের ঝুঁকি অনেক বেড়ে যায়।',
    warningEn: 'Combined use sharply increases risk of GI bleeding and ulceration.',
    recommendationBn: 'চিকিৎসকের পরামর্শ ছাড়া একসাথে খাবেন না।',
  },
  {
    genericAEn: 'Aceclofenac',
    genericBEn: 'Ibuprofen',
    severity: 'RED',
    warningBn: 'দুটি একই শ্রেণির ব্যথানাশক একসাথে নিলে কিডনি ও পাকস্থলীর ক্ষতি হতে পারে।',
    warningEn: 'Duplicate NSAID therapy increases GI bleeding and renal toxicity risk.',
    recommendationBn: 'একসাথে দুটি ব্যথানাশক খাবেন না; চিকিৎসকের পরামর্শ নিন।',
  },
  {
    genericAEn: 'Aspirin',
    genericBEn: 'Etoricoxib',
    severity: 'YELLOW',
    warningBn: 'একসাথে খেলে পাকস্থলীতে জ্বালাপোড়া ও রক্তক্ষরণের ঝুঁকি বাড়তে পারে।',
    warningEn: 'Combined use may increase risk of GI irritation and bleeding.',
    recommendationBn: 'চিকিৎসকের পরামর্শ নিয়ে ব্যবহার করুন।',
  },
  {
    genericAEn: 'Diclofenac Sodium',
    genericBEn: 'Losartan',
    severity: 'YELLOW',
    warningBn: 'রক্তচাপ কমানোর কাজ কমে যেতে পারে এবং কিডনির ওপর চাপ বাড়তে পারে।',
    warningEn: 'Diclofenac may reduce Losartan effectiveness and strain the kidneys.',
    recommendationBn: 'নিয়মিত রক্তচাপ মাপুন ও চিকিৎসকের সাথে পরামর্শ করুন।',
  },
  {
    genericAEn: 'Diclofenac Sodium',
    genericBEn: 'Furosemide',
    severity: 'YELLOW',
    warningBn: 'পানি কমানোর ওষুধের কাজ কমতে পারে ও কিডনির ঝুঁকি বাড়তে পারে।',
    warningEn: 'Diclofenac may blunt Furosemide diuretic effect and affect kidney function.',
    recommendationBn: 'দীর্ঘদিন একসাথে নেওয়ার আগে চিকিৎসকের পরামর্শ নিন।',
  },
  {
    genericAEn: 'Calcium Carbonate',
    genericBEn: 'Levofloxacin',
    severity: 'YELLOW',
    warningBn: 'ক্যালসিয়াম একসাথে খেলে Levofloxacin অ্যান্টিবায়োটিক ঠিকমতো কাজ নাও করতে পারে।',
    warningEn: 'Calcium impairs Levofloxacin absorption.',
    recommendationBn: 'চিকিৎসকের পরামর্শ অনুযায়ী ২–৪ ঘণ্টার ব্যবধানে খান।',
  },
  {
    genericAEn: 'Gliclazide',
    genericBEn: 'Propranolol',
    severity: 'YELLOW',
    warningBn: 'সুগার হঠাৎ কমে যাওয়ার লক্ষণ (বুক ধড়ফড়) আড়াল হতে পারে।',
    warningEn: 'Propranolol may mask symptoms of hypoglycemia.',
    recommendationBn: 'নিয়মিত সুগার পরীক্ষা করুন ও চিকিৎসকের পরামর্শ মানুন।',
  },
  {
    genericAEn: 'Glimepiride',
    genericBEn: 'Propranolol',
    severity: 'YELLOW',
    warningBn: 'রক্তে সুগার কমে যাওয়ার সতর্ক সংকেত বোঝা কঠিন হতে পারে।',
    warningEn: 'Propranolol can mask warning signs of low blood sugar.',
    recommendationBn: 'মাথা ঘোরা বা ঘাম হলে সাথে সাথে সুগার মাপুন।',
  },
];
