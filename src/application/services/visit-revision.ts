import { createHash } from 'node:crypto'

// Content revision covers the complete clinical response, including module data and vitals.
export const visitRevision = (value: unknown): string => {
  const stable = (input: any): any => {
    if (Array.isArray(input)) return input.map(stable)
    if (input && typeof input === 'object') return Object.fromEntries(
      Object.keys(input).sort().map(key => [key, stable(input[key])]))
    return input
  }
  return createHash('sha256').update(JSON.stringify(stable(JSON.parse(JSON.stringify(value))))).digest('hex')
}

export const visitConflict = () => Object.assign(new Error(
  'Otro usuario actualizo esta consulta. Tus cambios no se guardaron ni se descartaron. Revisa la version actual antes de volver a guardar.'
), { name: 'visit_conflict', code: 'VISIT_CONFLICT' })
