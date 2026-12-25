import {useState, type FormEvent} from 'react';
import {ArrowLeft, CheckCircle2, Lock, Mail, Send, ShieldCheck} from 'lucide-react';
import {ApiClientError, submitDjAccessRequest} from '../api/client';

interface DjNetworkPageProps {
  mode: 'request' | 'login';
  onNavigate: (path: string) => void;
}

export function DjNetworkPage({mode, onNavigate}: DjNetworkPageProps) {
  const [name, setName] = useState('');
  const [djName, setDjName] = useState('');
  const [email, setEmail] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [message, setMessage] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    id: string;
    status: string;
    message: string;
  } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const response = await submitDjAccessRequest({
        name: name.trim(),
        djName: djName.trim(),
        email: email.trim(),
        portfolioUrl: portfolioUrl.trim() || undefined,
        message: message.trim() || undefined,
      });
      setConfirmation({
        id: response.id,
        status: response.status,
        message: response.message,
      });
      setName('');
      setDjName('');
      setEmail('');
      setPortfolioUrl('');
      setMessage('');
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMsg(error.message);
      } else {
        setErrorMsg('Não foi possível enviar sua solicitação. Tente novamente em instantes.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-graphite text-light-ink font-body">
      <header className="sticky top-0 z-40 border-b border-graphite-border bg-graphite/95 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-6 md:px-8 h-20 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-light-ink-muted hover:text-light-ink transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar ao coletivo
          </button>

          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-signal" />
            <span className="font-mono text-xs font-bold uppercase tracking-widest">
              DJ Network
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center">
        <div className="w-full max-w-5xl mx-auto px-6 md:px-8 py-14 md:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 flex flex-col gap-6">
              <span className="font-mono text-xs font-bold uppercase tracking-widest text-signal">
                Área Restrita
              </span>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-tight leading-tight">
                {mode === 'login' ? 'Acesso DJ Network' : 'Solicitar Credenciamento'}
              </h1>
              <p className="font-body text-sm md:text-base text-light-ink-muted leading-relaxed">
                O acesso a stems, instrumentais, vocais, remixes e materiais promocionais é
                exclusivo para membros aprovados pela curadoria do coletivo.
              </p>

              <div className="border-t border-graphite-border pt-6 flex flex-col gap-3 font-mono text-xs text-light-ink-muted">
                <span>01 · Você envia sua solicitação (status PENDING).</span>
                <span>02 · A curadoria analisa e aprova ou recusa.</span>
                <span>03 · Aprovado, você recebe um convite único por e-mail para definir sua senha.</span>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/dj-network')}
                  className={`px-4 py-2.5 font-mono text-xs uppercase tracking-widest border cursor-pointer transition-colors ${
                    mode === 'request'
                      ? 'bg-signal text-signal-ink border-signal'
                      : 'border-graphite-border text-light-ink-muted hover:text-light-ink'
                  }`}
                >
                  Solicitar acesso
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/dj-network/login')}
                  className={`px-4 py-2.5 font-mono text-xs uppercase tracking-widest border cursor-pointer transition-colors ${
                    mode === 'login'
                      ? 'bg-signal text-signal-ink border-signal'
                      : 'border-graphite-border text-light-ink-muted hover:text-light-ink'
                  }`}
                >
                  Já tenho convite
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              {mode === 'login' ? (
                <div className="border border-graphite-border bg-graphite-elevated p-8 flex flex-col gap-5">
                  <div className="flex items-center gap-3 text-signal">
                    <Lock className="w-5 h-5" />
                    <span className="font-mono text-xs font-bold uppercase tracking-widest">
                      Autenticação por Convite
                    </span>
                  </div>
                  <p className="font-body text-sm text-light-ink-muted leading-relaxed">
                    O módulo de login por sessão segura (cookies HttpOnly) e ativação por token
                    enviado via Gmail/SMTP será conectado na próxima etapa junto ao painel de
                    aprovação.
                  </p>
                  <div className="border border-graphite-border bg-graphite p-4 flex items-center gap-3 text-xs font-mono text-light-ink-muted">
                    <Mail className="w-4 h-4 text-signal shrink-0" />
                    <span>Nenhuma conta é criada automaticamente sem aprovação prévia.</span>
                  </div>
                </div>
              ) : confirmation ? (
                <div className="border border-graphite-border bg-graphite-elevated p-8 flex flex-col gap-5">
                  <div className="flex items-center gap-3 text-signal">
                    <CheckCircle2 className="w-6 h-6" />
                    <span className="font-mono text-xs font-bold uppercase tracking-widest">
                      Solicitação Registrada · {confirmation.status}
                    </span>
                  </div>
                  <p className="font-body text-base text-light-ink leading-relaxed">
                    {confirmation.message}
                  </p>
                  <p className="font-mono text-xs text-light-ink-muted">
                    Protocolo: {confirmation.id}
                  </p>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setConfirmation(null)}
                      className="px-5 py-2.5 border border-graphite-border font-mono text-xs uppercase tracking-widest text-light-ink hover:border-light-ink cursor-pointer"
                    >
                      Enviar outra solicitação
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
                  className="border border-graphite-border bg-graphite-elevated p-6 md:p-8 flex flex-col gap-5"
                >
                  {errorMsg && (
                    <div className="border border-signal bg-signal/10 px-4 py-3 text-sm text-light-ink">
                      {errorMsg}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <label className="flex flex-col gap-2">
                      <span className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                        Nome completo *
                      </span>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={120}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="bg-graphite border border-graphite-border px-4 py-3 text-sm text-light-ink focus:outline-none focus:border-signal"
                        placeholder="Seu nome"
                      />
                    </label>

                    <label className="flex flex-col gap-2">
                      <span className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                        Nome artístico / DJ *
                      </span>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={120}
                        value={djName}
                        onChange={(e) => setDjName(e.target.value)}
                        className="bg-graphite border border-graphite-border px-4 py-3 text-sm text-light-ink focus:outline-none focus:border-signal"
                        placeholder="Ex.: DJ Nome"
                      />
                    </label>
                  </div>

                  <label className="flex flex-col gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                      E-mail para recebimento do convite *
                    </span>
                    <input
                      type="email"
                      required
                      maxLength={160}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="bg-graphite border border-graphite-border px-4 py-3 text-sm text-light-ink focus:outline-none focus:border-signal"
                      placeholder="voce@exemplo.com"
                    />
                  </label>

                  <label className="flex flex-col gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                      Link de portfólio / SoundCloud / Instagram (opcional)
                    </span>
                    <input
                      type="url"
                      maxLength={300}
                      value={portfolioUrl}
                      onChange={(e) => setPortfolioUrl(e.target.value)}
                      className="bg-graphite border border-graphite-border px-4 py-3 text-sm text-light-ink focus:outline-none focus:border-signal"
                      placeholder="https://..."
                    />
                  </label>

                  <label className="flex flex-col gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                      Mensagem ou contexto (opcional)
                    </span>
                    <textarea
                      rows={4}
                      maxLength={1000}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      className="bg-graphite border border-graphite-border px-4 py-3 text-sm text-light-ink focus:outline-none focus:border-signal resize-y"
                      placeholder="Onde você toca, pesquisa ou publica sets..."
                    />
                  </label>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="inline-flex items-center gap-2 px-6 py-3.5 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 disabled:opacity-60 transition-opacity"
                    >
                      <Send className="w-4 h-4" />
                      {isSubmitting ? 'Enviando...' : 'Enviar solicitação'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
