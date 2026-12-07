import { jest } from '@jest/globals'
import { drawClinicHeader } from '../src/services/pdf/clinicHeader.js'

function createPdfStub() {
  const calls = { images: [], texts: [] }
  const doc = {
    x: 0,
    y: 0,
    fontSizeValue: 0,
    font() {
      return this
    },
    fontSize(size) {
      this.fontSizeValue = size
      return this
    },
    fillColor() {
      return this
    },
    heightOfString() {
      return this.fontSizeValue
    },
    text(text, x, y) {
      calls.texts.push({ text, x, y })
      this.y = y + this.heightOfString(text)
      return this
    },
    image(image, x, y) {
      calls.images.push({ image, x, y })
      return this
    },
    moveTo() {
      return this
    },
    lineTo() {
      return this
    },
    lineWidth() {
      return this
    },
    strokeColor() {
      return this
    },
    stroke: jest.fn(),
  }
  return { doc, calls }
}

describe('clinic PDF header', () => {
  it('vertically centers the clinic name beside its logo', () => {
    const { doc, calls } = createPdfStub()

    drawClinicHeader(doc, { name: 'Sunrise Clinic' }, Buffer.from('logo'))

    expect(calls.images[0].y).toBe(30)
    expect(calls.texts[0]).toMatchObject({
      text: 'Sunrise Clinic',
      y: 30 + (54 - 17) / 2,
    })
  })

  it('keeps the clinic name at the original top position when no logo is present', () => {
    const { doc, calls } = createPdfStub()

    drawClinicHeader(doc, { name: 'Sunrise Clinic' }, null)

    expect(calls.texts[0].y).toBe(30)
  })
})
