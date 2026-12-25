import {Router} from 'express';
import {rateLimit} from 'express-rate-limit';
import {z} from 'zod';
import {getPublicRepository} from '../repositories/index.js';

export const djRequestRouter = Router();

const requestLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Muitas solicitações enviadas. Tente novamente mais tarde.',
    },
  },
});

const djRequestSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome completo.').max(120),
  djName: z.string().trim().min(2, 'Informe seu nome artístico ou projeto.').max(120),
  email: z.string().trim().email('Informe um e-mail válido.').max(160),
  portfolioUrl: z
    .string()
    .trim()
    .url('Informe uma URL válida (ex.: https://...).')
    .max(300)
    .optional()
    .or(z.literal('')),
  message: z.string().trim().max(1000).optional().or(z.literal('')),
});

/**
 * POST /api/v1/dj-network/requests
 * Registra uma solicitação de credenciamento com status PENDING.
 * Nunca cria conta ou sessão automaticamente — requer aprovação administrativa em /config.
 */
djRequestRouter.post('/dj-network/requests', requestLimiter, async (req, res, next) => {
  try {
    const parsed = djRequestSchema.parse(req.body);
    const repo = getPublicRepository();

    const created = await repo.createDjAccessRequest({
      name: parsed.name,
      djName: parsed.djName,
      email: parsed.email,
      portfolioUrl: parsed.portfolioUrl || undefined,
      message: parsed.message || undefined,
    });

    res.status(201).json({
      data: {
        id: created.id,
        status: created.status,
        createdAt: created.createdAt,
        message:
          'Solicitação registrada com status pendente. Após análise administrativa, você receberá um convite para definir sua senha.',
      },
    });
  } catch (error) {
    next(error);
  }
});
