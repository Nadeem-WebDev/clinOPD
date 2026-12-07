import { describe, expect, it } from 'vitest'
import { fromConsultation, toConsultationPayload } from './consultation.js'

describe('consultation note consolidation', () => {
  it('keeps legacy symptoms and doctor notes when loading and saving the compact form', () => {
    const formValues = fromConsultation({
      chiefComplaint: 'Fever',
      symptoms: 'Cough for three days',
      examinationNotes: 'Chest clear',
      doctorNotes: 'Review if symptoms worsen',
      diagnosis: 'Viral fever',
      treatmentPlan: 'Rest and fluids',
    })

    expect(formValues).toMatchObject({
      chiefComplaint: 'Fever\n\nSymptoms: Cough for three days',
      examinationNotes: 'Chest clear\n\nDoctor notes: Review if symptoms worsen',
      diagnosis: 'Viral fever',
      treatmentPlan: 'Rest and fluids',
    })
    expect(formValues).not.toHaveProperty('symptoms')
    expect(formValues).not.toHaveProperty('doctorNotes')

    expect(toConsultationPayload(formValues)).toMatchObject({
      chiefComplaint: 'Fever\n\nSymptoms: Cough for three days',
      examinationNotes: 'Chest clear\n\nDoctor notes: Review if symptoms worsen',
      symptoms: '',
      doctorNotes: '',
    })
  })
})
