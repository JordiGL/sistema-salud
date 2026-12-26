import { applyDecorators } from '@nestjs/common';
import { Matches } from 'class-validator';

/** Texto libre sin el carácter nulo: Postgres no lo admite y daría un 500. */
export const NoNullChar = () =>
  applyDecorators(
    Matches(/^[^\0]*$/, { message: 'El texto lleva un carácter no válido' }),
  );
