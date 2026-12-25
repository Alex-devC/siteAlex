/**
 * Configuração centralizada do frontend.
 * Nenhum segredo ou credencial deve ser inserido aqui — apenas variáveis públicas VITE_*.
 */
export const clientEnv = {
  /**
   * URL base da API REST independente.
   * Em desenvolvimento local com proxy Vite, o padrão relativo '/api/v1' encaminha para o backend.
   * Em produção, defina VITE_API_BASE_URL (ex.: https://api.seudominio.com/api/v1).
   */
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL ?? '/api/v1').replace(/\/+$/, ''),
} as const;
