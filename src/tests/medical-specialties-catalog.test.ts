import assert from 'node:assert/strict'
import { test } from 'node:test'
import { initialMedicalSpecialties } from '../domain/catalogs/medical-specialties'

test('initial specialty catalog preserves the source counts and unambiguous codes', () => {
  const expectedCounts: Record<string, number> = {
    medicina_general: 9,
    pediatria: 12,
    ginecologia_y_obstetricia: 28,
    medicina_interna: 11,
    cardiologia: 15,
    traumatologia_y_ortopedia: 15,
    dermatologia: 15,
    oftalmologia: 15,
    otorrinolaringologia: 17,
    neurologia: 18,
  }
  assert.equal(initialMedicalSpecialties.length, Object.keys(expectedCounts).length)
  assert.equal(new Set(initialMedicalSpecialties.map(specialty => specialty.code)).size, initialMedicalSpecialties.length)

  for (const specialty of initialMedicalSpecialties) {
    assert.ok(Object.prototype.hasOwnProperty.call(expectedCounts, specialty.code), specialty.code)
    assert.ok(specialty.name.trim())
    assert.ok(specialty.sections.length)
    assert.equal(new Set(specialty.sections.map(section => section.code)).size, specialty.sections.length, specialty.code)
    const fields = specialty.sections.flatMap(section => {
      assert.ok(section.name.trim())
      assert.ok(section.fields.length)
      return section.fields
    })
    assert.equal(fields.length, expectedCounts[specialty.code], specialty.code)
    assert.equal(new Set(fields.map(field => field.code)).size, fields.length, specialty.code)
    for (const item of [...specialty.sections, ...fields]) {
      assert.match(item.code, /^[a-z0-9]+(?:_[a-z0-9]+)*$/)
    }
    for (const field of fields) assert.ok(field.label.trim())
  }
})
