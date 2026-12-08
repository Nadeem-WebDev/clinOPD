import { describe, expect, it } from 'vitest'
import { fromPatient, patientFormSchema, toPatientPayload, toPatientUpdatePayload } from './patient.js'

const formValues = {
  fullName: 'Rahul Sharma',
  ageSource: 'dob',
  dob: '1990-01-02',
  age: '34',
  gender: 'male',
  phone: '9876543210',
}

describe('patient age information', () => {
  it('rejects form values containing both a date of birth and age', () => {
    expect(patientFormSchema.safeParse(formValues).success).toBe(false)
  })

  it('includes only the selected source and clears the previous source on edit', () => {
    const ageValues = { ...formValues, ageSource: 'age' }

    expect(toPatientPayload(ageValues)).toMatchObject({ age: 34 })
    expect(toPatientPayload(ageValues)).not.toHaveProperty('dob')
    expect(toPatientUpdatePayload(ageValues)).toMatchObject({ age: 34, dob: null })
    expect(toPatientUpdatePayload(formValues)).toMatchObject({ dob: '1990-01-02', age: null })
  })

  it('requires an explicit choice for legacy records with both values', () => {
    expect(fromPatient({ age: 34, dob: '1990-01-02T00:00:00.000Z' })).toMatchObject({
      ageSource: 'both',
      age: '34',
      dob: '1990-01-02',
    })
  })
})
