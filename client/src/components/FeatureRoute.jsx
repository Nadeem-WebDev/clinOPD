import { Link, Outlet } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Lock } from 'lucide-react'
import { getClinicSettings } from '../api/clinic.js'
import LoadingState from './LoadingState.jsx'
import EmptyState from './EmptyState.jsx'
import Button from './Button.jsx'

// Route guard for platform-controlled clinic feature flags (e.g. WhatsApp CRM).
// Reuses the same ['clinic', 'settings'] query key as AppLayout, so there is
// no extra network round trip when navigating inside the app.
export default function FeatureRoute({
  feature,
  title = 'Feature not enabled',
  description = "This feature is not enabled for your clinic workspace yet. Contact clinOPD support if you'd like early access.",
}) {
  const { data: clinic, isLoading } = useQuery({
    queryKey: ['clinic', 'settings'],
    queryFn: getClinicSettings,
    staleTime: 5 * 60 * 1000,
  })

  if (isLoading) return <LoadingState label="Loading…" />

  if (clinic?.features?.[feature] !== true) {
    return (
      <EmptyState
        icon={Lock}
        title={title}
        description={description}
        action={
          <Link to="/dashboard">
            <Button variant="secondary">Back to Dashboard</Button>
          </Link>
        }
      />
    )
  }

  return <Outlet />
}
