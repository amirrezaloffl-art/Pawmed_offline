import { useState } from 'react'
import { Plus, Users } from 'lucide-react'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { useCurrentUser, ROLE_LABEL } from '../../lib/user.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Button } from '../../components/Button.jsx'
import { Card } from '../../components/Card.jsx'
import { DataTable } from '../../components/DataTable.jsx'
import { EmptyState, Spinner, Notice } from '../../components/Feedback.jsx'
import { UserModal } from './UserModal.jsx'

const ROLE_TONE = {
  admin: { color: 'var(--action-ink)', bg: 'var(--info-bg)' },
  vet: { color: 'var(--sev-normal)', bg: 'rgba(92, 194, 142, 0.15)' },
  nurse: { color: 'var(--sev-moderate)', bg: 'rgba(239, 139, 80, 0.15)' },
  receptionist: { color: 'var(--ink-600)', bg: 'var(--surface-sunken)' },
}
function RoleBadge({ role }) {
  const { t } = usePrefs()
  const tone = ROLE_TONE[role] || ROLE_TONE.receptionist
  return <span className="inline-flex h-6 items-center rounded-full px-2.5 text-caption font-medium" style={{ color: tone.color, background: tone.bg }}>{t(ROLE_LABEL[role] || role)}</span>
}

export default function UsersList() {
  usePageMeta('Team', [{ label: 'Team' }])
  const { t } = usePrefs()
  const { isAdmin, user: me } = useCurrentUser()
  const users = useApi(isAdmin ? '/users' : null)
  const [editing, setEditing] = useState(null) // member | 'new'

  if (!isAdmin) {
    return (
      <div className="anim-fade">
        <PageHeader title="Team" />
        <Notice tone="warn" title={t('Admins only')}>{t('You need an admin account to manage the team.')}</Notice>
      </div>
    )
  }

  const rows = users.data || []

  return (
    <div className="anim-fade">
      <PageHeader title="Team" subtitle="Manage who can sign in and what they can do"
        actions={<Button icon={Plus} onClick={() => setEditing('new')}>Add member</Button>} />

      <Card className="p-2" data-tour="users-table">
        {users.loading ? <Spinner /> : users.error ? <LoadError error={users.error} onRetry={users.reload} /> : (
          <DataTable
            dim={users.refreshing}
            rows={rows}
            onRowClick={(u) => setEditing(u)}
            rowLabel={(u) => u.displayName || u.username}
            empty={<EmptyState icon={Users} title="No team members yet." />}
            columns={[
              { key: 'displayName', label: 'Name', primary: true,
                render: (u) => (
                  <div>
                    <div className="font-medium text-ink-900">{u.displayName || u.username}{me && u.id === me.id && <span className="ms-2 text-caption text-ink-450">{t('(you)')}</span>}</div>
                    <div className="text-caption text-ink-450 tnum">{u.username}</div>
                  </div>
                ) },
              { key: 'role', label: 'Role', render: (u) => <RoleBadge role={u.role} /> },
              { key: 'isActive', label: 'Status', sortable: false,
                render: (u) => u.isActive
                  ? <span className="text-caption text-sev-normal">{t('Active')}</span>
                  : <span className="text-caption text-ink-450">{t('Inactive')}</span> },
            ]}
          />
        )}
      </Card>

      {editing && (
        <UserModal open member={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); users.reload() }} />
      )}
    </div>
  )
}
