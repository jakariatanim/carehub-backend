import { prisma, computeCompositionHash, type DosageForm, type ReleaseType, type StrengthUnit } from '../../src/index.js';

interface GenericSeed {
  nameEn: string;
  nameBn: string;
  category: string;
  isNti?: boolean;
}

interface BrandSeed {
  medicineCode: string;
  nameEn: string;
  nameBn: string;
  company: string;
  dosageForm: DosageForm;
  releaseType: ReleaseType;
  unitPrice: string; // Demo price, lastVerifiedAt = null
  packSize: number;
  pillColor: string;
  pillShape: string;
  ingredients: Array<{ genericNameEn: string; strengthValue: string; strengthUnit: StrengthUnit }>;
}

const GENERICS: GenericSeed[] = [
  { nameEn: 'Esomeprazole', nameBn: 'ইসোমিপ্রাজল', category: 'Gastric' },
  { nameEn: 'Omeprazole', nameBn: 'ওমিপ্রাজল', category: 'Gastric' },
  { nameEn: 'Pantoprazole', nameBn: 'প্যান্টোপ্রাজল', category: 'Gastric' },
  { nameEn: 'Rabeprazole', nameBn: 'র‍্যাবিপ্রাজল', category: 'Gastric' },
  { nameEn: 'Domperidone', nameBn: 'ডমপেরিডন', category: 'Gastric' },
  { nameEn: 'Amlodipine', nameBn: 'অ্যামলোডিপিন', category: 'Blood Pressure' },
  { nameEn: 'Losartan', nameBn: 'লোসার্টান', category: 'Blood Pressure' },
  { nameEn: 'Telmisartan', nameBn: 'টেলমিসার্টান', category: 'Blood Pressure' },
  { nameEn: 'Metoprolol', nameBn: 'মেটোপ্রোলল', category: 'Cardiac' },
  { nameEn: 'Bisoprolol', nameBn: 'বিসোপ্রোলল', category: 'Cardiac' },
  { nameEn: 'Aspirin', nameBn: 'অ্যাসপিরিন', category: 'Cardiac' },
  { nameEn: 'Clopidogrel', nameBn: 'ক্লোপিডোগ্রেল', category: 'Cardiac' },
  { nameEn: 'Atorvastatin', nameBn: 'অ্যাটরভাস্ট্যাটিন', category: 'Cholesterol' },
  { nameEn: 'Rosuvastatin', nameBn: 'রোসুভাস্ট্যাটিন', category: 'Cholesterol' },
  { nameEn: 'Metformin', nameBn: 'মেটফরমিন', category: 'Diabetes' },
];

const BRANDS: BrandSeed[] = [
  // 1. Esomeprazole 20mg cap
  { medicineCode: 'CH-0001', nameEn: 'Sergel 20mg', nameBn: 'সার্জেল ২০ মি.গ্রা.', company: 'Healthcare', dosageForm: 'capsule', releaseType: 'DR', unitPrice: '7.00', packSize: 10, pillColor: 'orange', pillShape: 'capsule', ingredients: [{ genericNameEn: 'Esomeprazole', strengthValue: '20', strengthUnit: 'mg' }] },
  { medicineCode: 'CH-0002', nameEn: 'Maxpro 20mg', nameBn: 'ম্যাক্সপ্রো ২০ মি.গ্রা.', company: 'Renata', dosageForm: 'capsule', releaseType: 'DR', unitPrice: '6.50', packSize: 10, pillColor: 'purple', pillShape: 'capsule', ingredients: [{ genericNameEn: 'Esomeprazole', strengthValue: '20', strengthUnit: 'mg' }] },
  // 2. Omeprazole 20mg cap
  { medicineCode: 'CH-0003', nameEn: 'Seclo 20mg', nameBn: 'সেকলো ২০ মি.গ্রা.', company: 'Square', dosageForm: 'capsule', releaseType: 'DR', unitPrice: '6.00', packSize: 10, pillColor: 'pink', pillShape: 'capsule', ingredients: [{ genericNameEn: 'Omeprazole', strengthValue: '20', strengthUnit: 'mg' }] },
  { medicineCode: 'CH-0004', nameEn: 'Losectil 20mg', nameBn: 'লসেকটিল ২০ মি.গ্রা.', company: 'Eskayef', dosageForm: 'capsule', releaseType: 'DR', unitPrice: '5.50', packSize: 10, pillColor: 'red', pillShape: 'capsule', ingredients: [{ genericNameEn: 'Omeprazole', strengthValue: '20', strengthUnit: 'mg' }] },
  // 3. Pantoprazole 40mg tab
  { medicineCode: 'CH-0005', nameEn: 'Pantid 40mg', nameBn: 'প্যানটিড ৪০ মি.গ্রা.', company: 'Incepta', dosageForm: 'tablet', releaseType: 'DR', unitPrice: '6.00', packSize: 10, pillColor: 'yellow', pillShape: 'oval', ingredients: [{ genericNameEn: 'Pantoprazole', strengthValue: '40', strengthUnit: 'mg' }] },
  { medicineCode: 'CH-0006', nameEn: 'Pantonix 40mg', nameBn: 'প্যান্টোনিক্স ৪০ মি.গ্রা.', company: 'Beximco', dosageForm: 'tablet', releaseType: 'DR', unitPrice: '5.20', packSize: 10, pillColor: 'yellow', pillShape: 'round', ingredients: [{ genericNameEn: 'Pantoprazole', strengthValue: '40', strengthUnit: 'mg' }] },
  // 4. Rabeprazole 20mg tab
  { medicineCode: 'CH-0007', nameEn: 'Finix 20mg', nameBn: 'ফিনিক্স ২০ মি.গ্রা.', company: 'Opsonin', dosageForm: 'tablet', releaseType: 'DR', unitPrice: '7.00', packSize: 10, pillColor: 'yellow', pillShape: 'round', ingredients: [{ genericNameEn: 'Rabeprazole', strengthValue: '20', strengthUnit: 'mg' }] },
  { medicineCode: 'CH-0008', nameEn: 'Rabe 20mg', nameBn: 'র‍্যাবে ২০ মি.গ্রা.', company: 'ACME', dosageForm: 'tablet', releaseType: 'DR', unitPrice: '5.80', packSize: 10, pillColor: 'pink', pillShape: 'round', ingredients: [{ genericNameEn: 'Rabeprazole', strengthValue: '20', strengthUnit: 'mg' }] },
  // 5. Domperidone 10mg tab
  { medicineCode: 'CH-0009', nameEn: 'Motigut 10mg', nameBn: 'মোটিগাট ১০ মি.গ্রা.', company: 'Square', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '3.50', packSize: 10, pillColor: 'white', pillShape: 'round', ingredients: [{ genericNameEn: 'Domperidone', strengthValue: '10', strengthUnit: 'mg' }] },
  { medicineCode: 'CH-0010', nameEn: 'Omidon 10mg', nameBn: 'ওমিডন ১০ মি.গ্রা.', company: 'Incepta', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '3.00', packSize: 10, pillColor: 'white', pillShape: 'round', ingredients: [{ genericNameEn: 'Domperidone', strengthValue: '10', strengthUnit: 'mg' }] },
  // 6. Amlodipine 5mg tab
  { medicineCode: 'CH-0011', nameEn: 'Amdocal 5mg', nameBn: 'অ্যামডোক্যাল ৫ মি.গ্রা.', company: 'Beximco', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '5.00', packSize: 10, pillColor: 'white', pillShape: 'round', ingredients: [{ genericNameEn: 'Amlodipine', strengthValue: '5', strengthUnit: 'mg' }] },
  { medicineCode: 'CH-0012', nameEn: 'Camlo 5mg', nameBn: 'ক্যামলো ৫ মি.গ্রা.', company: 'Square', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '4.20', packSize: 10, pillColor: 'white', pillShape: 'oval', ingredients: [{ genericNameEn: 'Amlodipine', strengthValue: '5', strengthUnit: 'mg' }] },
  // 7. Losartan 50mg tab
  { medicineCode: 'CH-0013', nameEn: 'Osartil 50mg', nameBn: 'ওসার্টিল ৫০ মি.গ্রা.', company: 'Incepta', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '8.00', packSize: 10, pillColor: 'white', pillShape: 'oval', ingredients: [{ genericNameEn: 'Losartan', strengthValue: '50', strengthUnit: 'mg' }] },
  { medicineCode: 'CH-0014', nameEn: 'Angilock 50mg', nameBn: 'অ্যাঞ্জিলক ৫০ মি.গ্রা.', company: 'Square', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '6.50', packSize: 10, pillColor: 'white', pillShape: 'round', ingredients: [{ genericNameEn: 'Losartan', strengthValue: '50', strengthUnit: 'mg' }] },
  // 8. Telmisartan 40mg tab
  { medicineCode: 'CH-0015', nameEn: 'Telma 40mg', nameBn: 'টেলমা ৪০ মি.গ্রা.', company: 'Square', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '10.00', packSize: 10, pillColor: 'white', pillShape: 'oval', ingredients: [{ genericNameEn: 'Telmisartan', strengthValue: '40', strengthUnit: 'mg' }] },
  { medicineCode: 'CH-0016', nameEn: 'Teltan 40mg', nameBn: 'টেলট্যান ৪০ মি.গ্রা.', company: 'Incepta', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '8.00', packSize: 10, pillColor: 'white', pillShape: 'oval', ingredients: [{ genericNameEn: 'Telmisartan', strengthValue: '40', strengthUnit: 'mg' }] },
  // 9. Metoprolol 50mg tab
  { medicineCode: 'CH-0017', nameEn: 'Betaloc 50mg', nameBn: 'বিটালক ৫০ মি.গ্রা.', company: 'AstraZeneca', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '6.00', packSize: 10, pillColor: 'white', pillShape: 'round', ingredients: [{ genericNameEn: 'Metoprolol', strengthValue: '50', strengthUnit: 'mg' }] },
  { medicineCode: 'CH-0018', nameEn: 'Metocare 50mg', nameBn: 'মেটোকেয়ার ৫০ মি.গ্রা.', company: 'Renata', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '4.50', packSize: 10, pillColor: 'white', pillShape: 'round', ingredients: [{ genericNameEn: 'Metoprolol', strengthValue: '50', strengthUnit: 'mg' }] },
  // 10. Bisoprolol 5mg tab
  { medicineCode: 'CH-0019', nameEn: 'Bizoran 5mg', nameBn: 'বিজোরান ৫ মি.গ্রা.', company: 'Square', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '9.00', packSize: 10, pillColor: 'yellow', pillShape: 'heart', ingredients: [{ genericNameEn: 'Bisoprolol', strengthValue: '5', strengthUnit: 'mg' }] },
  { medicineCode: 'CH-0020', nameEn: 'Bisoten 5mg', nameBn: 'বিসোটেন ৫ মি.গ্রা.', company: 'Incepta', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '7.00', packSize: 10, pillColor: 'yellow', pillShape: 'round', ingredients: [{ genericNameEn: 'Bisoprolol', strengthValue: '5', strengthUnit: 'mg' }] },
  // 11. Aspirin 75mg tab
  { medicineCode: 'CH-0021', nameEn: 'Ecosprin 75mg', nameBn: 'ইকোস্প্রিন ৭৫ মি.গ্রা.', company: 'ACME', dosageForm: 'tablet', releaseType: 'DR', unitPrice: '1.50', packSize: 10, pillColor: 'white', pillShape: 'round', ingredients: [{ genericNameEn: 'Aspirin', strengthValue: '75', strengthUnit: 'mg' }] },
  { medicineCode: 'CH-0022', nameEn: 'Carva 75mg', nameBn: 'কারভা ৭৫ মি.গ্রা.', company: 'Square', dosageForm: 'tablet', releaseType: 'DR', unitPrice: '1.20', packSize: 10, pillColor: 'white', pillShape: 'round', ingredients: [{ genericNameEn: 'Aspirin', strengthValue: '75', strengthUnit: 'mg' }] },
  // 12. Clopidogrel 75mg tab
  { medicineCode: 'CH-0023', nameEn: 'Clopid 75mg', nameBn: 'ক্লোপিড ৭৫ মি.গ্রা.', company: 'Drug International', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '12.00', packSize: 10, pillColor: 'pink', pillShape: 'round', ingredients: [{ genericNameEn: 'Clopidogrel', strengthValue: '75', strengthUnit: 'mg' }] },
  { medicineCode: 'CH-0024', nameEn: 'Anclog 75mg', nameBn: 'অ্যানক্লগ ৭৫ মি.গ্রা.', company: 'Square', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '9.50', packSize: 10, pillColor: 'pink', pillShape: 'round', ingredients: [{ genericNameEn: 'Clopidogrel', strengthValue: '75', strengthUnit: 'mg' }] },
  // 13. Atorvastatin 10mg tab
  { medicineCode: 'CH-0025', nameEn: 'Lipicon 10mg', nameBn: 'লিপিকন ১০ মি.গ্রা.', company: 'Incepta', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '10.00', packSize: 10, pillColor: 'white', pillShape: 'oval', ingredients: [{ genericNameEn: 'Atorvastatin', strengthValue: '10', strengthUnit: 'mg' }] },
  { medicineCode: 'CH-0026', nameEn: 'Atova 10mg', nameBn: 'অ্যাটোভা ১০ মি.গ্রা.', company: 'Square', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '8.00', packSize: 10, pillColor: 'white', pillShape: 'oval', ingredients: [{ genericNameEn: 'Atorvastatin', strengthValue: '10', strengthUnit: 'mg' }] },
  // 14. Rosuvastatin 10mg tab
  { medicineCode: 'CH-0027', nameEn: 'Rosuva 10mg', nameBn: 'রোসুভা ১০ মি.গ্রা.', company: 'Square', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '14.00', packSize: 10, pillColor: 'pink', pillShape: 'round', ingredients: [{ genericNameEn: 'Rosuvastatin', strengthValue: '10', strengthUnit: 'mg' }] },
  { medicineCode: 'CH-0028', nameEn: 'Rovast 10mg', nameBn: 'রোভাস্ট ১০ মি.গ্রা.', company: 'Incepta', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '11.00', packSize: 10, pillColor: 'pink', pillShape: 'round', ingredients: [{ genericNameEn: 'Rosuvastatin', strengthValue: '10', strengthUnit: 'mg' }] },
  // 15. Metformin 500mg tab (IR & SR)
  { medicineCode: 'CH-0029', nameEn: 'Comet 500mg', nameBn: 'কমেট ৫০০ মি.গ্রা.', company: 'Square', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '4.00', packSize: 10, pillColor: 'white', pillShape: 'oval', ingredients: [{ genericNameEn: 'Metformin', strengthValue: '500', strengthUnit: 'mg' }] },
  { medicineCode: 'CH-0030', nameEn: 'Bigmet 500mg', nameBn: 'বিগমেট ৫০০ মি.গ্রা.', company: 'Beximco', dosageForm: 'tablet', releaseType: 'IR', unitPrice: '3.20', packSize: 10, pillColor: 'white', pillShape: 'round', ingredients: [{ genericNameEn: 'Metformin', strengthValue: '500', strengthUnit: 'mg' }] },
  { medicineCode: 'CH-0031', nameEn: 'Comet XR 500mg', nameBn: 'কমেট এক্সআর ৫০০ মি.গ্রা.', company: 'Square', dosageForm: 'tablet', releaseType: 'SR', unitPrice: '5.50', packSize: 10, pillColor: 'white', pillShape: 'capsule', ingredients: [{ genericNameEn: 'Metformin', strengthValue: '500', strengthUnit: 'mg' }] },
  // Combination demo brands
  {
    medicineCode: 'CH-0032',
    nameEn: 'Telma AM 5/40',
    nameBn: 'টেলমা এএম ৫/৪০',
    company: 'Square',
    dosageForm: 'tablet',
    releaseType: 'IR',
    unitPrice: '15.00',
    packSize: 10,
    pillColor: 'blue',
    pillShape: 'oval',
    ingredients: [
      { genericNameEn: 'Amlodipine', strengthValue: '5', strengthUnit: 'mg' },
      { genericNameEn: 'Telmisartan', strengthValue: '40', strengthUnit: 'mg' },
    ],
  },
  {
    medicineCode: 'CH-0033',
    nameEn: 'Clopias 75/75',
    nameBn: 'ক্লোপিয়াস ৭৫/৭৫',
    company: 'Incepta',
    dosageForm: 'tablet',
    releaseType: 'IR',
    unitPrice: '14.00',
    packSize: 10,
    pillColor: 'pink',
    pillShape: 'oval',
    ingredients: [
      { genericNameEn: 'Aspirin', strengthValue: '75', strengthUnit: 'mg' },
      { genericNameEn: 'Clopidogrel', strengthValue: '75', strengthUnit: 'mg' },
    ],
  },
];

export async function seedZakariaCatalog() {
  const genericMap = new Map<string, string>();

  for (const g of GENERICS) {
    const row = await prisma.generic.upsert({
      where: { nameEn: g.nameEn },
      create: {
        nameEn: g.nameEn,
        nameBn: g.nameBn,
        category: g.category,
        isNti: g.isNti ?? false,
      },
      update: {
        nameBn: g.nameBn,
        category: g.category,
      },
    });
    genericMap.set(g.nameEn, row.id);
  }

  for (const b of BRANDS) {
    const ingredientsWithId = b.ingredients.map((i) => {
      const genericId = genericMap.get(i.genericNameEn);
      if (!genericId) throw new Error(`Missing generic: ${i.genericNameEn}`);
      return { genericId, strengthValue: i.strengthValue, strengthUnit: i.strengthUnit };
    });

    const compositionHash = computeCompositionHash({
      dosageForm: b.dosageForm,
      releaseType: b.releaseType,
      ingredients: ingredientsWithId,
    });

    const brand = await prisma.brand.upsert({
      where: { medicineCode: b.medicineCode },
      create: {
        medicineCode: b.medicineCode,
        nameEn: b.nameEn,
        nameBn: b.nameBn,
        company: b.company,
        dosageForm: b.dosageForm,
        releaseType: b.releaseType,
        unitPrice: b.unitPrice,
        priceUnit: 'piece',
        packSize: b.packSize,
        pillColor: b.pillColor,
        pillShape: b.pillShape,
        compositionHash,
        dataSource: 'Demo (DGDA / MedEx ref)',
        lastVerifiedAt: null, // AUDIT_FIXES.md: never invent verified prices
        isActive: true,
      },
      update: {
        nameEn: b.nameEn,
        nameBn: b.nameBn,
        company: b.company,
        compositionHash,
        lastVerifiedAt: null,
      },
    });

    for (const ing of ingredientsWithId) {
      await prisma.brandIngredient.upsert({
        where: {
          brandId_genericId: {
            brandId: brand.id,
            genericId: ing.genericId,
          },
        },
        create: {
          brandId: brand.id,
          genericId: ing.genericId,
          strengthValue: ing.strengthValue,
          strengthUnit: ing.strengthUnit,
        },
        update: {
          strengthValue: ing.strengthValue,
          strengthUnit: ing.strengthUnit,
        },
      });
    }
  }

  return { generics: GENERICS.length, brands: BRANDS.length };
}

// Allow direct execution: npx tsx packages/db/seed/zakaria/index.ts
if (process.argv[1]?.includes('zakaria')) {
  seedZakariaCatalog()
    .then((res) => {
      console.log(`Zakaria seed complete: ${res.generics} generics, ${res.brands} brands (demo prices, unverified).`);
    })
    .catch((err) => {
      console.error('Zakaria seed failed:', err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
