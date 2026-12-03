import { createHash } from 'node:crypto'

// Template labels/layout can evolve without changing any saved clinical answer.
// Keep specialty identity and answers in the revision, but exclude display definitions.
export const visitRevision = (value: unknown): string => {
  const stable = (input: any): any => {
    if (Array.isArray(input)) return input.map(stable)
    if (input && typeof input === 'object') return Object.fromEntries(
      Object.keys(input).sort().map(key => [key, stable(input[key])]))
    return input
  }
  const content = JSON.parse(JSON.stringify(value))
  if (content?.specialty && typeof content.specialty === 'object') {
    content.specialty = { code: content.specialty.code, values: content.specialty.values }
  }
  return createHash('sha256').update(JSON.stringify(stable(content))).digest('hex')
}

export const visitConflict = () => Object.assign(new Error(
  'Otro usuario actualizo esta consulta. Tus cambios no se guardaron ni se descartaron. Revisa la version actual antes de volver a guardar.'
), { name: 'visit_conflict', code: 'VISIT_CONFLICT' })


export const visitReloadRequired = () => Object.assign(new Error(
  'Esta pagina o borrador no tiene una version valida de la consulta. Tus cambios se conservan. Copialos antes de cargar la version actual y volver a guardarlos.'
), { name: 'visit_conflict', code: 'VISIT_RELOAD_REQUIRED' })
