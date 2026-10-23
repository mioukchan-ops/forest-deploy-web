'use client';
import { useState } from 'react';
import { LogIn } from 'lucide-react';
import { AuthLayout } from '@/features/authentication/components/auth-layout';
import { PasswordField } from '@/shared/components/password-field';
import { Button } from '@/shared/components/ui/button';
export default function LoginPage() {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  return <AuthLayout description="기존 Vast Forest 최고 관리자 계정으로 로그인하세요.">
    <form className="login-form" onSubmit={async event => { event.preventDefault(); if (busy) return; setBusy(true); setError(''); try {
      const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      if (!response.ok) { setError(response.status === 503 ? '인증 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.' : '계정 정보와 최고 관리자 권한을 확인해 주세요.'); return; }
      setPassword(''); window.location.assign('/');
    } catch { setError('로그인 요청에 실패했습니다.'); } finally { setBusy(false); } }}>
      <fieldset className="login-native-field"><legend>이메일</legend><input aria-label="아이디(이메일)" type="email" autoComplete="username" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} disabled={busy}/></fieldset>
      <fieldset className="login-native-field"><legend>비밀번호</legend><PasswordField label="비밀번호" showRequiredHint={false} autoComplete="current-password" required maxLength={128} value={password} onChange={event => setPassword(event.target.value)} disabled={busy}/></fieldset>
      {error && <p role="alert" className="error-text">{error}</p>}
      <Button type="submit" variant="primary" icon={LogIn} className="login-submit" disabled={busy}>{busy ? '확인 중…' : '로그인'}</Button>
    </form>
  </AuthLayout>;
}
