import * as z from "zod"

import { CONTEXT_KEYS, LOCATION_KEYS } from './options';

// Los mensajes son claves de traducción (grupo "Validation"); FormMessage las traduce.
const tooLow = { message: "Validation.tooLow" };
const tooHigh = { message: "Validation.tooHigh" };

export const metricSchema = z.object({
    bloodPressure: z.string()
        .optional()
        .or(z.literal(''))
        .refine((val) => {
            if (!val) return true;
            return /^\d+\/\d+$/.test(val);
        }, { message: "Validation.bpFormat" })
        .refine((val) => {
            if (!val) return true;
            const [sys, dia] = val.split('/').map(Number);
            return sys >= dia;
        }, { message: "Validation.bpOrder" }),

    measurementContext: z.enum(CONTEXT_KEYS).optional().or(z.literal('')).or(z.literal('-')).transform(val => val === '-' ? '' : val),

    weightLocation: z.enum(LOCATION_KEYS).optional().or(z.literal('')).or(z.literal('-')).transform(val => val === '-' ? '' : val),

    notes: z.string().optional(),

    pulse: z.string() // Inputs are strings initially
        .transform(val => val === '' ? undefined : Number(val))
        .pipe(z.number().min(0, tooLow).max(250, tooHigh).optional()),

    spo2: z.string()
        .transform(val => val === '' ? undefined : Number(val))
        .pipe(z.number().min(0, tooLow).max(100, tooHigh).optional()),

    weight: z.string()
        .transform(val => val === '' ? undefined : Number(val))
        .pipe(z.number().min(0, tooLow).max(500, tooHigh).optional()),

    ca125: z.string()
        .transform(val => val === '' ? undefined : Number(val))
        .pipe(z.number().min(0, tooLow).optional()),

    createdAt: z.string().optional(),
    editDate: z.string().optional(),
    editTime: z.string().optional(),

}).refine(
    // La API exige al menos una medición; se avisa aquí antes de enviar.
    (v) => Boolean(v.bloodPressure) || [v.pulse, v.spo2, v.weight, v.ca125].some((n) => n !== undefined),
    // Ruta propia: es un aviso de todo el formulario, no de un campo.
    { message: "Validation.noValues", path: ["noValues"] },
);

export type MetricFormValues = z.infer<typeof metricSchema>;
export type MetricFormInput = z.input<typeof metricSchema>;

export const eventSchema = z.object({
    type: z.string().min(1, { message: "Validation.eventType" }),
    date: z.string().refine((val) => !isNaN(Date.parse(val)), { message: "Validation.date" }),
    time: z.string().optional(),
    notes: z.string().optional(),
});
export type EventFormValues = z.infer<typeof eventSchema>;
