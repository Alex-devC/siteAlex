import {getEnv, type AppEnv} from '../config/env.js';
import type {MailMessage, MailProvider, MailProviderStatus, MailSendResult} from './MailProvider.js';

export class DisabledMailProvider implements MailProvider {
  public readonly name = 'disabled';

  public getStatus(): MailProviderStatus {
    return {
      provider: 'disabled',
      configured: false,
      fromAddress: null,
      host: null,
      port: null,
    };
  }

  public async send(_message: MailMessage): Promise<MailSendResult> {
    throw new Error(
      'Envio de e-mail desativado. Configure MAIL_PROVIDER=smtp e as variáveis SMTP_* no arquivo .env.'
    );
  }
}

export class SmtpMailProvider implements MailProvider {
  public readonly name = 'smtp';

  constructor(private readonly env: AppEnv) {}

  public getStatus(): MailProviderStatus {
    const configured = Boolean(
      this.env.SMTP_USER &&
        this.env.SMTP_PASS &&
        (this.env.MAIL_FROM_ADDRESS || this.env.SMTP_USER)
    );
    return {
      provider: 'smtp',
      configured,
      fromAddress: this.env.MAIL_FROM_ADDRESS ?? this.env.SMTP_USER ?? null,
      host: this.env.SMTP_HOST,
      port: this.env.SMTP_PORT,
    };
  }

  public async send(_message: MailMessage): Promise<MailSendResult> {
    const status = this.getStatus();
    if (!status.configured) {
      throw new Error(
        'SMTP configurado de forma incompleta. Defina SMTP_USER, SMTP_PASS e MAIL_FROM_ADDRESS no .env.'
      );
    }
    throw new Error(
      'Transporte SMTP será ativado na Etapa 5 junto ao fluxo de aprovação e envio de convites da DJ Network.'
    );
  }
}

let cachedProvider: MailProvider | null = null;

export function getMailProvider(): MailProvider {
  if (!cachedProvider) {
    const env = getEnv();
    cachedProvider =
      env.MAIL_PROVIDER === 'smtp' ? new SmtpMailProvider(env) : new DisabledMailProvider();
  }
  return cachedProvider;
}
