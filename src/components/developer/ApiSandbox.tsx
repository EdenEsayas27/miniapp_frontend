'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Play, Copy, Check, RotateCcw, Loader2, Lock, ChevronDown, ChevronRight, Key } from 'lucide-react'
import { MiniAppAdmin } from '@/types/miniapp'

/* ─────────────────────────────────────────────────────────────────
   Types
───────────────────────────────────────────────────────────────── */
type Method = 'GET' | 'POST'
type InLoc = 'query' | 'header' | 'body'

interface Param {
  name: string
  in: InLoc
  required: boolean
  type: string
  description: string
  example?: string
}

interface ResponseExample {
  status: number
  description: string
  body: object
}

interface EndpointDef {
  id: string
  method: Method
  path: string
  summary: string
  description: string
  params: Param[]
  defaultBody: object | null   // null for GET-only
  responses: ResponseExample[]
}

interface Result {
  status: number
  statusText: string
  timeMs: number
  body: Record<string, unknown> | string
  headers: Record<string, string>
  curl: string
}

type TabId = 'docs' | 'request' | 'response'

/* ─────────────────────────────────────────────────────────────────
   Endpoint definitions — single source of truth
───────────────────────────────────────────────────────────────── */
const BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5164').replace(/\/+$/, '')

function makeEndpoints(app: MiniAppAdmin): EndpointDef[] {
  return [
    {
      id: 'generateToken',
      method: 'GET',
      path: '/Test/GenerateSampleUserToken',
      summary: 'Generate Sample Customer Token',
      description:
        'Generates a mock JWT exactly as the Zemen Super App issues on mini-app launch. Use the returned `token` to test `/Validate` and `/Payment` without a real mobile device.',
      params: [
        { name: 'phone',    in: 'query', required: false, type: 'string', description: 'Simulated customer phone number.', example: '0911223344' },
        { name: 'cif',      in: 'query', required: false, type: 'string', description: 'Simulated customer CIF number.',   example: 'CIF0012345' },
        { name: 'fullName', in: 'query', required: false, type: 'string', description: 'Simulated customer full name.',   example: 'Abebe Kebede' },
        { name: 'email',    in: 'query', required: false, type: 'string', description: 'Optional customer email address.' },
      ],
      defaultBody: null,
      responses: [
        {
          status: 200,
          description: 'Token generated',
          body: { message: 'Use this token in /Validate or /Payment', token: 'eyJhbGciOiJIUzI1NiIs…', cif: 'CIF0012345', phone: '0911223344', fullName: 'Abebe Kebede' },
        },
      ],
    },
    {
      id: 'validate',
      method: 'GET',
      path: '/Validate',
      summary: 'Validate Customer Launch Token',
      description:
        'Validates the single-use JWT launch token passed by the Super App on mini-app open. Returns customer identity if valid. The token is consumed on first use.',
      params: [
        { name: 'Authorization',  in: 'header', required: true,  type: 'string', description: 'Bearer <token> — the customer launch JWT.', example: 'Bearer eyJhbGciOiJIUzI1NiIs…' },
        { name: 'X-Company-Name', in: 'header', required: true,  type: 'string', description: 'Your registered Mini-App name.',             example: app.name || 'Zemen Demo Store' },
        { name: 'X-Api-Key',      in: 'header', required: true,  type: 'string', description: 'Your Secret EncryptionKey / Signing Key.',    example: app.encryptionKey || '<your-secret-key>' },
      ],
      defaultBody: null,
      responses: [
        { status: 200, description: 'Token valid — customer identity returned',   body: { valid: true,  phone: '0911223344', fullName: 'Abebe Kebede', cif: 'CIF0012345' } },
        { status: 401, description: 'Token invalid or already consumed',          body: { valid: false, error: 'Token has already been consumed (single-use launch code).' } },
      ],
    },
    {
      id: 'payment',
      method: 'POST',
      path: '/Payment',
      summary: 'Initiate Payment',
      description:
        'Called by your backend at checkout. Verifies your HMAC-SHA256 signature, enforces timestamp freshness (±5 min) and transaction uniqueness, then returns an encrypted `paymentToken` for the native Super App payment sheet.',
      params: [
        { name: 'companyName',     in: 'body', required: true,  type: 'string', description: 'Your registered Mini-App name.',             example: app.uniqueName || app.name || 'demo-store' },
        { name: 'amount',          in: 'body', required: true,  type: 'string', description: 'Decimal ETB amount as string.',              example: '150.00' },
        { name: 'accountNo',       in: 'body', required: true,  type: 'string', description: 'Your corporate holding account.',           example: app.holdingAccount || '1000999999' },
        { name: 'callBackURL',     in: 'body', required: true,  type: 'string', description: 'HTTPS webhook URL for settlement confirmation.', example: 'https://webhook.site/your-url' },
        { name: 'transactionId',   in: 'body', required: true,  type: 'string', description: 'Unique merchant transaction reference.',    example: 'TXN-' + Date.now() },
        { name: 'transactionTime', in: 'body', required: true,  type: 'string', description: 'UTC timestamp (ISO 8601, within ±5 min).', example: new Date().toISOString() },
        { name: 'token',           in: 'body', required: true,  type: 'string', description: 'Customer launch token from /Validate.',     example: 'eyJhbGciOiJIUzI1NiIs…' },
        { name: 'signature',       in: 'body', required: true,  type: 'string', description: 'HMAC-SHA256(accountNo:amount:companyName:callBackURL:transactionId:transactionTime, secretKey).', example: '<auto-computed>' },
      ],
      defaultBody: {
        companyName:     app.uniqueName || app.name || 'demo-store',
        amount:          '150.00',
        accountNo:       app.holdingAccount || '1000999999',
        callBackURL:     'https://webhook.site/your-url',
        transactionId:   'TXN-' + Date.now(),
        transactionTime: new Date().toISOString(),
        token:           '',
        signature:       '',
      },
      responses: [
        { status: 200, description: 'Payment token issued',           body: { code: '0', message: 'Token Generated Successfully.', token: 'eyJhbGciOiJIUzI1NiIs…' } },
        { status: 400, description: 'Expired timestamp or duplicate', body: { error: 'Request expired. Timestamp older than 5 minutes.', code: '2007' } },
        { status: 401, description: 'Signature mismatch',             body: { error: 'Invalid signature' } },
      ],
    },
  ]
}

/* ─────────────────────────────────────────────────────────────────
   Helpers
───────────────────────────────────────────────────────────────── */
const METHOD_PILL: Record<Method, string> = {
  GET:  'bg-sky-500/15 text-sky-500 border border-sky-500/30',
  POST: 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30',
}

function StatusBadge({ code }: { code: number }) {
  const ok = code >= 200 && code < 300
  return (
    <span className={`px-1.5 py-0.5 rounded text-[11px] font-bold font-mono ${ok ? 'bg-emerald-500/15 text-emerald-500' : 'bg-red-500/15 text-red-500'}`}>
      {code}
    </span>
  )
}

function CopyBtn({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1400) } catch {} }}
      className="inline-flex items-center gap-1 h-6 px-2 rounded text-[11px] font-medium text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors"
    >
      {done ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
      {done ? 'Copied' : label}
    </button>
  )
}

function highlight(json: string): string {
  const esc = json.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return esc.replace(
    /("(\\u[\da-fA-F]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g,
    m => {
      if (m.endsWith(':')) return `<span class="text-[var(--red)]">${m}</span>`
      if (m.startsWith('"')) return `<span class="text-emerald-400">${m}</span>`
      if (m === 'true' || m === 'false') return `<span class="text-fuchsia-400">${m}</span>`
      if (m === 'null') return `<span class="text-slate-500">${m}</span>`
      return `<span class="text-amber-300">${m}</span>`
    },
  )
}

/* Editable code block — click to edit, renders highlighted when not focused */
function CodeEditor({ value, onChange, minRows = 6 }: { value: string; onChange: (v: string) => void; minRows?: number }) {
  const [editing, setEditing] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (editing && ref.current) {
      ref.current.focus()
      const len = ref.current.value.length
      ref.current.setSelectionRange(len, len)
    }
  }, [editing])

  const cls = `w-full font-mono text-[12px] leading-[1.6] p-3 rounded-b-xl bg-slate-950 outline-none`

  if (editing) {
    return (
      <textarea
        ref={ref}
        value={value}
        onChange={e => onChange(e.target.value)}
        onBlur={() => setEditing(false)}
        spellCheck={false}
        rows={Math.max(minRows, value.split('\n').length + 1)}
        className={`${cls} text-slate-100 resize-none caret-white`}
      />
    )
  }

  return (
    <pre
      role="textbox"
      tabIndex={0}
      title="Click to edit"
      onFocus={() => setEditing(true)}
      onClick={() => setEditing(true)}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); setEditing(true) } }}
      className={`${cls} text-slate-100 cursor-text overflow-x-auto whitespace-pre`}
      dangerouslySetInnerHTML={{ __html: highlight(value) }}
    />
  )
}

/* HMAC via Web Crypto */
async function computeHmac(message: string, secret: string): Promise<string> {
  try {
    const enc = new TextEncoder()
    const key = await window.crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    const sig = await window.crypto.subtle.sign('HMAC', key, enc.encode(message))
    return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('')
  } catch { return '' }
}

/* ─────────────────────────────────────────────────────────────────
   Main component
───────────────────────────────────────────────────────────────── */
interface ApiSandboxProps {
  app: MiniAppAdmin
  onRequestGoLive?: () => void
  onGoToTransactions?: () => void
}

export function ApiSandbox({ app }: ApiSandboxProps) {
  const endpoints = makeEndpoints(app)

  const [selId,   setSel]   = useState(endpoints[0].id)
  const [tab,     setTab]   = useState<TabId>('docs')
  const [result,  setResult] = useState<Result | null>(null)
  const [running, setRunning] = useState(false)

  /* Per-endpoint body drafts (JSON string) */
  const [drafts, setDrafts] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {}
    for (const ep of endpoints) {
      if (ep.defaultBody) init[ep.id] = JSON.stringify(ep.defaultBody, null, 2)
    }
    return init
  })

  /* Header/query drafts for GET endpoints */
  const [headerDrafts, setHeaderDrafts] = useState<Record<string, Record<string, string>>>(() => {
    const init: Record<string, Record<string, string>> = {}
    for (const ep of endpoints) {
      const editableParams = ep.params.filter(p => p.in === 'header' || p.in === 'query')
      if (editableParams.length) {
        init[ep.id] = Object.fromEntries(editableParams.map(p => [p.name, p.example ?? '']))
      }
    }
    return init
  })

  /* Active token propagation: when generateToken succeeds, store it and auto-fill dependent endpoints */
  const [activeToken, setActiveToken] = useState('')

  const ep = endpoints.find(e => e.id === selId)!

  /* Auto-recompute HMAC signature whenever the payment body changes */
  useEffect(() => {
    if (selId !== 'payment' || !app.encryptionKey) return
    const draft = drafts['payment']
    if (!draft) return
    try {
      const parsed = JSON.parse(draft) as Record<string, string>
      const { accountNo = '', amount = '', companyName = '', callBackURL = '', transactionId = '', transactionTime = '' } = parsed
      const canonical = `${accountNo}:${amount}:${companyName}:${callBackURL}:${transactionId}:${transactionTime}`
      computeHmac(canonical, app.encryptionKey).then(sig => {
        if (!sig) return
        const updated = { ...parsed, signature: sig }
        setDrafts(d => ({ ...d, payment: JSON.stringify(updated, null, 2) }))
      })
    } catch { /* invalid JSON mid-edit */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.encryptionKey]) // only re-sign when the key changes; user edits trigger it via blur

  /* When active token changes, inject it into validate headers and payment body */
  useEffect(() => {
    if (!activeToken) return
    setHeaderDrafts(h => ({
      ...h,
      validate: { ...h['validate'], Authorization: `Bearer ${activeToken}` },
    }))
    try {
      const parsed = JSON.parse(drafts['payment'] || '{}') as Record<string, string>
      setDrafts(d => ({ ...d, payment: JSON.stringify({ ...parsed, token: activeToken }, null, 2) }))
    } catch {}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeToken])

  /* Reset draft to default */
  const resetDraft = useCallback(() => {
    if (ep.defaultBody) {
      setDrafts(d => ({ ...d, [ep.id]: JSON.stringify(ep.defaultBody, null, 2) }))
    } else {
      const editableParams = ep.params.filter(p => p.in === 'header' || p.in === 'query')
      if (editableParams.length) {
        setHeaderDrafts(h => ({
          ...h,
          [ep.id]: Object.fromEntries(editableParams.map(p => [p.name, p.example ?? ''])),
        }))
      }
    }
    setResult(null)
  }, [ep])

  /* Visitor simulation: used on the public /developer page (DEMO_APP, no real auth session).
     All logic runs in the browser — zero backend calls. */
  const isVisitor = app.id === 'demo-miniapp-001'
  const [simUsedJtis, setSimUsedJtis] = useState<Set<string>>(new Set())
  const [simUsedTxns, setSimUsedTxns] = useState<Set<string>>(new Set())

  const makeFakeToken = useCallback(() => {
    const b64u = (o: object) =>
      btoa(unescape(encodeURIComponent(JSON.stringify(o))))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const hd = headerDrafts['generateToken'] ?? {}
    const phone    = (hd['phone']    ?? '0911223344').trim()
    const cif      = (hd['cif']      ?? 'CIF0012345').trim()
    const fullName = (hd['fullName'] ?? 'Abebe Kebede').trim()
    const email    = (hd['email']    ?? '').trim()
    const now = Math.floor(Date.now() / 1000)
    const payload: Record<string, unknown> = {
      sub: phone, phone, fullName, cif,
      jti: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      iat: now, exp: now + 300, env: 'visitor-sandbox',
    }
    if (email) payload.email = email
    return `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u(payload)}.sandbox_sig`
  }, [headerDrafts])

  const executeVisitor = useCallback(async (): Promise<Result> => {
    const t0 = performance.now()
    const secretKey = app.encryptionKey || 'SIMULATED_BROWSER_DEMO_KEY'

    if (ep.id === 'generateToken') {
      const tok = makeFakeToken()
      setActiveToken(tok)
      return {
        status: 200, statusText: 'OK (Simulated)', timeMs: Math.max(2, Math.round(performance.now() - t0)),
        body: { simulated: true, message: 'Browser-simulated token (no backend call). Real tokens come from the Zemen Super App.', token: tok },
        headers: { 'x-sandbox-mode': 'client-simulation' }, curl: '',
      }
    }

    if (ep.id === 'validate') {
      const hd = headerDrafts['validate'] ?? {}
      const authHeader = (hd['Authorization'] ?? '').trim()
      const tok = authHeader.replace(/^Bearer\s+/i, '') || activeToken
      try {
        const parts = tok.split('.')
        const dec = JSON.parse(decodeURIComponent(escape(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))))) as Record<string, unknown>
        if (dec.jti && simUsedJtis.has(String(dec.jti))) {
          return { status: 401, statusText: 'Unauthorized (Simulated)', timeMs: Math.max(2, Math.round(performance.now() - t0)), body: { valid: false, error: 'Token has already been consumed (single-use launch code).' }, headers: {}, curl: '' }
        }
        if (dec.jti) setSimUsedJtis(s => new Set(s).add(String(dec.jti)))
        return {
          status: 200, statusText: 'OK (Simulated)', timeMs: Math.max(2, Math.round(performance.now() - t0)),
          body: { simulated: true, valid: true, phone: dec.phone, fullName: dec.fullName, cif: dec.cif, ...(dec.email ? { email: dec.email } : {}) },
          headers: {}, curl: '',
        }
      } catch {
        return { status: 401, statusText: 'Unauthorized (Simulated)', timeMs: Math.max(2, Math.round(performance.now() - t0)), body: { valid: false, error: 'Invalid launch token format.' }, headers: {}, curl: '' }
      }
    }

    // Payment simulation
    try {
      const parsed = JSON.parse(drafts['payment'] || '{}') as Record<string, string>
      const { accountNo = '', amount = '', companyName = '', callBackURL = '', transactionId = '', transactionTime = '' } = parsed
      const canonical = `${accountNo}:${amount}:${companyName}:${callBackURL}:${transactionId}:${transactionTime}`
      const expectedSig = await computeHmac(canonical, secretKey)
      const txnId = transactionId.trim()
      if (simUsedTxns.has(txnId)) {
        return { status: 400, statusText: 'Bad Request (Simulated)', timeMs: Math.max(2, Math.round(performance.now() - t0)), body: { error: 'Duplicate transactionId', code: '2006' }, headers: {}, curl: '' }
      }
      if (!parsed.signature || parsed.signature.toLowerCase() !== expectedSig.toLowerCase()) {
        return { status: 401, statusText: 'Unauthorized (Simulated)', timeMs: Math.max(2, Math.round(performance.now() - t0)), body: { error: 'Invalid signature' }, headers: {}, curl: '' }
      }
      setSimUsedTxns(s => new Set(s).add(txnId))
      return {
        status: 200, statusText: 'OK (Simulated)', timeMs: Math.max(2, Math.round(performance.now() - t0)),
        body: { simulated: true, code: '0', message: 'Token Generated Successfully.', token: `sim_pay_${btoa(txnId).replace(/=/g, '')}.sim_jwt` },
        headers: {}, curl: '',
      }
    } catch {
      return { status: 400, statusText: 'Bad Request (Simulated)', timeMs: 0, body: { error: 'Invalid request body JSON.' }, headers: {}, curl: '' }
    }
  }, [ep, app.encryptionKey, headerDrafts, drafts, activeToken, makeFakeToken, simUsedJtis, simUsedTxns])

  /* Execute */
  const execute = useCallback(async () => {
    setRunning(true)
    setResult(null)
    const t0 = performance.now()

    try {
      /* ── Visitor (public /developer page): simulate entirely in-browser ── */
      if (isVisitor) {
        const simResult = await executeVisitor()
        setResult(simResult)
        setTab('response')
        return
      }

      /* ── Authenticated partner sandbox: real backend calls ── */
      let url = BASE_URL
      const reqHeaders: Record<string, string> = { Accept: 'application/json' }
      let bodyData: Record<string, unknown> | null = null
      let method: string = ep.method

      if (ep.id === 'generateToken') {
        const q = new URLSearchParams()
        for (const p of ep.params.filter(p => p.in === 'query')) {
          const v = (headerDrafts[ep.id]?.[p.name] ?? p.example ?? '').trim()
          if (v) q.set(p.name, v)
        }
        url += `/Test/GenerateSampleUserToken?${q}`
      } else if (ep.id === 'validate') {
        url += '/Validate'
        const hd = headerDrafts['validate'] ?? {}
        for (const p of ep.params.filter(p => p.in === 'header')) {
          const v = (hd[p.name] ?? '').trim()
          if (v) reqHeaders[p.name] = v
        }
      } else {
        url += '/Payment'
        method = 'POST'
        reqHeaders['Content-Type'] = 'application/json'
        try { bodyData = JSON.parse(drafts['payment'] || '{}') as Record<string, unknown> } catch { bodyData = {} }
      }

      /* Build cURL */
      let curl = `curl -X ${method} "${url}"`
      for (const [k, v] of Object.entries(reqHeaders)) curl += ` \\\n  -H "${k}: ${v}"`
      if (bodyData) curl += ` \\\n  -d '${JSON.stringify(bodyData, null, 2)}'`

      /* Fetch */
      const res = await fetch(url, {
        method, headers: { ...reqHeaders, 'X-Requested-With': 'miniapp-portal' }, credentials: 'include',
        ...(bodyData ? { body: JSON.stringify(bodyData) } : {}),
      })
      const ms = Math.round(performance.now() - t0)
      const resHeaders: Record<string, string> = {}
      res.headers.forEach((v, k) => { resHeaders[k] = v })
      const text = await res.text()
      let parsed: Record<string, unknown> | string
      try { parsed = JSON.parse(text) as Record<string, unknown> } catch { parsed = text }

      if (ep.id === 'generateToken' && typeof parsed === 'object' && 'token' in parsed) {
        setActiveToken(String(parsed.token))
      }

      setResult({ status: res.status, statusText: res.statusText || (res.ok ? 'OK' : 'Error'), timeMs: ms, body: parsed, headers: resHeaders, curl })
      setTab('response')
    } catch (err: unknown) {
      setResult({ status: 0, statusText: 'Network Error', timeMs: 0, body: { error: err instanceof Error ? err.message : 'Request failed' }, headers: {}, curl: '' })
      setTab('response')
    } finally {
      setRunning(false)
    }
  }, [ep, drafts, headerDrafts, isVisitor, executeVisitor])

  /* ── Render ── */
  return (
    <div
      className="flex rounded-2xl border border-[var(--border)] overflow-hidden"
      style={{ minHeight: 620 }}
    >
      {/* ── Left: endpoint list ───────────────────────────────────── */}
      <div className="hidden lg:flex flex-col w-56 shrink-0 border-r border-[var(--border)] bg-[var(--surface)] overflow-y-auto">
        <div className="px-3 pt-3 pb-2 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-4)]">
          Endpoints
        </div>
        {endpoints.map(e => {
          const active = e.id === selId
          return (
            <button
              key={e.id}
              type="button"
              onClick={() => { setSel(e.id); setTab('docs'); setResult(null) }}
              className={`w-full text-left px-3 py-2.5 flex flex-col gap-1 border-l-2 transition-colors ${
                active
                  ? 'border-[var(--red)] bg-[var(--red)]/5 text-[var(--text)]'
                  : 'border-transparent text-[var(--text-3)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className={`font-mono font-extrabold text-[9px] px-1.5 py-0.5 rounded uppercase ${METHOD_PILL[e.method]}`}>
                  {e.method}
                </span>
                <span className="text-[12px] font-semibold truncate">{e.summary}</span>
              </div>
              <code className="text-[10px] font-mono text-[var(--text-4)] truncate pl-0.5">{e.path}</code>
            </button>
          )
        })}
      </div>

      {/* ── Right: work area ─────────────────────────────────────── */}
      <div className="flex-1 min-w-0 flex flex-col bg-[var(--surface)]">

        {/* URL bar */}
        <div className="shrink-0 flex items-center gap-2 px-4 py-2.5 border-b border-[var(--border)] bg-[var(--surface-2)]">
          <span className={`font-mono font-extrabold text-[10px] px-2 py-0.5 rounded border uppercase shrink-0 ${METHOD_PILL[ep.method]}`}>
            {ep.method}
          </span>
          <code className="flex-1 font-mono text-[13px] text-[var(--text)] truncate">{BASE_URL}<span className="font-bold">{ep.path}</span></code>
          <button
            type="button"
            onClick={resetDraft}
            title="Reset"
            className="shrink-0 p-1.5 rounded hover:bg-[var(--surface)] text-[var(--text-3)] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={execute}
            disabled={running}
            className="shrink-0 inline-flex items-center gap-1.5 h-8 px-4 rounded bg-[var(--red)] hover:bg-[var(--red-hover)] text-white text-[12px] font-semibold transition-colors disabled:opacity-50"
          >
            {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {running ? 'Sending…' : 'Send'}
          </button>
        </div>

        {/* Tab bar */}
        <div className="shrink-0 flex items-end gap-0 px-4 border-b border-[var(--border)] bg-[var(--surface)]">
          {(['docs', 'request', 'response'] as TabId[]).map(t => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`h-10 px-4 -mb-px border-b-2 text-[13px] font-medium transition-colors capitalize ${
                tab === t
                  ? 'border-[var(--red)] text-[var(--text)]'
                  : 'border-transparent text-[var(--text-3)] hover:text-[var(--text)]'
              }`}
            >
              {t}
              {t === 'response' && result && (
                <StatusBadge code={result.status} />
              )}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-y-auto">

          {/* ── Docs tab ── */}
          {tab === 'docs' && (
            <div className="p-5 space-y-5 max-w-3xl">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className={`font-mono font-extrabold text-[10px] px-2 py-0.5 rounded border uppercase ${METHOD_PILL[ep.method]}`}>{ep.method}</span>
                  <code className="font-mono text-[13px] font-bold text-[var(--text)]">{ep.path}</code>
                </div>
                <h2 className="text-[15px] font-bold text-[var(--text)]">{ep.summary}</h2>
                <p className="mt-1 text-[13px] text-[var(--text-3)] leading-relaxed">{ep.description}</p>
              </div>

              {/* Parameters */}
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-3)] mb-2">Parameters</h3>
                <div className="rounded-xl border border-[var(--border)] overflow-hidden divide-y divide-[var(--border)]">
                  {ep.params.map(p => (
                    <div key={p.name} className="flex items-start gap-3 px-4 py-3 bg-[var(--surface)]">
                      <div className="w-36 shrink-0">
                        <code className="text-[12px] font-bold font-mono text-[var(--text)]">{p.name}</code>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[9px] font-mono uppercase bg-[var(--surface-2)] border border-[var(--border)] px-1.5 py-0.5 rounded text-[var(--text-4)]">{p.in}</span>
                          {p.required && <span className="text-[9px] font-bold text-red-500">required</span>}
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[12px] text-[var(--text-3)] leading-relaxed">{p.description}</p>
                        {p.example && <code className="text-[11px] font-mono text-[var(--text-4)] mt-0.5 block truncate">e.g. {p.example}</code>}
                      </div>
                      <span className="shrink-0 text-[11px] font-mono text-[var(--text-4)]">{p.type}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* HMAC note for /Payment */}
              {ep.id === 'payment' && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 dark:bg-amber-900/10 dark:border-amber-700/40 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-[12px] font-bold text-amber-800 dark:text-amber-400">
                    <Key className="w-4 h-4" /> HMAC-SHA256 Signing
                  </div>
                  <p className="text-[12px] text-amber-900/80 dark:text-amber-300/80">
                    Compute the signature over the canonical string using your Secret Key:
                  </p>
                  <code className="block font-mono text-[11px] bg-white dark:bg-black/20 border border-amber-200 dark:border-amber-700/40 rounded-lg px-3 py-2 text-amber-900 dark:text-amber-200 font-bold select-all break-all">
                    accountNo:amount:companyName:callBackURL:transactionId:transactionTime
                  </code>
                  <p className="text-[11px] text-amber-800/70 dark:text-amber-400/70">The sandbox auto-signs this field when your Secret Key is available.</p>
                </div>
              )}

              {/* Responses */}
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-3)] mb-2">Responses</h3>
                <div className="space-y-3">
                  {ep.responses.map(r => (
                    <div key={r.status} className="rounded-xl overflow-hidden border border-[var(--border)]">
                      <div className="flex items-center gap-2 px-4 py-2 bg-slate-800 border-b border-slate-700">
                        <StatusBadge code={r.status} />
                        <span className="text-[12px] text-slate-300 font-medium">{r.description}</span>
                      </div>
                      <pre
                        className="m-0 p-4 bg-slate-900 font-mono text-[12px] leading-[1.6] overflow-x-auto"
                        dangerouslySetInnerHTML={{ __html: highlight(JSON.stringify(r.body, null, 2)) }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ── Request tab ── */}
          {tab === 'request' && (
            <div className="flex flex-col h-full">
              {/* Headers section (for GET endpoints with header params, or always show for context) */}
              {ep.params.some(p => p.in === 'header' || p.in === 'query') && (
                <div className="border-b border-[var(--border)]">
                  <div className="px-4 py-2 bg-[var(--surface-2)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-3)]">
                    {ep.params.some(p => p.in === 'header') ? 'Headers' : 'Query Parameters'}
                  </div>
                  <div className="divide-y divide-[var(--border)]">
                    {ep.params.filter(p => p.in === 'header' || p.in === 'query').map(p => (
                      <div key={p.name} className="flex items-center gap-3 px-4 py-2">
                        <div className="w-44 shrink-0">
                          <code className="text-[12px] font-mono font-semibold text-[var(--text)]">{p.name}</code>
                          {p.required && <span className="ml-1.5 text-[9px] font-bold text-red-500">*</span>}
                        </div>
                        <input
                          type="text"
                          value={headerDrafts[ep.id]?.[p.name] ?? p.example ?? ''}
                          onChange={e => setHeaderDrafts(h => ({
                            ...h,
                            [ep.id]: { ...h[ep.id], [p.name]: e.target.value },
                          }))}
                          placeholder={p.example ?? p.description}
                          className="flex-1 h-8 rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 font-mono text-[12px] text-[var(--text)] outline-none focus:border-[var(--red)]"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Body section — editable code block */}
              {ep.defaultBody !== null && (
                <div className="flex flex-col flex-1 min-h-0">
                  <div className="flex items-center justify-between px-4 py-2 bg-[var(--surface-2)] border-b border-[var(--border)]">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-3)]">Request Body</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[var(--text-4)] font-mono">application/json</span>
                      <CopyBtn text={drafts[ep.id] ?? ''} />
                      {ep.id === 'payment' && app.encryptionKey && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const parsed = JSON.parse(drafts['payment'] || '{}') as Record<string, string>
                              const { accountNo = '', amount = '', companyName = '', callBackURL = '', transactionId = '', transactionTime = '' } = parsed
                              const sig = await computeHmac(
                                `${accountNo}:${amount}:${companyName}:${callBackURL}:${transactionId}:${transactionTime}`,
                                app.encryptionKey,
                              )
                              const updated = { ...parsed, signature: sig }
                              setDrafts(d => ({ ...d, payment: JSON.stringify(updated, null, 2) }))
                            } catch {}
                          }}
                          className="inline-flex items-center gap-1 h-6 px-2 rounded text-[11px] font-medium text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition-colors"
                        >
                          <Lock className="w-3 h-3" /> Sign
                        </button>
                      )}
                    </div>
                  </div>
                  <CodeEditor
                    value={drafts[ep.id] ?? ''}
                    onChange={v => setDrafts(d => ({ ...d, [ep.id]: v }))}
                    minRows={14}
                  />
                </div>
              )}

              {ep.defaultBody === null && !ep.params.some(p => p.in === 'header' || p.in === 'query') && (
                <div className="flex items-center justify-center py-16 text-[var(--text-4)] text-[13px]">
                  No request body or parameters.
                </div>
              )}
            </div>
          )}

          {/* ── Response tab ── */}
          {tab === 'response' && (
            <div className="flex flex-col h-full min-h-[300px]">
              {!result && !running && (
                <div className="flex flex-col items-center justify-center flex-1 gap-2 text-[var(--text-4)] py-16">
                  <ChevronRight className="w-8 h-8 opacity-20" />
                  <p className="text-[13px]">Hit <strong>Send</strong> to execute the request</p>
                </div>
              )}

              {running && (
                <div className="flex flex-col items-center justify-center flex-1 gap-3 text-[var(--text-3)] py-16">
                  <div className="flex gap-1.5">
                    {[0, 1, 2].map(i => (
                      <span key={i} className="w-2 h-2 rounded-full bg-[var(--red)] animate-bounce" style={{ animationDelay: `${i * 150}ms` }} />
                    ))}
                  </div>
                  <p className="text-[12px]">Waiting for response…</p>
                </div>
              )}

              {result && !running && (
                <div className="flex flex-col flex-1 min-h-0">
                  {/* Response meta bar */}
                  <div className="shrink-0 flex items-center gap-3 px-4 py-2 bg-[var(--surface-2)] border-b border-[var(--border)]">
                    <StatusBadge code={result.status} />
                    <span className="text-[12px] font-semibold text-[var(--text)]">{result.statusText}</span>
                    <span className="text-[11px] text-[var(--text-4)] font-mono ml-auto">{result.timeMs} ms</span>
                    <CopyBtn text={typeof result.body === 'string' ? result.body : JSON.stringify(result.body, null, 2)} label="Copy body" />
                  </div>

                  {/* Response body */}
                  <pre
                    className="flex-1 m-0 p-5 bg-slate-950 font-mono text-[12px] leading-[1.6] overflow-auto"
                    dangerouslySetInnerHTML={{
                      __html: highlight(
                        typeof result.body === 'string'
                          ? result.body
                          : JSON.stringify(result.body, null, 2),
                      ),
                    }}
                  />

                  {/* Response headers (collapsible) */}
                  <ResponseHeaders headers={result.headers} />

                  {/* Quick-copy paymentToken */}
                  {typeof result.body === 'object' && result.body !== null && 'token' in result.body && result.status === 200 && (
                    <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2 bg-slate-900 border-t border-slate-800">
                      <span className="text-[11px] font-semibold text-emerald-400">paymentToken ready</span>
                      <CopyBtn text={String((result.body as Record<string, unknown>).token)} label="Copy token" />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* Collapsible response headers strip */
function ResponseHeaders({ headers }: { headers: Record<string, string> }) {
  const [open, setOpen] = useState(false)
  const entries = Object.entries(headers)
  if (!entries.length) return null
  return (
    <div className="shrink-0 border-t border-slate-800 bg-slate-950">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-2 text-[11px] text-slate-400 hover:text-slate-200 transition-colors"
      >
        <span className="font-semibold uppercase tracking-wider">Response Headers ({entries.length})</span>
        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
      </button>
      {open && (
        <div className="px-4 pb-3 font-mono text-[11px] leading-[1.7] divide-y divide-slate-800">
          {entries.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-0.5">
              <span className="text-[var(--red)] shrink-0">{k}</span>
              <span className="text-slate-300 truncate text-right">{v}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
