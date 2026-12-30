import {z} from 'zod';

const nullableText = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((value) => {
    if (value === null || value === undefined) return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  });

const nullableLongText = nullableText.refine((val) => val === null || val.length <= 5000, {
  message: 'Texto excede o limite máximo de 5000 caracteres.',
});

const uniqueStringArray = z
  .array(z.string().trim().min(1))
  .max(40, 'Limite máximo de 40 itens.')
  .transform((items) => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of items) {
      if (seen.has(item)) continue;
      seen.add(item);
      out.push(item);
    }
    return out;
  });

export const createSoundGenreSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'O nome do gênero deve ter pelo menos 2 caracteres.')
    .max(80, 'O nome do gênero deve ter no máximo 80 caracteres.'),
  description: nullableText.refine((val) => val === null || val.length <= 1000, {
    message: 'A descrição do gênero deve ter no máximo 1000 caracteres.',
  }),
});

export const updateSoundGenreSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'O nome do gênero deve ter pelo menos 2 caracteres.')
      .max(80, 'O nome do gênero deve ter no máximo 80 caracteres.')
      .optional(),
    description: nullableText
      .refine((val) => val === null || val.length <= 1000, {
        message: 'A descrição do gênero deve ter no máximo 1000 caracteres.',
      })
      .optional(),
  })
  .refine((val) => val.name !== undefined || val.description !== undefined, {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const upsertSoundIdentitySchema = z
  .object({
    sectionTitle: z
      .string()
      .trim()
      .min(2, 'O título da seção é obrigatório (mínimo 2 caracteres).')
      .max(160, 'O título da seção deve ter no máximo 160 caracteres.'),
    essence: z
      .string()
      .trim()
      .min(10, 'A essência sonora deve ter pelo menos 10 caracteres.')
      .max(5000, 'A essência sonora excede o limite de 5000 caracteres.'),
    influences: nullableLongText.default(null),
    productionCharacteristics: nullableLongText.default(null),
    vocals: nullableLongText.default(null),
    instrumentation: nullableLongText.default(null),
    atmosphere: nullableLongText.default(null),
    experience: nullableLongText.default(null),
    highlights: z
      .array(z.string().trim().min(1).max(240))
      .max(30, 'Limite máximo de 30 destaques.')
      .default([]),
    primaryGenreIds: uniqueStringArray.default([]),
    secondaryGenreIds: uniqueStringArray.default([]),
    isPublished: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    const primarySet = new Set(data.primaryGenreIds);
    for (const secId of data.secondaryGenreIds) {
      if (primarySet.has(secId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['secondaryGenreIds'],
          message: 'Um gênero não pode ser principal e secundário ao mesmo tempo no mesmo projeto.',
        });
        break;
      }
    }
  });

export type CreateSoundGenreInput = z.infer<typeof createSoundGenreSchema>;
export type UpdateSoundGenreInput = z.infer<typeof updateSoundGenreSchema>;
export type UpsertSoundIdentityInput = z.infer<typeof upsertSoundIdentitySchema>;
