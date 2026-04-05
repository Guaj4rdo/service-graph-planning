'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { isAuthenticated, authenticate } from '@/lib/auth';

export default function LoginPage() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isAuthenticated()) {
      router.replace('/');
    }
  }, [router]);

  const handleSubmit = () => {
    setError('');
    setLoading(true);

    if (authenticate(token.trim())) {
      router.replace('/');
    } else {
      setError('Token invalido');
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSubmit();
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4" style={{ backgroundColor: 'var(--base)' }}>
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <h1 className="text-3xl font-bold" style={{ color: 'var(--primary)' }}>noted</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
            Ingresa tu token de acceso
          </p>
        </div>

        <div className="space-y-4 rounded-2xl p-6" style={{ backgroundColor: 'var(--panel)', border: '2px solid var(--sidebar-border)' }}>
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--sidebar-text-muted)' }}>Token</label>
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              onKeyDown={handleKeyDown}
              className="w-full rounded-lg px-3 py-2 text-sm outline-none transition-colors"
              style={{
                backgroundColor: 'var(--base)',
                border: '1px solid var(--sidebar-border)',
                color: 'var(--primary)',
              }}
              placeholder="••••••••••••"
              autoFocus
            />
          </div>

          {error && (
            <p className="text-xs text-danger">{error}</p>
          )}

          <button
            onClick={handleSubmit}
            disabled={loading || !token.trim()}
            className="w-full rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50 transition-colors hover:opacity-90"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--on-panel)' }}
          >
            {loading ? 'Verificando...' : 'Entrar'}
          </button>
        </div>
      </div>
    </div>
  );
}
