export interface MailMessage {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  /** Usado futuramente para cabeçalhos List-Unsubscribe em envios de newsletter. */
  headers?: Record<string, string>;
}

export interface MailSendResult {
  messageId: string;
  provider: string;
}

export interface MailProviderStatus {
  provider: 'disabled' | 'smtp';
  configured: boolean;
  fromAddress: string | null;
  host: string | null;
  port: number | null;
}

/**
 * Contrato independente de provedor para envio de e-mails transacionais
 * (convites da DJ Network) e comunicados (newsletters).
 *
 * Permite começar com Gmail via SMTP + Senha de App em servidor próprio
 * e trocar depois para provedores dedicados (ex.: Resend, Brevo, SES)
 * sem alterar regras de negócio.
 */
export interface MailProvider {
  readonly name: string;
  getStatus(): MailProviderStatus;
  send(message: MailMessage): Promise<MailSendResult>;
}
