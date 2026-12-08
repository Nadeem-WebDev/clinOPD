import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, HeartPulse, Phone, UserRound } from 'lucide-react'
import Button from './Button.jsx'
import FormField from './FormField.jsx'
import FormSection, { FormActions } from './FormSection.jsx'
import { patientFormSchema, GENDERS, BLOOD_GROUPS } from '../schemas/patient.js'

const inputClass = 'form-input'

export default function PatientForm({ defaultValues, onSubmit, submitLabel, serverError }) {
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(patientFormSchema),
    defaultValues: { ageSource: 'dob', dob: '', age: '', ...defaultValues },
  })
  const ageSource = watch('ageSource')

  const selectAgeSource = (source) => {
    setValue('ageSource', source, { shouldDirty: true, shouldValidate: true })
    setValue(source === 'dob' ? 'age' : 'dob', '', {
      shouldDirty: true,
      shouldValidate: true,
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          {serverError}
        </div>
      )}

      <FormSection icon={UserRound} title="Personal details" description="Who the patient is.">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField name="fullName" label="Full name" error={errors.fullName}>
            <input className={inputClass} {...register('fullName')} />
          </FormField>
          <FormField name="phone" label="Phone" error={errors.phone}>
            <input type="tel" className={inputClass} {...register('phone')} />
          </FormField>
          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="form-label">Age information</legend>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                <input
                  type="radio"
                  value="dob"
                  className="accent-blue-600"
                  checked={ageSource === 'dob'}
                  {...register('ageSource')}
                  onChange={() => selectAgeSource('dob')}
                />
                Date of birth
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                <input
                  type="radio"
                  value="age"
                  className="accent-blue-600"
                  checked={ageSource === 'age'}
                  {...register('ageSource')}
                  onChange={() => selectAgeSource('age')}
                />
                Age only
              </label>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Choose one. Use age only when the date of birth is unknown.
            </p>
            {ageSource === 'both' && (
              <p className="text-sm text-amber-700 dark:text-amber-300">
                This existing record has both values. Choose which one to keep before saving.
              </p>
            )}
            {errors.ageSource && (
              <p className="text-sm text-red-600 dark:text-red-400">{errors.ageSource.message}</p>
            )}
          </fieldset>
          {ageSource === 'both' ? null : ageSource === 'age' ? (
            <FormField name="age" label="Age (years)" error={errors.age}>
              <input type="number" min="0" max="150" className={inputClass} {...register('age')} />
            </FormField>
          ) : (
            <FormField name="dob" label="Date of birth" error={errors.dob}>
              <input type="date" className={inputClass} {...register('dob')} />
            </FormField>
          )}
          <FormField name="gender" label="Gender" error={errors.gender}>
            <select className={inputClass} {...register('gender')}>
              {GENDERS.map((g) => (
                <option key={g} value={g}>
                  {g[0].toUpperCase() + g.slice(1)}
                </option>
              ))}
            </select>
          </FormField>
          <FormField name="bloodGroup" label="Blood group" error={errors.bloodGroup}>
            <select className={inputClass} {...register('bloodGroup')}>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg === 'unknown' ? 'Unknown' : bg}
                </option>
              ))}
            </select>
          </FormField>
        </div>
      </FormSection>

      <FormSection
        icon={Phone}
        title="Contact"
        description="How to reach the patient, and who to call in an emergency."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField name="email" label="Email" error={errors.email}>
            <input type="email" className={inputClass} {...register('email')} />
          </FormField>
          <FormField name="address" label="Address" error={errors.address}>
            <input className={inputClass} {...register('address')} />
          </FormField>
          <FormField name="emergencyContactName" label="Emergency contact name" error={errors.emergencyContactName}>
            <input className={inputClass} {...register('emergencyContactName')} />
          </FormField>
          <FormField name="emergencyContactPhone" label="Emergency contact phone" error={errors.emergencyContactPhone}>
            <input type="tel" className={inputClass} {...register('emergencyContactPhone')} />
          </FormField>
        </div>
      </FormSection>

      <FormSection
        icon={HeartPulse}
        title="Medical information"
        description="What the doctor should know before seeing the patient."
      >
        <div className="space-y-4">
          <FormField name="allergies" label="Allergies (comma-separated)" error={errors.allergies}>
            <input className={inputClass} placeholder="Penicillin, Peanuts" {...register('allergies')} />
          </FormField>
          <FormField name="medicalConditions" label="Existing medical conditions (comma-separated)" error={errors.medicalConditions}>
            <input className={inputClass} placeholder="Diabetes, Hypertension" {...register('medicalConditions')} />
          </FormField>
          <FormField name="medicalHistory" label="Basic medical history" error={errors.medicalHistory}>
            <textarea rows={3} className={inputClass} {...register('medicalHistory')} />
          </FormField>
          <FormField name="notes" label="Notes" error={errors.notes}>
            <textarea rows={2} className={inputClass} {...register('notes')} />
          </FormField>
        </div>
      </FormSection>

      <FormActions>
        <Button type="submit" loading={isSubmitting}>
          {submitLabel}
        </Button>
      </FormActions>
    </form>
  )
}
