import { AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function SupabaseSetupBanner() {
  const { isConfigured, configError } = useAuth();

  if (isConfigured) {
    return null;
  }

  return (
    <div
      role="status"
      className="mb-6 rounded-xl border border-gold/45 bg-gold/10 p-4 text-sm text-ink"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-gold" strokeWidth={1.9} />
        <div className="space-y-1.5">
          <p className="font-display font-semibold text-ink">
            Supabase environment variables required
          </p>
          <p className="text-xs leading-relaxed text-muted">
            {configError ?? 'Configure Supabase to enable authentication.'} Add{' '}
            <code className="font-mono text-[11px] text-ink">VITE_SUPABASE_URL</code> and{' '}
            <code className="font-mono text-[11px] text-ink">VITE_SUPABASE_ANON_KEY</code> in your
            environment (see <code className="font-mono text-[11px] text-ink">.env.example</code>),
            then restart the dev server.
          </p>
        </div>
      </div>
    </div>
  );
}
