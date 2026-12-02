import { upgradeSpecialty } from './specialty-template-revisions'

/** Initial source catalog. Codes identify specialties, sections and fields across
 * revisions; do not regenerate them when display names change.
 * The source does not specify types, units or validation rules. */
export interface SpecialtyFieldDefinition {
  readonly code: string
  readonly label: string
}

export interface SpecialtySectionDefinition {
  readonly code: string
  readonly name: string
  readonly fields: readonly SpecialtyFieldDefinition[]
}

export interface MedicalSpecialtyDefinition {
  readonly code: string
  readonly name: string
  readonly sections: readonly SpecialtySectionDefinition[]
}

export const initialMedicalSpecialties: readonly MedicalSpecialtyDefinition[] = [
  {
    "code": "medicina_general",
    "name": "Medicina General",
    "sections": [
      {
        "code": "evaluacion_general",
        "name": "Evaluación general",
        "fields": [
          {
            "code": "caracteristicas_del_dolor",
            "label": "Características del dolor"
          },
          {
            "code": "estado_de_hidratacion",
            "label": "Estado de hidratación"
          },
          {
            "code": "estado_general",
            "label": "Estado general"
          },
          {
            "code": "hallazgos_respiratorios",
            "label": "Hallazgos respiratorios"
          },
          {
            "code": "hallazgos_cardiovasculares",
            "label": "Hallazgos cardiovasculares"
          },
          {
            "code": "hallazgos_abdominales",
            "label": "Hallazgos abdominales"
          },
          {
            "code": "hallazgos_neurologicos_basicos",
            "label": "Hallazgos neurológicos básicos"
          }
        ]
      },
      {
        "code": "plan",
        "name": "Plan",
        "fields": [
          {
            "code": "signos_de_alarma",
            "label": "Signos de alarma"
          },
          {
            "code": "incapacidad_medica_si_aplica",
            "label": "Incapacidad médica (si aplica)"
          }
        ]
      }
    ]
  },
  {
    "code": "pediatria",
    "name": "Pediatría",
    "sections": [
      {
        "code": "antecedentes_perinatales",
        "name": "Antecedentes perinatales",
        "fields": [
          {
            "code": "edad_gestacional_al_nacer",
            "label": "Edad gestacional al nacer"
          },
          {
            "code": "tipo_de_parto",
            "label": "Tipo de parto"
          },
          {
            "code": "peso_al_nacer",
            "label": "Peso al nacer"
          },
          {
            "code": "complicaciones_neonatales",
            "label": "Complicaciones neonatales"
          }
        ]
      },
      {
        "code": "crecimiento_y_nutricion",
        "name": "Crecimiento y nutrición",
        "fields": [
          {
            "code": "peso_para_la_edad",
            "label": "Peso para la edad"
          },
          {
            "code": "talla_o_longitud_para_la_edad",
            "label": "Talla o longitud para la edad"
          },
          {
            "code": "perimetro_cefalico_segun_edad",
            "label": "Perímetro cefálico (según edad)"
          },
          {
            "code": "curvas_de_crecimiento_puntaje_z",
            "label": "Curvas de crecimiento / puntaje Z"
          },
          {
            "code": "tipo_de_alimentacion",
            "label": "Tipo de alimentación"
          }
        ]
      },
      {
        "code": "desarrollo_y_prevencion",
        "name": "Desarrollo y prevención",
        "fields": [
          {
            "code": "hitos_del_desarrollo",
            "label": "Hitos del desarrollo"
          },
          {
            "code": "estado_de_vacunacion",
            "label": "Estado de vacunación"
          },
          {
            "code": "antecedentes_de_enfermedades_infantiles",
            "label": "Antecedentes de enfermedades infantiles"
          }
        ]
      }
    ]
  },
  {
    "code": "ginecologia_y_obstetricia",
    "name": "Ginecología y Obstetricia",
    "sections": [
      {
        "code": "historia_ginecologica",
        "name": "Historia ginecológica",
        "fields": [
          {
            "code": "edad_de_menarquia",
            "label": "Edad de menarquia"
          },
          {
            "code": "fecha_de_ultima_menstruacion",
            "label": "Fecha de última menstruación"
          },
          {
            "code": "regularidad_del_ciclo",
            "label": "Regularidad del ciclo"
          },
          {
            "code": "duracion_del_ciclo",
            "label": "Duración del ciclo"
          },
          {
            "code": "metodo_anticonceptivo",
            "label": "Método anticonceptivo"
          },
          {
            "code": "antecedentes_de_citologia_vph",
            "label": "Antecedentes de citología / VPH"
          },
          {
            "code": "antecedentes_ginecologicos_relevantes",
            "label": "Antecedentes ginecológicos relevantes"
          }
        ]
      },
      {
        "code": "historia_obstetrica",
        "name": "Historia obstétrica",
        "fields": [
          {
            "code": "numero_de_gestaciones",
            "label": "Número de gestaciones"
          },
          {
            "code": "partos_vaginales",
            "label": "Partos vaginales"
          },
          {
            "code": "cesareas",
            "label": "Cesáreas"
          },
          {
            "code": "perdidas_gestacionales",
            "label": "Pérdidas gestacionales"
          },
          {
            "code": "hijos_vivos",
            "label": "Hijos vivos"
          },
          {
            "code": "complicaciones_obstetricas_previas",
            "label": "Complicaciones obstétricas previas"
          }
        ]
      },
      {
        "code": "embarazo_actual_si_aplica",
        "name": "Embarazo actual (si aplica)",
        "fields": [
          {
            "code": "edad_gestacional",
            "label": "Edad gestacional"
          },
          {
            "code": "fecha_probable_de_parto",
            "label": "Fecha probable de parto"
          },
          {
            "code": "movimientos_fetales_segun_edad_gestacional",
            "label": "Movimientos fetales (según edad gestacional)"
          },
          {
            "code": "frecuencia_cardiaca_fetal",
            "label": "Frecuencia cardíaca fetal"
          },
          {
            "code": "altura_uterina",
            "label": "Altura uterina"
          },
          {
            "code": "resultados_de_ultrasonido_prenatal",
            "label": "Resultados de ultrasonido prenatal"
          },
          {
            "code": "riesgos_obstetricos_identificados",
            "label": "Riesgos obstétricos identificados"
          }
        ]
      }
    ]
  },
  {
    "code": "medicina_interna",
    "name": "Medicina Interna",
    "sections": [
      {
        "code": "enfermedades_cronicas",
        "name": "Enfermedades crónicas",
        "fields": [
          {
            "code": "comorbilidades_activas",
            "label": "Comorbilidades activas"
          },
          {
            "code": "fecha_de_diagnostico_de_enfermedades_cronicas",
            "label": "Fecha de diagnóstico de enfermedades crónicas"
          },
          {
            "code": "control_de_presion_arterial",
            "label": "Control de presión arterial"
          },
          {
            "code": "control_de_diabetes_hba1c",
            "label": "Control de diabetes / HbA1c"
          },
          {
            "code": "funcion_renal",
            "label": "Función renal"
          },
          {
            "code": "perfil_lipidico",
            "label": "Perfil lipídico"
          }
        ]
      },
      {
        "code": "evaluacion_integral",
        "name": "Evaluación integral",
        "fields": [
          {
            "code": "adherencia_a_tratamientos",
            "label": "Adherencia a tratamientos"
          },
          {
            "code": "interacciones_o_efectos_adversos",
            "label": "Interacciones o efectos adversos"
          },
          {
            "code": "estado_funcional",
            "label": "Estado funcional"
          },
          {
            "code": "hospitalizaciones_recientes",
            "label": "Hospitalizaciones recientes"
          },
          {
            "code": "complicaciones_de_enfermedades_cronicas",
            "label": "Complicaciones de enfermedades crónicas"
          }
        ]
      }
    ]
  },
  {
    "code": "cardiologia",
    "name": "Cardiología",
    "sections": [
      {
        "code": "sintomas_cardiovasculares",
        "name": "Síntomas cardiovasculares",
        "fields": [
          {
            "code": "dolor_toracico",
            "label": "Dolor torácico"
          },
          {
            "code": "disnea",
            "label": "Disnea"
          },
          {
            "code": "ortopnea",
            "label": "Ortopnea"
          },
          {
            "code": "palpitaciones",
            "label": "Palpitaciones"
          },
          {
            "code": "sincope",
            "label": "Síncope"
          },
          {
            "code": "edema",
            "label": "Edema"
          }
        ]
      },
      {
        "code": "riesgo_y_examen",
        "name": "Riesgo y examen",
        "fields": [
          {
            "code": "factores_de_riesgo_cardiovascular",
            "label": "Factores de riesgo cardiovascular"
          },
          {
            "code": "ritmo_cardiaco",
            "label": "Ritmo cardíaco"
          },
          {
            "code": "auscultacion_cardiaca",
            "label": "Auscultación cardíaca"
          },
          {
            "code": "pulsos_perifericos",
            "label": "Pulsos periféricos"
          },
          {
            "code": "clase_funcional_nyha_si_aplica",
            "label": "Clase funcional NYHA (si aplica)"
          }
        ]
      },
      {
        "code": "estudios",
        "name": "Estudios",
        "fields": [
          {
            "code": "hallazgos_del_electrocardiograma",
            "label": "Hallazgos del electrocardiograma"
          },
          {
            "code": "hallazgos_del_ecocardiograma",
            "label": "Hallazgos del ecocardiograma"
          },
          {
            "code": "fraccion_de_eyeccion_si_aplica",
            "label": "Fracción de eyección (si aplica)"
          },
          {
            "code": "resultados_de_holter_o_prueba_de_esfuerzo",
            "label": "Resultados de Holter o prueba de esfuerzo"
          }
        ]
      }
    ]
  },
  {
    "code": "traumatologia_y_ortopedia",
    "name": "Traumatología y Ortopedia",
    "sections": [
      {
        "code": "lesion",
        "name": "Lesión",
        "fields": [
          {
            "code": "region_anatomica_afectada",
            "label": "Región anatómica afectada"
          },
          {
            "code": "lado_afectado",
            "label": "Lado afectado"
          },
          {
            "code": "fecha_de_lesion",
            "label": "Fecha de lesión"
          },
          {
            "code": "mecanismo_de_lesion",
            "label": "Mecanismo de lesión"
          },
          {
            "code": "intensidad_del_dolor",
            "label": "Intensidad del dolor"
          }
        ]
      },
      {
        "code": "exploracion",
        "name": "Exploración",
        "fields": [
          {
            "code": "deformidad_o_edema",
            "label": "Deformidad o edema"
          },
          {
            "code": "rango_de_movimiento",
            "label": "Rango de movimiento"
          },
          {
            "code": "fuerza_muscular",
            "label": "Fuerza muscular"
          },
          {
            "code": "estabilidad_articular",
            "label": "Estabilidad articular"
          },
          {
            "code": "estado_neurovascular_distal",
            "label": "Estado neurovascular distal"
          },
          {
            "code": "limitacion_funcional",
            "label": "Limitación funcional"
          }
        ]
      },
      {
        "code": "manejo",
        "name": "Manejo",
        "fields": [
          {
            "code": "hallazgos_de_imagenes",
            "label": "Hallazgos de imágenes"
          },
          {
            "code": "inmovilizacion_indicada",
            "label": "Inmovilización indicada"
          },
          {
            "code": "necesidad_de_cirugia",
            "label": "Necesidad de cirugía"
          },
          {
            "code": "plan_de_rehabilitacion",
            "label": "Plan de rehabilitación"
          }
        ]
      }
    ]
  },
  {
    "code": "dermatologia",
    "name": "Dermatología",
    "sections": [
      {
        "code": "lesion_dermatologica",
        "name": "Lesión dermatológica",
        "fields": [
          {
            "code": "fecha_de_aparicion",
            "label": "Fecha de aparición"
          },
          {
            "code": "localizacion",
            "label": "Localización"
          },
          {
            "code": "distribucion",
            "label": "Distribución"
          },
          {
            "code": "tipo_de_lesion",
            "label": "Tipo de lesión"
          },
          {
            "code": "numero_de_lesiones",
            "label": "Número de lesiones"
          },
          {
            "code": "tamano",
            "label": "Tamaño"
          },
          {
            "code": "color",
            "label": "Color"
          },
          {
            "code": "bordes_y_superficie",
            "label": "Bordes y superficie"
          },
          {
            "code": "prurito_o_dolor",
            "label": "Prurito o dolor"
          },
          {
            "code": "cambios_en_el_tiempo",
            "label": "Cambios en el tiempo"
          }
        ]
      },
      {
        "code": "evaluacion",
        "name": "Evaluación",
        "fields": [
          {
            "code": "exposiciones_relevantes",
            "label": "Exposiciones relevantes"
          },
          {
            "code": "tratamientos_previos",
            "label": "Tratamientos previos"
          },
          {
            "code": "hallazgos_dermatoscopicos_si_aplica",
            "label": "Hallazgos dermatoscópicos (si aplica)"
          },
          {
            "code": "fotografias_clinicas_si_aplica",
            "label": "Fotografías clínicas (si aplica)"
          },
          {
            "code": "resultado_de_biopsia_si_aplica",
            "label": "Resultado de biopsia (si aplica)"
          }
        ]
      }
    ]
  },
  {
    "code": "oftalmologia",
    "name": "Oftalmología",
    "sections": [
      {
        "code": "historia_ocular",
        "name": "Historia ocular",
        "fields": [
          {
            "code": "uso_de_lentes",
            "label": "Uso de lentes"
          },
          {
            "code": "cirugias_oculares_previas",
            "label": "Cirugías oculares previas"
          },
          {
            "code": "sintomas_visuales",
            "label": "Síntomas visuales"
          }
        ]
      },
      {
        "code": "evaluacion_por_ojo",
        "name": "Evaluación por ojo",
        "fields": [
          {
            "code": "agudeza_visual_ojo_derecho",
            "label": "Agudeza visual ojo derecho"
          },
          {
            "code": "agudeza_visual_ojo_izquierdo",
            "label": "Agudeza visual ojo izquierdo"
          },
          {
            "code": "refraccion_ojo_derecho",
            "label": "Refracción ojo derecho"
          },
          {
            "code": "refraccion_ojo_izquierdo",
            "label": "Refracción ojo izquierdo"
          },
          {
            "code": "presion_intraocular_ojo_derecho",
            "label": "Presión intraocular ojo derecho"
          },
          {
            "code": "presion_intraocular_ojo_izquierdo",
            "label": "Presión intraocular ojo izquierdo"
          },
          {
            "code": "examen_pupilar",
            "label": "Examen pupilar"
          },
          {
            "code": "movimientos_oculares",
            "label": "Movimientos oculares"
          },
          {
            "code": "segmento_anterior",
            "label": "Segmento anterior"
          },
          {
            "code": "fondo_de_ojo",
            "label": "Fondo de ojo"
          }
        ]
      },
      {
        "code": "estudios",
        "name": "Estudios",
        "fields": [
          {
            "code": "campos_visuales_si_aplica",
            "label": "Campos visuales (si aplica)"
          },
          {
            "code": "oct_si_aplica",
            "label": "OCT (si aplica)"
          }
        ]
      }
    ]
  },
  {
    "code": "otorrinolaringologia",
    "name": "Otorrinolaringología",
    "sections": [
      {
        "code": "sintomas",
        "name": "Síntomas",
        "fields": [
          {
            "code": "dolor_de_oido",
            "label": "Dolor de oído"
          },
          {
            "code": "disminucion_de_audicion",
            "label": "Disminución de audición"
          },
          {
            "code": "zumbidos",
            "label": "Zumbidos"
          },
          {
            "code": "vertigo",
            "label": "Vértigo"
          },
          {
            "code": "obstruccion_nasal",
            "label": "Obstrucción nasal"
          },
          {
            "code": "secrecion_nasal",
            "label": "Secreción nasal"
          },
          {
            "code": "dolor_al_tragar",
            "label": "Dolor al tragar"
          },
          {
            "code": "cambios_de_voz",
            "label": "Cambios de voz"
          }
        ]
      },
      {
        "code": "exploracion",
        "name": "Exploración",
        "fields": [
          {
            "code": "otoscopia_derecha",
            "label": "Otoscopia derecha"
          },
          {
            "code": "otoscopia_izquierda",
            "label": "Otoscopia izquierda"
          },
          {
            "code": "examen_nasal",
            "label": "Examen nasal"
          },
          {
            "code": "examen_faringeo",
            "label": "Examen faríngeo"
          },
          {
            "code": "exploracion_cervical",
            "label": "Exploración cervical"
          },
          {
            "code": "exploracion_vestibular_si_aplica",
            "label": "Exploración vestibular (si aplica)"
          }
        ]
      },
      {
        "code": "estudios",
        "name": "Estudios",
        "fields": [
          {
            "code": "audiometria_si_aplica",
            "label": "Audiometría (si aplica)"
          },
          {
            "code": "timpanometria_si_aplica",
            "label": "Timpanometría (si aplica)"
          },
          {
            "code": "nasofibrolaringoscopia_si_aplica",
            "label": "Nasofibrolaringoscopia (si aplica)"
          }
        ]
      }
    ]
  },
  {
    "code": "neurologia",
    "name": "Neurología",
    "sections": [
      {
        "code": "sintomas_neurologicos",
        "name": "Síntomas neurológicos",
        "fields": [
          {
            "code": "cefalea",
            "label": "Cefalea"
          },
          {
            "code": "convulsiones",
            "label": "Convulsiones"
          },
          {
            "code": "perdida_de_fuerza",
            "label": "Pérdida de fuerza"
          },
          {
            "code": "alteraciones_sensitivas",
            "label": "Alteraciones sensitivas"
          },
          {
            "code": "mareos_o_perdida_de_equilibrio",
            "label": "Mareos o pérdida de equilibrio"
          },
          {
            "code": "cambios_de_memoria_o_lenguaje",
            "label": "Cambios de memoria o lenguaje"
          }
        ]
      },
      {
        "code": "examen_neurologico",
        "name": "Examen neurológico",
        "fields": [
          {
            "code": "estado_de_conciencia_y_orientacion",
            "label": "Estado de conciencia y orientación"
          },
          {
            "code": "pares_craneales",
            "label": "Pares craneales"
          },
          {
            "code": "fuerza_por_extremidad",
            "label": "Fuerza por extremidad"
          },
          {
            "code": "reflejos",
            "label": "Reflejos"
          },
          {
            "code": "sensibilidad",
            "label": "Sensibilidad"
          },
          {
            "code": "coordinacion",
            "label": "Coordinación"
          },
          {
            "code": "marcha",
            "label": "Marcha"
          },
          {
            "code": "escala_glasgow_si_aplica",
            "label": "Escala Glasgow (si aplica)"
          },
          {
            "code": "escala_nihss_si_aplica",
            "label": "Escala NIHSS (si aplica)"
          }
        ]
      },
      {
        "code": "estudios",
        "name": "Estudios",
        "fields": [
          {
            "code": "hallazgos_de_neuroimagenes",
            "label": "Hallazgos de neuroimágenes"
          },
          {
            "code": "electroencefalograma_si_aplica",
            "label": "Electroencefalograma (si aplica)"
          },
          {
            "code": "electromiografia_si_aplica",
            "label": "Electromiografía (si aplica)"
          }
        ]
      }
    ]
  }
].map(upgradeSpecialty)
