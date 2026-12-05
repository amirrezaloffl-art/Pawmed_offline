import { useEffect, useState } from 'react'
import { BookmarkPlus } from 'lucide-react'
import { api } from '../../lib/api.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { Button } from '../../components/Button.jsx'
import { Select } from '../../components/Field.jsx'
import { cachedTemplates, loadTemplates, onTemplates } from './snippets.js'

const isFilled = (v) => (Array.isArray(v) ? v.length > 0 : v != null && v !== '')

/**
 * Apply a saved form template to a record editor, or save the current form as one.
 * scope = department key ("surgery", "radiology:xray", "internal", lab test id…).
 * Line items (services/consumables) are copied too, so a template can carry a standard bill.
 */
export function TemplatePicker({ scope, data, onApply }) {
  const { t } = usePrefs()
  const [list, setList] = useState(() => cachedTemplates().filter((x) => x.scope === scope))
  useEffect(() => {
    const pick = (rows) => setList(rows.filter((x) => x.scope === scope))
    loadTemplates().then(pick)
    return onTemplates(pick)
  }, [scope])

  function apply(id) {
    const tpl = list.find((x) => String(x.id) === String(id))
    if (!tpl) return
    const hasData = Object.values(data || {}).some(isFilled)
    if (hasData && !window.confirm(t('Fill the form from “{name}”? Fields in the template replace what is typed now.', { name: tpl.name }))) return
    onApply({ ...(data || {}), ...(tpl.fields || {}) })
  }

  async function saveAs() {
    const name = window.prompt(t('Template name'))
    if (!name || !name.trim()) return
    const fields = Object.fromEntries(Object.entries(data || {}).filter(([, v]) => isFilled(v)))
    await api.post('/templates', { scope, name: name.trim(), fields })
    loadTemplates(true)
  }

  return (
    <div className="flex items-center gap-1.5">
      <Select aria-label={t('Apply template')} value="" onChange={(e) => apply(e.target.value)} className="h-8! w-auto! min-w-[9rem] text-sm" disabled={!list.length}>
        <option value="">{list.length ? t('Apply template…') : t('No templates')}</option>
        {list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </Select>
      <Button size="sm" variant="ghost" icon={BookmarkPlus} onClick={saveAs} title={t('Save as template')} aria-label={t('Save as template')} />
    </div>
  )
}
