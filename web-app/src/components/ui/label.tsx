"use client"

import * as React from "react"
import * as LabelPrimitive from "@radix-ui/react-label"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/** Letra de la etiqueta de un campo o del título de un apartado (INPUTS.md), para lo que no es un `<Label>`. */
export const LABEL_TEXT = "text-sm font-medium leading-none"

const labelVariants = cva(
  `${LABEL_TEXT} peer-disabled:cursor-not-allowed peer-disabled:opacity-70`
)

const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root> &
    VariantProps<typeof labelVariants>
>(({ className, ...props }, ref) => (
  <LabelPrimitive.Root
    ref={ref}
    className={cn(labelVariants(), className)}
    {...props}
  />
))
Label.displayName = LabelPrimitive.Root.displayName

export { Label }
