import { useEffect, useState } from 'react'
import { Save, Check } from 'lucide-react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Card } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { Field, Input, Select, SegmentedControl } from '../../components/Field.jsx'
import { Spinner } from '../../components/Feedback.jsx'
import { Notice } from '../../components/Feedback.jsx'
import { useCurrentUser } from '../../lib/user.jsx'
import { BackupCard } from './BackupCard.jsx'
import { SnapshotsCard } from './SnapshotsCard.jsx'
import { BranchesCard } from './BranchesCard.jsx'
import { SyncCard } from './SyncCard.jsx'

export default function Settings() {
  usePageMeta('Settings', [{ label: 'Settings' }])
  const settings = useApi('/settings')
  const { theme, setTheme, calendar, setCalendar, t, lang, setLang } = usePrefs()
  const { can } = useCurrentUser()
  const canManage = can('manage_settings')

  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [err, setErr] = useState('')
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setSaved(false) }

  useEffect(() => {
    if (!settings.data) return
    const s = settings.data
    setForm({
      clinicName: s.clinicName || '', clinicAddress: s.clinicAddress || '', clinicPhone: s.clinicPhone || '',
      currency: s.currency || 'Toman',
      lowStockThreshold: s.lowStockThreshold ?? 5, expiryAlertDays: s.expiryAlertDays ?? 30,
      defaultFollowupValue: s.defaultFollowupValue ?? 1, defaultFollowupUnit: s.defaultFollowupUnit || 'week',
      calendarDefaultLocale: s.calendarDefaultLocale || 'jalali',
    })
  }, [settings.data])

  async function save() {
    setSaving(true); setErr('')
    try {
      await api.put('/settings', {
        clinicName: form.clinicName.trim() || 'PawMed',
        clinicAddress: form.clinicAddress.trim() || null,
        clinicPhone: form.clinicPhone.trim() || null,
        currency: form.currency,
        lowStockThreshold: parseInt(form.lowStockThreshold, 10) || 0,
        expiryAlertDays: parseInt(form.expiryAlertDays, 10) || 0,
        defaultFollowupValue: parseInt(form.defaultFollowupValue, 10) || 0,
        defaultFollowupUnit: form.defaultFollowupUnit,
        calendarDefaultLocale: form.calendarDefaultLocale,
      })
      await settings.reload()
      setSaved(true)
    } catch (e) { setErr(e.message) } finally { setSaving(false) }
  }

  return (
    <div className="anim-fade">
      <PageHeader title="Settings" subtitle="Clinic details, defaults and appearance" />

      {settings.error ? <LoadError error={settings.error} onRetry={settings.reload} /> : settings.loading || !form ? <Spinner /> : (
        <div className="mx-auto grid max-w-3xl gap-4">
          {!canManage && <Notice tone="info">{t('Only admins can change clinic settings. You can still set your own appearance below.')}</Notice>}
          {canManage && <>
          <Card className="p-5" data-tour="settings-clinic">
            <SectionTitle>Clinic</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Clinic name" className="sm:col-span-2"><Input value={form.clinicName} onChange={(e) => set('clinicName', e.target.value)} /></Field>
              <Field label="Address" className="sm:col-span-2"><Input value={form.clinicAddress} onChange={(e) => set('clinicAddress', e.target.value)} /></Field>
              <Field label="Phone"><Input value={form.clinicPhone} onChange={(e) => set('clinicPhone', e.target.value)} dir="ltr" inputMode="tel" /></Field>
              <Field label="Currency"><Input value={form.currency} onChange={(e) => set('currency', e.target.value)} /></Field>
            </div>
          </Card>

          <Card className="p-5" data-tour="settings-alerts">
            <SectionTitle>Inventory alerts</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Low-stock threshold" hint="Flag items at or below this quantity"><Input numeric value={form.lowStockThreshold} onChange={(e) => set('lowStockThreshold', e.target.value)} /></Field>
              <Field label="Expiry alert" unit="days ahead"><Input numeric value={form.expiryAlertDays} onChange={(e) => set('expiryAlertDays', e.target.value)} /></Field>
            </div>
          </Card>

          <Card className="p-5" data-tour="settings-defaults">
            <SectionTitle>Defaults</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Default follow-up interval"><Input numeric value={form.defaultFollowupValue} onChange={(e) => set('defaultFollowupValue', e.target.value)} /></Field>
              <Field label="Unit">
                <Select value={form.defaultFollowupUnit} onChange={(e) => set('defaultFollowupUnit', e.target.value)}>
                  <option value="day">{t('Day(s)')}</option><option value="week">{t('Week(s)')}</option><option value="month">{t('Month(s)')}</option>
                </Select>
              </Field>
              <Field label="Default calendar" hint="Used for new devices">
                <Select value={form.calendarDefaultLocale} onChange={(e) => set('calendarDefaultLocale', e.target.value)}>
                  <option value="jalali">{t('Solar')}</option><option value="gregorian">{t('Gregorian')}</option>
                </Select>
              </Field>
            </div>
          </Card>

          {err && <Notice tone="error">{err}</Notice>}
          <div className="flex items-center justify-end gap-3" data-tour="settings-save">
            {saved && <span className="inline-flex items-center gap-1.5 text-sm text-sev-normal"><Check size={16} /> {t('Saved')}</span>}
            <Button icon={Save} onClick={save} disabled={saving}>{saving ? t('Saving…') : t('Save settings')}</Button>
          </div>

          <BackupCard lastBackupAt={settings.data?.lastBackupAt} onBackup={() => settings.reload()} />
          <SyncCard />
          <BranchesCard />
          <SnapshotsCard />
          </>}

          <Card className="p-5" data-tour="settings-appearance">
            <SectionTitle>Appearance (this device)</SectionTitle>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
              <div>
                <div className="mb-1.5 text-micro font-medium text-ink-450">{t('Language')}</div>
                <SegmentedControl value={lang} onChange={setLang} label="Language" size="sm"
                  items={[{ value: 'en', label: 'English' }, { value: 'fa', label: 'فارسی' }]} />
              </div>
              <div>
                <div className="mb-1.5 text-micro font-medium text-ink-450">{t('Theme')}</div>
                <SegmentedControl value={theme} onChange={setTheme} label="Theme" size="sm"
                  items={[{ value: 'vision', label: 'Vision' }, { value: 'light', label: 'Light' }]} />
              </div>
              <div>
                <div className="mb-1.5 text-micro font-medium text-ink-450">{t('Calendar')}</div>
                <SegmentedControl value={calendar} onChange={setCalendar} label="Calendar" size="sm"
                  items={[{ value: 'jalali', label: 'Solar' }, { value: 'gregorian', label: 'Gregorian' }]} />
              </div>
            </div>
            <p className="mt-3 text-caption text-ink-450">{t('Theme and calendar are remembered on this browser. The default calendar above applies to devices that haven’t chosen one.')}</p>
          </Card>
        </div>
      )}
    </div>
  )
}

function SectionTitle({ children }) {
  const { t } = usePrefs()
  return <div className="mb-4 border-b border-line pb-2 text-caption font-medium uppercase tracking-wide text-ink-450">{typeof children === 'string' ? t(children) : children}</div>
}
