import {Router} from 'express';
import {collectiveRouter} from './collective.routes.js';
import {djRequestRouter} from './djRequest.routes.js';
import {healthRouter} from './health.routes.js';
import {projectsRouter} from './projects.routes.js';

export const apiV1Router = Router();

// Etapa 1: Disponibilidade da API
apiV1Router.use(healthRouter);

// Etapa 2: Endpoints públicos do Music Collective e páginas dinâmicas de projetos
apiV1Router.use(collectiveRouter);
apiV1Router.use(projectsRouter);
apiV1Router.use(djRequestRouter);
