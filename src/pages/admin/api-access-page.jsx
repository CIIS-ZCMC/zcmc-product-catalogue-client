import { useEffect, useState } from 'react'
import {
  Check,
  CircleAlert,
  Copy,
  ExternalLink,
  KeyRound,
  LoaderCircle,
  Lock,
  Plus,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  Terminal,
  Trash2,
  Webhook,
} from 'lucide-react'
import { toast } from 'sonner'

import { api, API_BASE_URL } from '@/services/api'
import { useAuth } from '@/context/auth-context'
import { formatDate } from '@/lib/product'
import { PageHeader } from '@/components/layout/page-header'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { ListState } from '@/components/products/list-state'

const ENDPOINTS = [
  {
    method: 'GET',
    path: '/v1/health',
    auth: 'Public',
    summary: 'Service health check and active API version metadata.',
  },
  {
    method: 'GET',
    path: '/v1/openapi.json',
    auth: 'Public',
    summary: 'OpenAPI 3.0.3 JSON specification for Swagger UI, Postman, or Insomnia.',
  },
  {
    method: 'GET',
    path: '/v1/products',
    auth: 'API Key',
    summary:
      'Paginated products with search, internal_category_code, category_key, unspsc_code, uom, has_image, and updated_since (ISO-8601) filters.',
  },
  {
    method: 'GET',
    path: '/v1/products/lookup',
    auth: 'API Key',
    summary: 'Exact lookup by erp_item_code, bizbox_item_code, philgeps_code, or stock_card_number query parameter.',
  },
  {
    method: 'GET',
    path: '/v1/products/{id}',
    auth: 'API Key',
    summary: 'Single product with image_url, tech_specs_pdf_url, UNSPSC hierarchy, internal category, and price history.',
  },
  {
    method: 'GET',
    path: '/v1/products/{id}/price-history',
    auth: 'API Key',
    summary: 'Historical unit price changes for a product.',
  },
  {
    method: 'GET',
    path: '/v1/internal-categories',
    auth: 'API Key',
    summary: 'List all ZCMC internal categories with product counts.',
  },
  {
    method: 'GET',
    path: '/v1/categories',
    auth: 'API Key',
    summary: 'Search and paginate UNSPSC categories.',
  },
  {
    method: 'GET',
    path: '/v1/categories/{key}',
    auth: 'API Key',
    summary: 'Retrieve a UNSPSC category node along with ancestors and child categories.',
  },
  {
    method: 'GET',
    path: '/v1/item-units',
    auth: 'API Key',
    summary: 'List standardized ERP Units of Measure (UOM).',
  },
]

function CopyButton({ text, label = 'Copy' }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      toast.success('Copied to clipboard.')
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error('Failed to copy to clipboard.')
    }
  }
  return (
    <Button type="button" variant="outline" size="sm" onClick={copy}>
      {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
      {copied ? 'Copied' : label}
    </Button>
  )
}

export default function ApiAccessPage() {
  const { isAdmin } = useAuth()
  const [clients, setClients] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const [name, setName] = useState('')
  const [systemCode, setSystemCode] = useState('')
  const [description, setDescription] = useState('')
  const [rateLimit, setRateLimit] = useState('120')
  const [allowedIps, setAllowedIps] = useState('')
  const [expiresAt, setExpiresAt] = useState('')

  const [revealedKey, setRevealedKey] = useState(null) // { name, plainKey }
  const [rotating, setRotating] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [actionBusy, setActionBusy] = useState(false)

  const v1BaseUrl = `${API_BASE_URL.replace(/\/+$/, '')}/v1`
  const openApiUrl = `${v1BaseUrl}/openapi.json`

  const loadClients = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.getApiClients()
      setClients(Array.isArray(res?.data) ? res.data : [])
    } catch (err) {
      setError(err?.message || 'Failed to load API clients.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (isAdmin) {
      loadClients()
    }
  }, [isAdmin])

  if (!isAdmin) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <ListState
          role="alert"
          headingLevel={1}
          icon={Lock}
          title="Administrators only"
          description="Issuing and managing external API keys is limited to system administrators."
        />
      </div>
    )
  }

  const openCreate = () => {
    setEditing(null)
    setName('')
    setSystemCode('')
    setDescription('')
    setRateLimit('120')
    setAllowedIps('')
    setExpiresAt('')
    setFormError('')
    setCreateOpen(true)
  }

  const openEdit = (client) => {
    setEditing(client)
    setName(client.name || '')
    setSystemCode(client.system_code || '')
    setDescription(client.description || '')
    setRateLimit(String(client.rate_limit_per_minute ?? 120))
    setAllowedIps(Array.isArray(client.allowed_ips) ? client.allowed_ips.join(', ') : '')
    setExpiresAt(client.expires_at ? client.expires_at.slice(0, 10) : '')
    setFormError('')
    setCreateOpen(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!name.trim()) {
      setFormError('Enter the external system name.')
      return
    }

    const parsedIps = allowedIps
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    const payload = {
      name: name.trim(),
      system_code: systemCode.trim() || null,
      description: description.trim() || null,
      rate_limit_per_minute: Number(rateLimit) || 120,
      allowed_ips: parsedIps.length ? parsedIps : null,
      expires_at: expiresAt ? `${expiresAt}T23:59:59Z` : null,
    }

    setSaving(true)
    try {
      if (editing) {
        const res = await api.updateApiClient(editing.id, payload)
        setClients((prev) => prev.map((c) => (c.id === editing.id ? res.client : c)))
        setCreateOpen(false)
        toast.success('API client updated.')
      } else {
        const res = await api.createApiClient(payload)
        setClients((prev) => [res.client, ...prev])
        setCreateOpen(false)
        setRevealedKey({ name: res.client.name, plainKey: res.plain_text_key })
        toast.success('API key generated.')
      }
    } catch (err) {
      const firstErr = err?.errors ? Object.values(err.errors).flat()[0] : null
      setFormError(firstErr || err?.message || 'Could not save API client.')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (client, checked) => {
    try {
      const res = await api.updateApiClient(client.id, { is_active: checked })
      setClients((prev) => prev.map((c) => (c.id === client.id ? res.client : c)))
      toast.success(checked ? `${client.name} activated.` : `${client.name} deactivated.`)
    } catch (err) {
      toast.error(err?.message || 'Failed to update client status.')
    }
  }

  const handleRotate = async () => {
    if (!rotating) return
    setActionBusy(true)
    try {
      const res = await api.rotateApiClient(rotating.id)
      setClients((prev) => prev.map((c) => (c.id === rotating.id ? res.client : c)))
      setRotating(null)
      setRevealedKey({ name: res.client.name, plainKey: res.plain_text_key })
      toast.success('API key rotated.')
    } catch (err) {
      toast.error(err?.message || 'Could not rotate API key.')
    } finally {
      setActionBusy(false)
    }
  }

  const handleDelete = async () => {
    if (!deleting) return
    setActionBusy(true)
    try {
      await api.deleteApiClient(deleting.id)
      setClients((prev) => prev.filter((c) => c.id !== deleting.id))
      setDeleting(null)
      toast.success('API client deleted and access revoked.')
    } catch (err) {
      toast.error(err?.message || 'Could not delete API client.')
    } finally {
      setActionBusy(false)
    }
  }

  const curlExample = `curl -X GET "${v1BaseUrl}/products?per_page=25" \\\n  -H "X-API-Key: zcmc_api_YOUR_KEY_HERE" \\\n  -H "Accept: application/json"`

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        title="API & integrations"
        description="Manage read-only REST API keys and share endpoints with other ZCMC systems."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <a href={openApiUrl} target="_blank" rel="noreferrer">
                <ExternalLink aria-hidden="true" />
                OpenAPI JSON
              </a>
            </Button>
            <Button onClick={openCreate}>
              <Plus aria-hidden="true" />
              Create API key
            </Button>
          </div>
        }
      />

      <Tabs defaultValue="keys">
        <TabsList>
          <TabsTrigger value="keys">
            <KeyRound aria-hidden="true" />
            API keys ({clients.length})
          </TabsTrigger>
          <TabsTrigger value="docs">
            <Webhook aria-hidden="true" />
            REST API reference
          </TabsTrigger>
        </TabsList>

        <TabsContent value="keys" className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <CircleAlert aria-hidden="true" />
              <AlertTitle>Could not load API clients</AlertTitle>
              <AlertDescription className="flex items-center justify-between gap-2">
                <span>{error}</span>
                <Button variant="outline" size="sm" onClick={loadClients}>
                  <RefreshCw aria-hidden="true" />
                  Retry
                </Button>
              </AlertDescription>
            </Alert>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="text-primary size-5" aria-hidden="true" />
                Registered external systems
              </CardTitle>
              <CardDescription>
                Each system receives a dedicated read-only API key stored as a SHA-256 hash. Keys can be rotated or deactivated anytime without affecting portal users.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="text-muted-foreground flex items-center gap-2 py-8 text-sm">
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  Loading API clients…
                </div>
              ) : clients.length === 0 ? (
                <div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
                  No external systems registered yet. Click <strong>Create API key</strong> to issue credentials for BizBox, PPMP, Stock Card, or another system.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>System</TableHead>
                        <TableHead>Key prefix</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Rate limit</TableHead>
                        <TableHead>Usage</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {clients.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell>
                            <div className="font-medium">{c.name}</div>
                            <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                              {c.system_code && (
                                <Badge variant="outline" className="font-mono text-[11px]">
                                  {c.system_code}
                                </Badge>
                              )}
                              {c.description && <span className="truncate max-w-xs">{c.description}</span>}
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs">{c.key_prefix}…</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Switch
                                checked={Boolean(c.is_active)}
                                onCheckedChange={(checked) => handleToggleActive(c, checked)}
                                aria-label={`Toggle ${c.name} active state`}
                              />
                              {c.is_expired ? (
                                <Badge variant="destructive">Expired</Badge>
                              ) : c.is_active ? (
                                <Badge variant="secondary">Active</Badge>
                              ) : (
                                <Badge variant="outline">Inactive</Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-sm tabular-nums">{c.rate_limit_per_minute}/min</TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            <div>{c.requests_count.toLocaleString()} requests</div>
                            <div>{c.last_used_at ? `Last: ${formatDate(c.last_used_at, true)}` : 'Never used'}</div>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>
                                Edit
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setRotating(c)}
                                title="Rotate API key"
                              >
                                <RotateCw className="size-3.5" aria-hidden="true" />
                                Rotate
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                className="text-destructive hover:text-destructive"
                                onClick={() => setDeleting(c)}
                                aria-label={`Delete ${c.name}`}
                              >
                                <Trash2 className="size-4" aria-hidden="true" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="docs" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Terminal className="text-primary size-5" aria-hidden="true" />
                Connection & authentication
              </CardTitle>
              <CardDescription>
                Share this base URL and authenticate requests with an active API key via <code className="font-mono">X-API-Key</code> or <code className="font-mono">Authorization: Bearer</code>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border p-3 space-y-1.5">
                  <div className="text-muted-foreground text-xs font-medium uppercase">REST API v1 Base URL</div>
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-mono text-xs break-all">{v1BaseUrl}</code>
                    <CopyButton text={v1BaseUrl} />
                  </div>
                </div>
                <div className="rounded-lg border p-3 space-y-1.5">
                  <div className="text-muted-foreground text-xs font-medium uppercase">OpenAPI 3.0 Spec URL</div>
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-mono text-xs break-all">{openApiUrl}</code>
                    <CopyButton text={openApiUrl} />
                  </div>
                </div>
              </div>

              <div className="rounded-lg border p-3 space-y-2 bg-muted/30">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase text-muted-foreground">Example cURL request</span>
                  <CopyButton text={curlExample} />
                </div>
                <pre className="overflow-x-auto font-mono text-xs leading-relaxed">{curlExample}</pre>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Available v1 endpoints</CardTitle>
              <CardDescription>
                All data endpoints are read-only and enforce per-client rate limits and optional IP allowlists.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-24">Method</TableHead>
                      <TableHead className="w-64">Endpoint</TableHead>
                      <TableHead className="w-28">Access</TableHead>
                      <TableHead>Description</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ENDPOINTS.map((ep) => (
                      <TableRow key={ep.path}>
                        <TableCell>
                          <Badge variant="outline" className="font-mono">
                            {ep.method}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{ep.path}</TableCell>
                        <TableCell>
                          <Badge variant={ep.auth === 'Public' ? 'secondary' : 'default'}>{ep.auth}</Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{ep.summary}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Create / Edit API Client Dialog */}
      <Dialog open={createOpen} onOpenChange={(next) => !saving && setCreateOpen(next)}>
        <DialogContent className="sm:max-w-lg">
          <form onSubmit={handleSave} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{editing ? `Edit ${editing.name}` : 'Create API key'}</DialogTitle>
              <DialogDescription>
                {editing
                  ? 'Update system details, rate limit, or IP restrictions.'
                  : 'Issue a read-only API key for another hospital or procurement system.'}
              </DialogDescription>
            </DialogHeader>

            {formError && (
              <Alert variant="destructive">
                <CircleAlert aria-hidden="true" />
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="api-name">System name *</Label>
                <Input
                  id="api-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Hospital Procurement / PPMP System"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="api-code">System code</Label>
                <Input
                  id="api-code"
                  value={systemCode}
                  onChange={(e) => setSystemCode(e.target.value)}
                  placeholder="e.g. PPMP-SYS"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="api-rate">Rate limit (req / min)</Label>
                <Input
                  id="api-rate"
                  type="number"
                  min={10}
                  max={5000}
                  value={rateLimit}
                  onChange={(e) => setRateLimit(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="api-desc">Description</Label>
                <Textarea
                  id="api-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional note about what this integration consumes"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="api-ips">Allowed IPs (optional)</Label>
                <Input
                  id="api-ips"
                  value={allowedIps}
                  onChange={(e) => setAllowedIps(e.target.value)}
                  placeholder="e.g. 192.168.9.10, 10.0.0.5"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="api-expires">Expires on (optional)</Label>
                <Input
                  id="api-expires"
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <LoaderCircle className="animate-spin" aria-hidden="true" />}
                {editing ? 'Save changes' : 'Generate API key'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* One-time Plaintext API Key Reveal Dialog */}
      <Dialog open={Boolean(revealedKey)} onOpenChange={(next) => !next && setRevealedKey(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>API key for {revealedKey?.name}</DialogTitle>
            <DialogDescription>
              Copy this API key now and store it securely in the external system. For security, the full key cannot be displayed again.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/40 p-3">
            <code className="font-mono text-xs break-all select-all">{revealedKey?.plainKey}</code>
            {revealedKey?.plainKey && <CopyButton text={revealedKey.plainKey} />}
          </div>
          <DialogFooter>
            <Button onClick={() => setRevealedKey(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rotate Confirmation */}
      <AlertDialog open={Boolean(rotating)} onOpenChange={(next) => !actionBusy && !next && setRotating(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rotate API key for {rotating?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Rotating issues a new key immediately and invalidates the current key ({rotating?.key_prefix}…). Any system still using the old key will receive 401 Unauthorized.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionBusy}>Cancel</AlertDialogCancel>
            <Button onClick={handleRotate} disabled={actionBusy}>
              {actionBusy && <LoaderCircle className="animate-spin" aria-hidden="true" />}
              Rotate key
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirmation */}
      <AlertDialog open={Boolean(deleting)} onOpenChange={(next) => !actionBusy && !next && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently revokes access for <strong>{deleting?.name}</strong>. Requests using its key will be rejected immediately.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionBusy}>Cancel</AlertDialogCancel>
            <Button variant="destructive" onClick={handleDelete} disabled={actionBusy}>
              {actionBusy && <LoaderCircle className="animate-spin" aria-hidden="true" />}
              Delete key
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
