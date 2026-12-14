// What follows a plan-limit refusal (commercial spec §9.4, WS-COM-12): owners and admins are sent to the billing area of
// this workspace, everyone else is told to ask an admin. The remote never decides who may buy: `read:billing` is a UI hint
// and the billing service decides.
import { useHasPermission, useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../../shared/constants/app'
import { useDependencies } from '../../state/dependencies'

export default function UpgradePrompt() {
  const t = useT(APP_ID)
  const { openBilling } = useDependencies()
  const mayBuy = useHasPermission('read', 'billing')
  if (!mayBuy) return <span className="mt-1 block text-xs">{t('list.upgrade.askAdmin')}</span>
  if (!openBilling) return null
  return (
    <button type="button" className="mt-1 block text-xs font-medium underline" onClick={openBilling}>
      {t('list.upgrade.viewPlans')}
    </button>
  )
}
