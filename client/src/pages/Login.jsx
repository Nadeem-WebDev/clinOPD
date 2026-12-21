import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, ArrowRight, Mail } from 'lucide-react'
import AuthLayout, { AuthAlert, AuthHeading, IconInput } from '../components/AuthLayout.jsx'
import Button from '../components/Button.jsx'
import FormField from '../components/FormField.jsx'
import PasswordInput from '../components/PasswordInput.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { loginSchema } from '../schemas/auth.js'

export default function Login() {
  const { login, isLoggingIn, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const {
    register,
    handleSubmit,
    formState: { errors },
    setError,
  } = useForm({ resolver: zodResolver(loginSchema) })

  // Already signed in (e.g. back button to /login) - just move along.
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />
  }

  const onSubmit = async (values) => {
    try {
      await login(values)
      navigate(location.state?.from?.pathname ?? '/dashboard', { replace: true })
    } catch (err) {
      setError('root', {
        message:
          err.response?.data?.message ?? 'Something went wrong. Please try again.',
      })
    }
  }

  return (
    <AuthLayout
      footer={
        <>
          Setting up a new clinic?{' '}
          <Link
            to="/register-clinic"
            className="font-semibold text-blue-600 hover:text-blue-700 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
          >
            Create your clinic
          </Link>
        </>
      }
    >
      <AuthHeading title="Welcome back" subtitle="Sign in to your clinic to pick up where you left off." />

      {errors.root && <AuthAlert icon={AlertTriangle}>{errors.root.message}</AuthAlert>}

      <form className="space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
        <FormField name="email" label="Email" error={errors.email}>
          <IconInput
            icon={Mail}
            type="email"
            autoComplete="email"
            placeholder="you@clinic.com"
            {...register('email')}
          />
        </FormField>
        <div>
          <FormField name="password" label="Password" error={errors.password}>
            <PasswordInput
              withIcon
              autoComplete="current-password"
              placeholder="Your password"
              {...register('password')}
            />
          </FormField>
          <div className="mt-2 flex justify-end">
            <Link
              to="/forgot-password"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
            >
              Forgot password?
            </Link>
          </div>
        </div>
        <p className="rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-xs leading-relaxed text-gray-600 dark:border-gray-800 dark:bg-gray-900/70 dark:text-gray-400">
          By signing in and using clinOPD, you agree to our{' '}
          <Link
            to="/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            Terms &amp; Conditions
          </Link>{' '}
          and{' '}
          <Link
            to="/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            Privacy Policy
          </Link>
          , including clinical documentation responsibility and clinic data rules.
        </p>
        <Button type="submit" className="w-full py-2.5" loading={isLoggingIn}>
          Sign in
          {!isLoggingIn && <ArrowRight size={16} aria-hidden="true" />}
        </Button>
      </form>
    </AuthLayout>
  )
}
