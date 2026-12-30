import {Router} from 'express';
import {catalogRouter} from './catalog.routes.js';
import {collectiveRouter} from './collective.routes.js';
import {djRequestRouter} from './djRequest.routes.js';
import {healthRouter} from './health.routes.js';
import {mediaRouter} from './media.routes.js';
import {projectsRouter} from './projects.routes.js';
import {soundIdentityRouter} from './soundIdentity.routes.js';

export const apiV1Router = Router();

// Etapa 1: Disponibilidade da API e entrega controlada de mídia pública
apiV1Router.use(healthRouter);
apiV1Router.use(mediaRouter);

// Endpoints públicos do Music Collective e páginas dinâmicas de projetos
apiV1Router.use(collectiveRouter);
apiV1Router.use(projectsRouter);
apiV1Router.use(djRequestRouter);

// Etapa 2.1: Catálogo musical (composições, versões, gravações/ISRC, lançamentos e distribuição)
apiV1Router.use(catalogRouter);

// Etapa Identidade Sonora: CRUD administrativo + consulta pública publicada
apiV1Router.use(soundIdentityRouter);
