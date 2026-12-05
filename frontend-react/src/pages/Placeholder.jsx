import { Hammer } from 'lucide-react'
import { usePageMeta } from '../shell/crumbs.jsx'
import { PageHeader } from '../components/PageHeader.jsx'
import { EmptyState } from '../components/Feedback.jsx'
import { Button } from '../components/Button.jsx'

// Generic section stub while each area is rebuilt on the new shell.
export default function Placeholder({ title, crumbs, hint }) {
  usePageMeta(title, crumbs || [{ label: title }])
  return (
    <div className="anim-fade">
      <PageHeader title={title} />
      <div className="glass p-6">
        <EmptyState
          icon={Hammer}
          title={`${title} — being rebuilt`}
          hint={hint || 'This section will be rebuilt on the new interface next. The design system and shell are already in place.'}
          action={<Button to="/" variant="secondary">Back to dashboard</Button>}
        />
      </div>
    </div>
  )
}
