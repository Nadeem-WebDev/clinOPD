import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Mail, ShieldCheck } from 'lucide-react'
import AuthLayout, {
  AuthAlert,
  AuthHeading,
  IconInput,
} from '../../components/AuthLayout.jsx'
import PasswordInput from '../../components/PasswordInput.jsx'
import Button from '../../components/Button.jsx'
import FormField from '../../components/FormField.jsx'
import { getPlatformMe, platformLogin } from '../../api/platform.js'
import { loginSchema } from '../../schemas/auth.js'

// Sign-in for clinOPD's own team - not for clinics. Accounts come from
// `npm run create-platform-admin`; there is no signup link on purpose.
export default function PlatformLogin() {
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const { data: admin } = useQuery({
    queryKey: ['platform', 'me'],
    queryFn: getPlatformMe,
    retry: false,
  })
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema) })

  if (admin) return <Navigate to="/platform" replace />

  const onSubmit = async (values) => {
    try {
      const signedIn = await platformLogin(values)
      queryClient.setQueryData(['platform', 'me'], signedIn)
      navigate(location.state?.from?.pathname ?? '/platform', { replace: true })
    } catch (err) {
      setError('root', {
        message:
          err.response?.data?.message ??
          'Something went wrong. Please try again.',
      })
    }
  }

  return (
    <AuthLayout panel="platform">
      <AuthHeading
        icon={ShieldCheck}
        title="clinOPD Platform"
        subtitle="Sign in to manage clinics"
      />

      {errors.root && (
        <AuthAlert icon={AlertTriangle}>{errors.root.message}</AuthAlert>
      )}

      <form className="space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
        <FormField name="email" label="Email" error={errors.email}>
          <IconInput
            icon={Mail}
            type="email"
            autoComplete="email"
            {...register('email')}
          />
        </FormField>
        <FormField name="password" label="Password" error={errors.password}>
          <PasswordInput
            withIcon
            autoComplete="current-password"
            {...register('password')}
          />
        </FormField>
        <Button type="submit" className="w-full py-2.5" loading={isSubmitting}>
          Sign in
        </Button>
      </form>
    </AuthLayout>
  )
}
