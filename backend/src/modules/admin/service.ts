import bcrypt from 'bcryptjs';
import {
  computeCompositionHash,
  createAlert,
  prisma,
  type DosageForm,
  type Prisma,
  type ReleaseType,
  type StrengthUnit,
} from '@carehub/db';
import { AppError } from '../../shared/errors.js';

function canonicalPair(a: string, b: string): [string, string] {
  return a.localeCompare(b) < 0 ? [a, b] : [b, a];
}

function writeAudit(
  tx: Prisma.TransactionClient,
  actorId: string,
  action: string,
  entityType: string,
  entityId: string,
  diffJson?: Record<string, unknown>,
) {
  return tx.auditLog.create({
    data: {
      actorId,
      action,
      entityType,
      entityId,
      diffJson: diffJson as Prisma.InputJsonValue | undefined,
    },
  });
}

function toPrismaIngredientHashInput(
  dosageForm: DosageForm,
  releaseType: ReleaseType,
  ingredients: Array<{ generic_id: string; strength_value: number; strength_unit: StrengthUnit }>,
) {
  return {
    dosageForm,
    releaseType,
    ingredients: ingredients.map((i) => ({
      genericId: i.generic_id,
      strengthValue: i.strength_value,
      strengthUnit: i.strength_unit,
    })),
  };
}

// ---------------- Generics ----------------
export async function listGenerics() {
  const rows = await prisma.generic.findMany({
    orderBy: { nameEn: 'asc' },
    include: { _count: { select: { ingredients: true } } },
  });
  return rows.map((g) => ({
    id: g.id,
    name_en: g.nameEn,
    name_bn: g.nameBn,
    category: g.category,
    is_nti: g.isNti,
    brand_ingredient_count: g._count.ingredients,
  }));
}

export async function createGeneric(
  actorId: string,
  input: { name_en: string; name_bn: string; category: string; is_nti: boolean },
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.generic.findUnique({ where: { nameEn: input.name_en } });
    if (existing) {
      throw new AppError(409, 'GENERIC_EXISTS', 'এই জেনেরিক আগে থেকেই আছে।', 'Generic already exists.');
    }
    const created = await tx.generic.create({
      data: {
        nameEn: input.name_en,
        nameBn: input.name_bn,
        category: input.category,
        isNti: input.is_nti,
      },
    });
    await writeAudit(tx, actorId, 'GENERIC_CREATED', 'Generic', created.id, {
      name_en: created.nameEn,
      is_nti: created.isNti,
    });
    return {
      id: created.id,
      name_en: created.nameEn,
      name_bn: created.nameBn,
      category: created.category,
      is_nti: created.isNti,
    };
  });
}

export async function updateGeneric(
  actorId: string,
  id: string,
  input: { name_en?: string; name_bn?: string; category?: string; is_nti?: boolean },
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.generic.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, 'GENERIC_NOT_FOUND', 'জেনেরিক পাওয়া যায়নি।', 'Generic not found.');
    }
    const updated = await tx.generic.update({
      where: { id },
      data: {
        ...(input.name_en !== undefined ? { nameEn: input.name_en } : {}),
        ...(input.name_bn !== undefined ? { nameBn: input.name_bn } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.is_nti !== undefined ? { isNti: input.is_nti } : {}),
      },
    });
    await writeAudit(tx, actorId, 'GENERIC_UPDATED', 'Generic', id, {
      name_en: updated.nameEn,
      is_nti: updated.isNti,
    });
    return {
      id: updated.id,
      name_en: updated.nameEn,
      name_bn: updated.nameBn,
      category: updated.category,
      is_nti: updated.isNti,
    };
  });
}

// ---------------- Brands ----------------
export async function listBrands() {
  const rows = await prisma.brand.findMany({
    orderBy: [{ nameEn: 'asc' }],
    include: {
      ingredients: {
        include: { generic: { select: { id: true, nameEn: true, nameBn: true, isNti: true } } },
        orderBy: { generic: { nameEn: 'asc' } },
      },
      _count: {
        select: {
          schedules: { where: { status: 'active' } },
        },
      },
    },
  });

  return rows.map((b) => ({
    id: b.id,
    medicine_code: b.medicineCode,
    name_en: b.nameEn,
    name_bn: b.nameBn,
    company: b.company,
    dosage_form: b.dosageForm,
    release_type: b.releaseType,
    unit_price: Number(b.unitPrice),
    price_unit: b.priceUnit,
    pack_size: b.packSize,
    pill_color: b.pillColor,
    pill_shape: b.pillShape,
    composition_hash: b.compositionHash,
    data_source: b.dataSource,
    last_verified_at: b.lastVerifiedAt ? b.lastVerifiedAt.toISOString() : null,
    is_active: b.isActive,
    active_schedule_count: b._count.schedules,
    ingredients: b.ingredients.map((i) => ({
      generic_id: i.genericId,
      name_en: i.generic.nameEn,
      name_bn: i.generic.nameBn,
      is_nti: i.generic.isNti,
      strength_value: Number(i.strengthValue),
      strength_unit: i.strengthUnit,
    })),
  }));
}

export async function previewCompositionHash(input: {
  dosage_form: DosageForm;
  release_type: ReleaseType;
  ingredients: Array<{ generic_id: string; strength_value: number; strength_unit: StrengthUnit }>;
}) {
  const compositionHash = computeCompositionHash(
    toPrismaIngredientHashInput(input.dosage_form, input.release_type, input.ingredients),
  );
  return { composition_hash: compositionHash };
}

export async function createBrand(
  actorId: string,
  input: {
    medicine_code: string;
    name_en: string;
    name_bn: string;
    company: string;
    dosage_form: DosageForm;
    release_type: ReleaseType;
    unit_price: number;
    price_unit: 'piece' | 'sachet' | 'bottle' | 'device';
    pack_size?: number | null;
    pill_color?: string | null;
    pill_shape?: string | null;
    data_source: string;
    last_verified_at?: string | null;
    is_active: boolean;
    ingredients: Array<{ generic_id: string; strength_value: number; strength_unit: StrengthUnit }>;
  },
) {
  const uniqueGenericIds = [...new Set(input.ingredients.map((i) => i.generic_id))];
  if (uniqueGenericIds.length !== input.ingredients.length) {
    throw new AppError(400, 'DUPLICATE_INGREDIENT', 'একই জেনেরিক দুইবার দেওয়া যাবে না।', 'Duplicate generic in ingredients.');
  }

  const hash = computeCompositionHash(
    toPrismaIngredientHashInput(input.dosage_form, input.release_type, input.ingredients),
  );

  return prisma.$transaction(async (tx) => {
    const existingCode = await tx.brand.findUnique({ where: { medicineCode: input.medicine_code } });
    if (existingCode) {
      throw new AppError(409, 'BRAND_CODE_EXISTS', 'এই medicine code আগে থেকেই আছে।', 'medicine_code already exists.');
    }

    const foundGenerics = await tx.generic.count({ where: { id: { in: uniqueGenericIds } } });
    if (foundGenerics !== uniqueGenericIds.length) {
      throw new AppError(400, 'INVALID_GENERIC', 'এক বা একাধিক জেনেরিক পাওয়া যায়নি।', 'One or more generics not found.');
    }

    const brand = await tx.brand.create({
      data: {
        medicineCode: input.medicine_code,
        nameEn: input.name_en,
        nameBn: input.name_bn,
        company: input.company,
        dosageForm: input.dosage_form,
        releaseType: input.release_type,
        unitPrice: input.unit_price,
        priceUnit: input.price_unit,
        packSize: input.pack_size ?? null,
        pillColor: input.pill_color ?? null,
        pillShape: input.pill_shape ?? null,
        compositionHash: hash,
        dataSource: input.data_source,
        lastVerifiedAt: input.last_verified_at ? new Date(input.last_verified_at) : null,
        isActive: input.is_active,
        ingredients: {
          create: input.ingredients.map((i) => ({
            genericId: i.generic_id,
            strengthValue: i.strength_value,
            strengthUnit: i.strength_unit,
          })),
        },
      },
    });

    await writeAudit(tx, actorId, 'BRAND_CREATED', 'Brand', brand.id, {
      medicine_code: brand.medicineCode,
      composition_hash: hash,
    });

    return {
      id: brand.id,
      medicine_code: brand.medicineCode,
      composition_hash: brand.compositionHash,
    };
  });
}

export async function updateBrand(
  actorId: string,
  id: string,
  input: {
    name_en?: string;
    name_bn?: string;
    company?: string;
    dosage_form?: DosageForm;
    release_type?: ReleaseType;
    unit_price?: number;
    price_unit?: 'piece' | 'sachet' | 'bottle' | 'device';
    pack_size?: number | null;
    pill_color?: string | null;
    pill_shape?: string | null;
    data_source?: string;
    last_verified_at?: string | null;
    is_active?: boolean;
    ingredients?: Array<{ generic_id: string; strength_value: number; strength_unit: StrengthUnit }>;
  },
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.brand.findUnique({
      where: { id },
      include: { ingredients: true },
    });
    if (!existing) {
      throw new AppError(404, 'BRAND_NOT_FOUND', 'ব্র্যান্ড পাওয়া যায়নি।', 'Brand not found.');
    }

    const activeSchedules = await tx.schedule.count({
      where: { brandId: id, status: 'active' },
    });

    const structuralChangeRequested =
      (input.dosage_form !== undefined && input.dosage_form !== existing.dosageForm) ||
      (input.release_type !== undefined && input.release_type !== existing.releaseType) ||
      input.ingredients !== undefined;

    if (activeSchedules > 0 && structuralChangeRequested) {
      throw new AppError(
        409,
        'BRAND_IN_USE',
        'এই ব্র্যান্ডটি সক্রিয় শিডিউলে ব্যবহৃত হচ্ছে। তাই ফর্ম, রিলিজ বা উপাদান পরিবর্তন করা যাবে না।',
        'Brand is currently in use by active schedules. Form, release type, and ingredients are locked.',
      );
    }

    const nextForm = input.dosage_form ?? existing.dosageForm;
    const nextRelease = input.release_type ?? existing.releaseType;
    const nextIngredients = input.ingredients
      ? input.ingredients
      : existing.ingredients.map((i) => ({
          generic_id: i.genericId,
          strength_value: Number(i.strengthValue),
          strength_unit: i.strengthUnit,
        }));

    if (input.ingredients) {
      const uniqueIds = [...new Set(input.ingredients.map((i) => i.generic_id))];
      if (uniqueIds.length !== input.ingredients.length) {
        throw new AppError(400, 'DUPLICATE_INGREDIENT', 'একই জেনেরিক দুইবার দেওয়া যাবে না।', 'Duplicate generic in ingredients.');
      }
      const foundGenerics = await tx.generic.count({ where: { id: { in: uniqueIds } } });
      if (foundGenerics !== uniqueIds.length) {
        throw new AppError(400, 'INVALID_GENERIC', 'এক বা একাধিক জেনেরিক পাওয়া যায়নি।', 'One or more generics not found.');
      }
    }

    const nextHash = structuralChangeRequested
      ? computeCompositionHash(toPrismaIngredientHashInput(nextForm, nextRelease, nextIngredients))
      : existing.compositionHash;

    if (input.ingredients) {
      await tx.brandIngredient.deleteMany({ where: { brandId: id } });
      await tx.brandIngredient.createMany({
        data: input.ingredients.map((i) => ({
          brandId: id,
          genericId: i.generic_id,
          strengthValue: i.strength_value,
          strengthUnit: i.strength_unit,
        })),
      });
    }

    const updated = await tx.brand.update({
      where: { id },
      data: {
        ...(input.name_en !== undefined ? { nameEn: input.name_en } : {}),
        ...(input.name_bn !== undefined ? { nameBn: input.name_bn } : {}),
        ...(input.company !== undefined ? { company: input.company } : {}),
        dosageForm: nextForm,
        releaseType: nextRelease,
        compositionHash: nextHash,
        ...(input.unit_price !== undefined ? { unitPrice: input.unit_price } : {}),
        ...(input.price_unit !== undefined ? { priceUnit: input.price_unit } : {}),
        ...(input.pack_size !== undefined ? { packSize: input.pack_size } : {}),
        ...(input.pill_color !== undefined ? { pillColor: input.pill_color } : {}),
        ...(input.pill_shape !== undefined ? { pillShape: input.pill_shape } : {}),
        ...(input.data_source !== undefined ? { dataSource: input.data_source } : {}),
        ...(input.last_verified_at !== undefined
          ? { lastVerifiedAt: input.last_verified_at ? new Date(input.last_verified_at) : null }
          : {}),
        ...(input.is_active !== undefined ? { isActive: input.is_active } : {}),
      },
    });

    await writeAudit(tx, actorId, 'BRAND_UPDATED', 'Brand', id, {
      medicine_code: updated.medicineCode,
      unit_price: Number(updated.unitPrice),
      is_active: updated.isActive,
      composition_hash: updated.compositionHash,
    });

    return {
      id: updated.id,
      medicine_code: updated.medicineCode,
      unit_price: Number(updated.unitPrice),
      is_active: updated.isActive,
      composition_hash: updated.compositionHash,
    };
  });
}

// ---------------- Interactions ----------------
export async function listInteractions() {
  const rows = await prisma.drugInteraction.findMany({
    orderBy: [{ severity: 'asc' }, { createdAt: 'desc' }],
    include: {
      genericA: { select: { id: true, nameEn: true, nameBn: true } },
      genericB: { select: { id: true, nameEn: true, nameBn: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    generic_a: { id: r.genericA.id, name_en: r.genericA.nameEn, name_bn: r.genericA.nameBn },
    generic_b: { id: r.genericB.id, name_en: r.genericB.nameEn, name_bn: r.genericB.nameBn },
    severity: r.severity,
    warning_bn: r.warningBn,
    warning_en: r.warningEn,
    recommendation_bn: r.recommendationBn,
    rule_version: r.ruleVersion,
    review_status: r.reviewStatus,
    data_source: r.dataSource,
    is_active: r.isActive,
  }));
}

export async function createInteraction(
  actorId: string,
  input: {
    generic_a_id: string;
    generic_b_id: string;
    severity: 'YELLOW' | 'RED';
    warning_bn: string;
    warning_en?: string | null;
    recommendation_bn: string;
    review_status: 'draft' | 'verified';
    data_source: string;
    is_active: boolean;
  },
) {
  const [genericAId, genericBId] = canonicalPair(input.generic_a_id, input.generic_b_id);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.drugInteraction.findUnique({
      where: { genericAId_genericBId: { genericAId, genericBId } },
    });
    if (existing) {
      throw new AppError(409, 'INTERACTION_EXISTS', 'এই দুটি জেনেরিকের রুল আগে থেকেই আছে।', 'Interaction rule already exists.');
    }

    const found = await tx.generic.count({ where: { id: { in: [genericAId, genericBId] } } });
    if (found !== 2) {
      throw new AppError(400, 'INVALID_GENERIC', 'জেনেরিক পাওয়া যায়নি।', 'Generic not found.');
    }

    const created = await tx.drugInteraction.create({
      data: {
        genericAId,
        genericBId,
        severity: input.severity,
        warningBn: input.warning_bn,
        warningEn: input.warning_en ?? null,
        recommendationBn: input.recommendation_bn,
        reviewStatus: input.review_status,
        dataSource: input.data_source,
        isActive: input.is_active,
      },
    });
    await writeAudit(tx, actorId, 'INTERACTION_CREATED', 'DrugInteraction', created.id, {
      severity: created.severity,
      review_status: created.reviewStatus,
    });
    return { id: created.id, rule_version: created.ruleVersion };
  });
}

export async function updateInteraction(
  actorId: string,
  id: string,
  input: {
    severity?: 'YELLOW' | 'RED';
    warning_bn?: string;
    warning_en?: string | null;
    recommendation_bn?: string;
    review_status?: 'draft' | 'verified';
    data_source?: string;
    is_active?: boolean;
  },
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.drugInteraction.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, 'INTERACTION_NOT_FOUND', 'ইন্টারঅ্যাকশন রুল পাওয়া যায়নি।', 'Interaction rule not found.');
    }
    const updated = await tx.drugInteraction.update({
      where: { id },
      data: {
        ...(input.severity !== undefined ? { severity: input.severity } : {}),
        ...(input.warning_bn !== undefined ? { warningBn: input.warning_bn } : {}),
        ...(input.warning_en !== undefined ? { warningEn: input.warning_en } : {}),
        ...(input.recommendation_bn !== undefined ? { recommendationBn: input.recommendation_bn } : {}),
        ...(input.review_status !== undefined ? { reviewStatus: input.review_status } : {}),
        ...(input.data_source !== undefined ? { dataSource: input.data_source } : {}),
        ...(input.is_active !== undefined ? { isActive: input.is_active } : {}),
        ruleVersion: { increment: 1 },
      },
    });
    await writeAudit(tx, actorId, 'INTERACTION_UPDATED', 'DrugInteraction', id, {
      severity: updated.severity,
      review_status: updated.reviewStatus,
      rule_version: updated.ruleVersion,
    });
    return {
      id: updated.id,
      severity: updated.severity,
      review_status: updated.reviewStatus,
      rule_version: updated.ruleVersion,
    };
  });
}

export async function deleteInteraction(actorId: string, id: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.drugInteraction.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, 'INTERACTION_NOT_FOUND', 'ইন্টারঅ্যাকশন রুল পাওয়া যায়নি।', 'Interaction rule not found.');
    }
    await tx.drugInteraction.delete({ where: { id } });
    await writeAudit(tx, actorId, 'INTERACTION_DELETED', 'DrugInteraction', id, {
      severity: existing.severity,
    });
    return { deleted: true };
  });
}

export async function simulateInteractions(genericIds: string[]) {
  const uniqueIds = [...new Set(genericIds)];
  const matches = await prisma.drugInteraction.findMany({
    where: {
      isActive: true,
      genericAId: { in: uniqueIds },
      genericBId: { in: uniqueIds },
    },
    include: {
      genericA: { select: { id: true, nameEn: true, nameBn: true } },
      genericB: { select: { id: true, nameEn: true, nameBn: true } },
    },
    orderBy: { severity: 'asc' },
  });

  return {
    matches: matches.map((r) => ({
      id: r.id,
      generic_a: r.genericA,
      generic_b: r.genericB,
      severity: r.severity,
      warning_bn: r.warningBn,
      warning_en: r.warningEn,
      recommendation_bn: r.recommendationBn,
      review_status: r.reviewStatus,
    })),
  };
}

// ---------------- Users (strictly privacy-safe whitelist) ----------------
export async function listAdminUsers() {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      phone: true,
      role: true,
      isActive: true,
      isTestData: true,
      mustChangePassword: true,
      failedLoginCount: true,
      lockedUntil: true,
      createdAt: true,
    },
  });

  return users.map((u) => ({
    id: u.id,
    name: u.name,
    phone: u.phone,
    role: u.role,
    is_active: u.isActive,
    is_test_data: u.isTestData,
    must_change_password: u.mustChangePassword,
    failed_login_count: u.failedLoginCount,
    locked_until: u.lockedUntil ? u.lockedUntil.toISOString() : null,
    created_at: u.createdAt.toISOString(),
  }));
}

export async function updateUserStatus(actorId: string, targetId: string, isActive: boolean) {
  if (actorId === targetId && !isActive) {
    throw new AppError(
      400,
      'SELF_DEACTIVATE_BLOCKED',
      'আপনি নিজেকে নিষ্ক্রিয় করতে পারবেন না।',
      'You cannot deactivate your own admin account.',
    );
  }

  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: targetId },
      select: { id: true, role: true, isActive: true },
    });
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ব্যবহারকারী পাওয়া যায়নি।', 'User not found.');
    }

    if (target.role === 'ADMIN' && target.isActive && !isActive) {
      const activeAdmins = await tx.user.count({
        where: { role: 'ADMIN', isActive: true },
      });
      if (activeAdmins <= 1) {
        throw new AppError(
          400,
          'LAST_ADMIN_BLOCKED',
          'সর্বশেষ সক্রিয় অ্যাডমিনকে নিষ্ক্রিয় করা যাবে না।',
          'Cannot deactivate the last active admin.',
        );
      }
    }

    const updated = await tx.user.update({
      where: { id: targetId },
      data: {
        isActive,
        ...(!isActive ? { tokenVersion: { increment: 1 } } : {}),
      },
      select: { id: true, isActive: true, tokenVersion: true },
    });

    await writeAudit(tx, actorId, 'USER_STATUS_UPDATED', 'User', targetId, {
      is_active: updated.isActive,
    });

    return { id: updated.id, is_active: updated.isActive };
  });
}

export async function unlockUser(actorId: string, targetId: string) {
  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: targetId },
      select: { id: true },
    });
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ব্যবহারকারী পাওয়া যায়নি।', 'User not found.');
    }

    await tx.user.update({
      where: { id: targetId },
      data: { failedLoginCount: 0, lockedUntil: null },
    });

    await writeAudit(tx, actorId, 'USER_UNLOCKED', 'User', targetId);
    return { id: targetId, unlocked: true };
  });
}

export async function resetUserPassword(actorId: string, targetId: string, temporaryPassword: string) {
  const passwordHash = await bcrypt.hash(temporaryPassword, 10);

  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: targetId },
      select: { id: true, role: true },
    });
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ব্যবহারকারী পাওয়া যায়নি।', 'User not found.');
    }

    await tx.user.update({
      where: { id: targetId },
      data: {
        passwordHash,
        mustChangePassword: true,
        tokenVersion: { increment: 1 },
        failedLoginCount: 0,
        lockedUntil: null,
      },
    });

    await writeAudit(tx, actorId, 'USER_PASSWORD_RESET', 'User', targetId, {
      must_change_password: true,
    });

    const nonce = Date.now();
    // Notify the user
    await createAlert(tx, {
      recipientId: targetId,
      patientId: targetId,
      type: 'SECURITY_NOTICE',
      severity: 'YELLOW',
      dedupeKey: `ADMIN_PW_RESET:${targetId}:${nonce}`,
      titleBn: 'পাসওয়ার্ড রিসেট করা হয়েছে',
      titleEn: 'Password was reset',
      messageBn: 'অ্যাডমিন আপনার অ্যাকাউন্টের পাসওয়ার্ড রিসেট করেছেন। লগইন করে সাথে সাথে নতুন পাসওয়ার্ড দিন।',
      messageEn: 'An admin reset your password. Please sign in and change it immediately.',
    });

    // Notify approved PRIMARY caregiver(s) if the user is a patient
    if (target.role === 'PATIENT') {
      const primaryLinks = await tx.caregiverLink.findMany({
        where: { patientId: targetId, status: 'approved', permission: 'PRIMARY' },
        select: { caregiverId: true },
      });
      for (const link of primaryLinks) {
        await createAlert(tx, {
          recipientId: link.caregiverId,
          patientId: targetId,
          type: 'SECURITY_NOTICE',
          severity: 'YELLOW',
          dedupeKey: `ADMIN_PW_RESET:${targetId}:${link.caregiverId}:${nonce}`,
          titleBn: 'সুরক্ষা বিজ্ঞপ্তি: পাসওয়ার্ড রিসেট',
          titleEn: 'Security Notice: Password Reset',
          messageBn: 'অ্যাডমিন আপনার সংযুক্ত রোগীর অ্যাকাউন্টের পাসওয়ার্ড রিসেট করেছেন।',
          messageEn: 'An admin reset the password of your linked patient account.',
        });
      }
    }

    return { id: targetId, must_change_password: true };
  });
}

// ---------------- Phase 5: Admin Ops (strictly privacy-safe) ----------------
export async function getAdminOverview() {
  const [
    totalUsers,
    activePatients,
    activeCaregivers,
    activeAdmins,
    totalGenerics,
    totalBrands,
    verifiedBrands,
    totalInteractions,
    draftInteractions,
    verifiedInteractions,
    jobsPending,
    jobsProcessing,
    jobsDone,
    jobsFailed,
    heartbeat,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: 'PATIENT', isActive: true } }),
    prisma.user.count({ where: { role: 'CAREGIVER', isActive: true } }),
    prisma.user.count({ where: { role: 'ADMIN', isActive: true } }),
    prisma.generic.count(),
    prisma.brand.count(),
    prisma.brand.count({ where: { lastVerifiedAt: { not: null } } }),
    prisma.drugInteraction.count(),
    prisma.drugInteraction.count({ where: { reviewStatus: 'draft' } }),
    prisma.drugInteraction.count({ where: { reviewStatus: 'verified' } }),
    prisma.interactionCheckJob.count({ where: { status: 'pending' } }),
    prisma.interactionCheckJob.count({ where: { status: 'processing' } }),
    prisma.interactionCheckJob.count({ where: { status: 'done' } }),
    prisma.interactionCheckJob.count({ where: { status: 'failed' } }),
    prisma.workerHeartbeat.findFirst({ orderBy: { lastHeartbeatAt: 'desc' } }),
  ]);

  const heartbeatAgeSeconds = heartbeat
    ? Math.max(0, Math.floor((Date.now() - heartbeat.lastHeartbeatAt.getTime()) / 1000))
    : null;

  return {
    users: {
      total: totalUsers,
      active_patients: activePatients,
      active_caregivers: activeCaregivers,
      active_admins: activeAdmins,
    },
    catalog: {
      generics: totalGenerics,
      brands: totalBrands,
      verified_brands: verifiedBrands,
      interactions: totalInteractions,
      draft_interactions: draftInteractions,
      verified_interactions: verifiedInteractions,
    },
    jobs: {
      pending: jobsPending,
      processing: jobsProcessing,
      done: jobsDone,
      failed: jobsFailed,
    },
    worker_heartbeat_age_seconds: heartbeatAgeSeconds,
  };
}

export async function getAdminDataQuality() {
  const [unverifiedBrands, draftInteractions, missingPillInfo, genericsWithoutBrands] =
    await Promise.all([
      prisma.brand.count({ where: { lastVerifiedAt: null, isActive: true } }),
      prisma.drugInteraction.count({ where: { reviewStatus: 'draft', isActive: true } }),
      prisma.brand.count({
        where: {
          isActive: true,
          OR: [{ pillColor: null }, { pillShape: null }],
        },
      }),
      prisma.generic.count({ where: { ingredients: { none: {} } } }),
    ]);

  return {
    unverified_brands_count: unverifiedBrands,
    draft_interactions_count: draftInteractions,
    brands_missing_pill_info_count: missingPillInfo,
    generics_without_brands_count: genericsWithoutBrands,
  };
}

export async function listAdminJobs(statusFilter?: 'pending' | 'processing' | 'done' | 'failed') {
  // Strictly field-whitelisted per AUDIT_FIXES.md: NO resultJson, NO patientId, NO health data.
  const rows = await prisma.interactionCheckJob.findMany({
    where: statusFilter ? { status: statusFilter } : undefined,
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      id: true,
      trigger: true,
      status: true,
      attempts: true,
      durationMs: true,
      lastError: true,
      processedAt: true,
      createdAt: true,
    },
  });

  return rows.map((j) => ({
    id: j.id,
    trigger: j.trigger,
    status: j.status,
    attempts: j.attempts,
    duration_ms: j.durationMs,
    last_error: j.lastError,
    processed_at: j.processedAt ? j.processedAt.toISOString() : null,
    created_at: j.createdAt.toISOString(),
  }));
}

export async function retryAdminJob(actorId: string, jobId: string) {
  return prisma.$transaction(async (tx) => {
    const job = await tx.interactionCheckJob.findUnique({
      where: { id: jobId },
      select: { id: true, status: true },
    });
    if (!job) {
      throw new AppError(404, 'JOB_NOT_FOUND', 'জবটি পাওয়া যায়নি।', 'Job not found.');
    }

    await tx.interactionCheckJob.update({
      where: { id: jobId },
      data: { status: 'pending', lastError: null },
    });

    await tx.$executeRaw`SELECT pg_notify('carehub_events', ${JSON.stringify({ event: 'interaction_job_created', jobId })})`;

    await writeAudit(tx, actorId, 'JOB_RETRIED', 'InteractionCheckJob', jobId, {
      previous_status: job.status,
    });

    return { id: jobId, status: 'pending' };
  });
}

export async function retryAllFailedJobs(actorId: string) {
  return prisma.$transaction(async (tx) => {
    const result = await tx.interactionCheckJob.updateMany({
      where: { status: 'failed' },
      data: { status: 'pending', lastError: null },
    });

    if (result.count > 0) {
      await tx.$executeRaw`SELECT pg_notify('carehub_events', ${JSON.stringify({ event: 'interaction_job_created', bulk: true })})`;
    }

    await writeAudit(tx, actorId, 'JOBS_BULK_RETRIED', 'InteractionCheckJob', 'bulk', {
      retried_count: result.count,
    });

    return { retried: result.count };
  });
}

export async function listAdminAuditLogs() {
  const rows = await prisma.auditLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      id: true,
      action: true,
      entityType: true,
      entityId: true,
      diffJson: true,
      createdAt: true,
      actor: { select: { id: true, name: true, role: true } },
    },
  });

  return rows.map((l) => ({
    id: l.id,
    action: l.action,
    entity_type: l.entityType,
    entity_id: l.entityId,
    diff_json: l.diffJson,
    actor: l.actor,
    created_at: l.createdAt.toISOString(),
  }));
}
