# Guia de E-mail — Gmail (Convites DJ Network e Newsletters)

A arquitetura usa a interface `MailProvider` (`backend/src/mail/MailProvider.ts`), desacoplada de serviços proprietários e pronta para rodar em servidor próprio.

## Configuração com Gmail (SMTP + Senha de App)

Para manter independência total do Google AI Studio / Google Cloud e facilitar a exportação para outro servidor, o método recomendado é **SMTP do Gmail com Senha de App** (nunca a senha principal da conta):

1. Na conta Google escolhida, ative a **Verificação em 2 etapas**.
2. Acesse **Segurança → Senhas de app** e gere uma senha de 16 caracteres para o servidor.
3. No `.env` de produção do servidor (nunca no repositório Git), configure:

```env
MAIL_PROVIDER=smtp
MAIL_FROM_NAME="ALEX FABIANO LONGO — Music Collective"
MAIL_FROM_ADDRESS=seu-email@gmail.com
MAIL_REPLY_TO=seu-email@gmail.com
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=seu-email@gmail.com
SMTP_PASS=sua-senha-de-app-de-16-caracteres
```

## Limites Práticos do Gmail para Newsletters

- **Conta Gmail pessoal (`@gmail.com`):** limite aproximado de **500 destinatários/dia**.
- **Google Workspace:** limite aproximado de **2.000 destinatários/dia**.
- **Boas práticas para news:** quando a lista crescer, basta implementar um novo adaptador de `MailProvider` (ex.: Brevo, Resend, Amazon SES ou Mailgun) sem modificar as regras de negócio de convites nem de campanhas.
- **Descadastro:** futuros envios de newsletter deverão incluir link e cabeçalho `List-Unsubscribe`, além de confirmação explícita do usuário antes de disparar campanhas em lote.

## Segurança

- Credenciais (`SMTP_USER`, `SMTP_PASS`) existem apenas no `.env` do servidor.
- Links de convite da DJ Network usam token aleatório de uso único e validade limitada (`DjInvitationToken`).
- Nenhuma rota pública aceita envio arbitrário de e-mails.
