'use client';
import { useState } from 'react';
import '@/styles/deploy.css';
export default function LoginPage() {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  return <div className="deploy-page" style={{ maxWidth: '32rem', margin: '2rem auto' }}><section className="forest-card"><h1>관리자 로그인</h1><p>기존 Vast Forest 최고 관리자 계정으로 로그인하세요.</p>
    <form onSubmit={async event => { event.preventDefault(); setBusy(true); setError(''); try {
      const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      if (!response.ok) { setError(response.status === 503 ? '인증 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.' : '계정 정보와 최고 관리자 권한을 확인해 주세요.'); return; }
      setPassword(''); window.location.assign('/');
    } catch { setError('로그인 요청에 실패했습니다.'); } finally { setBusy(false); } }}>
      <label className="deploy-message">아이디(이메일)<input type="email" autoComplete="username" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} disabled={busy}/></label>
      <label className="deploy-message">비밀번호<input type="password" autoComplete="current-password" required maxLength={128} value={password} onChange={event => setPassword(event.target.value)} disabled={busy}/></label>
      {error && <p role="alert" className="deploy-error">{error}</p>}<div className="deploy-actions"><button type="submit" disabled={busy}>{busy ? '확인 중…' : '로그인'}</button></div>
    </form></section></div>;
}
